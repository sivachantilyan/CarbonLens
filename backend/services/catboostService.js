// backend/services/catboostService.js
// Backward-compatible wrapper re-exporting Module 5's live Supervised ML Predictor service.
const mlPredictorService = require('./mlPredictorService');

module.exports = {
    ...mlPredictorService,
    predictWithCatBoost: mlPredictorService.predictFromFeatures,
};
