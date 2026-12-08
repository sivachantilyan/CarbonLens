// backend/services/analysisService.js
const { chromium } = require('playwright');
const jwt = require('jsonwebtoken');
// Imported Phase 1 utility safely at the top
const { extractMetadata } = require('./seoParser');
const { auditRobotsTxt, auditSitemapXml, auditLivePages, normalizeInternalUrl, looksLikeAsset } = require('./crawlerService');
const { validatePublicHttpUrl } = require('../utils/urlValidator');

// Low-memory Chromium flags so the browser can run on constrained hosts (e.g. Render free tier, 512MB).
// NOTE: intentionally NOT using --single-process / --no-zygote — they crash Chromium on Linux during
// repeated navigations (deep crawl), which surfaced as 500s on Render.
const CHROMIUM_LAUNCH_OPTIONS = {
    headless: true,
    args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--disable-extensions',
        '--disable-background-networking',
        '--disable-blink-features=AutomationControlled',
        '--mute-audio',
    ],
};

const REALISTIC_USER_AGENT =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const DEFAULT_DESKTOP_VIEWPORT = { width: 1366, height: 768 };

async function createRealisticBrowserContext(browser, options = {}) {
    const context = await browser.newContext({
        viewport: options.viewport || DEFAULT_DESKTOP_VIEWPORT,
        userAgent: REALISTIC_USER_AGENT,
        locale: 'en-IN',
        timezoneId: 'Asia/Kolkata',
        extraHTTPHeaders: {
            'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8',
        },
        bypassCSP: false,
    });
    await context.addInitScript(() => {
        Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    });
    const page = await context.newPage();
    return { context, page };
}

function createEmptyNetworkMetrics() {
    return {
        totalBytes: 0,
        totalRequests: 0,
        thirdPartyRequests: 0,
        imageCount: 0,
        imageBytes: 0,
        scriptCount: 0,
        scriptBytes: 0,
        styleCount: 0,
        styleBytes: 0,
        fontCount: 0,
        fontBytes: 0,
        otherCount: 0,
        otherBytes: 0,
    };
}

const PERFORMANCE_GOTO_TIMEOUT_MS = Number(process.env.PERFORMANCE_GOTO_TIMEOUT_MS) || 30000;
const PERFORMANCE_SETTLE_MS = Number(process.env.PERFORMANCE_SETTLE_MS) || 1500;

// The BFS spider crawls until its frontier is empty OR this wall-clock time budget elapses — so it
// genuinely visits each reachable URL rather than stopping at a fixed page number.
const SEO_CRAWL_TIME_BUDGET_MS = Number(process.env.SEO_CRAWL_TIME_BUDGET_MS) || 35000;
// Very high safety ceiling only to prevent a runaway/infinite loop on pathological sites.
const SEO_MAX_CRAWL_PAGES = Number(process.env.SEO_MAX_CRAWL_PAGES) || 500;
// How many of the discovered pages we re-visit for full metadata extraction (the memory-heavy step).
const SEO_MAX_METADATA_PAGES = Number(process.env.SEO_MAX_METADATA_PAGES) || 8;

async function installPlaywrightSsrfGuard(page, { allowControlledLocal = false, controlledAuthToken = null } = {}) {
    let scopedRunPrefix = null;
    if (controlledAuthToken) {
        try {
            const decoded = jwt.decode(controlledAuthToken);
            if (decoded?.userId != null && decoded?.runId != null) {
                scopedRunPrefix = `/controlled-site/runs/${decoded.userId}/${decoded.runId}`;
            }
        } catch (_) {}
    }

    const canAttachControlledAuth = (parsedUrl) => {
        if (!controlledAuthToken || !scopedRunPrefix || !parsedUrl) return false;
        return (
            parsedUrl.pathname === scopedRunPrefix ||
            parsedUrl.pathname.startsWith(`${scopedRunPrefix}/`)
        );
    };

    // Skip heavy streams and validate every initial request and 3xx redirect hop before fulfilling.
    await page.route('**/*', async (route) => {
        const req = route.request();
        const type = req.resourceType();
        if (type === 'media' || type === 'websocket' || type === 'eventsource') {
            return route.abort();
        }
        const reqUrl = req.url();
        if (!reqUrl.startsWith('http://') && !reqUrl.startsWith('https://')) {
            return route.continue();
        }

        let currentUrl = reqUrl;
        let currentMethod = req.method();
        try {
            let currentValidation = await validatePublicHttpUrl(currentUrl, { allowControlledLocal });
            const baseHeaders = { ...req.headers() };
            delete baseHeaders.host;
            const MAX_REDIRECTS = 5;

            for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
                const reqHeaders = { ...baseHeaders };
                if (
                    currentValidation?.isControlledLocal &&
                    canAttachControlledAuth(currentValidation.parsedUrl)
                ) {
                    reqHeaders.authorization = `Bearer ${controlledAuthToken}`;
                }

                const apiResponse = await route.fetch({
                    url: currentUrl,
                    method: currentMethod,
                    headers: reqHeaders,
                    maxRedirects: 0,
                });
                const status = apiResponse.status();
                const location = apiResponse.headers()?.location;
                if ([301, 302, 303, 307, 308].includes(status) && location) {
                    const nextUrl = new URL(location, currentUrl).href;
                    if (!nextUrl.startsWith('http://') && !nextUrl.startsWith('https://')) {
                        throw new Error(`Blocked non-HTTP redirect scheme: ${nextUrl}`);
                    }
                    currentValidation = await validatePublicHttpUrl(nextUrl, { allowControlledLocal });
                    currentUrl = nextUrl;
                    if ([301, 302, 303].includes(status) && currentMethod !== 'GET' && currentMethod !== 'HEAD') {
                        currentMethod = 'GET';
                    }
                    continue;
                }
                return route.fulfill({ response: apiResponse });
            }

            console.warn(`[analysisService] Aborted Playwright request exceeding ${MAX_REDIRECTS} redirects (${reqUrl})`);
            return route.abort('failed');
        } catch (ssrfErr) {
            console.warn(`[analysisService] Aborted blocked Playwright request (${currentUrl}): ${ssrfErr.message}`);
            return route.abort('blockedbyclient');
        }
    });
}

/**
 * METHOD 1: Lightning Fast Performance Profile Scan
 * Backward-compatible with analyzeUrlPerformanceOnly(url).
 * Optional second argument `options` enables reproducible controlled experiments:
 *   - viewport: { width, height } (default { width: 1280, height: 720 })
 *   - waitUntil: 'domcontentloaded' | 'load' (default 'domcontentloaded')
 *   - settleMs: number (default PERFORMANCE_SETTLE_MS)
 *   - disableCache: boolean (default true)
 *   - captureAssetDetails: boolean (default false)
 */
async function analyzeUrlPerformanceOnly(url, options = {}) {
    const rootOrigin = new URL(url).origin;
    const viewport = options.viewport || DEFAULT_DESKTOP_VIEWPORT;
    const waitUntil = options.waitUntil || 'networkidle';
    const settleMs = options.settleMs != null ? Number(options.settleMs) : PERFORMANCE_SETTLE_MS;
    const disableCache = options.disableCache !== false;
    const captureAssetDetails = Boolean(options.captureAssetDetails);

    const browser = await chromium.launch(CHROMIUM_LAUNCH_OPTIONS);
    const { context, page } = await createRealisticBrowserContext(browser, { viewport });

    if (disableCache) {
        try {
            const cdp = await context.newCDPSession(page);
            await cdp.send('Network.enable');
            await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
        } catch (_) {}
    }

    let metrics = createEmptyNetworkMetrics();
    let assetDetails = [];
    let pendingSizeReads = [];

    page.on('response', (response) => {
        const task = (async () => {
            try {
                const headers = response.headers();
                const resUrl = response.url();
                const type = response.request().resourceType();
                const status = response.status();

                let len = headers['content-length'] ? parseInt(headers['content-length'], 10) : NaN;
                if (!Number.isFinite(len) || len < 0) {
                    if (status >= 200 && status < 300) {
                        try {
                            const body = await response.body();
                            len = body ? body.length : 0;
                        } catch {
                            len = 0;
                        }
                    } else {
                        len = 0;
                    }
                }

                const safeLen = Number.isFinite(len) && len >= 0 ? len : 0;
                metrics.totalBytes += safeLen;
                metrics.totalRequests += 1;
                const isThirdParty = !resUrl.startsWith(rootOrigin);
                if (isThirdParty) metrics.thirdPartyRequests += 1;

                if (type === 'image') {
                    metrics.imageCount += 1;
                    metrics.imageBytes += safeLen;
                } else if (type === 'script') {
                    metrics.scriptCount += 1;
                    metrics.scriptBytes += safeLen;
                } else if (type === 'stylesheet') {
                    metrics.styleCount += 1;
                    metrics.styleBytes += safeLen;
                } else if (type === 'font') {
                    metrics.fontCount += 1;
                    metrics.fontBytes += safeLen;
                } else {
                    metrics.otherCount += 1;
                    metrics.otherBytes += safeLen;
                }

                if (captureAssetDetails) {
                    assetDetails.push({
                        url: resUrl,
                        resourceType: type,
                        status,
                        bytes: safeLen,
                        contentType: headers['content-type'] || '',
                        cacheControl: headers['cache-control'] || '',
                        contentEncoding: headers['content-encoding'] || '',
                        isThirdParty,
                    });
                }
            } catch (_) {}
        })();
        pendingSizeReads.push(task);
    });

    const allowControlledLocal = Boolean(options.allowControlledLocal);
    const controlledAuthToken = options.controlledAuthToken || null;

    await installPlaywrightSsrfGuard(page, { allowControlledLocal, controlledAuthToken });

    try {
        let mainResponse = null;
        let firstNavError = null;
        let usedRetryFallback = false;

        try {
            mainResponse = await page.goto(url, {
                waitUntil,
                timeout: PERFORMANCE_GOTO_TIMEOUT_MS,
            });
        } catch (navErr) {
            firstNavError = navErr;
        }

        // Fixed settle window for in-flight assets
        await new Promise((resolve) => setTimeout(resolve, settleMs));
        await Promise.allSettled(pendingSizeReads);

        let mainStatus = mainResponse ? mainResponse.status() : 0;
        const firstBlocked =
            mainStatus >= 400 && metrics.totalRequests <= 3 && metrics.totalBytes < 32 * 1024;

        if (firstNavError || firstBlocked || metrics.totalBytes <= 0) {
            usedRetryFallback = true;
            metrics = createEmptyNetworkMetrics();
            assetDetails = [];
            pendingSizeReads = [];

            try {
                mainResponse = await page.goto(url, {
                    waitUntil: 'domcontentloaded',
                    timeout: 25000,
                });
                mainStatus = mainResponse ? mainResponse.status() : 0;
                await new Promise((resolve) => setTimeout(resolve, 2000));
                await Promise.allSettled(pendingSizeReads);
            } catch (retryErr) {
                console.warn('[analysisService] Secondary domcontentloaded retry failed:', retryErr.message);
                await Promise.allSettled(pendingSizeReads);
                mainStatus = mainResponse ? mainResponse.status() : 0;
            }
        }

        const timingMetrics = await page.evaluate(() => {
            const [entry] = performance.getEntriesByType('navigation');
            const timing = entry || performance.timing;

            if (!timing) return null;

            const baseTime = entry ? 0 : timing.navigationStart;

            const ttfb = entry
                ? timing.responseStart
                : timing.responseStart - baseTime;

            const domReady = entry
                ? timing.domContentLoadedEventEnd
                : timing.domContentLoadedEventEnd - baseTime;

            const fullyLoaded = entry
                ? timing.loadEventEnd
                : timing.loadEventEnd - baseTime;

            return {
                ttfb: Math.max(0, ttfb || 0),
                domReady: Math.max(0, domReady || 0),
                fullyLoaded: Math.max(0, fullyLoaded || 0)
            };
        });

        const totalBytes = metrics.totalBytes || 0;
        const speed4GBytesPerSec = (25 * 1024 * 1024) / 8; // 3,276,800 bytes/sec
        const networkRttOverheadMs = 40;

        const calculated4GLatencyMs = Math.round(
            ((totalBytes / speed4GBytesPerSec) * 1000) + networkRttOverheadMs
        );

        const browserVersion = browser.version();
        const blockedByHttpStatus =
            mainStatus >= 400 && metrics.totalRequests <= 3 && metrics.totalBytes < 32 * 1024;
        const emptyCapture = metrics.totalBytes <= 0 || blockedByHttpStatus;
        const blockedReason = blockedByHttpStatus
            ? `Target URL blocked automated capture (HTTP ${mainStatus}, ${metrics.totalBytes} B). Its firewall restricts live headless scanning — upload a .zip bundle in the Optimizer module instead.`
            : metrics.totalBytes <= 0
              ? 'Target URL returned 0 bytes (blocked automated capture or empty response). Upload a .zip bundle in the Optimizer module instead.'
              : null;

        return {
            networkMetrics: {
                totalBytes: metrics.totalBytes,
                totalRequests: metrics.totalRequests,
                thirdPartyRequests: metrics.thirdPartyRequests,
                imageCount: metrics.imageCount,
                imageBytes: metrics.imageBytes,
                scriptCount: metrics.scriptCount,
                scriptBytes: metrics.scriptBytes,
                styleCount: metrics.styleCount,
                styleBytes: metrics.styleBytes,
                fontCount: metrics.fontCount,
                fontBytes: metrics.fontBytes,
                otherCount: metrics.otherCount,
                otherBytes: metrics.otherBytes,
            },
            speedMetrics: {
                timeToFirstByteMs: Math.round(timingMetrics?.ttfb || 0),
                domContentLoadedMs: Math.round(timingMetrics?.domReady || 0),
                pageLoadTimeMs: Math.round(
                    (timingMetrics?.fullyLoaded > 0
                        ? timingMetrics.fullyLoaded
                        : timingMetrics?.domReady) || 0
                ),
                estimated4gLatencyMs: calculated4GLatencyMs
            },
            browserConfig: {
                browser: 'chromium',
                browserVersion,
                headless: true,
                viewport,
                waitUntil: usedRetryFallback ? 'domcontentloaded' : waitUntil,
                settleMs: usedRetryFallback ? 2000 : settleMs,
                disableCache,
            },
            httpStatus: mainStatus,
            blockedReason,
            emptyCapture,
            ...(captureAssetDetails ? { assetDetails } : {}),
        };
    } finally {
        await browser.close();
    }
}

/**
 * METHOD 2: Core SEO Engine & Crawler Audits (All Phase 2 Content Isolated Here)
 */
async function analyzeUrlSeoSuite(url, options = {}) {
    const rootOrigin = new URL(url).origin;

    // A. Lightweight HTTP work first — NO browser. Discovery, robots.txt and sitemap.xml are all
    //    plain HTTP fetches, so the memory-heavy part of the audit never touches Chromium.
    //    Bounded by a time budget (not a fixed page count) so it checks each reachable URL.
    const crawledUrls = await auditLivePages(url, {
        maxPages: SEO_MAX_CRAWL_PAGES,
        deadline: Date.now() + SEO_CRAWL_TIME_BUDGET_MS,
    });
    const robotsResult = await auditRobotsTxt(rootOrigin);
    const targetSitemapUrl = robotsResult.extractedSitemap || `${rootOrigin}/sitemap.xml`;
    const sitemapResult = await auditSitemapXml(targetSitemapUrl);

    // B. Browser is launched ONLY for metadata extraction (homepage + a small subset of pages).
    //    Rendering just a handful of pages keeps peak memory well under constrained host limits.
    const browser = await chromium.launch(CHROMIUM_LAUNCH_OPTIONS);
    const { page } = await createRealisticBrowserContext(browser);
    await installPlaywrightSsrfGuard(page, {
        allowControlledLocal: Boolean(options.allowControlledLocal),
        controlledAuthToken: options.controlledAuthToken || null,
    });

    let masterSeoResult;
    try {
        // Seed the compilation using the core page elements from the homepage.
        // Use 'domcontentloaded' (reliable) and only *optionally* wait for network idle — sites
        // with continuous third-party requests never reach 'networkidle', so we must not throw on it.
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
        masterSeoResult = await extractMetadata(page);

        // Site-Wide Merge Loop: re-visit only a small subset of discovered pages for deep
        // keyword/compliance aggregation (this is the memory-heavy step, so it stays capped).
        const metadataUrls = crawledUrls.slice(0, SEO_MAX_METADATA_PAGES);
        for (const subUrl of metadataUrls) {
            if (subUrl === url || subUrl === `${rootOrigin}/` || subUrl === rootOrigin) continue;

            try {
                await page.goto(subUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
                const subPageData = await extractMetadata(page);

                if (subPageData.legalCompliance.privacyPolicy.present && !masterSeoResult.legalCompliance.privacyPolicy.present) {
                    masterSeoResult.legalCompliance.privacyPolicy = subPageData.legalCompliance.privacyPolicy;
                }
                if (subPageData.legalCompliance.termsAndConditions.present && !masterSeoResult.legalCompliance.termsAndConditions.present) {
                    masterSeoResult.legalCompliance.termsAndConditions = subPageData.legalCompliance.termsAndConditions;
                }
                if (subPageData.legalCompliance.disclaimer.present && !masterSeoResult.legalCompliance.disclaimer.present) {
                    masterSeoResult.legalCompliance.disclaimer = subPageData.legalCompliance.disclaimer;
                }

                Object.keys(subPageData.socialLinks).forEach(platform => {
                    if (subPageData.socialLinks[platform] && !masterSeoResult.socialLinks[platform]) {
                        masterSeoResult.socialLinks[platform] = subPageData.socialLinks[platform];
                    }
                });

                if (subPageData.keywords && subPageData.keywords.length > 0) {
                    masterSeoResult.keywords = [...new Set([...masterSeoResult.keywords, ...subPageData.keywords])];
                }
            } catch (err) {
                console.warn(`analysisService: SEO extraction skipped at [${subUrl}]: ${err.message}`);
            }
        }
    } finally {
        await browser.close();
    }

    // C. Total live pages = union of everything the BFS spider reached AND everything the
    // sitemap lists (normalized), so neither source alone undercounts the site.
    {
        const safeNormalize = (u) => {
            try {
                const parsed = new URL(u);
                if (looksLikeAsset(parsed.pathname)) return null;
                return normalizeInternalUrl(u);
            } catch (_) {
                return null;
            }
        };
        const uniquePages = new Set();
        for (const u of crawledUrls) {
            const n = safeNormalize(u);
            if (n) uniquePages.add(n);
        }
        for (const u of sitemapResult.urls || []) {
            const n = safeNormalize(u);
            if (n) uniquePages.add(n);
        }
        const discoveredPages = Array.from(uniquePages).sort();
        const totalLivePagesCounted = discoveredPages.length;

        // Construct the exact isolated SEO object block layout you wanted:
        return {
            title: masterSeoResult.title,
            titleLength: masterSeoResult.titleLength,
            metaDescription: masterSeoResult.metaDescription,
            metaDescriptionLength: masterSeoResult.metaDescriptionLength,
            robotsDirectives: masterSeoResult.robotsDirectives,
            canonicalUrl: masterSeoResult.canonicalUrl,
            keywords: masterSeoResult.keywords,
            isMobileOptimized: masterSeoResult.isMobileOptimized,
            socialGraph: masterSeoResult.socialGraph,
            legalCompliance: masterSeoResult.legalCompliance,
            socialLinks: masterSeoResult.socialLinks,

            // EXACTLY WHAT YOU HIGHLIGHTED:
            semantics: masterSeoResult.semantics,
            crawlerConfigurations: {
                robotsTxt: {
                    found: robotsResult.found,
                    globalIndexingBlocked: robotsResult.globalIndexingBlocked
                },
                sitemapXml: {
                    found: sitemapResult.found,
                    resolvedUrl: sitemapResult.resolvedUrl,
                    totalLivePagesCounted,
                    discoveredPages
                }
            }
        };
    }
}

module.exports = { analyzeUrlPerformanceOnly, analyzeUrlSeoSuite };