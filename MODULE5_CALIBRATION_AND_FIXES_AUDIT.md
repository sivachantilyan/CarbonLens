# Module 5 Calibration, Consistency Upgrades & Edge-Case Fixes Audit Report

**Target Workspace:** `D:\CarbonLens`  
**Audit Scope:** Read-only code verification by `carbonlens-auditor` across 11 modified files + live `POST /api/v2/ml/predict` 5-scan benchmark on `http://localhost:5000` + production frontend build (`npm.cmd run build`). No `git push` run; `backend/.env`, `frontend/.env`, and `backend/certs/ca.pem` untouched.

---

## Overall Verdict Summary

| Verification Area | Verdict | Summary |
| :--- | :--- | :--- |
| **Part 1: 4 Edge-Case & Consistency Fixes** | **PASS (8/8)** | `0-byte` `EMPTY_CAPTURE` (`422`) and ML (`400`) guards verified; `SimulatorPage.js` `parseScoreNumber` verified; `describePageWeight` exact-byte priority, `auditReportExport.js` `otherBytes` + `??` + direct `comparison` deltas, `calculateGrade` reuse, `30 MB` heavy archetype ceiling, and `scoreCurveDecayK` removal all verified. |
| **Part 2: SWD Baseline Calibration & `consistencyAnalysis`** | **PASS (4/4)** | `train_catboost.py` aligned to `0.06 kWh/GB` and `312 / 442 gCO2e/kWh` across `50 KB – 30,000 KB` (`R² = 0.9973`, `MAE = 0.003982`, `RMSE = 0.008576` on `1,214` samples); `mlPredictorService.js` attaches `consistencyAnalysis` (`tier`, `statusLabel`, `assuranceNote`, dynamic `reason`); `MlPredictorPage.js` renders the assurance badge, note, and driver explanation cleanly. |
| **Part 3: Live 5-Scan Benchmark** | **PASS** | All 4 medium/heavy scans (`open.spotify.com`, `youtube.com`, `erp.sathyabama.ac.in`, `urbancode.in`) achieve `+4.4%` to `+12.7%` variance with exact inverse Eco-Score alignment; ultra-lean `wikipedia.org` (`69.7 KB`, `0.0018 g`) differs by only `+0.0027 g` (well inside tree `MAE = 0.003982 g`, `97/100 A+` vs `99/100`), appearing as `+149.3%` solely due to dividing by tiny `0.0018 g`. |

---

## Part 1: Read-Only Verification of the 4 Edge-Case & Consistency Fixes — **PASS**

1. **Empty Capture Flag (`backend/services/analysisService.js` — `PASS`):**
   - `L252`: `emptyCapture: metrics.totalBytes <= 0` included in `analyzeUrlPerformanceOnly()` output.
2. **`422 EMPTY_CAPTURE` Guard & `calculateGrade` Reuse (`backend/routes/analysis.js` — `PASS`):**
   - `L7`: `const { normalizeAnalysisData, checkGreenHosting, calculateGrade } = require('../services/normalizationService');` (duplicate helper removed; used at `L108`).
   - `L200–L205`: Rejects `scrapeResult.emptyCapture || !(Number(rawData.totalBytes) > 0)` with HTTP `422` `{ SESSION_STATUS: 'EMPTY_CAPTURE', error: '...' }` before normalization or DB persistence.
3. **`calculateGrade` Reuse (`backend/services/dbService.js` — `PASS`):**
   - `L3`: `const { calculateGrade } = require('./normalizationService');` (duplicate helper removed; used at `L85`).
4. **ML `0-byte` Input Guard (`backend/routes/v2Ml.js` & `backend/services/mlPredictorService.js` — `PASS`):**
   - `v2Ml.js:98-102, 107-109`: Validates `!(Number(features.total_bytes) > 0)` and returns HTTP `400`.
   - `mlPredictorService.js:461-468`: Throws `EMPTY_SCAN_TELEMETRY` (`statusCode = 400`) when `!(Number(features?.total_bytes) > 0)`.
5. **Score Parsing Fix (`frontend/src/pages/SimulatorPage.js` — `PASS`):**
   - `L23`, `L693-L703`: Uses `parseScoreNumber(...)` instead of `Number("98/100")`, fixing `isNearOptimal` detection (`baseScore >= 95`).
6. **Exact Byte Priority (`frontend/src/utils/plainEnglishHelpers.js` — `PASS`):**
   - `L3-L9`: `describePageWeight` evaluates `bytes != null && Number.isFinite(Number(bytes))` before falling back to rounded 2-decimal `mb`.
7. **Report Export Precision, `otherBytes`, & Nullish Guards (`frontend/src/utils/auditReportExport.js` — `PASS`):**
   - `L79, L90-L120`: Uses exact `AI_METRICS_INPUT.rawScrapedData` bytes (computing `otherBytes` remainder if needed) and appends `Other Files` in `EXTRACTED_PAYLOAD_SIGNATURES` fallback when `approxTotalBytes - sigSum > 1024`.
   - `L58–L182`: Replaces falsy `||` with `??` / `!= null` for numeric `0` values and reads `simulationResult.comparison` (`bytesSaved`, `energySavedKWh`, `co2SavedGrams`) directly (`L145–L167`).
8. **`30 MB` Corpus Upper Bound & Metadata Cleanup (`backend/ml_models/catboost_bundle.json` — `PASS`):**
   - Dead `scoreCurveDecayK` key completely removed from `catboost_bundle.json` and `train_catboost.py`; `trainedAt: "2026-11-29T20:59:47.127733+00:00"` trained across `50 KB – 30,000 KB`.

---

## Part 2: SWD Baseline Calibration & `consistencyAnalysis` Upgrades — **PASS**

1. **Training Baseline Alignment (`backend/ml/train_catboost.py` — `PASS`):**
   - `compute_multifactor_physical_co2` (`L172–L205`): Aligns wireline baseline to `e_network_kwh = total_gb * 0.06` (`L191`) and `grid_intensity = 312.0 if int(features["is_green_host"]) == 1 else 442.0` (`L203`), scaled by proportional operational multiplier (`1.0 + 0.020 + client_exec_adj + concurrency_adj + server_ttfb_adj`).
   - Archetype corpus bounds: `lightweight_blog` `kb_range: (50, 420)` (`L304–L305`), `heavy_ecommerce` `kb_range: (2200, 30000)` (`L352–L353`).
2. **Retrained Bundle (`backend/ml_models/catboost_bundle.json` — `PASS`):**
   - `datasetSummary` (`L35–L42`): `realDbSamples: 14`, `calibratedBenchmarkSamples: 1200`, `totalSamples: 1214`, `uniqueDomainGroups: 314`, 5-fold `GroupKFold`.
   - `evaluationMetrics` (`L49–L56`): `R2: 0.9973`, `MAE: 0.003982`, `RMSE: 0.008576`, `sampleCount: 1214`, `status: "EVALUATED"`.
   - Top 5 feature importances (`L57–L184`): `total_bytes` (`35.79%`), `page_weight_mb` (`19.04%`), `is_green_host` (`11.68%`), `page_load_time_ms` (`10.18%`), `image_bytes` (`5.58%`).
3. **Consistency Assurance Payload (`backend/services/mlPredictorService.js` — `PASS`):**
   - `buildConsistencyAnalysis` (`L409–L448`) and `predictFromFeatures` (`L515–L537`) emit `prediction.consistencyAnalysis` containing `tier` (`ALIGNED` | `MODERATE_VARIANCE` | `HIGH_VARIANCE`), `statusLabel`, `assuranceNote`, and dynamic `reason` citing top operational Shapley contributors (`NON_BYTE_DRIVER_KEYS`, `L362–L407`).
4. **Frontend UI Presentation (`frontend/src/pages/MlPredictorPage.js` — `PASS`):**
   - Updated green/standard copy to `312` vs `442 gCO2e/kWh` (`L46`) and added the `Model Consistency Delta (Δ%)` panel (`L508–L546`) displaying `consistencyAnalysis.statusLabel`, `reason`, and `assuranceNote`.

---

## Part 3: Build & Live 5-Scan Benchmark Verification (`http://localhost:5000`)

- **Backend syntax:** `node --check backend/services/mlPredictorService.js` exited `0`.
- **Frontend build:** `Set-Location D:\CarbonLens\frontend; npm.cmd run build` exited `0` (`Compiled successfully.`, `main.10c2b963.js` `238.78 kB`, `main.2b6fbb78.css` `5.87 kB`, zero ESLint warnings).

| Scan | Target URL | Weight (MB) | Green | Formula CO₂ | CatBoost CO₂ | Score (Grade) | Delta ($\Delta\%$) | Tier / Status Label | Dynamic Reason |
| :--- | :--- | ---: | :---: | ---: | ---: | :---: | ---: | :--- | :--- |
| `#24` | `https://www.wikipedia.org/` | `0.0697` | `0` | `0.0018 g` | `0.0045 g` | `97` (`A+`) | `+149.3%` | `HIGH_VARIANCE` · `Structural Overhead Flagged (>25%)` | *CatBoost shifts +149.3% relative to the byte-only wireline formula (C = D × e × I) due to multi-feature telemetry from custom fonts (0 KB), JavaScript payload (10 KB) and CSS stylesheets (0 KB).* *(Note: absolute difference is `+0.0027 g`, within model MAE `0.003982 g`, amplified in % by tiny `0.0018 g` denominator.)* |
| `#23` | `https://open.spotify.com/` | `3.6514` | `1` | `0.0668 g` | `0.0752 g` | `54` (`D`) | `+12.7%` | `MODERATE_VARIANCE` · `Expected Script Variance (10–25%)` | *CatBoost shifts +12.7% relative to the byte-only wireline formula (C = D × e × I) due to multi-feature telemetry from custom fonts (524 KB), JavaScript payload (2.13 MB) and DOM readiness timing (5452 ms).* |
| `#39` | `https://www.youtube.com/` | `4.4746` | `1` | `0.0818 g` | `0.0889 g` | `48` (`E`) | `+8.7%` | `ALIGNED` · `Normal Range (≤10% Expected)` | *CatBoost shifts +8.7% relative to the byte-only wireline formula (C = D × e × I) due to multi-feature telemetry from JavaScript payload (3.03 MB), CSS stylesheets (486 KB) and custom fonts (42 KB).* |
| `#8` | `https://erp.sathyabama.ac.in` | `5.6116` | `0` | `0.1453 g` | `0.1517 g` | `42` (`E`) | `+4.4%` | `ALIGNED` · `Normal Range (≤10% Expected)` | *CatBoost shifts +4.4% relative to the byte-only wireline formula (C = D × e × I) due to multi-feature telemetry from JavaScript payload (4.95 MB), CSS stylesheets (640 KB) and DOM readiness timing (6098 ms).* |
| `#3` | `https://www.urbancode.in/` | `13.0775` | `0` | `0.3387 g` | `0.3568 g` | `13` (`F`) | `+5.3%` | `ALIGNED` · `Normal Range (≤10% Expected)` | *CatBoost shifts +5.3% relative to the byte-only wireline formula (C = D × e × I) due to multi-feature telemetry from page load duration (17999 ms), DOM readiness timing (15902 ms) and JavaScript payload (504 KB).* |
