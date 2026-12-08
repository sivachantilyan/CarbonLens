// backend/scripts/trainMlModel.js
// Wrapper script invoking Module 5's Python CatBoost trainer (backend/ml/train_catboost.py).

const { trainModel, CBM_MODEL_PATH, MODEL_ARTIFACT_PATH } = require('../services/mlPredictorService');

async function main() {
    try {
        console.log('[trainMlModel] Training Module 5 CatBoost Carbon Predictor...');
        const artifact = await trainModel();
        console.log('[trainMlModel] CBM model saved:', CBM_MODEL_PATH);
        console.log('[trainMlModel] Bundle saved:', MODEL_ARTIFACT_PATH);
        console.log(
            JSON.stringify(
                {
                    status: artifact.status,
                    engine: artifact.engine,
                    version: artifact.version,
                    trainedAt: artifact.trainedAt,
                    datasetSummary: artifact.datasetSummary,
                    evaluationMetrics: artifact.evaluationMetrics,
                    top5Features: artifact.featureImportances.slice(0, 5),
                },
                null,
                2
            )
        );
    } catch (err) {
        console.error('[trainMlModel] Training failed:', err.message);
        process.exitCode = 1;
    }
}

main();
