// backend/routes/v2Optimization.js
const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const router = express.Router();
const { signControlledPreviewToken } = require('../utils/previewToken');
const { streamDirectoryAsZip } = require('../utils/zipStream');

function isZipMagicBytesFromFile(filePath) {
    const fd = fs.openSync(filePath, 'r');
    try {
        const buf = Buffer.alloc(4);
        const bytesRead = fs.readSync(fd, buf, 0, 4, 0);
        return (
            bytesRead === 4 &&
            buf[0] === 0x50 &&
            buf[1] === 0x4b &&
            buf[2] === 0x03 &&
            buf[3] === 0x04
        );
    } finally {
        fs.closeSync(fd);
    }
}
const authenticateToken = require('../middleware/authMiddleware');
const {
    getControlledSiteStatus,
    runControlledOptimization,
    measureControlledSitesInBrowser,
    optimizeUploadedZip,
    getIsolatedOptimizedDir,
    getIsolatedOriginalDir,
    getIsolatedServePath,
    getIsolatedOriginalServePath,
} = require('../services/optimizationService');
const {
    saveOptimizationRun,
    createPendingOptimizationRun,
    updateOptimizationRunResult,
    saveOptimizationBrowserTelemetry,
    getOptimizationRunsByUser,
    getOptimizationRunById,
} = require('../services/v2DbService');

const uploadZipMiddleware = multer({
    storage: multer.diskStorage({
        destination: (_req, _file, cb) => cb(null, os.tmpdir()),
        filename: (_req, _file, cb) => cb(null, `carbonlens-upload-${Date.now()}-${crypto.randomUUID()}.zip`),
    }),
    limits: { fileSize: 30 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const nameOk = /\.zip$/i.test(file.originalname || '');
        const mimeOk = [
            'application/zip',
            'application/x-zip-compressed',
            'multipart/x-zip',
            'application/octet-stream',
        ].includes(String(file.mimetype || '').toLowerCase());
        if (!nameOk || !mimeOk) {
            const err = new Error('Only .zip archives are accepted.');
            err.statusCode = 400;
            return cb(err);
        }
        return cb(null, true);
    },
});

function handleZipUploadMulter(req, res, next) {
    uploadZipMiddleware.single('file')(req, res, (err) => {
        if (!err) return next();
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(413).json({ error: 'ZIP file exceeds the 30 MB maximum limit.' });
        }
        return res.status(err.statusCode || 400).json({ error: err.message || 'Invalid file upload.' });
    });
}

/**
 * GET /api/v2/optimization/site-status
 * Inspects the controlled test website (original & isolated per-user/per-run or default optimized).
 */
router.get('/site-status', authenticateToken, async (req, res) => {
    try {
        let targetRunId = req.query.runId ? Number(req.query.runId) : null;
        if (!targetRunId) {
            try {
                const recent = await getOptimizationRunsByUser(req.user.id, 15);
                const controlledRun = recent.find(
                    (r) =>
                        r.selectedOperations?.sourceType !== 'zip_upload' &&
                        r.summary?.sourceType !== 'zip_upload'
                );
                if (controlledRun) targetRunId = controlledRun.id;
            } catch (_) {
                // Fall back to default controlled-site status if run lookup fails
            }
        }
        const status = await getControlledSiteStatus({
            userId: req.user.id,
            runId: targetRunId,
        });
        return res.json({ status: 'OK', site: status });
    } catch (error) {
        console.error('[v2Optimization] GET /site-status error:', error);
        return res.status(500).json({
            error: 'Failed to inspect controlled test website.',
            ...(process.env.NODE_ENV !== 'production' ? { details: error.message } : {}),
        });
    }
});

/**
 * POST /api/v2/optimization/run
 * Executes actual file-level optimizations (images/JS/CSS) into an isolated per-user, per-run directory.
 */
router.post('/run', authenticateToken, async (req, res) => {
    const {
        images = true,
        javascript = true,
        css = true,
        imageQuality = 75,
        maxImageWidth = 1200,
        removeUnusedAssets = true,
    } = req.body || {};

    const selectedOperations = {
        images: Boolean(images),
        javascript: Boolean(javascript),
        css: Boolean(css),
        imageQuality: Number(imageQuality),
        maxImageWidth: Number(maxImageWidth),
        removeUnusedAssets: Boolean(removeUnusedAssets),
    };

    if (!selectedOperations.images && !selectedOperations.javascript && !selectedOperations.css) {
        return res.status(400).json({
            error: 'Select at least one optimization category (images, javascript, or css).',
        });
    }

    let runId = null;
    let persistenceError = null;
    try {
        runId = await createPendingOptimizationRun(req.user.id, selectedOperations);
    } catch (dbErr) {
        persistenceError = dbErr.message || 'Failed to create optimization run record.';
        console.error('[v2Optimization] Failed to create pending run:', persistenceError);
    }

    const storageRunKey = runId != null ? runId : `tmp-${Date.now()}`;

    try {
        const result = await runControlledOptimization({
            ...selectedOperations,
            userId: req.user.id,
            runId: storageRunKey,
        });

        if (runId != null) {
            try {
                await updateOptimizationRunResult(req.user.id, runId, result);
            } catch (dbErr) {
                persistenceError = dbErr.message || 'Failed to persist optimization run.';
                console.error('[v2Optimization] Failed to update optimization run:', persistenceError);
            }
        } else {
            try {
                runId = await saveOptimizationRun(req.user.id, result);
                persistenceError = null;
            } catch (dbErr) {
                persistenceError = dbErr.message || 'Failed to persist optimization run.';
                console.error('[v2Optimization] Failed to persist optimization run:', persistenceError);
            }
        }

        const httpStatus = result.status === 'FAILED' ? 500 : 200;
        return res.status(httpStatus).json({
            status: result.status,
            persisted: runId !== null && !persistenceError,
            persistenceError,
            error:
                result.status === 'FAILED'
                    ? result.errors?.[0]?.message || 'Optimization execution failed.'
                    : undefined,
            run: {
                id: runId,
                ...result,
            },
        });
    } catch (error) {
        console.error('[v2Optimization] POST /run error:', error);
        const failedRun = {
            siteName: 'controlled-test-website',
            status: 'FAILED',
            startedAt: new Date().toISOString(),
            completedAt: new Date().toISOString(),
            selectedOperations,
            summary: {
                resultType: 'ACTUAL_OPTIMIZATION_RESULT',
                originalPreserved: true,
                operationsCount: 0,
                succeededCount: 0,
                failedCount: 1,
            },
            operations: [],
            errors: [{ category: 'system', file: 'optimizationService', message: error.message }],
        };

        if (runId != null) {
            try {
                await updateOptimizationRunResult(req.user.id, runId, failedRun);
            } catch (dbErr) {
                persistenceError = dbErr.message || 'Failed to persist failed run.';
                console.error('[v2Optimization] Failed to update failed run:', persistenceError);
            }
        } else {
            try {
                runId = await saveOptimizationRun(req.user.id, failedRun);
                persistenceError = null;
            } catch (dbErr) {
                persistenceError = dbErr.message || 'Failed to persist failed run.';
                console.error('[v2Optimization] Failed to persist failed run:', persistenceError);
            }
        }

        return res.status(500).json({
            status: 'FAILED',
            persisted: runId !== null && !persistenceError,
            persistenceError,
            error: error.message || 'Optimization execution failed.',
            run: { id: runId, ...failedRun },
        });
    }
});

/**
 * POST /api/v2/optimization/measure-browser
 * Runs live Playwright browser measurements on original vs. isolated (or default) optimized site
 * and persists the telemetry into optimization_runs.summary_json.browserTelemetry.
 */
router.post('/measure-browser', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const requestedRunId = req.body?.runId != null ? Number(req.body.runId) : null;

        let targetRun = null;
        if (requestedRunId != null) {
            if (!Number.isInteger(requestedRunId) || requestedRunId <= 0) {
                return res.status(400).json({ error: 'runId must be a positive integer.' });
            }
            targetRun = await getOptimizationRunById(userId, requestedRunId);
            if (!targetRun) {
                return res.status(404).json({ error: 'Optimization run not found for this user.' });
            }
        } else {
            const recent = await getOptimizationRunsByUser(userId, 15);
            targetRun =
                recent.find(
                    (r) =>
                        r.selectedOperations?.sourceType !== 'zip_upload' &&
                        r.summary?.sourceType !== 'zip_upload'
                ) || null;
        }

        const port = process.env.PORT || 5000;
        const base = (process.env.CONTROLLED_SITE_BASE_URL || `http://127.0.0.1:${port}/controlled-site`).replace(
            /\/+$/,
            ''
        );
        const serverOrigin = base.replace(/\/controlled-site$/, '');

        let originalDir = null;
        let originalUrl = `${base}/original/`;
        let optimizedDir = null;
        let optimizedUrl = `${base}/optimized/`;
        let controlledAuthToken = null;

        if (targetRun) {
            controlledAuthToken = signControlledPreviewToken(userId, targetRun.id);
            const candidateOrigDir = getIsolatedOriginalDir(userId, targetRun.id);
            if (fs.existsSync(path.join(candidateOrigDir, 'index.html'))) {
                originalDir = candidateOrigDir;
                originalUrl = `${serverOrigin}${getIsolatedOriginalServePath(userId, targetRun.id)}`;
            }
            const candidateDir = getIsolatedOptimizedDir(userId, targetRun.id);
            if (fs.existsSync(path.join(candidateDir, 'index.html'))) {
                optimizedDir = candidateDir;
                optimizedUrl = `${serverOrigin}${getIsolatedServePath(userId, targetRun.id)}`;
            }
        }

        const measurements = await measureControlledSitesInBrowser({
            originalUrl,
            optimizedUrl,
            originalDir,
            optimizedDir,
            controlledAuthToken,
        });

        let persisted = false;
        let persistenceError = null;
        if (targetRun) {
            try {
                await saveOptimizationBrowserTelemetry(userId, targetRun.id, measurements);
                persisted = true;
            } catch (dbErr) {
                persistenceError = dbErr.message || 'Failed to persist browser telemetry.';
                console.error('[v2Optimization] Failed to save browser telemetry:', persistenceError);
            }
        }

        return res.json({
            status: 'OK',
            runId: targetRun?.id || null,
            persisted,
            persistenceError,
            measurements,
        });
    } catch (error) {
        console.error('[v2Optimization] POST /measure-browser error:', error);
        return res.status(500).json({
            error: 'Browser measurement failed.',
            ...(process.env.NODE_ENV !== 'production' ? { details: error.message } : {}),
        });
    }
});

/**
 * POST /api/v2/optimization/upload (and alias POST /api/v2/optimization/upload-zip)
 * Accepts a user website .zip (max 30 MB), extracts safely, runs real asset optimization,
 * computes Before/After SWD & SEO audits, measures live Playwright browser telemetry,
 * and persists to optimization_runs.
 */
async function handleZipUploadSubmission(req, res) {
    const uploadedPath = req.file?.path;
    if (!req.file || !uploadedPath) {
        return res.status(400).json({ error: 'No ZIP file provided in field "file".' });
    }

    const cleanupTempUpload = () => {
        try {
            if (uploadedPath && fs.existsSync(uploadedPath)) {
                fs.rmSync(uploadedPath, { force: true });
            }
        } catch (_) {}
    };

    try {
        if (!isZipMagicBytesFromFile(uploadedPath)) {
            cleanupTempUpload();
            return res.status(400).json({ error: 'Uploaded file does not have valid ZIP magic bytes (PK\\x03\\x04).' });
        }
    } catch {
        cleanupTempUpload();
        return res.status(400).json({ error: 'Failed to inspect uploaded ZIP archive.' });
    }

    const userId = req.user.id;
    const originalFilename = String(req.file.originalname || 'website.zip').slice(0, 150);
    const rawAnalysisId = req.body?.analysisId;
    const parsedLinkedAnalysisId =
        rawAnalysisId !== undefined && rawAnalysisId !== null && rawAnalysisId !== ''
            ? Number(rawAnalysisId)
            : null;
    const linkedAnalysisId =
        Number.isInteger(parsedLinkedAnalysisId) && parsedLinkedAnalysisId > 0
            ? parsedLinkedAnalysisId
            : null;
    const rawTargetUrl = typeof req.body?.targetUrl === 'string' ? req.body.targetUrl.trim().slice(0, 512) : '';
    const linkedTargetUrl = /^https?:\/\//i.test(rawTargetUrl) ? rawTargetUrl : null;

    let runId = null;
    let persistenceError = null;
    try {
        runId = await createPendingOptimizationRun(
            userId,
            {
                sourceType: 'zip_upload',
                originalFilename,
                ...(linkedAnalysisId ? { analysisId: linkedAnalysisId } : {}),
                ...(linkedTargetUrl ? { targetUrl: linkedTargetUrl } : {}),
            },
            originalFilename
        );
    } catch (dbErr) {
        persistenceError = dbErr.message || 'Failed to create pending optimization run.';
        console.error('[v2Optimization] Failed to create pending ZIP run:', persistenceError);
    }

    const storageRunKey = runId != null ? runId : `zip-${Date.now()}`;
    const runRootDir = path.dirname(getIsolatedOriginalDir(userId, storageRunKey));

    try {
        const result = await optimizeUploadedZip({
            userId,
            runId: storageRunKey,
            zipFilePath: uploadedPath,
            originalFilename,
        });

        const port = process.env.PORT || 5000;
        const base = (process.env.CONTROLLED_SITE_BASE_URL || `http://127.0.0.1:${port}/controlled-site`).replace(
            /\/+$/,
            ''
        );
        const serverOrigin = base.replace(/\/controlled-site$/, '');
        const controlledAuthToken = signControlledPreviewToken(userId, storageRunKey);

        let browserTelemetry = null;
        try {
            browserTelemetry = await measureControlledSitesInBrowser({
                originalUrl: `${serverOrigin}${result.originalServePath}`,
                optimizedUrl: `${serverOrigin}${result.optimizedServePath}`,
                originalDir: result.isolatedOriginalDir,
                optimizedDir: result.isolatedOutputDir,
                controlledAuthToken,
            });
        } catch (browserErr) {
            console.warn('[v2Optimization] ZIP upload browser telemetry skipped:', browserErr.message);
        }

        const origBrowser = browserTelemetry?.original?.measuredBrowser || null;
        if (origBrowser && result.dashboardAudit?.analysis?.PHASE_3_SPEED_METRICS_TRANSCRIPT) {
            result.dashboardAudit.analysis.PHASE_3_SPEED_METRICS_TRANSCRIPT = {
                STATUS: 'TIMING_API_EXTRACTED',
                METRICS: {
                    SERVER_RESPONSE_LAG_TTFB: `${origBrowser.timeToFirstByteMs} ms`,
                    DOM_STRUCTURAL_READINESS: `${origBrowser.domContentLoadedMs} ms`,
                    TOTAL_VISUAL_RENDER_TIME: `${origBrowser.pageLoadTimeMs} ms`,
                    ESTIMATED_4G_DOWNLOAD_DELAY: `${Math.round(((origBrowser.totalBytes / 3276800) * 1000) + 40)} ms`,
                },
            };
        }

        result.selectedOperations = {
            ...(result.selectedOperations || {}),
            ...(linkedAnalysisId ? { analysisId: linkedAnalysisId } : {}),
            ...(linkedTargetUrl ? { targetUrl: linkedTargetUrl } : {}),
        };

        result.summary = {
            ...result.summary,
            sourceType: 'zip_upload',
            ...(linkedAnalysisId ? { analysisId: linkedAnalysisId } : {}),
            ...(linkedTargetUrl ? { targetUrl: linkedTargetUrl } : {}),
            originalServePath: result.originalServePath,
            optimizedServePath: result.optimizedServePath,
            browserTelemetry,
        };

        if (runId != null) {
            try {
                await updateOptimizationRunResult(userId, runId, result);
            } catch (dbErr) {
                persistenceError = dbErr.message || 'Failed to persist ZIP optimization run.';
                console.error('[v2Optimization] Failed to update ZIP optimization run:', persistenceError);
            }
        }

        const previewToken = signControlledPreviewToken(userId, storageRunKey);
        return res.status(201).json({
            status: result.status,
            persisted: runId !== null && !persistenceError,
            persistenceError,
            beforeAudit: result.beforeAudit,
            afterAudit: result.afterAudit,
            dashboardAudit: result.dashboardAudit,
            run: {
                id: runId,
                previewToken,
                ...result,
            },
        });
    } catch (error) {
        console.error('[v2Optimization] ZIP upload error:', error);
        try {
            if (fs.existsSync(runRootDir)) {
                fs.rmSync(runRootDir, { recursive: true, force: true });
            }
        } catch (_) {}
        if (runId != null) {
            try {
                await updateOptimizationRunResult(userId, runId, {
                    siteName: originalFilename,
                    status: 'FAILED',
                    selectedOperations: { sourceType: 'zip_upload', originalFilename },
                    summary: { sourceType: 'zip_upload', originalFilename },
                    operations: [],
                    errors: [{ category: 'upload', file: originalFilename, message: error.message }],
                });
            } catch (_) {}
        }
        return res.status(error.statusCode || 500).json({
            error: error.message || 'ZIP optimization failed.',
        });
    } finally {
        cleanupTempUpload();
    }
}

router.post('/upload', authenticateToken, handleZipUploadMulter, handleZipUploadSubmission);
router.post('/upload-zip', authenticateToken, handleZipUploadMulter, handleZipUploadSubmission);

/**
 * GET /api/v2/optimization/runs/:id/download
 * Streams a freshly zipped archive of the user's isolated optimized build.
 */
router.get('/runs/:id/download', authenticateToken, async (req, res) => {
    try {
        const parsedId = Number(req.params.id);
        if (!Number.isInteger(parsedId) || parsedId <= 0) {
            return res.status(400).json({ error: 'Invalid optimization run ID.' });
        }
        const run = await getOptimizationRunById(req.user.id, parsedId);
        if (!run) {
            return res.status(404).json({ error: 'Optimization run not found for this user.' });
        }

        const optimizedDir = getIsolatedOptimizedDir(req.user.id, parsedId);
        if (!fs.existsSync(optimizedDir)) {
            return res.status(404).json({ error: 'Optimized build artifacts not found on disk for this run.' });
        }

        res.setHeader('Content-Type', 'application/zip');
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="carbonlens-optimized-${parsedId}.zip"`
        );
        await streamDirectoryAsZip(res, optimizedDir);
        return;
    } catch (error) {
        console.error('[v2Optimization] GET /runs/:id/download error:', error);
        if (res.headersSent) {
            return res.destroy(error);
        }
        return res.status(500).json({ error: 'Failed to generate optimized ZIP download.' });
    }
});

/**
 * GET /api/v2/optimization/runs
 * Lists past actual optimization runs for the authenticated user.
 */
router.get('/runs', authenticateToken, async (req, res) => {
    try {
        const requestedLimit = Math.max(1, Math.min(200, Math.trunc(Number(req.query.limit) || 20)));
        const allRuns = await getOptimizationRunsByUser(
            req.user.id,
            Math.min(200, Math.max(requestedLimit * 4, 60))
        );
        const runs = allRuns
            .filter(
                (r) =>
                    r?.selectedOperations?.sourceType === 'zip_upload' ||
                    r?.summary?.sourceType === 'zip_upload'
            )
            .slice(0, requestedLimit)
            .map((r) => ({
                ...r,
                previewToken: signControlledPreviewToken(req.user.id, r.id),
            }));
        return res.json({ runs });
    } catch (error) {
        console.error('[v2Optimization] GET /runs error:', error);
        return res.status(500).json({ error: 'Failed to load optimization runs.' });
    }
});

/**
 * GET /api/v2/optimization/runs/:id
 * Retrieves detailed log of a single optimization run.
 */
router.get('/runs/:id', authenticateToken, async (req, res) => {
    try {
        const parsedId = Number(req.params.id);
        if (!Number.isInteger(parsedId) || parsedId <= 0) {
            return res.status(400).json({ error: 'Invalid optimization run ID.' });
        }
        const run = await getOptimizationRunById(req.user.id, parsedId);
        if (!run) {
            return res.status(404).json({ error: 'Optimization run not found.' });
        }
        return res.json({
            run: {
                ...run,
                previewToken: signControlledPreviewToken(req.user.id, run.id),
            },
        });
    } catch (error) {
        console.error('[v2Optimization] GET /runs/:id error:', error);
        return res.status(500).json({ error: 'Failed to load optimization run.' });
    }
});

module.exports = router;
