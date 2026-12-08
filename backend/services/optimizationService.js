// backend/services/optimizationService.js
// Module 3: Actual Website Optimization Demonstration Engine
// Executes REAL asset transformations on the owned controlled test website:
//   - Images: sharp (resize + compress + convert to WebP + metadata validation)
//   - JavaScript: terser (minification + dead-code elimination + unused script removal + defer)
//   - CSS: clean-css (minification + unused stylesheet removal)
// Strictly preserves research/test-website/original/ untouched.

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const sharp = require('sharp');
const { minify: terserMinify } = require('terser');
const CleanCSS = require('clean-css');
const AdmZip = require('adm-zip');
const { optimize: svgoOptimize } = require('svgo');
const { minify: minifyHtml } = require('html-minifier-terser');
const { generateControlledTestWebsite } = require('../scripts/generateControlledSite');
const { analyzeUrlPerformanceOnly } = require('./analysisService');
const {
    calculateSustainabilityMetrics,
    VERIFIED_GREEN_PROVIDERS,
    GREEN_WEB_DIRECTORY_URL,
} = require('./normalizationService');

// Prevent libvips from holding open file locks on Windows during repeated runs
sharp.cache(false);

const TEST_SITE_ROOT = path.resolve(__dirname, '../../research/test-website');
const ORIGINAL_DIR = path.join(TEST_SITE_ROOT, 'original');
const OPTIMIZED_DIR = path.join(TEST_SITE_ROOT, 'optimized');
const STORAGE_OPTIMIZATIONS_ROOT = path.resolve(__dirname, '../storage/optimizations');

function sanitizeSegment(val, fallback = 'default') {
    const clean = String(val ?? '').replace(/[^a-zA-Z0-9_-]/g, '');
    return clean || fallback;
}

function getIsolatedOptimizedDir(userId, runId) {
    return path.join(
        STORAGE_OPTIMIZATIONS_ROOT,
        sanitizeSegment(userId, 'user'),
        sanitizeSegment(runId, 'run'),
        'optimized'
    );
}

function getIsolatedOriginalDir(userId, runId) {
    return path.join(
        STORAGE_OPTIMIZATIONS_ROOT,
        sanitizeSegment(userId, 'user'),
        sanitizeSegment(runId, 'run'),
        'original'
    );
}

function getIsolatedServePath(userId, runId) {
    return `/controlled-site/runs/${sanitizeSegment(userId, 'user')}/${sanitizeSegment(runId, 'run')}/optimized/`;
}

function getIsolatedOriginalServePath(userId, runId) {
    return `/controlled-site/runs/${sanitizeSegment(userId, 'user')}/${sanitizeSegment(runId, 'run')}/original/`;
}

function pctReduction(origBytes, optBytes) {
    if (origBytes === null || origBytes === undefined || origBytes <= 0) return null;
    if (optBytes === null || optBytes === undefined) return null;
    return Number((((origBytes - optBytes) / origBytes) * 100).toFixed(2));
}

function walkFiles(dir, baseDir = dir) {
    if (!fs.existsSync(dir)) return [];
    const results = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            results.push(...walkFiles(full, baseDir));
        } else {
            const stat = fs.statSync(full);
            const rel = path.relative(baseDir, full).replace(/\\/g, '/');
            const ext = path.extname(entry.name).toLowerCase();
            let category = 'other';
            if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.svg'].includes(ext)) category = 'image';
            else if (['.js', '.mjs'].includes(ext)) category = 'javascript';
            else if (ext === '.css') category = 'css';
            else if (ext === '.html' || ext === '.htm') category = 'html';

            results.push({
                relativePath: rel,
                fullPath: full,
                sizeBytes: stat.size,
                ext,
                category,
            });
        }
    }
    return results.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
}

function summarizeDirectory(dir) {
    const files = walkFiles(dir);
    const totals = {
        totalFiles: files.length,
        totalBytes: 0,
        imageBytes: 0,
        imageCount: 0,
        javascriptBytes: 0,
        javascriptCount: 0,
        cssBytes: 0,
        cssCount: 0,
        htmlBytes: 0,
        htmlCount: 0,
        otherBytes: 0,
        otherCount: 0,
        htmlAndOtherBytes: 0,
        htmlAndOtherCount: 0,
    };

    for (const f of files) {
        totals.totalBytes += f.sizeBytes;
        if (f.category === 'image') {
            totals.imageBytes += f.sizeBytes;
            totals.imageCount += 1;
        } else if (f.category === 'javascript') {
            totals.javascriptBytes += f.sizeBytes;
            totals.javascriptCount += 1;
        } else if (f.category === 'css') {
            totals.cssBytes += f.sizeBytes;
            totals.cssCount += 1;
        } else if (f.category === 'html') {
            totals.htmlBytes += f.sizeBytes;
            totals.htmlCount += 1;
        } else {
            totals.otherBytes += f.sizeBytes;
            totals.otherCount += 1;
        }
    }

    totals.htmlAndOtherBytes = totals.htmlBytes + totals.otherBytes;
    totals.htmlAndOtherCount = totals.htmlCount + totals.otherCount;
    totals.reconciled =
        totals.totalBytes ===
        totals.imageBytes + totals.javascriptBytes + totals.cssBytes + totals.htmlAndOtherBytes;

    return {
        exists: files.length > 0,
        totals,
        files: files.map(({ relativePath, sizeBytes, ext, category }) => ({
            relativePath,
            sizeBytes,
            ext,
            category,
        })),
    };
}

function buildFilesystemComparison(origTotals, optTotals, optExists) {
    if (!optExists) return null;

    const compareCat = (oBytes, nBytes, oCount, nCount) => ({
        originalBytes: oBytes,
        optimizedBytes: nBytes,
        bytesSaved: oBytes - nBytes,
        reductionPct: pctReduction(oBytes, nBytes),
        originalCount: oCount,
        optimizedCount: nCount,
    });

    const images = compareCat(
        origTotals.imageBytes,
        optTotals.imageBytes,
        origTotals.imageCount,
        optTotals.imageCount
    );
    const javascript = compareCat(
        origTotals.javascriptBytes,
        optTotals.javascriptBytes,
        origTotals.javascriptCount,
        optTotals.javascriptCount
    );
    const css = compareCat(
        origTotals.cssBytes,
        optTotals.cssBytes,
        origTotals.cssCount,
        optTotals.cssCount
    );
    const htmlAndOther = compareCat(
        origTotals.htmlAndOtherBytes,
        optTotals.htmlAndOtherBytes,
        origTotals.htmlAndOtherCount,
        optTotals.htmlAndOtherCount
    );

    const sumOrig = images.originalBytes + javascript.originalBytes + css.originalBytes + htmlAndOther.originalBytes;
    const sumOpt = images.optimizedBytes + javascript.optimizedBytes + css.optimizedBytes + htmlAndOther.optimizedBytes;

    return {
        measurementSource: 'filesystem_recursive_scan',
        measurementType: 'MEASURED',
        reconciliationVerified:
            sumOrig === origTotals.totalBytes &&
            sumOpt === optTotals.totalBytes &&
            origTotals.reconciled &&
            optTotals.reconciled,
        total: {
            originalBytes: origTotals.totalBytes,
            optimizedBytes: optTotals.totalBytes,
            bytesSaved: origTotals.totalBytes - optTotals.totalBytes,
            reductionPct: pctReduction(origTotals.totalBytes, optTotals.totalBytes),
            originalFiles: origTotals.totalFiles,
            optimizedFiles: optTotals.totalFiles,
        },
        byCategory: {
            images,
            javascript,
            css,
            htmlAndOther,
        },
    };
}

async function ensureOriginalBaselineExists() {
    if (!fs.existsSync(path.join(ORIGINAL_DIR, 'index.html'))) {
        await generateControlledTestWebsite({ force: false });
    }
}

async function getControlledSiteStatus(options = {}) {
    await ensureOriginalBaselineExists();
    const hasIsolated = options?.userId != null && options?.runId != null;
    const isolatedDir = hasIsolated ? getIsolatedOptimizedDir(options.userId, options.runId) : null;
    const useIsolated = Boolean(isolatedDir && fs.existsSync(path.join(isolatedDir, 'index.html')));
    const targetOptimizedDir = useIsolated ? isolatedDir : OPTIMIZED_DIR;
    const optimizedServePath = useIsolated
        ? getIsolatedServePath(options.userId, options.runId)
        : '/controlled-site/optimized/';

    const original = summarizeDirectory(ORIGINAL_DIR);
    const optimized = summarizeDirectory(targetOptimizedDir);
    const comparison = buildFilesystemComparison(original.totals, optimized.totals, optimized.exists);

    return {
        siteName: 'GreenGrid Sustainability Portal (Controlled Test Website)',
        measurementSource: 'filesystem_recursive_scan',
        measurementType: 'MEASURED',
        measurementTimestamp: new Date().toISOString(),
        originalPath: 'research/test-website/original',
        optimizedPath: useIsolated
            ? `backend/storage/optimizations/${sanitizeSegment(options.userId)}/${sanitizeSegment(options.runId)}/optimized`
            : 'research/test-website/optimized',
        originalServePath: '/controlled-site/original/',
        optimizedServePath,
        isolatedRunId: useIsolated ? Number(options.runId) : null,
        original,
        optimized,
        comparison,
        availableOperations: [
            {
                id: 'images',
                label: 'Real Image Optimization (Resize + Compress + WebP via sharp)',
                description:
                    'Resizes oversized raster images to realistic display dimensions, compresses and converts PNG/JPEG to WebP, verifies image integrity via sharp metadata, and updates HTML image references.',
            },
            {
                id: 'javascript',
                label: 'Real JavaScript Optimization (Minify + Dead-Code + Remove Unused via terser)',
                description:
                    'Minifies active JavaScript bundles with Terser, removes genuinely unused legacy script from the controlled site HTML, and adds defer loading while preserving full interactivity.',
            },
            {
                id: 'css',
                label: 'Real CSS Optimization (Minify + Remove Unused Stylesheet via clean-css)',
                description:
                    'Minifies active CSS stylesheets with clean-css level 2 optimization and removes the unused legacy stylesheet while preserving visual layout.',
            },
        ],
    };
}

async function withWindowsLockRetry(fn, retries = 4, delayMs = 80) {
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            return await fn();
        } catch (err) {
            lastErr = err;
            const retryable = err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES');
            if (!retryable || attempt === retries) {
                throw err;
            }
            await new Promise((r) => setTimeout(r, delayMs * (attempt + 1)));
        }
    }
    throw lastErr;
}

function createStagingDirectory() {
    const stagingDir = path.join(TEST_SITE_ROOT, `.staging-${Date.now()}-${process.pid}`);
    fs.mkdirSync(path.join(stagingDir, 'assets/images'), { recursive: true });
    fs.mkdirSync(path.join(stagingDir, 'assets/js'), { recursive: true });
    fs.mkdirSync(path.join(stagingDir, 'assets/css'), { recursive: true });
    return stagingDir;
}

/**
 * Verifies every generated HTML asset reference, JS syntax, CSS non-emptiness, and image metadata
 * inside the staging directory before publishing to OPTIMIZED_DIR.
 */
async function verifyStagedSite(stagingDir) {
    const verificationErrors = [];
    const indexPath = path.join(stagingDir, 'index.html');
    if (!fs.existsSync(indexPath) || fs.statSync(indexPath).size === 0) {
        verificationErrors.push({ category: 'html', file: 'index.html', message: 'Staged index.html is missing or empty.' });
        return { verified: false, errors: verificationErrors, checkedRefs: 0 };
    }

    const html = fs.readFileSync(indexPath, 'utf8');
    const refs = [];
    const srcMatches = html.matchAll(/<(?:img|script)\b[^>]*?\bsrc=["']([^"']+)["']/gi);
    for (const m of srcMatches) refs.push(m[1]);
    const hrefMatches = html.matchAll(/<link\b[^>]*?\bhref=["']([^"']+)["']/gi);
    for (const m of hrefMatches) refs.push(m[1]);

    for (const rel of refs) {
        if (/^https?:\/\//i.test(rel) || rel.startsWith('#')) continue;
        const abs = path.join(stagingDir, rel);
        if (!fs.existsSync(abs)) {
            verificationErrors.push({ category: 'html-ref', file: rel, message: `Referenced asset missing in staging: ${rel}` });
            continue;
        }
        const sz = fs.statSync(abs).size;
        if (sz <= 0) {
            verificationErrors.push({ category: 'html-ref', file: rel, message: `Referenced asset is 0 bytes: ${rel}` });
            continue;
        }
        if (/\.js$/i.test(rel)) {
            try {
                new vm.Script(fs.readFileSync(abs, 'utf8'));
            } catch (syntaxErr) {
                verificationErrors.push({ category: 'javascript', file: rel, message: `Invalid JS syntax: ${syntaxErr.message}` });
            }
        } else if (/\.(webp|png|jpe?g|gif|avif)$/i.test(rel)) {
            try {
                const meta = await sharp(abs).metadata();
                if (!meta.width || !meta.height) {
                    verificationErrors.push({ category: 'image', file: rel, message: `Invalid image dimensions for ${rel}` });
                }
            } catch (imgErr) {
                verificationErrors.push({ category: 'image', file: rel, message: `Image metadata check failed: ${imgErr.message}` });
            }
        }
    }

    return {
        verified: verificationErrors.length === 0,
        errors: verificationErrors,
        checkedRefs: refs.length,
    };
}

/**
 * Publishes staged files into OPTIMIZED_DIR WITHOUT deleting OPTIMIZED_DIR itself,
 * avoiding Windows EPERM errors when static servers or browsers access the folder.
 */
async function syncStagingToOptimized(stagingDir, optimizedDir) {
    fs.mkdirSync(path.join(optimizedDir, 'assets/images'), { recursive: true });
    fs.mkdirSync(path.join(optimizedDir, 'assets/js'), { recursive: true });
    fs.mkdirSync(path.join(optimizedDir, 'assets/css'), { recursive: true });

    const stagedFiles = walkFiles(stagingDir);
    const stagedRelSet = new Set(stagedFiles.map((f) => f.relativePath));

    for (const file of stagedFiles) {
        const destAbs = path.join(optimizedDir, file.relativePath);
        fs.mkdirSync(path.dirname(destAbs), { recursive: true });
        const buf = fs.readFileSync(file.fullPath);
        await withWindowsLockRetry(() => fs.writeFileSync(destAbs, buf));
    }

    // Remove obsolete files from previous builds (e.g. old .png/.jpg or removed legacy assets)
    const existingFiles = walkFiles(optimizedDir);
    for (const oldFile of existingFiles) {
        if (!stagedRelSet.has(oldFile.relativePath)) {
            await withWindowsLockRetry(() => fs.unlinkSync(oldFile.fullPath));
        }
    }
}

function copyFileSafe(src, dest) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
}

/**
 * Determines sensible display max width per controlled-site image asset.
 */
function targetMaxWidthForImage(filename, globalMaxWidth) {
    if (filename.includes('badge')) return 96;
    if (filename.includes('hero')) return Math.min(globalMaxWidth, 1200);
    return Math.min(globalMaxWidth, 800);
}

/**
 * Executes actual file-level optimization pipeline on the controlled test website.
 * Generates & validates assets in an isolated staging folder, then syncs safely to OPTIMIZED_DIR
 * without deleting OPTIMIZED_DIR itself. Never mutates research/test-website/original/.
 */
async function runControlledOptimization(options = {}) {
    await ensureOriginalBaselineExists();

    const selectedOperations = {
        images: options.images !== false,
        javascript: options.javascript !== false,
        css: options.css !== false,
        imageQuality: Math.min(95, Math.max(40, Number(options.imageQuality) || 75)),
        maxImageWidth: Math.min(2000, Math.max(400, Number(options.maxImageWidth) || 1200)),
        removeUnusedAssets: options.removeUnusedAssets !== false,
    };

    if (!selectedOperations.images && !selectedOperations.javascript && !selectedOperations.css) {
        throw new Error('Select at least one optimization category (images, javascript, or css).');
    }

    const startedAt = new Date().toISOString();
    const originalBefore = summarizeDirectory(ORIGINAL_DIR);
    const originalFiles = walkFiles(ORIGINAL_DIR);
    const stagingDir = createStagingDirectory();

    const operations = [];
    const errors = [];
    const imageReplacements = new Map();
    const jsReplacements = new Map();
    const cssReplacements = new Map();
    const removedAssets = new Set();

    try {
        // 1. IMAGE OPTIMIZATION (sharp -> stagingDir)
        for (const file of originalFiles.filter((f) => f.category === 'image')) {
            const destOriginalName = path.join(stagingDir, file.relativePath);
            if (!selectedOperations.images) {
                copyFileSafe(file.fullPath, destOriginalName);
                continue;
            }

            const parsed = path.parse(file.relativePath);
            const targetRel = `${parsed.dir}/${parsed.name}.webp`;
            const targetAbs = path.join(stagingDir, targetRel);
            const maxWidth = targetMaxWidthForImage(parsed.base, selectedOperations.maxImageWidth);

            try {
                const origMeta = await sharp(file.fullPath).metadata();
                const resizeWidth = origMeta.width && origMeta.width > maxWidth ? maxWidth : origMeta.width;

                await sharp(file.fullPath)
                    .resize({ width: resizeWidth, withoutEnlargement: true })
                    .webp({ quality: selectedOperations.imageQuality, effort: 5 })
                    .toFile(targetAbs);

                const optMeta = await sharp(targetAbs).metadata();
                if (!optMeta || !optMeta.width || !optMeta.height || optMeta.format !== 'webp') {
                    throw new Error('Optimized WebP metadata verification failed.');
                }

                const optSize = fs.statSync(targetAbs).size;
                if (optSize <= 0) {
                    throw new Error('Optimized WebP file is 0 bytes.');
                }

                imageReplacements.set(file.relativePath, {
                    newPath: targetRel,
                    width: optMeta.width,
                    height: optMeta.height,
                });

                operations.push({
                    category: 'image',
                    status: 'SUCCESS',
                    operation: `Resize (${origMeta.width}x${origMeta.height} -> ${optMeta.width}x${optMeta.height}) + Convert ${origMeta.format?.toUpperCase()} to WebP (q=${selectedOperations.imageQuality})`,
                    originalFile: file.relativePath,
                    optimizedFile: targetRel,
                    originalFormat: origMeta.format || file.ext.replace('.', ''),
                    optimizedFormat: optMeta.format,
                    originalDimensions: `${origMeta.width}x${origMeta.height}`,
                    optimizedDimensions: `${optMeta.width}x${optMeta.height}`,
                    originalBytes: file.sizeBytes,
                    optimizedBytes: optSize,
                    bytesSaved: file.sizeBytes - optSize,
                    reductionPct: pctReduction(file.sizeBytes, optSize),
                    verifiedValid: true,
                });
            } catch (err) {
                errors.push({ category: 'image', file: file.relativePath, message: err.message });
                operations.push({
                    category: 'image',
                    status: 'FAILED',
                    operation: 'Image optimization failed',
                    originalFile: file.relativePath,
                    optimizedFile: null,
                    originalBytes: file.sizeBytes,
                    optimizedBytes: file.sizeBytes,
                    bytesSaved: 0,
                    reductionPct: 0,
                    verifiedValid: false,
                    error: err.message,
                });
                copyFileSafe(file.fullPath, destOriginalName);
            }
        }

        // 2. JAVASCRIPT OPTIMIZATION (terser -> stagingDir)
        for (const file of originalFiles.filter((f) => f.category === 'javascript')) {
            const destCopy = path.join(stagingDir, file.relativePath);
            if (!selectedOperations.javascript) {
                copyFileSafe(file.fullPath, destCopy);
                continue;
            }

            const isUnusedLegacy = path.basename(file.relativePath) === 'legacy-unused-widget.js';
            if (isUnusedLegacy && selectedOperations.removeUnusedAssets) {
                removedAssets.add(file.relativePath);
                operations.push({
                    category: 'javascript',
                    status: 'SUCCESS',
                    operation: 'Removed genuinely unused legacy script from controlled website',
                    originalFile: file.relativePath,
                    optimizedFile: '(removed)',
                    originalFormat: 'js',
                    optimizedFormat: 'removed',
                    originalBytes: file.sizeBytes,
                    optimizedBytes: 0,
                    bytesSaved: file.sizeBytes,
                    reductionPct: 100,
                    verifiedValid: true,
                });
                continue;
            }

            const parsed = path.parse(file.relativePath);
            const targetRel = `${parsed.dir}/${parsed.name}.min.js`;
            const targetAbs = path.join(stagingDir, targetRel);

            try {
                const sourceCode = fs.readFileSync(file.fullPath, 'utf8');
                const minified = await terserMinify(sourceCode, {
                    compress: { dead_code: true, drop_console: false, unused: true, passes: 2 },
                    mangle: true,
                    format: { comments: false },
                });

                if (!minified || typeof minified.code !== 'string' || minified.code.length === 0) {
                    throw new Error('Terser returned empty output.');
                }

                // Verify JS syntax validity before accepting
                new vm.Script(minified.code);

                fs.writeFileSync(targetAbs, minified.code, 'utf8');
                const optSize = fs.statSync(targetAbs).size;
                jsReplacements.set(file.relativePath, targetRel);

                operations.push({
                    category: 'javascript',
                    status: 'SUCCESS',
                    operation: 'Terser JS minification, dead-code elimination & defer loading',
                    originalFile: file.relativePath,
                    optimizedFile: targetRel,
                    originalFormat: 'js',
                    optimizedFormat: 'min.js',
                    originalBytes: file.sizeBytes,
                    optimizedBytes: optSize,
                    bytesSaved: file.sizeBytes - optSize,
                    reductionPct: pctReduction(file.sizeBytes, optSize),
                    verifiedValid: true,
                });
            } catch (err) {
                errors.push({ category: 'javascript', file: file.relativePath, message: err.message });
                operations.push({
                    category: 'javascript',
                    status: 'FAILED',
                    operation: 'JavaScript minification failed',
                    originalFile: file.relativePath,
                    optimizedFile: null,
                    originalBytes: file.sizeBytes,
                    optimizedBytes: file.sizeBytes,
                    bytesSaved: 0,
                    reductionPct: 0,
                    verifiedValid: false,
                    error: err.message,
                });
                copyFileSafe(file.fullPath, destCopy);
            }
        }

        // 3. CSS OPTIMIZATION (clean-css -> stagingDir)
        for (const file of originalFiles.filter((f) => f.category === 'css')) {
            const destCopy = path.join(stagingDir, file.relativePath);
            if (!selectedOperations.css) {
                copyFileSafe(file.fullPath, destCopy);
                continue;
            }

            const isUnusedLegacy = path.basename(file.relativePath) === 'legacy-print-unused.css';
            if (isUnusedLegacy && selectedOperations.removeUnusedAssets) {
                removedAssets.add(file.relativePath);
                operations.push({
                    category: 'css',
                    status: 'SUCCESS',
                    operation: 'Removed genuinely unused legacy stylesheet from controlled website',
                    originalFile: file.relativePath,
                    optimizedFile: '(removed)',
                    originalFormat: 'css',
                    optimizedFormat: 'removed',
                    originalBytes: file.sizeBytes,
                    optimizedBytes: 0,
                    bytesSaved: file.sizeBytes,
                    reductionPct: 100,
                    verifiedValid: true,
                });
                continue;
            }

            const parsed = path.parse(file.relativePath);
            const targetRel = `${parsed.dir}/${parsed.name}.min.css`;
            const targetAbs = path.join(stagingDir, targetRel);

            try {
                let sourceCss = fs.readFileSync(file.fullPath, 'utf8');
                if (selectedOperations.removeUnusedAssets) {
                    sourceCss = sourceCss.replace(/\.gg-(?:legacy-helper-block|unused-component-variant)-\d+\s*\{[^}]*\}/g, '');
                }

                const output = new CleanCSS({ level: 2 }).minify(sourceCss);
                if (output.errors && output.errors.length > 0) {
                    throw new Error(output.errors.join('; '));
                }
                if (!output.styles || output.styles.length === 0) {
                    throw new Error('CleanCSS returned empty CSS.');
                }

                fs.writeFileSync(targetAbs, output.styles, 'utf8');
                const optSize = fs.statSync(targetAbs).size;
                cssReplacements.set(file.relativePath, targetRel);

                operations.push({
                    category: 'css',
                    status: 'SUCCESS',
                    operation: selectedOperations.removeUnusedAssets
                        ? 'Purged unused CSS utility rules + CleanCSS level-2 minification'
                        : 'CleanCSS level-2 CSS minification',
                    originalFile: file.relativePath,
                    optimizedFile: targetRel,
                    originalFormat: 'css',
                    optimizedFormat: 'min.css',
                    originalBytes: file.sizeBytes,
                    optimizedBytes: optSize,
                    bytesSaved: file.sizeBytes - optSize,
                    reductionPct: pctReduction(file.sizeBytes, optSize),
                    verifiedValid: true,
                });
            } catch (err) {
                errors.push({ category: 'css', file: file.relativePath, message: err.message });
                operations.push({
                    category: 'css',
                    status: 'FAILED',
                    operation: 'CSS optimization failed',
                    originalFile: file.relativePath,
                    optimizedFile: null,
                    originalBytes: file.sizeBytes,
                    optimizedBytes: file.sizeBytes,
                    bytesSaved: 0,
                    reductionPct: 0,
                    verifiedValid: false,
                    error: err.message,
                });
                copyFileSafe(file.fullPath, destCopy);
            }
        }

        // 4. REWRITE OPTIMIZED HTML IN STAGING
        let html = fs.readFileSync(path.join(ORIGINAL_DIR, 'index.html'), 'utf8');
        html = html.replace(
            'CarbonLens Controlled Test Website (Original)',
            'CarbonLens Controlled Test Website (Optimized)'
        );
        html = html.replace(
            'Controlled Research Baseline Website',
            'Optimized Website Version (Actual Asset Optimization)'
        );
        html = html.replace(
            'Original Unoptimized Baseline (Immutable)',
            'Optimized Output Version — Generated by CarbonLens 2.0'
        );

        for (const removedRel of removedAssets) {
            const escaped = removedRel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            html = html.replace(new RegExp(`\\s*<link[^>]+href="${escaped}"[^>]*>\\s*`, 'gi'), '\n');
            html = html.replace(new RegExp(`\\s*<script[^>]+src="${escaped}"[^>]*>\\s*</script>\\s*`, 'gi'), '\n');
        }

        for (const [origRel, info] of imageReplacements.entries()) {
            const escaped = origRel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            html = html.replace(new RegExp(`src="${escaped}"`, 'g'), `src="${info.newPath}"`);
        }
        html = html.replace(
            /(<img\b(?![^>]*loading=)(?![^>]*hero-image)(?![^>]*badge-partner)[^>]*?)(\/?>)/gi,
            '$1 loading="lazy" decoding="async" $2'
        );

        for (const [origRel, newRel] of jsReplacements.entries()) {
            const escaped = origRel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            html = html.replace(
                new RegExp(`<script\\s+src="${escaped}"><\\/script>`, 'g'),
                `<script src="${newRel}" defer></script>`
            );
        }

        for (const [origRel, newRel] of cssReplacements.entries()) {
            const escaped = origRel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            html = html.replace(new RegExp(`href="${escaped}"`, 'g'), `href="${newRel}"`);
        }

        fs.writeFileSync(path.join(stagingDir, 'index.html'), html, 'utf8');

        // 5. VERIFY STAGED ASSETS BEFORE PUBLISHING TO OPTIMIZED_DIR
        const stagingCheck = await verifyStagedSite(stagingDir);
        if (!stagingCheck.verified) {
            errors.push(...stagingCheck.errors);
        }

        // 6. SAFE PUBLISH TO TARGET OPTIMIZED DIR (isolated per user/run when userId & runId are provided)
        const hasIsolatedTarget = options?.userId != null && options?.runId != null;
        const targetOptimizedDir = hasIsolatedTarget
            ? getIsolatedOptimizedDir(options.userId, options.runId)
            : OPTIMIZED_DIR;
        const optimizedServePath = hasIsolatedTarget
            ? getIsolatedServePath(options.userId, options.runId)
            : '/controlled-site/optimized/';

        if (stagingCheck.verified) {
            try {
                await syncStagingToOptimized(stagingDir, targetOptimizedDir);
            } catch (syncErr) {
                errors.push({
                    category: 'publish',
                    file: targetOptimizedDir,
                    message: `Publish error: ${syncErr.message}`,
                });
            }
        }

        // 7. RECALCULATE FROM LIVE FILESYSTEM (never from stored historical runs)
        const optimizedAfter = summarizeDirectory(targetOptimizedDir);
        const originalAfterCheck = summarizeDirectory(ORIGINAL_DIR);

        const originalPreserved =
            originalBefore.totals.totalBytes === originalAfterCheck.totals.totalBytes &&
            originalBefore.totals.totalFiles === originalAfterCheck.totals.totalFiles;

        const hasFailures = errors.length > 0 || !originalPreserved;
        const status = !hasFailures
            ? 'COMPLETED'
            : operations.some((o) => o.status === 'SUCCESS') && stagingCheck.verified
                ? 'PARTIAL_SUCCESS'
                : 'FAILED';

        const summary = {
            resultType: 'ACTUAL_OPTIMIZATION_RESULT',
            originalPreserved,
            stagingVerified: stagingCheck.verified,
            stagingCheckedRefs: stagingCheck.checkedRefs,
            originalTotalBytes: originalBefore.totals.totalBytes,
            optimizedTotalBytes: optimizedAfter.totals.totalBytes,
            totalBytesSaved: originalBefore.totals.totalBytes - optimizedAfter.totals.totalBytes,
            totalReductionPct: pctReduction(originalBefore.totals.totalBytes, optimizedAfter.totals.totalBytes),
            byCategory: {
                images: {
                    originalBytes: originalBefore.totals.imageBytes,
                    optimizedBytes: optimizedAfter.totals.imageBytes,
                    bytesSaved: originalBefore.totals.imageBytes - optimizedAfter.totals.imageBytes,
                    reductionPct: pctReduction(originalBefore.totals.imageBytes, optimizedAfter.totals.imageBytes),
                    originalCount: originalBefore.totals.imageCount,
                    optimizedCount: optimizedAfter.totals.imageCount,
                },
                javascript: {
                    originalBytes: originalBefore.totals.javascriptBytes,
                    optimizedBytes: optimizedAfter.totals.javascriptBytes,
                    bytesSaved: originalBefore.totals.javascriptBytes - optimizedAfter.totals.javascriptBytes,
                    reductionPct: pctReduction(originalBefore.totals.javascriptBytes, optimizedAfter.totals.javascriptBytes),
                    originalCount: originalBefore.totals.javascriptCount,
                    optimizedCount: optimizedAfter.totals.javascriptCount,
                },
                css: {
                    originalBytes: originalBefore.totals.cssBytes,
                    optimizedBytes: optimizedAfter.totals.cssBytes,
                    bytesSaved: originalBefore.totals.cssBytes - optimizedAfter.totals.cssBytes,
                    reductionPct: pctReduction(originalBefore.totals.cssBytes, optimizedAfter.totals.cssBytes),
                    originalCount: originalBefore.totals.cssCount,
                    optimizedCount: optimizedAfter.totals.cssCount,
                },
                htmlAndOther: {
                    originalBytes: originalBefore.totals.htmlAndOtherBytes,
                    optimizedBytes: optimizedAfter.totals.htmlAndOtherBytes,
                    bytesSaved: originalBefore.totals.htmlAndOtherBytes - optimizedAfter.totals.htmlAndOtherBytes,
                    reductionPct: pctReduction(
                        originalBefore.totals.htmlAndOtherBytes,
                        optimizedAfter.totals.htmlAndOtherBytes
                    ),
                    originalCount: originalBefore.totals.htmlAndOtherCount,
                    optimizedCount: optimizedAfter.totals.htmlAndOtherCount,
                },
            },
            reconciliationVerified:
                originalBefore.totals.reconciled && optimizedAfter.totals.reconciled,
            operationsCount: operations.length,
            succeededCount: operations.filter((o) => o.status === 'SUCCESS').length,
            failedCount: errors.length,
        };

        return {
            siteName: 'controlled-test-website',
            status,
            startedAt,
            completedAt: new Date().toISOString(),
            selectedOperations,
            summary,
            operations,
            errors,
            originalServePath: '/controlled-site/original/',
            optimizedServePath,
            isolatedOutputDir: hasIsolatedTarget ? targetOptimizedDir : null,
        };
    } finally {
        try {
            if (fs.existsSync(stagingDir)) {
                fs.rmSync(stagingDir, { recursive: true, force: true });
            }
        } catch (cleanupErr) {
            console.warn('[optimizationService] Staging cleanup warning:', cleanupErr.message);
        }
    }
}

/**
 * Measures real browser transfer & timing via Playwright on both controlled website versions
 * and separates MEASURED browser telemetry from CALCULATED energy/CO2 estimates.
 */
async function measureControlledSitesInBrowser({
    originalUrl,
    optimizedUrl,
    originalDir = null,
    optimizedDir = null,
    controlledAuthToken = null,
}) {
    await ensureOriginalBaselineExists();
    const scanOpts = {
        viewport: { width: 1280, height: 720 },
        waitUntil: 'load',
        settleMs: 600,
        disableCache: true,
        captureAssetDetails: true,
        allowControlledLocal: true,
        controlledAuthToken,
    };

    async function measureSingle(url) {
        const res = await analyzeUrlPerformanceOnly(url, scanOpts);
        const net = res.networkMetrics;
        const speed = res.speedMetrics;
        const calc = calculateSustainabilityMetrics({ totalBytes: net.totalBytes, isGreenHost: false });
        const failedRequests = (res.assetDetails || []).filter((a) => a.status >= 400).length;

        return {
            url,
            measuredBrowser: {
                provenance: 'MEASURED',
                totalBytes: net.totalBytes,
                pageWeightMB: Number(calc.pageWeightMB.toFixed(4)),
                totalRequests: net.totalRequests,
                thirdPartyRequests: net.thirdPartyRequests,
                imageBytes: net.imageBytes,
                imageCount: net.imageCount,
                scriptBytes: net.scriptBytes,
                scriptCount: net.scriptCount,
                styleBytes: net.styleBytes,
                styleCount: net.styleCount,
                fontBytes: net.fontBytes,
                fontCount: net.fontCount,
                otherBytes: net.otherBytes,
                otherCount: net.otherCount,
                timeToFirstByteMs: speed.timeToFirstByteMs,
                domContentLoadedMs: speed.domContentLoadedMs,
                pageLoadTimeMs: speed.pageLoadTimeMs,
                failedRequests,
            },
            calculatedEstimates: {
                provenance: 'CALCULATED',
                energyUsedKWh: calc.energyUsedKWh,
                co2EstimateGrams: calc.co2EstimateGrams,
                co2EstimateGramsPrecise: calc.co2EstimateGramsPrecise,
                carbonScore: calc.carbonScore,
                grade: calc.grade,
                carbonIntensity: calc.carbonIntensity,
            },
            browserConfig: res.browserConfig,
        };
    }

    const targetOrigDir = originalDir || ORIGINAL_DIR;
    const hasOriginal = fs.existsSync(path.join(targetOrigDir, 'index.html'));
    const original = hasOriginal ? await measureSingle(originalUrl) : null;
    const targetDir = optimizedDir || OPTIMIZED_DIR;
    const hasOptimized = fs.existsSync(path.join(targetDir, 'index.html'));
    const optimized = hasOptimized ? await measureSingle(optimizedUrl) : null;

    const comparison = original && optimized
        ? {
            transferredBytesSaved: original.measuredBrowser.totalBytes - optimized.measuredBrowser.totalBytes,
            transferredReductionPct: pctReduction(
                original.measuredBrowser.totalBytes,
                optimized.measuredBrowser.totalBytes
            ),
            requestsSaved: original.measuredBrowser.totalRequests - optimized.measuredBrowser.totalRequests,
            energySavedKWh: Number(
                (original.calculatedEstimates.energyUsedKWh - optimized.calculatedEstimates.energyUsedKWh).toFixed(8)
            ),
            co2SavedGrams: Number(
                (
                    original.calculatedEstimates.co2EstimateGramsPrecise -
                    optimized.calculatedEstimates.co2EstimateGramsPrecise
                ).toFixed(6)
            ),
            scoreDelta: optimized.calculatedEstimates.carbonScore - original.calculatedEstimates.carbonScore,
        }
        : null;

    return {
        measurementTimestamp: new Date().toISOString(),
        measurementSource: 'playwright_chromium_network_and_timing',
        original,
        optimized,
        comparison,
    };
}

const BLOCKED_EXECUTABLE_EXTS = new Set([
    '.exe', '.bat', '.cmd', '.sh', '.ps1', '.dll', '.msi', '.vbs', '.scr', '.com', '.jar',
]);

function createBadRequestError(message) {
    const err = new Error(message);
    err.statusCode = 400;
    return err;
}

function moveDirectoryContentsUp(srcDir, destDir) {
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
        const srcPath = path.join(srcDir, entry.name);
        const destPath = path.join(destDir, entry.name);
        if (entry.isDirectory()) {
            fs.mkdirSync(destPath, { recursive: true });
            moveDirectoryContentsUp(srcPath, destPath);
        } else {
            fs.mkdirSync(path.dirname(destPath), { recursive: true });
            fs.renameSync(srcPath, destPath);
        }
    }
}

function stripHtmlTags(str) {
    return String(str || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function inspectHtmlSeoSnapshot(htmlString) {
    const html = String(htmlString || '');
    const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? stripHtmlTags(titleMatch[1]) : '';

    const metaDescMatch =
        html.match(/<meta\b[^>]*name\s*=\s*["']description["'][^>]*content\s*=\s*["']([\s\S]*?)["'][^>]*>/i) ||
        html.match(/<meta\b[^>]*content\s*=\s*["']([\s\S]*?)["'][^>]*name\s*=\s*["']description["'][^>]*>/i);
    const metaDescription = metaDescMatch ? stripHtmlTags(metaDescMatch[1]) : '';

    const h1Count = (html.match(/<h1\b/gi) || []).length;
    const h2Count = (html.match(/<h2\b/gi) || []).length;
    const h3Count = (html.match(/<h3\b/gi) || []).length;

    const imgTags = html.match(/<img\b[^>]*>/gi) || [];
    const totalImages = imgTags.length;
    let missingAltCount = 0;
    let lazyLoadedImages = 0;
    for (const tag of imgTags) {
        if (!/\balt\s*=\s*(?:"[^"]+"|'[^']+'|[^\s>]+)/i.test(tag)) {
            missingAltCount += 1;
        }
        if (/\bloading\s*=\s*["']?lazy["']?/i.test(tag)) {
            lazyLoadedImages += 1;
        }
    }

    const hasViewportMeta = /<meta\b[^>]*name\s*=\s*["']viewport["'][^>]*>/i.test(html);
    const accessibilityScorePercentage =
        totalImages > 0
            ? Math.round(((totalImages - missingAltCount) / totalImages) * 100)
            : 100;

    return {
        title,
        titleLength: title.length,
        metaDescription,
        metaDescriptionLength: metaDescription.length,
        h1Count,
        h2Count,
        h3Count,
        headingStatus: h1Count === 1 ? 'Healthy (Single H1)' : h1Count === 0 ? 'Missing H1' : 'Multiple H1 tags',
        totalImages,
        missingAltCount,
        lazyLoadedImages,
        accessibilityScorePercentage,
        hasViewportMeta,
    };
}

function buildZipDashboardAudit({
    runId,
    originalFilename,
    origSummary,
    optSummary,
    beforeSwd,
    afterSwd,
    beforeSeo,
    afterSeo,
    hasRobotsTxt,
    hasSitemapXml,
    fileBreakdown,
    browserTelemetry,
    originalServePath,
    optimizedServePath,
    totalReductionPct,
}) {
    const origT = origSummary.totals;
    const optT = optSummary.totals;
    const bytesToMbStr = (b) => (Number(b || 0) / (1024 * 1024)).toFixed(2);
    const origBrowser = browserTelemetry?.original?.measuredBrowser || null;

    const recommendations = [];
    if (origT.imageBytes > optT.imageBytes) {
        recommendations.push({
            impact: 'HIGH',
            category: 'image',
            title: 'Serve Compressed WebP / Optimized Images',
            description: `Archive image assets were reduced from ${(origT.imageBytes / 1024).toFixed(1)} KB to ${(optT.imageBytes / 1024).toFixed(1)} KB. Deploy the optimized images from the downloadable bundle.`,
        });
    }
    if (origT.javascriptBytes > optT.javascriptBytes) {
        recommendations.push({
            impact: 'HIGH',
            category: 'script',
            title: 'Minify Production JavaScript Bundles',
            description: `Terser minification trimmed JavaScript payload from ${(origT.javascriptBytes / 1024).toFixed(1)} KB to ${(optT.javascriptBytes / 1024).toFixed(1)} KB across ${origT.javascriptCount} script file(s).`,
        });
    }
    if (origT.cssBytes > optT.cssBytes) {
        recommendations.push({
            impact: 'MEDIUM',
            category: 'stylesheet',
            title: 'Minify Stylesheets',
            description: `CleanCSS reduced CSS weight from ${(origT.cssBytes / 1024).toFixed(1)} KB to ${(optT.cssBytes / 1024).toFixed(1)} KB.`,
        });
    }
    if (afterSeo.lazyLoadedImages > beforeSeo.lazyLoadedImages) {
        recommendations.push({
            impact: 'MEDIUM',
            category: 'image',
            title: 'Lazy-Load Below-the-Fold Images',
            description: `Added loading="lazy" to ${afterSeo.lazyLoadedImages - beforeSeo.lazyLoadedImages} image tag(s) in index.html to defer off-screen downloads.`,
        });
    }
    recommendations.push({
        impact: 'MEDIUM',
        category: 'Hosting',
        title: 'Deploy on Verified Green Web Hosting',
        description: `Standard Grid intensity (442 gCO2/kWh) was used for baseline scoring. Deploying the optimized archive on a verified green host (312 gCO2/kWh) cuts grid carbon intensity by ~29%.`,
    });

    const seoRecommendations = [];
    if (!beforeSeo.title) {
        seoRecommendations.push({
            impact: 'HIGH',
            category: 'Meta & Head',
            title: 'Add a Descriptive <title> Tag in index.html',
            description: 'No <title> element was detected inside index.html. Search engines and social previews require a concise, unique title.',
        });
    }
    if (!beforeSeo.metaDescription) {
        seoRecommendations.push({
            impact: 'MEDIUM',
            category: 'Meta & Head',
            title: 'Add a Meta Description Tag',
            description: 'Include <meta name="description" content="..."> in <head> to improve search snippet click-through rates.',
        });
    }
    if (beforeSeo.missingAltCount > 0) {
        seoRecommendations.push({
            impact: 'HIGH',
            category: 'Accessibility & SEO',
            title: 'Add Missing Image Alt Attributes',
            description: `${beforeSeo.missingAltCount} of ${beforeSeo.totalImages} <img> tag(s) in index.html are missing non-empty alt descriptions.`,
        });
    }

    const analysis = {
        SESSION_STATUS: 'PERFORMANCE_ANALYSIS_COMPLETED',
        TARGET_HOST: originalFilename,
        TIMESTAMP_EPOCH: Date.now(),
        DATABASE_RECORD_ID: `ZIP-${runId}`,
        IS_ZIP_AUDIT: true,
        AI_METRICS_INPUT: {
            rawScrapedData: {
                totalBytes: origT.totalBytes,
                imageBytes: origT.imageBytes,
                scriptBytes: origT.javascriptBytes,
                styleBytes: origT.cssBytes,
                fontBytes: 0,
                otherBytes: origT.htmlAndOtherBytes,
                totalRequests: origT.totalFiles,
                thirdPartyRequests: 0,
                imageCount: origT.imageCount,
                scriptCount: origT.javascriptCount,
                styleCount: origT.cssCount,
                fontCount: 0,
            },
            display: {
                imagesMB: bytesToMbStr(origT.imageBytes),
                scriptsMB: bytesToMbStr(origT.javascriptBytes),
                stylesMB: bytesToMbStr(origT.cssBytes),
                fontsMB: '0.00',
                imageCount: origT.imageCount,
                scriptCount: origT.javascriptCount,
                styleCount: origT.cssCount,
                fontCount: 0,
                totalRequests: origT.totalFiles,
                thirdPartyRequests: 0,
            },
            carbonScore: beforeSwd.carbonScore,
            pageWeightMB: beforeSwd.pageWeightMB,
            co2EstimateGrams: beforeSwd.co2EstimateGrams,
        },
        PHASE_1_RAW_SOCKET_INTERCEPTION: {
            STATUS: 'ZIP_ARCHIVE_AUDITED',
            INTERCEPTED_TRAFFIC: {
                TOTAL_NETWORK_REQUESTS_LOGGED: origT.totalFiles,
                FOREIGN_THIRD_PARTY_INJECTIONS: 0,
            },
            EXTRACTED_PAYLOAD_SIGNATURES: [
                { CLASSIFICATION: 'BINARY_IMAGES', COUNT: origT.imageCount, RAW_WEIGHT: `${bytesToMbStr(origT.imageBytes)} MB` },
                { CLASSIFICATION: 'CLIENT_JS_SCRIPTS', COUNT: origT.javascriptCount, RAW_WEIGHT: `${bytesToMbStr(origT.javascriptBytes)} MB` },
                { CLASSIFICATION: 'COMPRESSED_STYLES', COUNT: origT.cssCount, RAW_WEIGHT: `${bytesToMbStr(origT.cssBytes)} MB` },
                { CLASSIFICATION: 'EMBEDDED_FONTS', COUNT: 0, RAW_WEIGHT: '0.00 MB' },
            ],
            TOP_HEAVY_ASSETS: fileBreakdown.slice(0, 3).map((item) => ({
                url: item.path,
                filename: item.path,
                resourceType: item.category,
                bytes: item.originalBytes,
            })),
        },
        PHASE_2_ENVIRONMENTAL_RECONSTRUCTION: {
            STATUS: 'CALCULATION_MATRIX_ENGAGED',
            TOTAL_TRANSMITTED_WEIGHT: `${beforeSwd.pageWeightMB.toFixed(2)} MB`,
            HOSTING_INFRASTRUCTURE: {
                IS_GREEN_PROVIDER: false,
                PROVIDER_SOURCE_CREDIT: 'Local ZIP Archive Baseline (Standard Grid 442 gCO2/kWh)',
                RECOMMENDED_GREEN_PROVIDERS: VERIFIED_GREEN_PROVIDERS,
                GREEN_DIRECTORY_URL: GREEN_WEB_DIRECTORY_URL,
            },
            RECONSTRUCTED_METRICS: {
                CARBON_EFFICIENCY_SCORE: `${beforeSwd.carbonScore}/100`,
                SUSTAINABILITY_GRADE: beforeSwd.grade,
                ESTIMATED_ENERGY_KWH: beforeSwd.energyUsedKWh,
                CO2_ESTIMATE_GRAMS: beforeSwd.co2EstimateGrams,
            },
        },
        PHASE_3_SPEED_METRICS_TRANSCRIPT: {
            STATUS: origBrowser ? 'TIMING_API_EXTRACTED' : 'LOCAL_ZIP_ARCHIVE',
            METRICS: origBrowser
                ? {
                    SERVER_RESPONSE_LAG_TTFB: `${origBrowser.timeToFirstByteMs} ms`,
                    DOM_STRUCTURAL_READINESS: `${origBrowser.domContentLoadedMs} ms`,
                    TOTAL_VISUAL_RENDER_TIME: `${origBrowser.pageLoadTimeMs} ms`,
                    ESTIMATED_4G_DOWNLOAD_DELAY: `${Math.round(((origT.totalBytes / 3276800) * 1000) + 40)} ms`,
                }
                : {
                    SERVER_RESPONSE_LAG_TTFB: 'Local archive',
                    DOM_STRUCTURAL_READINESS: 'Local archive',
                    TOTAL_VISUAL_RENDER_TIME: 'Local archive',
                    ESTIMATED_4G_DOWNLOAD_DELAY: `${Math.round(((origT.totalBytes / 3276800) * 1000) + 40)} ms`,
                },
        },
        AI_SUSTAINABILITY_OPTIMIZATIONS: recommendations,
        ZIP_OPTIMIZATION_COMPARISON: {
            runId,
            totalReductionPct,
            originalServePath,
            optimizedServePath,
            before: beforeSwd,
            after: afterSwd,
        },
        SYSTEM_INTEGRITY_NOTICE: `Audited and compressed local .zip bundle (${originalFilename}). Original archive achieved ${beforeSwd.carbonScore}/100 (Grade ${beforeSwd.grade}); optimized build improved to ${afterSwd.carbonScore}/100 (Grade ${afterSwd.grade}) with ${totalReductionPct}% size reduction.`,
    };

    const seo = {
        SESSION_STATUS: 'SEO_AUDIT_COMPLETED',
        DATABASE_RECORD_ID: `ZIP-${runId}`,
        SEO_METRICS_REPORT: {
            title: beforeSeo.title,
            titleLength: beforeSeo.titleLength,
            metaDescription: beforeSeo.metaDescription,
            metaDescriptionLength: beforeSeo.metaDescriptionLength,
            canonicalUrl: null,
            isMobileOptimized: beforeSeo.hasViewportMeta,
            semantics: {
                headings: {
                    h1Count: beforeSeo.h1Count,
                    h2Count: beforeSeo.h2Count,
                    h3Count: beforeSeo.h3Count,
                    status: beforeSeo.headingStatus,
                },
                images: {
                    totalImages: beforeSeo.totalImages,
                    missingAltCount: beforeSeo.missingAltCount,
                    accessibilityScorePercentage: beforeSeo.accessibilityScorePercentage,
                },
            },
            crawlerConfigurations: {
                robotsTxt: { found: hasRobotsTxt, present: hasRobotsTxt },
                sitemapXml: { found: hasSitemapXml, present: hasSitemapXml },
            },
            keywords: [],
            legalCompliance: {},
            socialGraph: {},
            socialLinks: {},
        },
        AI_STRUCTURAL_OPTIMIZATIONS: seoRecommendations,
        AI_STRUCTURAL_METADATA: { source: 'zip_html_inspector', fallbackReason: null },
    };

    return { analysis, seo };
}

/**
 * Safely extracts an uploaded website ZIP into an isolated per-user, per-run original/ directory,
 * optimizes images/HTML/CSS/JS into optimized/, and computes exact byte-level savings.
 */
function findEntryHtmlName(dirPath) {
    for (const candidate of ['index.html', 'index.htm']) {
        const full = path.join(dirPath, candidate);
        if (fs.existsSync(full) && fs.statSync(full).isFile()) {
            return candidate;
        }
    }
    return null;
}

function inflateZipEntryBounded(entry, maxBytes) {
    const method = Number(entry.header?.method ?? 0);
    const compressed = entry.getCompressedData();
    if (!Buffer.isBuffer(compressed)) {
        throw createBadRequestError(`Unable to read ZIP entry payload (${entry.entryName}).`);
    }
    if (method === 0) {
        if (compressed.length > maxBytes) {
            throw createBadRequestError('Uncompressed archive size exceeds 100 MB safety limit.');
        }
        return compressed;
    }
    if (method === 8) {
        try {
            return zlib.inflateRawSync(compressed, { maxOutputLength: Math.max(1, maxBytes) });
        } catch (err) {
            if (
                err?.code === 'ERR_BUFFER_TOO_LARGE' ||
                /Cannot create a Buffer larger than|output length/i.test(err?.message || '')
            ) {
                throw createBadRequestError('Uncompressed archive size exceeds 100 MB safety limit.');
            }
            throw createBadRequestError(`Invalid compressed entry in ZIP archive (${entry.entryName}).`);
        }
    }
    throw createBadRequestError(`Unsupported ZIP compression method (${method}) for ${entry.entryName}.`);
}

async function optimizeUploadedZip({ userId, runId, zipBuffer = null, zipFilePath = null, originalFilename = 'website.zip' }) {
    if (!zipFilePath && (!Buffer.isBuffer(zipBuffer) || zipBuffer.length === 0)) {
        throw createBadRequestError('Uploaded ZIP file is empty.');
    }

    let zip;
    try {
        zip = new AdmZip(zipFilePath || zipBuffer);
    } catch {
        throw createBadRequestError('Invalid or corrupted ZIP archive.');
    }

    const entries = zip.getEntries();
    const MAX_FILES = 1000;
    const MAX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024;
    if (entries.length === 0) {
        throw createBadRequestError('Uploaded ZIP archive contains no files.');
    }
    if (entries.length > MAX_FILES) {
        throw createBadRequestError(`ZIP archive exceeds maximum file count (${MAX_FILES}).`);
    }

    const originalDir = getIsolatedOriginalDir(userId, runId);
    const optimizedDir = getIsolatedOptimizedDir(userId, runId);
    const runRootDir = path.dirname(originalDir);
    const resolvedOriginalRoot = path.resolve(originalDir);
    let declaredUncompressed = 0;
    let totalUncompressed = 0;
    const plannedEntries = [];

    for (const entry of entries) {
        const rawName = String(entry.entryName || '').replace(/\\/g, '/');
        if (!rawName || rawName.startsWith('__MACOSX/')) continue;
        if (rawName.includes('\0')) {
            throw createBadRequestError('Null byte detected in ZIP entry path.');
        }

        // Reject Unix symlinks (mode 0120000 in upper 16 bits of external attr)
        const unixMode = (entry.header?.attr >>> 16) & 0o170000;
        if (unixMode === 0o120000) {
            throw createBadRequestError(`Symbolic links are not permitted in ZIP archives (${rawName}).`);
        }

        if (rawName.startsWith('/') || /^[a-zA-Z]:/.test(rawName) || rawName.split('/').includes('..')) {
            throw createBadRequestError(`Unsafe path detected in ZIP archive (${rawName}).`);
        }

        const destPath = path.resolve(resolvedOriginalRoot, rawName);
        if (destPath !== resolvedOriginalRoot && !destPath.startsWith(resolvedOriginalRoot + path.sep)) {
            throw createBadRequestError(`Zip-Slip path traversal detected (${rawName}).`);
        }

        if (entry.isDirectory) {
            plannedEntries.push({ isDirectory: true, destPath, entry: null });
            continue;
        }

        const ext = path.extname(rawName).toLowerCase();
        if (BLOCKED_EXECUTABLE_EXTS.has(ext)) {
            throw createBadRequestError(`Executable file type "${ext}" is not permitted (${rawName}).`);
        }

        const declaredSize = Number(entry.header?.size || 0);
        if (declaredSize > MAX_UNCOMPRESSED_BYTES || declaredUncompressed + declaredSize > MAX_UNCOMPRESSED_BYTES) {
            throw createBadRequestError('Uncompressed archive header size exceeds 100 MB safety limit.');
        }
        declaredUncompressed += Math.max(0, declaredSize);
        plannedEntries.push({ isDirectory: false, destPath, entry });
    }

    fs.mkdirSync(originalDir, { recursive: true });
    fs.mkdirSync(optimizedDir, { recursive: true });

    let entryHtmlName = null;
    try {
        for (const item of plannedEntries) {
            if (item.isDirectory) {
                fs.mkdirSync(item.destPath, { recursive: true });
                continue;
            }
            const remaining = MAX_UNCOMPRESSED_BYTES - totalUncompressed;
            if (remaining <= 0) {
                throw createBadRequestError('Uncompressed archive size exceeds 100 MB safety limit.');
            }
            const data = inflateZipEntryBounded(item.entry, remaining);
            totalUncompressed += data.length;
            if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
                throw createBadRequestError('Uncompressed archive size exceeds 100 MB safety limit.');
            }
            fs.mkdirSync(path.dirname(item.destPath), { recursive: true });
            fs.writeFileSync(item.destPath, data);
        }

        // Locate root index.html/index.htm (or unwrap single top-level wrapper folder)
        entryHtmlName = findEntryHtmlName(originalDir);
        if (!entryHtmlName) {
            const topEntries = fs.readdirSync(originalDir, { withFileTypes: true }).filter((e) => e.name !== '__MACOSX');
            const dirs = topEntries.filter((e) => e.isDirectory());
            if (dirs.length === 1 && topEntries.length === 1) {
                const wrapperDir = path.join(originalDir, dirs[0].name);
                if (findEntryHtmlName(wrapperDir)) {
                    moveDirectoryContentsUp(wrapperDir, originalDir);
                    fs.rmSync(wrapperDir, { recursive: true, force: true });
                    entryHtmlName = findEntryHtmlName(originalDir);
                }
            }
        }

        if (!entryHtmlName) {
            throw createBadRequestError(
                'No index.html or index.htm file found at the root of the ZIP archive (or inside a single top-level folder).'
            );
        }

        const startedAt = new Date().toISOString();
        const originalFiles = walkFiles(originalDir);
        const operations = [];
        const errors = [];
        const fileBreakdown = [];
        const cleanCss = new CleanCSS({ level: 2 });

        for (const file of originalFiles) {
            const destPath = path.join(optimizedDir, file.relativePath);
            fs.mkdirSync(path.dirname(destPath), { recursive: true });
            const origBuf = fs.readFileSync(file.fullPath);
            let outBuf = origBuf;
            let action = 'copied';

            try {
                if (file.ext === '.svg') {
                    const svgStr = origBuf.toString('utf8');
                    const optimizedSvg = svgoOptimize(svgStr, { multipass: true });
                    const candidate = Buffer.from(optimizedSvg.data || svgStr, 'utf8');
                    if (candidate.length < origBuf.length) outBuf = candidate;
                    action = 'svgo_optimize';
                } else if (file.ext === '.png') {
                    const candidate = await sharp(origBuf)
                        .png({ compressionLevel: 9, palette: true, quality: 80 })
                        .toBuffer();
                    if (candidate.length < origBuf.length) outBuf = candidate;
                    action = 'sharp_png';
                } else if (file.ext === '.jpg' || file.ext === '.jpeg') {
                    const candidate = await sharp(origBuf).jpeg({ quality: 78, mozjpeg: true }).toBuffer();
                    if (candidate.length < origBuf.length) outBuf = candidate;
                    action = 'sharp_jpeg';
                } else if (file.ext === '.webp') {
                    const candidate = await sharp(origBuf).webp({ quality: 78 }).toBuffer();
                    if (candidate.length < origBuf.length) outBuf = candidate;
                    action = 'sharp_webp';
                } else if (file.ext === '.html' || file.ext === '.htm') {
                    let html = origBuf.toString('utf8');
                    let imgIndex = 0;
                    html = html.replace(/(<img\b[^>]*?)(\s*\/?>)/gi, (match, openPart, closePart) => {
                        imgIndex += 1;
                        if (imgIndex === 1 || /\bloading\s*=/i.test(openPart)) return match;
                        return `${openPart} loading="lazy"${closePart}`;
                    });
                    try {
                        const minified = await minifyHtml(html, {
                            collapseWhitespace: true,
                            removeComments: true,
                            minifyCSS: true,
                            minifyJS: true,
                        });
                        const candidate = Buffer.from(minified, 'utf8');
                        if (candidate.length < origBuf.length) outBuf = candidate;
                    } catch {
                        const candidate = Buffer.from(html, 'utf8');
                        if (candidate.length < origBuf.length) outBuf = candidate;
                    }
                    action = 'html_minify_lazy';
                } else if (file.ext === '.css') {
                    const cssStr = origBuf.toString('utf8');
                    const result = cleanCss.minify(cssStr);
                    if (!result.errors?.length && typeof result.styles === 'string') {
                        const candidate = Buffer.from(result.styles, 'utf8');
                        if (candidate.length < origBuf.length) outBuf = candidate;
                    }
                    action = 'clean_css';
                } else if (file.ext === '.js' || file.ext === '.mjs') {
                    const jsStr = origBuf.toString('utf8');
                    try {
                        const result = await terserMinify(jsStr, { compress: true, mangle: true });
                        if (result.code) {
                            const candidate = Buffer.from(result.code, 'utf8');
                            if (candidate.length < origBuf.length) outBuf = candidate;
                        }
                        action = 'terser_minify';
                    } catch (terserErr) {
                        errors.push({ category: file.category, file: file.relativePath, message: `JS minification skipped (${terserErr.message})` });
                        outBuf = origBuf;
                        action = 'terser_fallback_copy';
                    }
                }
            } catch (optErr) {
                errors.push({ category: file.category, file: file.relativePath, message: optErr.message });
                outBuf = origBuf;
                action = 'fallback_copy';
            }

            fs.writeFileSync(destPath, outBuf);
            const saved = origBuf.length - outBuf.length;
            operations.push({
                category: file.category,
                file: file.relativePath,
                action,
                status: action.endsWith('fallback_copy') ? 'FALLBACK' : 'SUCCESS',
                originalBytes: origBuf.length,
                optimizedBytes: outBuf.length,
                bytesSaved: saved,
                reductionPct: pctReduction(origBuf.length, outBuf.length),
            });
            fileBreakdown.push({
                path: file.relativePath,
                relativePath: file.relativePath,
                type: file.category,
                category: file.category,
                action,
                originalBytes: origBuf.length,
                optimizedBytes: outBuf.length,
                bytesSaved: saved,
                reductionPercent: pctReduction(origBuf.length, outBuf.length),
            });
        }

        fileBreakdown.sort((a, b) => b.bytesSaved - a.bytesSaved);

        const origSummary = summarizeDirectory(originalDir);
        const optSummary = summarizeDirectory(optimizedDir);
        const totalOriginalBytes = origSummary.totals.totalBytes;
        const totalOptimizedBytes = optSummary.totals.totalBytes;
        if (!(totalOriginalBytes > 0)) {
            fs.rmSync(runRootDir, { recursive: true, force: true });
            throw createBadRequestError('Uploaded ZIP contains only empty (0-byte) files.');
        }
        const totalBytesSaved = totalOriginalBytes - totalOptimizedBytes;
        const totalReductionPct = pctReduction(totalOriginalBytes, totalOptimizedBytes);

        const beforeSwd = calculateSustainabilityMetrics({
            totalBytes: totalOriginalBytes,
            isGreenHost: false,
        });
        const afterSwd = calculateSustainabilityMetrics({
            totalBytes: totalOptimizedBytes,
            isGreenHost: false,
        });

        const origEntryPath = path.join(originalDir, entryHtmlName);
        const optEntryPath = path.join(optimizedDir, entryHtmlName);
        const origHtml = fs.readFileSync(origEntryPath, 'utf8');
        const optHtml =
            fs.existsSync(optEntryPath) && fs.statSync(optEntryPath).isFile()
                ? fs.readFileSync(optEntryPath, 'utf8')
                : origHtml;
        const beforeSeo = inspectHtmlSeoSnapshot(origHtml);
        const afterSeo = inspectHtmlSeoSnapshot(optHtml);
        const hasRobotsTxt = fs.existsSync(path.join(originalDir, 'robots.txt'));
        const hasSitemapXml = fs.existsSync(path.join(originalDir, 'sitemap.xml'));

        const catStats = (oBytes, nBytes, oCount, nCount) => ({
            originalBytes: oBytes,
            optimizedBytes: nBytes,
            bytesSaved: oBytes - nBytes,
            reductionPct: pctReduction(oBytes, nBytes),
            originalCount: oCount,
            optimizedCount: nCount,
        });

        const beforeCategories = {
            images: { bytes: origSummary.totals.imageBytes, count: origSummary.totals.imageCount },
            javascript: { bytes: origSummary.totals.javascriptBytes, count: origSummary.totals.javascriptCount },
            css: { bytes: origSummary.totals.cssBytes, count: origSummary.totals.cssCount },
            html: { bytes: origSummary.totals.htmlBytes, count: origSummary.totals.htmlCount },
            htmlAndOther: { bytes: origSummary.totals.htmlAndOtherBytes, count: origSummary.totals.htmlAndOtherCount },
        };
        const afterCategories = {
            images: { bytes: optSummary.totals.imageBytes, count: optSummary.totals.imageCount },
            javascript: { bytes: optSummary.totals.javascriptBytes, count: optSummary.totals.javascriptCount },
            css: { bytes: optSummary.totals.cssBytes, count: optSummary.totals.cssCount },
            html: { bytes: optSummary.totals.htmlBytes, count: optSummary.totals.htmlCount },
            htmlAndOther: { bytes: optSummary.totals.htmlAndOtherBytes, count: optSummary.totals.htmlAndOtherCount },
        };

        const beforeAudit = {
            ...beforeSwd,
            totalRequests: origSummary.totals.totalFiles,
            byCategory: beforeCategories,
            seo: beforeSeo,
            hasRobotsTxt,
            hasSitemapXml,
        };
        const afterAudit = {
            ...afterSwd,
            totalRequests: optSummary.totals.totalFiles,
            byCategory: afterCategories,
            seo: afterSeo,
            hasRobotsTxt,
            hasSitemapXml,
        };

        const originalServePath = `${getIsolatedOriginalServePath(userId, runId)}${entryHtmlName}`;
        const optimizedServePath = `${getIsolatedServePath(userId, runId)}${entryHtmlName}`;
        const dashboardAudit = buildZipDashboardAudit({
            runId,
            originalFilename,
            origSummary,
            optSummary,
            beforeSwd,
            afterSwd,
            beforeSeo,
            afterSeo,
            hasRobotsTxt,
            hasSitemapXml,
            fileBreakdown,
            browserTelemetry: null,
            originalServePath,
            optimizedServePath,
            totalReductionPct,
        });

        const summary = {
            resultType: 'ACTUAL_OPTIMIZATION_RESULT',
            sourceType: 'zip_upload',
            originalFilename,
            originalPreserved: true,
            originalBytes: totalOriginalBytes,
            optimizedBytes: totalOptimizedBytes,
            bytesSaved: totalBytesSaved,
            reductionPercent: totalReductionPct,
            originalTotalBytes: totalOriginalBytes,
            optimizedTotalBytes: totalOptimizedBytes,
            totalBytesSaved,
            totalReductionPct,
            beforeAudit,
            afterAudit,
            dashboardAudit,
            byCategory: {
                images: catStats(
                    origSummary.totals.imageBytes,
                    optSummary.totals.imageBytes,
                    origSummary.totals.imageCount,
                    optSummary.totals.imageCount
                ),
                javascript: catStats(
                    origSummary.totals.javascriptBytes,
                    optSummary.totals.javascriptBytes,
                    origSummary.totals.javascriptCount,
                    optSummary.totals.javascriptCount
                ),
                css: catStats(
                    origSummary.totals.cssBytes,
                    optSummary.totals.cssBytes,
                    origSummary.totals.cssCount,
                    optSummary.totals.cssCount
                ),
                html: catStats(
                    origSummary.totals.htmlBytes,
                    optSummary.totals.htmlBytes,
                    origSummary.totals.htmlCount,
                    optSummary.totals.htmlCount
                ),
                htmlAndOther: catStats(
                    origSummary.totals.htmlAndOtherBytes,
                    optSummary.totals.htmlAndOtherBytes,
                    origSummary.totals.htmlAndOtherCount,
                    optSummary.totals.htmlAndOtherCount
                ),
            },
            fileBreakdown,
            operationsCount: operations.length,
            succeededCount: operations.filter((o) => o.status === 'SUCCESS').length,
            failedCount: errors.length,
        };

        return {
            siteName: originalFilename,
            status: errors.length > 0 ? 'PARTIAL_SUCCESS' : 'COMPLETED',
            startedAt,
            completedAt: new Date().toISOString(),
            selectedOperations: { sourceType: 'zip_upload', originalFilename },
            beforeAudit,
            afterAudit,
            dashboardAudit,
            summary,
            operations,
            errors,
            originalServePath,
            optimizedServePath,
            isolatedOriginalDir: originalDir,
            isolatedOutputDir: optimizedDir,
        };
    } catch (zipErr) {
        try {
            fs.rmSync(runRootDir, { recursive: true, force: true });
        } catch (_) { }
        throw zipErr;
    }
}

module.exports = {
    ORIGINAL_DIR,
    OPTIMIZED_DIR,
    STORAGE_OPTIMIZATIONS_ROOT,
    getIsolatedOptimizedDir,
    getIsolatedOriginalDir,
    getIsolatedServePath,
    getIsolatedOriginalServePath,
    optimizeUploadedZip,
    ensureOriginalBaselineExists,
    getControlledSiteStatus,
    runControlledOptimization,
    measureControlledSitesInBrowser,
    summarizeDirectory,
    pctReduction,
};
