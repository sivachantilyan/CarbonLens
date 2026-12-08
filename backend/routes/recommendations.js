// backend/routes/recommendations.js
const express = require('express');
const { Router } = express;
const router = Router();
const { OpenAI } = require('openai');
const authenticateToken = require('../middleware/authMiddleware');

function getAiModel() {
    return process.env.AI_MODEL || process.env.GEMINI_MODEL || 'gemini-3-flash-preview';
}

function getAiTimeoutMs() {
    return Number(process.env.AI_TIMEOUT_MS) || 30000;
}

// Initialize OpenAI client lazily so missing AI_API_KEY does not crash server startup
function getOpenAiClient() {
    if (!process.env.AI_API_KEY) return null;
    return new OpenAI({
        apiKey: process.env.AI_API_KEY,
        baseURL: process.env.AI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai/',
    });
}

console.log('[INIT] AI Client configured - API Key:', process.env.AI_API_KEY ? 'SET' : 'MISSING');

/**
 * Strips markdown code fences and extracts the first valid JSON array/object substring.
 */
function extractJsonPayload(rawContent) {
    if (typeof rawContent !== 'string' || !rawContent.trim()) {
        throw new Error('Empty response returned by AI model.');
    }

    const stripped = rawContent
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

    try {
        return JSON.parse(stripped);
    } catch (_) {
        const firstBracket = stripped.indexOf('[');
        const lastBracket = stripped.lastIndexOf(']');
        if (firstBracket !== -1 && lastBracket > firstBracket) {
            try {
                return JSON.parse(stripped.slice(firstBracket, lastBracket + 1));
            } catch (_) {
                // Fall through to object extraction
            }
        }
        const firstBrace = stripped.indexOf('{');
        const lastBrace = stripped.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace > firstBrace) {
            return JSON.parse(stripped.slice(firstBrace, lastBrace + 1));
        }
        throw new Error('Could not extract valid JSON from AI model response.');
    }
}

/**
 * Generates concrete, scan-specific recommendations from measured telemetry whenever Gemini
 * is rate-limited (429), times out, or returns invalid output.
 */
function buildTelemetryFallbackAdvice(metrics = {}) {
    const raw = metrics.rawScrapedData || {};
    const pageWeightMB = Number(metrics.pageWeightMB) || 0;
    const carbonScore = Number(metrics.carbonScore) || 0;
    const isGreenHost = Boolean(metrics.isGreenHost);
    const ttfbMs = Number(metrics.timeToFirstByteMs) || 0;

    const imageBytes = Number(raw.imageBytes) || 0;
    const imageCount = Number(raw.imageCount) || 0;
    const scriptBytes = Number(raw.scriptBytes) || 0;
    const scriptCount = Number(raw.scriptCount) || 0;
    const styleBytes = Number(raw.styleBytes) || 0;
    const styleCount = Number(raw.styleCount) || 0;
    const totalRequests = Number(raw.totalRequests) || 0;
    const thirdPartyRequests = Number(raw.thirdPartyRequests) || 0;

    const toKB = (b) => `${(b / 1024).toFixed(1)} KB`;
    const candidates = [];

    if (imageBytes >= scriptBytes && imageBytes > 50 * 1024) {
        candidates.push({
            impact: 'HIGH',
            category: 'Images',
            title: `Compress and convert ${imageCount} image asset(s) (${toKB(imageBytes)}) to WebP/AVIF`,
            description:
                `Measured Facts: Images account for ${toKB(imageBytes)} across ${imageCount} requests out of ${pageWeightMB.toFixed(2)} MB total weight. ` +
                `Engineering Inference: Oversized raster files dominate initial download bytes and increase per-visit energy. ` +
                `General Suggestion: Re-encode photographic images to WebP/AVIF, resize to displayed dimensions, and enable loading="lazy" below the fold. ` +
                `Expected Direction of Improvement: Lower transfer weight and higher Eco-Score.`,
            measuredFacts: `Images total ${toKB(imageBytes)} across ${imageCount} request(s).`,
            engineeringInference: 'Raster image transfer volume is the largest weight contributor on this page.',
            generalSuggestion: 'Convert PNG/JPEG images to WebP/AVIF, resize to rendered bounds, and lazy-load off-screen media.',
            expectedImprovement: 'Reduces page byte weight and estimated per-visit CO2.',
        });
    } else if (scriptBytes > 50 * 1024 || scriptCount >= 8) {
        candidates.push({
            impact: 'HIGH',
            category: 'Scripts',
            title: `Trim and code-split ${scriptCount} JavaScript bundle(s) (${toKB(scriptBytes)})`,
            description:
                `Measured Facts: JavaScript payloads transfer ${toKB(scriptBytes)} across ${scriptCount} script requests (${totalRequests} total requests). ` +
                `Engineering Inference: Large scripts inflate transfer bytes and block main-thread parsing on mobile devices. ` +
                `General Suggestion: Enable Brotli/Gzip compression, tree-shake unused exports, defer non-critical bundles, and split route chunks. ` +
                `Expected Direction of Improvement: Lower script transfer weight and faster interactive load.`,
            measuredFacts: `JavaScript transfers ${toKB(scriptBytes)} across ${scriptCount} request(s).`,
            engineeringInference: 'Heavy JS payloads increase both downloaded bytes and client CPU parse overhead.',
            generalSuggestion: 'Minify, tree-shake unused modules, defer non-critical scripts, and enable Brotli/Gzip.',
            expectedImprovement: 'Reduces script payload size and accelerates page interactivity.',
        });
    } else {
        candidates.push({
            impact: pageWeightMB > 1 ? 'HIGH' : 'MEDIUM',
            category: 'Caching',
            title: `Protect ${pageWeightMB.toFixed(2)} MB payload budget with compression and caching`,
            description:
                `Measured Facts: Total page transfer is ${pageWeightMB.toFixed(2)} MB across ${totalRequests} requests (Eco-Score ${carbonScore}/100). ` +
                `Engineering Inference: Without text compression and immutable asset caching, repeat visitors re-download unchanged payloads. ` +
                `General Suggestion: Enforce Brotli/Gzip on HTML/CSS/JS and configure long-lived Cache-Control headers for static bundles. ` +
                `Expected Direction of Improvement: Lower repeat-visit transfer energy and faster loads.`,
            measuredFacts: `Total transfer is ${pageWeightMB.toFixed(2)} MB across ${totalRequests} request(s).`,
            engineeringInference: 'Repeat uncached requests multiply network transfer energy across sessions.',
            generalSuggestion: 'Serve Brotli/Gzip compressed text responses and immutable Cache-Control headers.',
            expectedImprovement: 'Reduces repeat transfer weight and response latency.',
        });
    }

    if (candidates[0].category !== 'Scripts' && (scriptBytes > 80 * 1024 || scriptCount >= 5)) {
        candidates.push({
            impact: 'MEDIUM',
            category: 'Scripts',
            title: `Minify and defer ${scriptCount} JavaScript file(s) (${toKB(scriptBytes)})`,
            description:
                `Measured Facts: Scripts transfer ${toKB(scriptBytes)} across ${scriptCount} requests (${thirdPartyRequests} third-party requests total). ` +
                `Engineering Inference: Unminified or synchronous scripts delay DOM readiness and add network overhead. ` +
                `General Suggestion: Audit third-party tags, remove unused libraries, and mark non-critical scripts with defer. ` +
                `Expected Direction of Improvement: Fewer blocking bytes and lower per-visit emissions.`,
            measuredFacts: `Scripts total ${toKB(scriptBytes)} (${scriptCount} files); ${thirdPartyRequests} third-party requests detected.`,
            engineeringInference: 'Render-blocking and third-party scripts increase initial transfer volume and latency.',
            generalSuggestion: 'Minify bundles, defer non-critical scripts, and remove redundant third-party embeds.',
            expectedImprovement: 'Cuts script bytes and third-party connection overhead.',
        });
    } else if (styleBytes > 30 * 1024 || styleCount >= 4) {
        candidates.push({
            impact: 'MEDIUM',
            category: 'Caching',
            title: `Purge unused CSS across ${styleCount} stylesheet(s) (${toKB(styleBytes)}) and enable Brotli`,
            description:
                `Measured Facts: Stylesheets transfer ${toKB(styleBytes)} across ${styleCount} requests${ttfbMs > 0 ? ` with ${ttfbMs} ms TTFB` : ''}. ` +
                `Engineering Inference: Render-blocking CSS delays first paint until every stylesheet finishes downloading. ` +
                `General Suggestion: Purge unused selectors, minify CSS, and compress responses with Brotli/Gzip at your origin or CDN. ` +
                `Expected Direction of Improvement: Smaller stylesheet payload and quicker first render.`,
            measuredFacts: `Stylesheets total ${toKB(styleBytes)} across ${styleCount} request(s).`,
            engineeringInference: 'Unused CSS rules inflate render-blocking stylesheet bytes.',
            generalSuggestion: 'Remove unused CSS selectors, minify stylesheets, and enable Brotli/Gzip + CDN caching.',
            expectedImprovement: 'Reduces CSS transfer size and speeds up initial paint.',
        });
    } else if (ttfbMs >= 500 || thirdPartyRequests >= 8) {
        candidates.push({
            impact: 'MEDIUM',
            category: 'Caching',
            title: `Reduce ${thirdPartyRequests} third-party request(s) and add edge CDN caching`,
            description:
                `Measured Facts: Logged ${thirdPartyRequests} third-party requests out of ${totalRequests} total${ttfbMs > 0 ? ` and ${ttfbMs} ms TTFB` : ''}. ` +
                `Engineering Inference: Cross-origin connections and slow origin TTFB increase round-trip waits and redundant transfers. ` +
                `General Suggestion: Trim non-essential external scripts, self-host critical assets, and cache HTML/static files at CDN edge nodes. ` +
                `Expected Direction of Improvement: Lower network request overhead and faster server response.`,
            measuredFacts: `${thirdPartyRequests} third-party of ${totalRequests} requests; TTFB ${ttfbMs} ms.`,
            engineeringInference: 'Cross-origin lookups and uncached responses add latency and extra request weight.',
            generalSuggestion: 'Prune third-party tags, self-host static libraries, and enable edge caching.',
            expectedImprovement: 'Reduces external requests and improves initial response timing.',
        });
    } else {
        candidates.push({
            impact: 'MEDIUM',
            category: 'Images',
            title: `Audit image sizing and responsive srcset delivery (${toKB(imageBytes)})`,
            description:
                `Measured Facts: ${imageCount} image request(s) transferred ${toKB(imageBytes)} within ${pageWeightMB.toFixed(2)} MB total weight. ` +
                `Engineering Inference: Serving desktop-resolution images to mobile viewports wastes transfer energy. ` +
                `General Suggestion: Add responsive srcset widths, serve WebP/AVIF formats, and specify width/height attributes. ` +
                `Expected Direction of Improvement: Smaller payloads on mobile viewports.`,
            measuredFacts: `${imageCount} image request(s) totaling ${toKB(imageBytes)}.`,
            engineeringInference: 'Oversized dimensions send unneeded pixels over mobile networks.',
            generalSuggestion: 'Configure responsive srcset sizes and modern WebP/AVIF encoding.',
            expectedImprovement: 'Lowers image bytes downloaded per device viewport.',
        });
    }

    if (!isGreenHost) {
        candidates.push({
            impact: 'LOW',
            category: 'Hosting',
            title: 'Migrate or register infrastructure with verified green hosting',
            description:
                `Measured Facts: Host is not currently verified green in the Green Web Foundation directory (calculated using 442 gCO2/kWh factor vs 312 gCO2/kWh green factor). ` +
                `Engineering Inference: Server grid carbon intensity directly scales estimated CO2 per gigabyte transferred. ` +
                `General Suggestion: Evaluate hosting or CDN providers powered by verified renewable energy and register domains with The Green Web Foundation. ` +
                `Expected Direction of Improvement: ~29% lower grid carbon intensity factor in sustainability calculations.`,
            measuredFacts: 'Green hosting check returned unverified (442 gCO2/kWh baseline intensity).',
            engineeringInference: 'Fossil-weighted grid intensity increases calculated CO2 per visit even at identical page weights.',
            generalSuggestion: 'Move origin or CDN delivery to a provider verified in The Green Web Foundation directory.',
            expectedImprovement: 'Lowers per-visit carbon intensity factor from 442 to 312 gCO2/kWh.',
        });
    } else {
        candidates.push({
            impact: 'LOW',
            category: 'Hosting',
            title: 'Enforce automated CI page-weight budgets to maintain Eco-Score',
            description:
                `Measured Facts: Page currently scores ${carbonScore}/100 (${pageWeightMB.toFixed(2)} MB) on verified green hosting. ` +
                `Engineering Inference: Without automated size budgets, new dependencies and unoptimized media steadily erode carbon efficiency. ` +
                `General Suggestion: Add a bundle/weight check in CI to flag asset regressions above your target KB budget before deployment. ` +
                `Expected Direction of Improvement: Sustained low transfer weight and consistent Eco-Score.`,
            measuredFacts: `Eco-Score ${carbonScore}/100 at ${pageWeightMB.toFixed(2)} MB on verified green hosting.`,
            engineeringInference: 'Unchecked feature deployments accumulate JavaScript and media bloat over time.',
            generalSuggestion: 'Add automated bundle-size and page-weight thresholds in CI checks.',
            expectedImprovement: 'Prevents future payload growth and carbon score regression.',
        });
    }

    return candidates.slice(0, 3);
}

async function fetchAiAdvice(metrics) {
    console.log('[AI] fetchAiAdvice() called with metrics:', {
        pageWeightMB: metrics.pageWeightMB,
        carbonScore: metrics.carbonScore,
        totalRequests: metrics.rawScrapedData?.totalRequests,
    });

    const promptText = `
    Analyze these web performance metrics and return exactly 3 code optimization tips to reduce carbon footprint.
    Analyze these scraped parameters and generate a JSON array of optimizations.
    
    Metrics:
    - Page Size: ${metrics.pageWeightMB?.toFixed(2) || '0.00'} MB
    - Sustainability Score: ${metrics.carbonScore || '0'}/100
    - CO2 Emissions: ${metrics.co2EstimateGrams || '0'} grams per visit
    - Total Requests: ${metrics.rawScrapedData?.totalRequests || 0}
    - Images: ${metrics.rawScrapedData?.imageCount || 0} (${((metrics.rawScrapedData?.imageBytes || 0) / (1024 * 1024)).toFixed(2)} MB)
    - JavaScript: ${metrics.rawScrapedData?.scriptCount || 0} (${((metrics.rawScrapedData?.scriptBytes || 0) / (1024 * 1024)).toFixed(2)} MB)
    - Stylesheets: ${metrics.rawScrapedData?.styleCount || 0} (${((metrics.rawScrapedData?.styleBytes || 0) / (1024 * 1024)).toFixed(2)} MB)

    STRICT DATA OUTPUT CONSTRAINTS:
    1. Your response must be a strict JSON array containing EXACTLY 3 objects.
    2. Do not include markdown wraps or backticks like \`\`\`json in your string output.
    3. You must provide exactly ONE card for each impact level: The first must be "HIGH", the second "MEDIUM", the third "LOW".
    4. MANDATORY CATEGORY DIVERSITY: Each object MUST have a unique category. You cannot repeat categories. 
       - Object 1 (HIGH impact) -> Select the worst performing metric category (e.g., if Images or Scripts are huge).
       - Object 2 (MEDIUM impact) -> Pick a completely different category (e.g., Caching strategies or asset minification).
       - Object 3 (LOW impact) -> Pick a third, different category (e.g., Hosting green checks or clean code maintenance).

    JSON Structure Schema:
    [
        {
            "impact": "HIGH",
            "category": "Images" | "Scripts" | "Hosting" | "Caching",
            "title": "...",
            "description": "..."
        },
        {
            "impact": "MEDIUM",
            "category": "Images" | "Scripts" | "Hosting" | "Caching",
            "title": "...",
            "description": "..."
        },
        {
            "impact": "LOW",
            "category": "Images" | "Scripts" | "Hosting" | "Caching",
            "title": "...",
            "description": "..."
        }
    ]
`;

    const modelName = getAiModel();
    const timeoutMs = getAiTimeoutMs();
    const apiStartTime = Date.now();
    console.log('\n' + '─'.repeat(80));
    console.log(`🔄 [AI] Making API call to Gemini with model: ${modelName}`);
    console.log('─'.repeat(80));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const openai = getOpenAiClient();
        if (!openai) {
            throw new Error('AI_API_KEY is not configured.');
        }

        const response = await openai.chat.completions.create(
            {
                model: modelName,
                messages: [
                    {
                        role: 'system',
                        content:
                            'You are a green web engineering specialist. You respond exclusively with raw, valid JSON arrays without markdown blocks.',
                    },
                    { role: 'user', content: promptText },
                ],
                temperature: 0.2,
            },
            { signal: controller.signal, timeout: timeoutMs }
        );

        const apiElapsedTime = Date.now() - apiStartTime;
        console.log('✅ [AI] API Response received successfully in ' + apiElapsedTime + 'ms');

        const rawContent = response?.choices?.[0]?.message?.content;
        const parsed = extractJsonPayload(rawContent);
        const adviceArray = Array.isArray(parsed)
            ? parsed
            : Array.isArray(parsed?.recommendations)
              ? parsed.recommendations
              : Array.isArray(parsed?.suggestions)
                ? parsed.suggestions
                : null;

        if (!adviceArray || adviceArray.length === 0) {
            throw new Error('AI model returned an empty or non-array JSON payload.');
        }

        console.log('📦 [AI] Successfully parsed JSON response with', adviceArray.length, 'recommendations');
        console.log('─'.repeat(80) + '\n');
        return adviceArray;
    } catch (error) {
        const apiElapsedTime = Date.now() - apiStartTime;
        console.error('❌ [AI] ERROR in fetchAiAdvice after ' + apiElapsedTime + 'ms:');
        console.error('   - Status Code:', error.status || error.code || 'N/A');
        console.error('   - Error Message:', error.message);
        console.error('   - Error Type:', error.constructor?.name);
        console.error('─'.repeat(80) + '\n');
        throw error;
    } finally {
        clearTimeout(timer);
    }
}

router.post('/', authenticateToken, async (req, res) => {
    console.log('[ROUTE] POST /recommendations called');

    const { metrics } = req.body || {};
    if (!metrics || typeof metrics !== 'object' || Array.isArray(metrics)) {
        console.warn('[ROUTE] Missing or malformed metrics data');
        return res.status(400).json({ error: 'Missing or invalid website metrics data block.' });
    }

    const numericTopFields = ['pageWeightMB', 'carbonScore', 'co2EstimateGrams'];
    const sanitizedMetrics = { ...metrics };
    for (const key of numericTopFields) {
        if (sanitizedMetrics[key] === undefined || sanitizedMetrics[key] === null) continue;
        const n = Number(sanitizedMetrics[key]);
        if (sanitizedMetrics[key] === '' || !Number.isFinite(n) || n < 0) {
            return res.status(400).json({ error: `Invalid numeric value for metrics.${key}.` });
        }
        sanitizedMetrics[key] = n;
    }

    if (sanitizedMetrics.rawScrapedData !== undefined && sanitizedMetrics.rawScrapedData !== null) {
        if (typeof sanitizedMetrics.rawScrapedData !== 'object' || Array.isArray(sanitizedMetrics.rawScrapedData)) {
            return res.status(400).json({ error: 'metrics.rawScrapedData must be a plain object.' });
        }
        const rawFields = [
            'totalRequests',
            'imageCount',
            'imageBytes',
            'scriptCount',
            'scriptBytes',
            'styleCount',
            'styleBytes',
        ];
        const safeRaw = { ...sanitizedMetrics.rawScrapedData };
        for (const key of rawFields) {
            if (safeRaw[key] === undefined || safeRaw[key] === null) continue;
            const n = Number(safeRaw[key]);
            if (safeRaw[key] === '' || !Number.isFinite(n) || n < 0) {
                return res.status(400).json({ error: `Invalid numeric value for metrics.rawScrapedData.${key}.` });
            }
            safeRaw[key] = n;
        }
        sanitizedMetrics.rawScrapedData = safeRaw;
    }

    try {
        const adviceJson = await fetchAiAdvice(sanitizedMetrics);
        console.log('[ROUTE] Successfully generated Gemini recommendations, sending response');
        return res.json({
            RECOMMENDATION_ENGINE_STATUS: 'OPTIMIZATIONS_GENERATED',
            PROVIDER: 'Google_AI_Studio_Gemini',
            source: 'gemini',
            TIMESTAMP: Date.now(),
            ADVICE_PAYLOAD: adviceJson,
        });
    } catch (error) {
        const timeoutMs = getAiTimeoutMs();
        const reason =
            error?.status === 429
                ? 'Gemini API rate limit (HTTP 429) — using measured telemetry fallback.'
                : error?.name === 'AbortError'
                  ? `Gemini API timeout (${timeoutMs}ms) — using measured telemetry fallback.`
                  : 'Gemini API unavailable or response invalid — using measured telemetry fallback.';

        console.warn('[ROUTE] Returning telemetry fallback recommendations:', {
            status: error.status || error.code || null,
            message: error.message,
            type: error.constructor?.name,
        });

        const fallbackAdvice = buildTelemetryFallbackAdvice(sanitizedMetrics);
        return res.status(200).json({
            RECOMMENDATION_ENGINE_STATUS: 'FALLBACK_OPTIMIZATIONS_GENERATED',
            PROVIDER: 'Telemetry_Fallback_Engine',
            source: 'telemetry_fallback',
            fallbackReason: reason,
            TIMESTAMP: Date.now(),
            ADVICE_PAYLOAD: fallbackAdvice,
        });
    }
});

module.exports = {
    router,
    fetchAiAdvice,
    buildTelemetryFallbackAdvice,
    extractJsonPayload,
};
