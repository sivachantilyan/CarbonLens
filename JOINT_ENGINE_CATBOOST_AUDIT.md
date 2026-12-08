# Joint Forensic Audit Report: Deterministic Carbon & Score Engine + CatBoost ML Predictor

**Target Workspace:** `D:\CarbonLens`  
**Audit Scope:** Strictly read-only inspection across `backend/` and `frontend/` + live read-only 5-scan Aiven MySQL & CatBoost benchmark (no code files modified, no DB writes, no `git push`).

---

## Executive Summary & Verdict Table

| Audited Area | Verdict | Core Findings |
| :--- | :--- | :--- |
| 1. Deterministic Calculation Engine (`normalizationService.js` & Cross-Module Consistency) | **PARTIAL** | Core SWD physical constants (`0.06 kWh/GB`, `312 / 442 gCO2/kWh`, `0.15` decay), `1024^3` / `1024^2` divisors, grade thresholds (`A+`–`F`), and Green Web Foundation v3 checks (`checkGreenHosting`) are genuine and reused across backend services (`analysis.js`, `simulationService.js`, `validationService.js`). **Gaps:** `0-byte` failed scans silently score `100/100 (Grade A+)`, `SimulatorPage.js:694` parses `"98/100"` via `Number()` (`NaN`), `plainEnglishHelpers.js:4-9` uses rounded MB strings before exact bytes, and `auditReportExport.js` omits `otherBytes` on fallback. |
| 2. CatBoost ML Predictor & `decayK` Calibration (`train_catboost.py`, `predict_catboost.py`, `mlPredictorService.js`) | **PARTIAL** | Real `CatBoostRegressor` (`.cbm`) + exact `ShapValues` attributions run live (`1,214` samples: `14` deduplicated MySQL scans + `1,200` calibrated corpus, 5-fold `GroupKFold`, $R^2 = 0.9797$, $\text{MAE} = 0.003108$, $\text{RMSE} = 0.008206$). `mlPredictorService.js:376-380` calibrates `decayK` to `0.15 / ((0.06 * effectiveIntensity) / 1024)`. **Gaps:** training ground truth uses `235 / 465 gCO2/kWh` + `0.048 kWh/GB` while score calibration uses SWD `312 / 442` + `0.06`, `scoreCurveDecayK: 4.2` in `catboost_bundle.json` is unused dead metadata, and tree leaves saturate past `~7.6 MB` (`> 20 MB` pages). |
| 3. 5-Scan Cross-Engine Consistency Benchmark (Live Aiven MySQL Scans) | **PASS** | Across all 5 distinct lightweight, medium, and heavy non-zero scans, **zero directional mismatches** (`directionalMismatch: false`) occurred: higher CatBoost $\text{CO}_2$ predictions consistently produced proportionally lower Predicted Eco-Scores. |

---

## 1. Deterministic Calculation Engine Audit

### 1.1 Physical Constants, Divisors & Grade Thresholds — **PASS**
- **File:** `backend/services/normalizationService.js`
  - **Constants (`L34–L37`):**
    ```js
    const ENERGY_KWH_PER_GB = 0.06;
    const CARBON_INTENSITY_GREEN = 312;
    const CARBON_INTENSITY_STANDARD = 442;
    const SCORE_DECAY_COEFFICIENT = 0.15;
    ```
  - **Grade Thresholds (`calculateGrade`, `L39–L47`):** `>= 95` `A+`, `>= 90` `A`, `>= 80` `B`, `>= 65` `C`, `>= 50` `D`, `>= 35` `E`, `< 35` `F` (duplicated identically at `backend/routes/analysis.js:31-39` and `backend/services/dbService.js:19-27`).
  - **Calculations (`calculateSustainabilityMetrics`, `L68–L77`):**
    - Binary divisors: `totalWeightMB = safeBytes / (1024 * 1024)` (`L68`), `totalWeightGB = safeBytes / (1024 * 1024 * 1024)` (`L69`).
    - Energy & $\text{CO}_2$: `energyUsedKWh = totalWeightGB * 0.06` (`L72`), `co2RawGrams = energyUsedKWh * carbonIntensity` (`312` if green else `442`, `L73–L74`).
    - Score: `carbonScore = Math.round(100 * Math.exp(-0.15 * totalWeightMB))` (`L76`).

### 1.2 Green Web Foundation Integration & Persistence — **PASS**
- **File:** `backend/services/normalizationService.js`
  - `extractDomain(url)` (`L7–L32`) cleans whitespace, ensures `http://`, parses `URL.hostname`, and strips `^www\.`.
  - `isLocalOrPrivateHost(domain)` (`L49–L59`) checks `localhost`, `127.0.0.1`, `::1`, `*.local`, `10.*`, `192.168.*`.
  - `checkGreenHosting(url)` (`L102–L125`) skips local/private hosts (`L105–L107`), requests `https://api.thegreenwebfoundation.org/api/v3/greencheck/${domain}` with `timeout: 2500` (`L113–L118`), strictly maps `response.data && response.data.green === true` (`L120`), and falls back cleanly to `false` on timeout/network failure (`L121–L124`).
- **Persistence:** `backend/routes/analysis.js:203-222` executes `checkGreenHosting` alongside Playwright and stores `is_green_host` (`1 | 0`) via `backend/services/dbService.js:184`. Controlled-site experiments pass `{ isGreenHost: false }` (`backend/services/validationService.js:204`, stored via `v2DbService.js:482`).

### 1.3 Edge Cases & Cross-Module Consistency — **PARTIAL**
1. **`0-byte` Failed/Blocked Scans Score as `100/100 (Grade A+)` (`FAIL`):**
   - `calculateSustainabilityMetrics({ totalBytes: 0 })` (`normalizationService.js:66-77`) yields `energyUsedKWh = 0`, `co2EstimateGrams = 0`, `carbonScore = 100`, `grade = 'A+'`.
   - `backend/services/analysisService.js:170-253`, `backend/routes/analysis.js:207-241`, `frontend/src/components/AnalysisSummary.js:102-131` (via `plainEnglishHelpers.js:74-78`), and `backend/services/simulationService.js:242-259` do not reject or flag `0-byte` captures as failed scans (`train_catboost.py:249, 295` is the only check excluding `page_size <= 0`).
2. **Heavy Pages (`> 20 MB`):**
   - Deterministic `carbonScore` drops to `5` (`Grade F`) at `20 MB` and saturates at `0` (`Grade F`) past `~35.32 MB`; energy and $\text{CO}_2$ continue scaling linearly.
3. **Frontend / Export Drift Found:**
   - `frontend/src/pages/SimulatorPage.js:694-702` checks `Number(selectedBaselineSummary.analysis?.PHASE_2_ENVIRONMENTAL_RECONSTRUCTION?.RECONSTRUCTED_METRICS?.CARBON_EFFICIENCY_SCORE)` against `>= 95`; because that field is formatted `"98/100"` (`analysis.js:150`), `Number("98/100")` returns `NaN`, preventing `isNearOptimal` from triggering for non-`/optimized` URLs.
   - `frontend/src/utils/plainEnglishHelpers.js:4-9` (`describePageWeight`) evaluates rounded 2-decimal `mb != null` before exact `bytes != null` when `AnalysisSummary.js:98-101` passes both.
   - `frontend/src/utils/auditReportExport.js:89-96, 128-149` reconstructs asset rows from 2-decimal `RAW_WEIGHT` strings when `simulationResult` is omitted (dropping sub-`0.01 MB` precision and omitting `otherBytes`), uses falsy `||` instead of `??` for `0` values, and recomputes savings from 4-decimal fields instead of reading `simulationResult.comparison.co2SavedGrams`.

---

## 2. CatBoost ML Predictor & `decayK` Calibration Audit

### 2.1 Bundle & Training Verification — **PASS**
- `backend/ml_models/catboost_bundle.json`: `engine: "catboost"` (`L4`), `status: "ACTIVE"` (`L6`), `cbmModelPath: "backend/ml_models/catboost_carbon_v1.cbm"` (`L9`), `totalSamples: 1214` (`realDbSamples: 14`, `calibratedBenchmarkSamples: 1200`, `uniqueDomainGroups: 314`, `L36–L43`), 5-fold `GroupKFold`, `R2: 0.9797`, `MAE: 0.003108`, `RMSE: 0.008206` (`L50–L57`).
- `backend/ml/train_catboost.py`: Deduplicates live MySQL scans by domain (`L258–L289`), generates `1,200` deterministic-seed (`42`) samples across `300` corpus domains (`L306–L438`), trains `CatBoostRegressor(iterations=400, depth=6, learning_rate=0.05)` using 5-fold `GroupKFold` (`L453–L481`), and saves `catboost_carbon_v1.cbm`.
- `backend/ml/predict_catboost.py`: Loads `catboost_carbon_v1.cbm` (`L49–L54`), evaluates `model.predict(pool)` (`L61–L62`), and extracts additive `ShapValues` (`L64–L66`).

### 2.2 Score Calibration (`mlPredictorService.js:376-382`) & Extrapolation — **PARTIAL**
- **Calibrated Equivalence (`PASS` under SWD):**
  ```js
  // backend/services/mlPredictorService.js:376-382
  const effectiveIntensity = Number(features?.is_green_host) === 1 ? 312 : 442;
  const decayK = 0.15 / ((0.06 * effectiveIntensity) / 1024);
  const predictedCarbonScore = Math.max(
      0,
      Math.min(100, Math.round(100 * Math.exp(-decayK * predictedCo2Grams)))
  );
  ```
  Mathematically, $\text{decayK} \times \text{co2} = 0.15 \times W_{\text{MB}}$ whenever $\text{co2}$ equals the SWD deterministic byte estimate (`decayK ≈ 8.205128` green / `5.791855` standard).
- **Intensity & Scale Gaps:**
  1. `train_catboost.py:191, 211` trains ground-truth $\text{CO}_2$ using `0.048 kWh/GB` and `235 / 465 gCO2e/kWh` (+ JS CPU, CSS, render duration, request concurrency, and TTFB energy), whereas `decayK` maps predicted $\text{CO}_2$ to score using SWD `0.06` and `312 / 442`. Meanwhile `"scoreCurveDecayK": 4.2` in `catboost_bundle.json:34` is unused dead metadata.
  2. Synthetic corpus page weights stop at `7,600 KB` (`~7.42 MB`, `train_catboost.py:361`), and timing terms clamp at `15s` / `12s` / `5s` (`L186–L188`). Decision-tree ensembles cannot extrapolate linearly beyond training support, so `> 20 MB` pages saturate in the rightmost leaf and get inflated Eco-Scores. `total_bytes === 0` is also not rejected in `v2Ml.js:74-100`.

---

## 3. Live 5-Scan Cross-Engine Benchmark (14 Unique Non-Zero Hosts) — **PASS**

| Scan | Target URL | Weight (MB) | Green Host | Deterministic CO₂ / Score (Grade) | CatBoost CO₂ / Score (Grade) | Delta ($\Delta\%$) | Mismatch? | Top 3 Shapley Drivers ($\text{gCO}_2\text{e}$ shift) |
| :--- | :--- | ---: | :---: | :--- | :--- | ---: | :---: | :--- |
| `#24` | `https://www.wikipedia.org/` | `0.0697` | `0` | `0.0018 g` · `99/100` (`A+`) | `0.0248 g` · `87/100` (`B`) | `+1274.0%` | No | `dom_content_loaded_ms` (`+0.012617`), `total_bytes` (`-0.009458`), `is_green_host` (`+0.009135`) |
| `#7` | `https://neetcode.io` | `0.7567` | `0` | `0.0196 g` · `89/100` (`B`) | `0.0401 g` · `79/100` (`C`) | `+104.6%` | No | `dom_content_loaded_ms` (`+0.011995`), `is_green_host` (`+0.011537`), `total_bytes` (`-0.011114`) |
| `#23` | `https://open.spotify.com/` | `3.6514` | `1` | `0.0668 g` · `58/100` (`D`) | `0.0767 g` · `53/100` (`D`) | `+14.9%` | No | `is_green_host` (`-0.025893`), `dom_content_loaded_ms` (`+0.014862`), `total_bytes` (`+0.008197`) |
| `#8` | `https://erp.sathyabama.ac.in` | `5.6116` | `0` | `0.1453 g` · `43/100` (`E`) | `0.2038 g` · `31/100` (`F`) | `+40.2%` | No | `total_bytes` (`+0.030913`), `page_weight_mb` (`+0.026534`), `is_green_host` (`+0.024726`) |
| `#3` | `https://www.urbancode.in/` | `13.0775` | `0` | `0.3387 g` · `14/100` (`F`) | `0.3738 g` · `11/100` (`F`) | `+10.4%` | No | `total_bytes` (`+0.041059`), `page_weight_mb` (`+0.04081`), `is_green_host` (`+0.039017`) |

---

## Recommended Calibration & Consistency Fixes

1. **Guard `0-byte` Captures:** Flag or reject `totalBytes === 0` in `analysisService.js` / `analysis.js` and `total_bytes <= 0` in `v2Ml.js` / `mlPredictorService.js` instead of scoring empty responses as `100/100 Grade A+` or feeding them to CatBoost.
2. **Fix `SimulatorPage.js:694`:** Use `parseScoreNumber(...)` instead of `Number("98/100")` so `isNearOptimal` works cleanly.
3. **Unify Rounding & `otherBytes` Handling:** In `plainEnglishHelpers.js:4-9`, prefer exact `bytes` over 2-decimal `mb`; in `auditReportExport.js`, read `simulationResult.comparison` directly, preserve `otherBytes`, and replace `||` with `??` for `0` numeric values; reuse `calculateGrade` from `normalizationService.js` in `analysis.js` and `dbService.js`.
4. **Heavy-Page Guardrail & Metadata Cleanup:** Remove unused `scoreCurveDecayK: 4.2` from `catboost_bundle.json` / `train_catboost.py`, and either expand the corpus upper bound past `7.6 MB` (`25–30 MB`) or flag out-of-distribution `> maxTrainingBytes` requests in `mlPredictorService.js`.
