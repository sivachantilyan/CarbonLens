// backend/routes/v2Ml.js
const express = require('express');
const router = express.Router();
const authenticateToken = require('../middleware/authMiddleware');
const {
    getModelStatus,
    extractFeaturesFromScan,
    predictFromFeatures,
    trainModel,
} = require('../services/mlPredictorService');
const { getRawAnalysisRow } = require('../services/v2DbService');

/**
 * GET /api/v2/ml/status
 * Reports live ML predictor status (ACTIVE when carbon_predictor_v1.json is loaded), metrics, and schema.
 */
router.get('/status', authenticateToken, (req, res) => {
    return res.json(getModelStatus());
});

/**
 * POST /api/v2/ml/train
 * Retrains the supervised ML model using the latest Aiven MySQL scans (+ calibrated benchmarks when < 25 scans).
 */
router.post('/train', authenticateToken, async (req, res) => {
    try {
        await trainModel();
        const statusPayload = getModelStatus();
        return res.json({
            status: statusPayload.status,
            trained: statusPayload.trained,
            message: `Trained ${statusPayload.modelName} on ${statusPayload.datasetSummary?.totalSamples || 0} samples (${statusPayload.datasetSummary?.realDbSamples || 0} database scans).`,
            modelStatus: statusPayload,
        });
    } catch (error) {
        if (error.statusCode === 409) {
            return res.status(409).json({ error: error.message });
        }
        console.error('[v2Ml] /train error:', error);
        return res.status(500).json({ error: 'ML model training failed.' });
    }
});

/**
 * POST /api/v2/ml/extract-features
 * Extracts the normalized 21-feature telemetry vector from an existing saved scan (`analysisId`).
 */
router.post('/extract-features', authenticateToken, async (req, res) => {
    try {
        const analysisId = Number(req.body?.analysisId);
        if (!Number.isInteger(analysisId) || analysisId <= 0) {
            return res.status(400).json({ error: 'analysisId must be a positive integer.' });
        }
        const row = await getRawAnalysisRow(req.user.id, analysisId);
        if (!row) {
            return res.status(404).json({ error: 'Analysis record not found for this user.' });
        }
        const features = extractFeaturesFromScan(row);
        const currentStatus = getModelStatus();
        return res.json({
            status: 'FEATURES_EXTRACTED',
            modelStatus: currentStatus.status,
            analysisId,
            targetUrl: row.url,
            features,
        });
    } catch (error) {
        console.error('[v2Ml] /extract-features error:', error);
        return res.status(500).json({ error: 'Feature extraction failed.' });
    }
});

/**
 * POST /api/v2/ml/predict
 * Runs live supervised inference from a saved scan (`analysisId`) or explicit `features` payload.
 */
router.post('/predict', authenticateToken, async (req, res) => {
    try {
        const hasAnalysisId =
            req.body?.analysisId !== undefined &&
            req.body?.analysisId !== null &&
            req.body?.analysisId !== '';
        const analysisId = hasAnalysisId ? Number(req.body.analysisId) : null;
        let features = req.body?.features && typeof req.body.features === 'object' ? req.body.features : null;
        const rawTargetUrl = req.body?.targetUrl;
        let targetUrl =
            typeof rawTargetUrl === 'string' && rawTargetUrl.trim()
                ? rawTargetUrl.trim().slice(0, 512)
                : null;

        if (hasAnalysisId) {
            if (!Number.isInteger(analysisId) || analysisId <= 0) {
                return res.status(400).json({ error: 'analysisId must be a positive integer.' });
            }
            const row = await getRawAnalysisRow(req.user.id, analysisId);
            if (!row) {
                return res.status(404).json({ error: 'Analysis record not found for this user.' });
            }
            targetUrl = targetUrl || String(row.url || '').slice(0, 512);
            if (!features) {
                features = extractFeaturesFromScan(row);
            }
        }

        if (!features || Array.isArray(features)) {
            return res.status(400).json({ error: 'Provide either a valid analysisId or a features object.' });
        }

        const ratioFeatureKeys = new Set([
            'image_share_ratio',
            'script_share_ratio',
            'style_share_ratio',
            'third_party_ratio',
        ]);
        const numericFeatureKeys = [
            'total_bytes',
            'page_weight_mb',
            'image_bytes',
            'image_share_ratio',
            'script_bytes',
            'script_share_ratio',
            'style_bytes',
            'style_share_ratio',
            'font_bytes',
            'other_bytes',
            'total_requests',
            'third_party_requests',
            'third_party_ratio',
            'image_count',
            'script_count',
            'style_count',
            'font_count',
            'ttfb_ms',
            'dom_content_loaded_ms',
            'page_load_time_ms',
            'is_green_host',
        ];
        const validatedFeatures = {};
        for (const key of numericFeatureKeys) {
            const rawVal = features[key];
            if (rawVal === undefined || rawVal === null) continue;
            if (key === 'is_green_host') {
                if (typeof rawVal === 'boolean') {
                    validatedFeatures[key] = rawVal ? 1 : 0;
                    continue;
                }
                const gNum = Number(rawVal);
                if (rawVal === '' || (gNum !== 0 && gNum !== 1)) {
                    return res.status(400).json({ error: 'Feature "is_green_host" must be 0 or 1.' });
                }
                validatedFeatures[key] = gNum;
                continue;
            }
            if (typeof rawVal === 'boolean') {
                return res.status(400).json({ error: `Feature "${key}" must be a non-negative finite number.` });
            }
            const parsedNum = Number(rawVal);
            if (rawVal === '' || !Number.isFinite(parsedNum) || parsedNum < 0) {
                return res.status(400).json({ error: `Feature "${key}" must be a non-negative finite number.` });
            }
            if (ratioFeatureKeys.has(key) && parsedNum > 1) {
                return res.status(400).json({ error: `Feature "${key}" must be within [0, 1].` });
            }
            validatedFeatures[key] = parsedNum;
        }

        if (!(Number(validatedFeatures.total_bytes) > 0)) {
            return res.status(400).json({
                error: 'Cannot run ML prediction on a 0-byte scan (total_bytes must be > 0). Re-run the scan on an accessible URL.',
            });
        }

        const result = await predictFromFeatures({ features: validatedFeatures, targetUrl, analysisId });
        return res.json(result);
    } catch (error) {
        if (error.statusCode === 400) {
            return res.status(400).json({ error: error.message });
        }
        if (error.statusCode === 503) {
            return res.status(503).json({
                status: error.code || 'MODEL_NOT_TRAINED',
                banner: 'ML Predictor Model — Training and Evaluation Pending',
                message: error.message,
            });
        }
        console.error('[v2Ml] /predict error:', error);
        return res.status(500).json({ error: 'ML prediction failed.' });
    }
});

module.exports = router;
