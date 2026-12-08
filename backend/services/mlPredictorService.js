// backend/services/mlPredictorService.js
// Module 5: Genuine CatBoost Carbon & Sustainability Predictor
// Executes real Python CatBoostRegressor training (backend/ml/train_catboost.py -> catboost_carbon_v1.cbm)
// and live CatBoost tree + Shapley inference (backend/ml/predict_catboost.py --worker).

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { calculateSustainabilityMetrics, calculateGrade } = require('./normalizationService');

const BACKEND_DIR = path.join(__dirname, '..');
const MODEL_DIR = path.join(BACKEND_DIR, 'ml_models');
const CBM_MODEL_PATH = path.join(MODEL_DIR, 'catboost_carbon_v1.cbm');
const CATBOOST_BUNDLE_PATH = path.join(MODEL_DIR, 'catboost_bundle.json');
const TRAIN_SCRIPT_PATH = path.join(BACKEND_DIR, 'ml', 'train_catboost.py');
const PREDICT_SCRIPT_PATH = path.join(BACKEND_DIR, 'ml', 'predict_catboost.py');

const FEATURE_SCHEMA = [
    { name: 'total_bytes', type: 'numeric', unit: 'bytes', source: 'Playwright network telemetry' },
    { name: 'page_weight_mb', type: 'numeric', unit: 'MB', source: 'Derived from total_bytes' },
    { name: 'image_bytes', type: 'numeric', unit: 'bytes', source: 'Playwright image responses' },
    { name: 'image_share_ratio', type: 'numeric', unit: 'ratio [0..1]', source: 'image_bytes / total_bytes' },
    { name: 'script_bytes', type: 'numeric', unit: 'bytes', source: 'Playwright script responses' },
    { name: 'script_share_ratio', type: 'numeric', unit: 'ratio [0..1]', source: 'script_bytes / total_bytes' },
    { name: 'style_bytes', type: 'numeric', unit: 'bytes', source: 'Playwright stylesheet responses' },
    { name: 'style_share_ratio', type: 'numeric', unit: 'ratio [0..1]', source: 'style_bytes / total_bytes' },
    { name: 'font_bytes', type: 'numeric', unit: 'bytes', source: 'Playwright font responses' },
    { name: 'other_bytes', type: 'numeric', unit: 'bytes', source: 'Remaining document/API payload bytes' },
    { name: 'total_requests', type: 'integer', unit: 'count', source: 'Playwright HTTP request count' },
    { name: 'third_party_requests', type: 'integer', unit: 'count', source: 'Cross-origin HTTP requests' },
    { name: 'third_party_ratio', type: 'numeric', unit: 'ratio [0..1]', source: 'third_party_requests / total_requests' },
    { name: 'image_count', type: 'integer', unit: 'count', source: 'Image resource count' },
    { name: 'script_count', type: 'integer', unit: 'count', source: 'Script resource count' },
    { name: 'style_count', type: 'integer', unit: 'count', source: 'Stylesheet resource count' },
    { name: 'font_count', type: 'integer', unit: 'count', source: 'Font resource count' },
    { name: 'ttfb_ms', type: 'numeric', unit: 'ms', source: 'Navigation Timing API (responseStart)' },
    { name: 'dom_content_loaded_ms', type: 'numeric', unit: 'ms', source: 'Navigation Timing API' },
    { name: 'page_load_time_ms', type: 'numeric', unit: 'ms', source: 'Navigation Timing API' },
    { name: 'is_green_host', type: 'categorical_binary', unit: '0 | 1', source: 'Green Web Foundation API v3' },
];

const FEATURE_NAMES = FEATURE_SCHEMA.map((f) => f.name);

function resolvePythonExecutable() {
    const envCandidates = [
        process.env.PYTHON_PATH,
        process.env.CATBOOST_PYTHON_PATH,
    ].filter(Boolean);

    for (const candidate of envCandidates) {
        const trimmed = String(candidate).trim();
        if (!trimmed || /\\WindowsApps\\python\.exe$/i.test(trimmed)) continue;
        if (!trimmed.includes('/') && !trimmed.includes('\\')) {
            return trimmed;
        }
        if (fs.existsSync(trimmed)) {
            return trimmed;
        }
    }

    const localAppData = process.env.LOCALAPPDATA || '';
    const pathCandidates = [
        path.join(BACKEND_DIR, '.venv', 'Scripts', 'python.exe'),
        path.join(BACKEND_DIR, '.venv', 'bin', 'python'),
        localAppData
            ? path.join(localAppData, 'Programs', 'Python', 'Python312', 'python.exe')
            : null,
        'C:\\Program Files\\Python312\\python.exe',
    ].filter(Boolean);

    for (const candidate of pathCandidates) {
        if (/\\WindowsApps\\python\.exe$/i.test(candidate)) continue;
        if (fs.existsSync(candidate)) {
            return candidate;
        }
    }

    return 'python';
}

function safeRatio(num, den) {
    if (!den || den <= 0) return 0;
    return Number((num / den).toFixed(6));
}

/**
 * Extracts the deterministic 21-feature vector from a CarbonLens scan row.
 */
function extractFeaturesFromScan(scanRow = {}) {
    let payload = scanRow.analysis_payload || {};
    if (typeof payload === 'string') {
        try {
            payload = JSON.parse(payload);
        } catch {
            payload = {};
        }
    }

    const imageBytes = Math.max(0, Number(scanRow.image_bytes ?? scanRow.imageBytes) || 0);
    const scriptBytes = Math.max(0, Number(scanRow.script_bytes ?? scanRow.scriptBytes) || 0);
    const styleBytes = Math.max(0, Number(scanRow.style_bytes ?? scanRow.styleBytes) || 0);
    const fontBytes = Math.max(0, Number(scanRow.font_bytes ?? scanRow.fontBytes) || 0);
    const knownBytes = imageBytes + scriptBytes + styleBytes + fontBytes;

    let totalBytes = Math.max(
        0,
        Number(scanRow.totalBytes ?? scanRow.total_bytes) ||
            Math.round((Number(scanRow.page_size ?? scanRow.pageWeightMB) || 0) * 1024 * 1024)
    );
    if (totalBytes < knownBytes) totalBytes = knownBytes;
    const otherBytes = Math.max(0, totalBytes - knownBytes);

    const totalRequests = Math.max(0, Math.floor(Number(scanRow.total_requests ?? scanRow.totalRequests) || 0));
    const thirdPartyRequests = Math.min(
        totalRequests,
        Math.max(0, Math.floor(Number(scanRow.third_party_requests ?? scanRow.thirdPartyRequests) || 0))
    );

    const speedMetrics = payload?.PHASE_3_SPEED_METRICS_TRANSCRIPT?.METRICS || {};
    const parseMs = (val) => {
        if (typeof val === 'number') return Math.max(0, val);
        const match = String(val || '').match(/([\d.]+)/);
        return match ? Math.max(0, Number(match[1])) : 0;
    };

    return {
        total_bytes: totalBytes,
        page_weight_mb: Number((totalBytes / (1024 * 1024)).toFixed(4)),
        image_bytes: imageBytes,
        image_share_ratio: safeRatio(imageBytes, totalBytes),
        script_bytes: scriptBytes,
        script_share_ratio: safeRatio(scriptBytes, totalBytes),
        style_bytes: styleBytes,
        style_share_ratio: safeRatio(styleBytes, totalBytes),
        font_bytes: fontBytes,
        other_bytes: otherBytes,
        total_requests: totalRequests,
        third_party_requests: thirdPartyRequests,
        third_party_ratio: safeRatio(thirdPartyRequests, totalRequests),
        image_count: Math.max(0, Math.floor(Number(scanRow.image_count ?? scanRow.imageCount) || 0)),
        script_count: Math.max(0, Math.floor(Number(scanRow.script_count ?? scanRow.scriptCount) || 0)),
        style_count: Math.max(0, Math.floor(Number(scanRow.style_count ?? scanRow.styleCount) || 0)),
        font_count: Math.max(0, Math.floor(Number(scanRow.font_count ?? scanRow.fontCount) || 0)),
        ttfb_ms: Math.round(
            parseMs(scanRow.ttfb_ms ?? scanRow.timeToFirstByteMs ?? speedMetrics.SERVER_RESPONSE_LAG_TTFB)
        ),
        dom_content_loaded_ms: Math.round(
            parseMs(
                scanRow.dom_content_loaded_ms ??
                    scanRow.domContentLoadedMs ??
                    speedMetrics.DOM_STRUCTURAL_READINESS
            )
        ),
        page_load_time_ms: Math.round(
            parseMs(
                scanRow.page_load_time_ms ??
                    scanRow.pageLoadTimeMs ??
                    speedMetrics.TOTAL_VISUAL_RENDER_TIME
            )
        ),
        is_green_host: scanRow.is_green_host || scanRow.isGreenHost ? 1 : 0,
    };
}

let workerProcess = null;
let workerBuffer = '';
let reqCounter = 0;
const pendingRequests = new Map();

function resetCatBoostWorker() {
    if (workerProcess) {
        const dyingProc = workerProcess;
        workerProcess = null;
        const dyingPending = dyingProc._pendingRequests || pendingRequests;
        for (const [, pending] of dyingPending) {
            clearTimeout(pending.timer);
            pending.reject(new Error('CatBoost inference worker restarted.'));
        }
        dyingPending.clear();
        try {
            dyingProc.kill();
        } catch (_) {}
    }
    workerBuffer = '';
    for (const [, pending] of pendingRequests) {
        clearTimeout(pending.timer);
        pending.reject(new Error('CatBoost inference worker restarted.'));
    }
    pendingRequests.clear();
}

let isTrainingInProgress = false;

function ensureCatBoostWorker() {
    if (workerProcess && !workerProcess.killed) {
        return workerProcess;
    }

    const pythonExe = resolvePythonExecutable();
    const proc = spawn(pythonExe, [PREDICT_SCRIPT_PATH, '--worker'], {
        cwd: BACKEND_DIR,
        stdio: ['pipe', 'pipe', 'pipe'],
    });

    let localBuffer = '';
    const localPending = new Map();
    proc._pendingRequests = localPending;
    workerProcess = proc;
    workerBuffer = '';

    proc.stdin.on('error', () => {});

    proc.on('error', (spawnErr) => {
        if (workerProcess === proc) {
            workerProcess = null;
            workerBuffer = '';
        }
        for (const [id, pending] of localPending) {
            clearTimeout(pending.timer);
            localPending.delete(id);
            pending.reject(new Error(`CatBoost inference worker failed to start: ${spawnErr.message}`));
        }
    });

    proc.stdout.on('data', (chunk) => {
        if (workerProcess !== proc) return;
        localBuffer += chunk.toString('utf8');
        let newlineIdx = localBuffer.indexOf('\n');
        while (newlineIdx !== -1) {
            const line = localBuffer.slice(0, newlineIdx).trim();
            localBuffer = localBuffer.slice(newlineIdx + 1);
            if (line) {
                try {
                    const msg = JSON.parse(line);
                    const pending = localPending.get(msg.reqId);
                    if (pending) {
                        clearTimeout(pending.timer);
                        localPending.delete(msg.reqId);
                        if (msg.ok) {
                            pending.resolve(msg.result);
                        } else {
                            pending.reject(new Error(msg.error || 'CatBoost worker inference failed.'));
                        }
                    }
                } catch (_) {}
            }
            newlineIdx = localBuffer.indexOf('\n');
        }
    });

    proc.stderr.on('data', (chunk) => {
        const text = chunk.toString('utf8').trim();
        if (text) {
            console.warn('[catboost-worker stderr]:', text);
        }
    });

    proc.on('exit', (code) => {
        if (workerProcess === proc) {
            workerProcess = null;
            workerBuffer = '';
        }
        for (const [id, pending] of localPending) {
            clearTimeout(pending.timer);
            localPending.delete(id);
            pending.reject(new Error(`CatBoost inference worker exited unexpectedly (code ${code}).`));
        }
    });

    return proc;
}

function runCatBoostInference(features, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
        const proc = ensureCatBoostWorker();
        const targetPending = proc._pendingRequests || pendingRequests;
        const reqId = `cb_${++reqCounter}_${Date.now()}`;
        const timer = setTimeout(() => {
            targetPending.delete(reqId);
            if (workerProcess === proc) {
                resetCatBoostWorker();
            }
            reject(new Error(`CatBoost inference timed out after ${timeoutMs}ms.`));
        }, timeoutMs);

        targetPending.set(reqId, { resolve, reject, timer });
        try {
            proc.stdin.write(`${JSON.stringify({ reqId, features })}\n`);
        } catch (writeErr) {
            clearTimeout(timer);
            targetPending.delete(reqId);
            reject(writeErr);
        }
    });
}

/**
 * Executes Python CatBoost training (`backend/ml/train_catboost.py`) and restarts worker on success.
 */
function trainModel(timeoutMs = 120000) {
    if (isTrainingInProgress) {
        const err = new Error('CatBoost model training is already in progress. Please wait for the active run to finish.');
        err.statusCode = 409;
        err.code = 'TRAINING_IN_PROGRESS';
        return Promise.reject(err);
    }

    isTrainingInProgress = true;
    return new Promise((resolve, reject) => {
        const pythonExe = resolvePythonExecutable();
        const proc = spawn(pythonExe, [TRAIN_SCRIPT_PATH], {
            cwd: BACKEND_DIR,
            stdio: ['ignore', 'pipe', 'pipe'],
        });

        let stdout = '';
        let stderr = '';
        let settled = false;

        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            isTrainingInProgress = false;
            try {
                proc.kill('SIGKILL');
            } catch (_) {}
            reject(new Error(`CatBoost training timed out after ${Math.round(timeoutMs / 1000)}s.`));
        }, timeoutMs);

        proc.stdout.on('data', (chunk) => {
            stdout += chunk.toString('utf8');
        });
        proc.stderr.on('data', (chunk) => {
            stderr += chunk.toString('utf8');
        });

        proc.on('error', (err) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            isTrainingInProgress = false;
            reject(new Error(`Failed to launch Python CatBoost trainer: ${err.message}`));
        });

        proc.on('close', (code) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            isTrainingInProgress = false;
            if (code !== 0) {
                return reject(
                    new Error(`CatBoost training failed (exit code ${code}): ${stderr || stdout}`)
                );
            }
            resetCatBoostWorker();
            const artifact = loadTrainedArtifact();
            if (!artifact) {
                return reject(new Error('CatBoost training completed but catboost_bundle.json was not readable.'));
            }
            return resolve(artifact);
        });
    });
}

function loadTrainedArtifact() {
    try {
        if (!fs.existsSync(CATBOOST_BUNDLE_PATH) || !fs.existsSync(CBM_MODEL_PATH)) {
            return null;
        }
        const parsed = JSON.parse(fs.readFileSync(CATBOOST_BUNDLE_PATH, 'utf8'));
        if (!parsed || parsed.engine !== 'catboost' || parsed.status !== 'ACTIVE') {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

function getModelStatus() {
    const artifact = loadTrainedArtifact();

    if (artifact) {
        return {
            modelName: artifact.modelName || 'CatBoost Carbon & Sustainability Predictor',
            modelType: artifact.modelType,
            engine: artifact.engine,
            status: 'ACTIVE',
            banner: 'CatBoost Carbon Predictor (.cbm) — ACTIVE',
            trained: true,
            version: artifact.version || 'v2.0.0-cbm',
            trainedAt: artifact.trainedAt,
            artifactPath: 'backend/ml_models/catboost_bundle.json',
            cbmModelPath: artifact.cbmModelPath || 'backend/ml_models/catboost_carbon_v1.cbm',
            targetMethodology: artifact.targetMethodology,
            hyperparameters: artifact.hyperparameters,
            featureCount: FEATURE_SCHEMA.length,
            featureSchema: FEATURE_SCHEMA,
            datasetSummary: artifact.datasetSummary,
            evaluationMetrics: artifact.evaluationMetrics,
            featureImportances: artifact.featureImportances,
            plannedEvaluationMetrics: artifact.evaluationMetrics,
        };
    }

    return {
        modelName: 'CatBoost Carbon & Sustainability Predictor',
        status: 'TRAINING_PENDING',
        banner: 'CatBoost Predictor (.cbm) — Training Pending',
        trained: false,
        version: null,
        trainedAt: null,
        artifactPath: null,
        cbmModelPath: null,
        featureCount: FEATURE_SCHEMA.length,
        featureSchema: FEATURE_SCHEMA,
        datasetSummary: null,
        evaluationMetrics: {
            MAE: null,
            RMSE: null,
            R2: null,
            crossValidationFolds: 5,
            sampleCount: 0,
            status: 'NOT_YET_EVALUATED',
        },
        featureImportances: [],
        plannedEvaluationMetrics: {
            MAE: null,
            RMSE: null,
            R2: null,
            crossValidationFolds: 5,
            status: 'NOT_YET_EVALUATED',
        },
    };
}

function classifyRiskTier(score) {
    if (score >= 85) return 'Low Impact';
    if (score >= 65) return 'Moderate Impact';
    return 'High Impact';
}

const NON_BYTE_DRIVER_KEYS = new Set([
    'script_bytes',
    'script_share_ratio',
    'style_bytes',
    'style_share_ratio',
    'third_party_requests',
    'third_party_ratio',
    'dom_content_loaded_ms',
    'page_load_time_ms',
    'ttfb_ms',
    'total_requests',
    'script_count',
    'font_bytes',
]);

function describeOperationalDriver(driver) {
    const val = Number(driver?.value) || 0;
    switch (driver?.feature) {
        case 'script_bytes':
            return `JavaScript payload (${val >= 1024 * 1024 ? `${(val / (1024 * 1024)).toFixed(2)} MB` : `${Math.round(val / 1024)} KB`})`;
        case 'script_share_ratio':
            return `JavaScript share (${(val * 100).toFixed(1)}%)`;
        case 'style_bytes':
            return `CSS stylesheets (${Math.round(val / 1024)} KB)`;
        case 'style_share_ratio':
            return `CSS share (${(val * 100).toFixed(1)}%)`;
        case 'third_party_requests':
            return `${Math.round(val)} third-party requests`;
        case 'third_party_ratio':
            return `external request share (${(val * 100).toFixed(1)}%)`;
        case 'dom_content_loaded_ms':
            return `DOM readiness timing (${Math.round(val)} ms)`;
        case 'page_load_time_ms':
            return `page load duration (${Math.round(val)} ms)`;
        case 'ttfb_ms':
            return `server TTFB lag (${Math.round(val)} ms)`;
        case 'total_requests':
            return `${Math.round(val)} HTTP requests`;
        case 'script_count':
            return `${Math.round(val)} script files`;
        case 'font_bytes':
            return `custom fonts (${Math.round(val / 1024)} KB)`;
        default:
            return driver?.feature || 'page telemetry';
    }
}

function buildConsistencyAnalysis({ consistencyDeltaPct, contributions }) {
    const absDelta = Math.abs(Number(consistencyDeltaPct) || 0);
    const tier =
        absDelta <= 10
            ? 'ALIGNED'
            : absDelta <= 25
              ? 'MODERATE_VARIANCE'
              : 'HIGH_VARIANCE';
    const statusLabel =
        tier === 'ALIGNED'
            ? 'Normal Range (≤10% Expected)'
            : tier === 'MODERATE_VARIANCE'
              ? 'Expected Script Variance (10–25%)'
              : 'Structural Overhead Flagged (>25%)';
    const assuranceNote =
        'Small differences (±10%) between a byte-only wireline formula and a 21-feature ML model are normal and expected.';

    const topOperational = [...(contributions || [])]
        .filter((c) => NON_BYTE_DRIVER_KEYS.has(c.feature))
        .sort((a, b) => Math.abs(b.co2Contribution) - Math.abs(a.co2Contribution))
        .slice(0, 3)
        .map(describeOperationalDriver);

    const sign = consistencyDeltaPct >= 0 ? '+' : '';
    const joinedDrivers =
        topOperational.length > 1
            ? `${topOperational.slice(0, -1).join(', ')} and ${topOperational[topOperational.length - 1]}`
            : topOperational[0] || '';

    const reason = joinedDrivers
        ? `CatBoost shifts ${sign}${consistencyDeltaPct}% relative to the byte-only wireline formula (C = D × e × I) due to multi-feature telemetry from ${joinedDrivers}.`
        : `CatBoost tracks within ${sign}${consistencyDeltaPct}% of the byte-only wireline formula (C = D × e × I).`;

    return {
        tier,
        statusLabel,
        assuranceNote,
        reason,
    };
}

async function predictFromFeatures({ features, targetUrl = null, analysisId = null }) {
    const artifact = loadTrainedArtifact();
    if (!artifact) {
        const err = new Error(
            'Trained CatBoost artifact (.cbm) not found. Run python backend/ml/train_catboost.py or POST /api/v2/ml/train first.'
        );
        err.code = 'MODEL_NOT_TRAINED';
        err.statusCode = 503;
        throw err;
    }

    if (!(Number(features?.total_bytes) > 0)) {
        const err = new Error(
            'Cannot run CatBoost prediction on a 0-byte scan (total_bytes must be > 0).'
        );
        err.code = 'EMPTY_SCAN_TELEMETRY';
        err.statusCode = 400;
        throw err;
    }

    const cbResult = await runCatBoostInference(features);
    const predictedCo2Grams = Number(cbResult.predictedCo2Grams);

    const isGreenHost = Number(features?.is_green_host) === 1;
    const effectiveIntensity = isGreenHost ? 312 : 442;
    const decayK = 0.15 / ((0.06 * effectiveIntensity) / 1024);
    const predictedCarbonScore = Math.max(
        0,
        Math.min(100, Math.round(100 * Math.exp(-decayK * predictedCo2Grams)))
    );
    const sustainabilityGrade = calculateGrade(predictedCarbonScore);

    // Reference deterministic SWD calculation solely to measure non-linear Model Consistency Delta (%)
    const formulaMetrics = calculateSustainabilityMetrics({
        totalBytes: Number(features?.total_bytes) || 0,
        isGreenHost,
    });
    const formulaBaselineCo2Grams = Number(formulaMetrics.co2EstimateGramsPrecise || 0);
    const consistencyDeltaPct =
        formulaBaselineCo2Grams > 0
            ? Number((((predictedCo2Grams - formulaBaselineCo2Grams) / formulaBaselineCo2Grams) * 100).toFixed(1))
            : 0;

    const importanceLookup = new Map(
        (artifact.featureImportances || []).map((f) => [f.feature, f])
    );
    const shapValues = Array.isArray(cbResult.shapValues) ? cbResult.shapValues : [];

    const contributions = FEATURE_NAMES.map((name, idx) => {
        const val = Number(features?.[name]) || 0;
        const imp = importanceLookup.get(name);
        const co2Contribution = Number((shapValues[idx] ?? 0).toFixed(6));
        return {
            feature: name,
            value: val,
            unit: FEATURE_SCHEMA[idx].unit,
            treeImportance: imp?.treeImportance ?? 0,
            importancePct: imp?.importancePct ?? 0,
            co2Contribution,
        };
    });

    const topFeatureDrivers = [...contributions]
        .sort((a, b) => Math.abs(b.co2Contribution) - Math.abs(a.co2Contribution))
        .slice(0, 6);

    const consistencyAnalysis = buildConsistencyAnalysis({
        consistencyDeltaPct,
        contributions,
    });

    return {
        status: 'PREDICTION_COMPLETED',
        modelStatus: 'ACTIVE',
        engine: 'catboost',
        modelName: artifact.modelName,
        modelVersion: artifact.version,
        trainedAt: artifact.trainedAt,
        analysisId,
        targetUrl,
        features,
        prediction: {
            predictedCo2Grams,
            predictedCarbonScore,
            sustainabilityGrade,
            riskTier: classifyRiskTier(predictedCarbonScore),
            formulaBaselineCo2Grams: Number(formulaBaselineCo2Grams.toFixed(4)),
            consistencyDeltaPct,
            consistencyAnalysis,
            shapBaseValue: cbResult.shapBaseValue,
        },
        contributions,
        topFeatureDrivers,
        evaluationMetrics: artifact.evaluationMetrics,
        datasetSummary: artifact.datasetSummary,
    };
}

module.exports = {
    FEATURE_SCHEMA,
    CATBOOST_FEATURE_SCHEMA: FEATURE_SCHEMA,
    MODEL_ARTIFACT_PATH: CATBOOST_BUNDLE_PATH,
    CBM_MODEL_PATH,
    extractFeaturesFromScan,
    trainModel,
    getModelStatus,
    predictFromFeatures,
    resetCatBoostWorker,
};
