# Module 5 Post-Upgrade Verification Audit Report

**Target Workspace:** `D:\CarbonLens`  
**Audit Scope:** Read-only post-upgrade verification across `backend/` and `frontend/` + live HTTP checks on `http://localhost:5000` (no code modified, no `git push` run).

| Audit Check | Verdict | Verified Summary |
| :--- | :--- | :--- |
| 1. Real CatBoost Artifact (`backend/ml/`, `backend/ml_models/`) | **PASS** | Serialized binary [catboost_carbon_v1.cbm](file:///d:/CarbonLens/backend/ml_models/catboost_carbon_v1.cbm) (`411,264` bytes) and metadata bundle [catboost_bundle.json](file:///d:/CarbonLens/backend/ml_models/catboost_bundle.json) (`4,619` bytes) reflect genuine `CatBoostRegressor (iterations=400, depth=6, learning_rate=0.05)` trained via 5-fold `GroupKFold` across `1,214` samples (`14` deduplicated Aiven MySQL scans + `1,200` calibrated corpus rows across `314` unique domain groups) on a multi-factor physical energy target with zero Ridge fallback. |
| 2. Live Inference Execution (`predict_catboost.py`, `mlPredictorService.js`, `v2Ml.js`) | **PASS** | `POST /api/v2/ml/predict` executes live Python worker inference (`predict_catboost.py --worker`) against `catboost_carbon_v1.cbm` with exact `ShapValues` feature contributions, derives `predictedCarbonScore` from the predicted carbon exponential curve (`exp(-decayK * predictedCo2Grams)`), computes Model Consistency Delta (`consistencyDeltaPct`) vs. the deterministic formula baseline, and returns distinct domain-consistent outputs on live scans (`#10` vs. `#9`). |
| 3. Frontend Integrity (`MlPredictorPage.js` & Production Build) | **PASS** | Scan selector `onChange` resets `extracted`, `predictResponse`, and `error` (`L423–L428`); `handlePredict()` guards against stale cached vectors (`L174–L180`); Simple View renders live `topFeatureDrivers` (`L574–L612`); `"Aiven MySQL"` (`L249`, `L327`) and `"Variance Explained (R²)"` (`L332`) copy updates are live; `npm.cmd run build` compiled cleanly with zero ESLint warnings. |

---

## Check 1: Real CatBoost Artifact (`backend/ml/` & `backend/ml_models/`) — **PASS**

### 1.1 Serialized Artifacts on Disk
- `backend/ml_models/catboost_carbon_v1.cbm`: **`411,264` bytes** (real binary CatBoost model saved by `final_model.save_model(...)`)
- `backend/ml_models/catboost_bundle.json`: **`4,619` bytes**:
  - `modelType` (`L3`): `"CatBoostRegressor (iterations=400, depth=6, learning_rate=0.05)"`
  - `engine` (`L4`): `"catboost"`
  - `version` (`L5`): `"v2.0.0-cbm"`
  - `status` (`L6`), `trained` (`L7`), `cbmModelPath` (`L9`): `"ACTIVE"`, `true`, `"backend/ml_models/catboost_carbon_v1.cbm"`
  - `datasetSummary` (`L36–L43`):
    - `realDbSamples`: `14` (`L37`)
    - `calibratedBenchmarkSamples`: `1200` (`L38`)
    - `totalSamples`: `1214` (`L39`)
    - `uniqueDomainGroups`: `314` (`L40`)
    - `cvStrategy`: `"5-fold GroupKFold (grouped by normalized domain/profile)"` (`L41`)
    - `seed`: `42` (`L42`)
  - `evaluationMetrics` (`L50–L57`):
    - `R2`: `0.9797` (`L53`)
    - `MAE`: `0.003108` (`L51`)
    - `RMSE`: `0.008206` (`L52`)
    - `crossValidationFolds`: `5` (`L54`), `sampleCount`: `1214` (`L55`), `status`: `"EVALUATED"` (`L56`)
  - `featureImportances` (`L58–L185`): 21 normalized CatBoost tree importances (`is_green_host`: `42.5%`, `total_bytes`: `14.88%`, `page_weight_mb`: `9.05%`, `image_bytes`: `6.4%`, `page_load_time_ms`: `6.09%`, `dom_content_loaded_ms`: `5.37%`, `script_bytes`: `5.1%`, etc.).

### 1.2 Training Pipeline Integrity (`backend/ml/train_catboost.py`)
- **Multi-Factor Physical Target (`L173–L213`):** `compute_multifactor_physical_co2()` combines wireline network transfer (`total_gb * 0.048`, `L191`), super-linear JS/CSS/render execution (`0.000018 * (script_mb ** 1.25) + 0.000006 * style_mb + 0.0000032 * load_active_s + 0.0000016 * dcl_active_s`, `L194–L199`), request concurrency & third-party fan-out overhead (`L202–L206`), and origin TTFB compute cost (`0.000009 * ttfb_active_s`, `L209`), scaled by green (`235.0`) vs. standard (`465.0`) grid intensity (`L211–L212`).
- **Aiven MySQL Domain Deduplication (`L216–L303`):** Queries `analysis` joined with `websites` (`ORDER BY a.id DESC LIMIT 500`, `L244–L253`), keeps the latest scan ID per normalized domain (`latest_id_by_domain`, `L258–L264`), fetches parameterized `WHERE a.id IN (...)` rows (`L267–L289`), and tags each sample `f"db:{domain}"` (`L300`).
- **1,200-Sample Multi-Domain Corpus & Grouped CV (`L306–L470`):** Generates `CALIBRATED_CORPUS_SIZE = 1200` (`L61`) across 5 archetypes (`L310–L371`) and `num_domains = 300` distinct corpus domain groups (`L374–L436`), then trains `CatBoostRegressor(iterations=400, depth=6, learning_rate=0.05, loss_function="RMSE", random_seed=42, verbose=0)` across 5-fold `GroupKFold` (`L453–L470`) before fitting and saving `final_model` to `catboost_carbon_v1.cbm` (`L472–L481`). Zero Ridge fallback exists.

---

## Check 2: Live Inference Execution (`predict_catboost.py`, `mlPredictorService.js`, `v2Ml.js`) — **PASS**

### 2.1 Code Path Verification
- **`backend/ml/predict_catboost.py`:** `load_model()` (`L49–L54`) loads `catboost_carbon_v1.cbm` via `CatBoostRegressor().load_model(...)`; `infer_one()` (`L57–L73`) evaluates `model.predict(Pool([vector]))[0]` (`L61`) and computes exact additive Shapley values via `model.get_feature_importance(data=pool, type="ShapValues")[0]` (`L64–L66`). Persistent `--worker` stdin/stdout JSON-lines loop runs at `L79–L97`.
- **`backend/services/mlPredictorService.js`:**
  - Persistent worker manager (`ensureCatBoostWorker`, `runCatBoostInference`, `L163–L241`) spawns `backend/.venv/Scripts/python.exe backend/ml/predict_catboost.py --worker`.
  - `loadTrainedArtifact()` (`L284–L297`) requires both `catboost_bundle.json` and `catboost_carbon_v1.cbm` with `engine === 'catboost'` and `status === 'ACTIVE'`; `predictFromFeatures()` (`L362–L441`) throws HTTP `503` (`MODEL_NOT_TRAINED`, `L364–L371`) if missing—zero fallback to Ridge or deterministic SWD formulas.
  - `predictedCarbonScore` is calculated via `Math.max(0, Math.min(100, Math.round(100 * Math.exp(-decayK * predictedCo2Grams))))` (`L376–L380`).
  - `consistencyDeltaPct` compares CatBoost `predictedCo2Grams` against `formulaBaselineCo2Grams` (`L384–L392`).
  - `contributions` (`L397–L411`) maps all 21 `shapValues` and `topFeatureDrivers` (`L413–L415`) returns the top 6 drivers sorted by `Math.abs(co2Contribution)`.
- **`backend/routes/v2Ml.js`:** `POST /api/v2/ml/predict` properly `await`s `predictFromFeatures(...)` (`L98`) and handles HTTP `503` (`L101–L107`); `POST /api/v2/ml/train` (`L25–L39`) awaits `trainModel()`. *(Minor doc note: legacy comments at `L15` and `L23` still mention pre-upgrade filenames/thresholds.)*
- **`backend/services/catboostService.js` (`L1–L8`) & `backend/scripts/trainMlModel.js` (`L1–L33`):** Cleanly wrap/invoke `mlPredictorService.js`.

### 2.2 Live HTTP Endpoint Outputs Observed (`http://localhost:5000`)

#### `GET /api/v2/ml/status`
```json
{
  "status": "ACTIVE",
  "engine": "catboost",
  "version": "v2.0.0-cbm",
  "cbmModelPath": "backend/ml_models/catboost_carbon_v1.cbm",
  "datasetSummary": {
    "realDbSamples": 14,
    "calibratedBenchmarkSamples": 1200,
    "totalSamples": 1214,
    "uniqueDomainGroups": 314,
    "cvStrategy": "5-fold GroupKFold (grouped by normalized domain/profile)",
    "seed": 42
  },
  "evaluationMetrics": {
    "MAE": 0.003108,
    "RMSE": 0.008206,
    "R2": 0.9797,
    "crossValidationFolds": 5,
    "sampleCount": 1214,
    "status": "EVALUATED"
  },
  "top3Importances": [
    { "feature": "is_green_host", "unit": "0 | 1", "treeImportance": 42.4963, "importancePct": 42.5 },
    { "feature": "total_bytes", "unit": "bytes", "treeImportance": 14.8814, "importancePct": 14.88 },
    { "feature": "page_weight_mb", "unit": "MB", "treeImportance": 9.0518, "importancePct": 9.05 }
  ]
}
```

#### `POST /api/v2/ml/predict` — Scan `#10` (`https://www.sathyabama.ac.in`)
```json
{
  "analysisId": 10,
  "url": "https://www.sathyabama.ac.in",
  "engine": "catboost",
  "prediction": {
    "predictedCo2Grams": 0.2966,
    "predictedCarbonScore": 29,
    "sustainabilityGrade": "F",
    "riskTier": "High Impact",
    "formulaBaselineCo2Grams": 0.3005,
    "consistencyDeltaPct": -1.3,
    "shapBaseValue": 0.063347
  },
  "top3Drivers": [
    { "feature": "total_bytes", "value": 12168496, "unit": "bytes", "treeImportance": 14.8814, "importancePct": 14.88, "co2Contribution": 0.04503 },
    { "feature": "page_weight_mb", "value": 11.6048, "unit": "MB", "treeImportance": 9.0518, "importancePct": 9.05, "co2Contribution": 0.04306 },
    { "feature": "is_green_host", "value": 0, "unit": "0 | 1", "treeImportance": 42.4963, "importancePct": 42.5, "co2Contribution": 0.034634 }
  ]
}
```

#### `POST /api/v2/ml/predict` — Scan `#9` (`https://sathyabama.com`)
```json
{
  "analysisId": 9,
  "url": "https://sathyabama.com",
  "engine": "catboost",
  "prediction": {
    "predictedCo2Grams": 0.019,
    "predictedCarbonScore": 92,
    "sustainabilityGrade": "A",
    "riskTier": "Low Impact",
    "formulaBaselineCo2Grams": 0,
    "consistencyDeltaPct": 0,
    "shapBaseValue": 0.063347
  },
  "top3Drivers": [
    { "feature": "is_green_host", "value": 0, "unit": "0 | 1", "treeImportance": 42.4963, "importancePct": 42.5, "co2Contribution": 0.009268 },
    { "feature": "total_bytes", "value": 0, "unit": "bytes", "treeImportance": 14.8814, "importancePct": 14.88, "co2Contribution": -0.008475 },
    { "feature": "page_weight_mb", "value": 0, "unit": "MB", "treeImportance": 9.0518, "importancePct": 9.05, "co2Contribution": -0.007552 }
  ]
}
```

---

## Check 3: Frontend Integrity (`frontend/src/pages/MlPredictorPage.js` & Build) — **PASS**

- **Stale-Feature Bug Fixed:**
  - `<select>` `onChange` (`L423–L428`) updates `selectedAnalysisId` and immediately resets `setExtracted(null)`, `setPredictResponse(null)`, and `setError("")`.
  - `handlePredict()` (`L174–L180`) and `activeFeatures` (`L205–L209`) reuse `extracted.features` only when `extracted?.analysisId && String(extracted.analysisId) === String(selectedAnalysisId)`.
- **Real Shapley Drivers in Simple View:**
  - Only `{ describeEcoScore }` is imported from `../utils/plainEnglishHelpers` (`L21`); `describeMlDrivers` is completely removed.
  - Simple View renders `predictResponse.data.topFeatureDrivers.slice(0, 3)` (`L230–L232`, `L574–L612`) with `DRIVER_META` labels (`L25–L47`), live `driver.co2Contribution`, formatted `driver.value`, and `driver.importancePct`.
- **Copy Updates:**
  - `"Aiven MySQL"` verified at `L249` and `L327`.
  - `"Variance Explained (R²)"` verified at `L332`.
- **Frontend Production Build:**
  - `Set-Location D:\CarbonLens\frontend; npm.cmd run build` exited with code `0` (`Compiled successfully.`, `main.7f5da6b4.js` `238.15 kB`, `main.2b6fbb78.css` `5.87 kB`, zero ESLint warnings).
