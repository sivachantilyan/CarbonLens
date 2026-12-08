# CarbonLens 2.0 — Comprehensive End-of-Day Full-Stack Forensic Audit Report

**Audit Date:** 2026-11-30  
**Scope:** Strictly read-only forensic audit across `D:\CarbonLens\backend`, `D:\CarbonLens\frontend`, `frontend/build`, and live read-only API verification on `http://localhost:5000`. Zero application source files were modified, zero records were written to Aiven MySQL, and no `git push` was performed.

---

## 1. Module-by-Module Audit Scorecard

| Module | Subsystem / Audit Target | Status | Primary Evidence (Files & Lines) |
|---|---|---|---|
| **Module 1** | SWD Deterministic Math, GWF v3, `0-byte` (`422`), `calculateGrade`, View Persistence, Report Header & Dynamic Green Hosting Savings | **PASS** *(minor polish & SSRF gap)* | [`normalizationService.js`](backend/services/normalizationService.js#L34-L125), [`analysisService.js`](backend/services/analysisService.js#L149-L326), [`analysis.js`](backend/routes/analysis.js#L108-L318), [`ScanReportView.js`](frontend/src/components/ScanReportView.js#L379-L438), [`AnalysisSummary.js`](frontend/src/components/AnalysisSummary.js#L107-L179), [`ViewModeContext.js`](frontend/src/context/ViewModeContext.js#L3-L22) |
| **Module 2** | What-If Optimization Simulator (`simulationService.js`, `v2Simulations.js`, `SimulatorPage.js`) | **PARTIAL** | [`simulationService.js`](backend/services/simulationService.js#L174-L546), [`v2Simulations.js`](backend/routes/v2Simulations.js#L1-L190), [`ActiveScanContext.js`](frontend/src/context/ActiveScanContext.js#L6-L15), [`SimulatorPage.js`](frontend/src/pages/SimulatorPage.js#L429-L1456) |
| **Module 3** | AI Sustainability Agent (`v2Agent.js`, `sustainabilityAgentService.js`, `AiAgentPage.js`, `backend/.env`) | **PARTIAL / FAIL on `.env` Model ID** | [`backend/.env`](backend/.env#L15-L17), [`v2Agent.js`](backend/routes/v2Agent.js#L1-L145), [`sustainabilityAgentService.js`](backend/services/sustainabilityAgentService.js#L21-L717), [`AiAgentPage.js`](frontend/src/pages/AiAgentPage.js#L50-L519) |
| **Module 4** | `.zip` Website Optimizer & Before/After Validation (`optimizationService.js`, `validationService.js`, `OptimizationPage.js`, `ValidationPage.js`) | **PARTIAL** | [`optimizationService.js`](backend/services/optimizationService.js#L226-L1242), [`v2Optimization.js`](backend/routes/v2Optimization.js#L28-L430), [`validationService.js`](backend/services/validationService.js#L54-L415), [`v2Validation.js`](backend/routes/v2Validation.js#L45-L208), [`OptimizationPage.js`](frontend/src/pages/OptimizationPage.js#L175-L1249), [`ValidationPage.js`](frontend/src/pages/ValidationPage.js#L315-L410) |
| **Module 5** | Supervised CatBoost ML Predictor (`train_catboost.py`, `predict_catboost.py`, `catboost_bundle.json`, `mlPredictorService.js`, `v2Ml.js`, `MlPredictorPage.js`) | **PASS** *(minor UI/ops polish)* | [`train_catboost.py`](backend/ml/train_catboost.py#L63-L471), [`predict_catboost.py`](backend/ml/predict_catboost.py#L49-L102), [`catboost_bundle.json`](backend/ml_models/catboost_bundle.json#L1-L185), [`mlPredictorService.js`](backend/services/mlPredictorService.js#L169-L537), [`v2Ml.js`](backend/routes/v2Ml.js#L17-L120), [`MlPredictorPage.js`](frontend/src/pages/MlPredictorPage.js#L139-L714) |
| **Module 6** | Audit Report Export (`auditReportExport.js`, `plainEnglishHelpers.js`), SQL Security (`dbService.js`, `v2DbService.js`, `server.js`) & `frontend/build` | **PARTIAL** | [`auditReportExport.js`](frontend/src/utils/auditReportExport.js#L33-L265), [`plainEnglishHelpers.js`](frontend/src/utils/plainEnglishHelpers.js#L3-L174), [`v2DbService.js`](backend/services/v2DbService.js#L14-L585), [`dbService.js`](backend/services/dbService.js#L110-L330), [`server.js`](backend/server.js#L26-L130), [`asset-manifest.json`](frontend/build/asset-manifest.json#L1-L13) |

---

## 2. Detailed Module-by-Module Forensic Findings

### Module 1: Live Website Carbon & SEO Audit — **PASS** *(with SSRF & edge-case gaps)*
* **SWD Physical Constants & Binary Divisor (`PASS`):** [`normalizationService.js:34-37, 68-76`](backend/services/normalizationService.js#L34-L76) uses exact constants `ENERGY_KWH_PER_GB = 0.06`, `CARBON_INTENSITY_GREEN = 312`, `CARBON_INTENSITY_STANDARD = 442`, `SCORE_DECAY_COEFFICIENT = 0.15`, and binary GB conversion `safeBytes / (1024 * 1024 * 1024)`.
* **Green Web Foundation v3 (`PASS`):** [`normalizationService.js:102-125`](backend/services/normalizationService.js#L102-L125) queries `https://api.thegreenwebfoundation.org/api/v3/greencheck/${domain}` with a `2500 ms` timeout, short-circuits local hosts, and safely falls back to `false` on HTTP/network errors.
* **`0-Byte` Capture Rejection & Shared `calculateGrade` (`PASS`):** [`analysisService.js:252`](backend/services/analysisService.js#L252) flags `emptyCapture: metrics.totalBytes <= 0`, and [`analysis.js:200-205`](backend/routes/analysis.js#L200-L205) rejects empty captures with HTTP `422` (`EMPTY_CAPTURE`) before normalization or DB storage. Shared `calculateGrade` ([`normalizationService.js:39-47`](backend/services/normalizationService.js#L39-L47)) is imported directly in `analysis.js:7, 108` and `dbService.js:3, 85`.
* **Report Header Banner Layout (`PASS`):** [`ScanReportView.js:379-438`](frontend/src/components/ScanReportView.js#L379-L438) aligns `"Website Sustainability & SEO Audit"` on a single desktop line (`lg:whitespace-nowrap`, `lg:max-w-lg`) opposite a non-wrapping Title Case 5-button toolbar (`Run SEO Audit` / `Re-run SEO Audit`, `Export Report`, `AI Agent`, `Simulator`, `New Scan`).
* **Dynamic Green Hosting Annual CO₂ Copy (`PASS` for math / `PARTIAL` null guard):** [`AnalysisSummary.js:107-124, 171-179`](frontend/src/components/AnalysisSummary.js#L107-L179) dynamically calculates 100k/mo annual kg CO₂ savings using `130 / 442` (`Saves ~X kg CO2/yr (29% less) on green hosting`) for Standard Grid and `130 / 312` (`Already saving ~X kg CO2/yr (29% below standard grid)`) for Verified Green. *Minor edge case:* `Number(null)` coerces to `0` at line 107 if `CO2_ESTIMATE_GRAMS` is `null`.
* **Simple vs. Detailed Persistence (`PASS`):** [`ViewModeContext.js:3, 7-22`](frontend/src/context/ViewModeContext.js#L3-L22) persists `"carbonlens_view_mode"` in `localStorage` across routes, scans, and page reloads, wired through [`Navbar.js`](frontend/src/components/Navbar.js#L107-L134).
* **Security & Error Gaps Found:**
  * [`analysisService.js:279-326`](backend/services/analysisService.js#L279-L326) (`analyzeUrlSeoSuite`): Unlike `analyzeUrlPerformanceOnly` (`L152-L168`), Playwright `page.goto()` lacks a `page.route('**/*', ...)` `validatePublicHttpUrl` hook to block HTTP redirects to internal/loopback/metadata IPs.
  * [`analysis.js:313-316`](backend/routes/analysis.js#L313-L316) returns `DIAGNOSTIC_EXCEPTION` on `500`, whereas [`apiError.js:31`](frontend/src/utils/apiError.js#L31) only extracts `error` / `message`.

---

### Module 2: What-If Optimization Simulator — **PARTIAL**
* **Simulation Math & Non-Double-Counting (`PASS`):** [`simulationService.js:174-546`](backend/services/simulationService.js#L174-L546) imports shared SWD constants and `calculateGrade` via `calculateSustainabilityMetrics`, compounds category reductions multiplicatively, isolates Scenario D (`resourceLoadingOptimizationPct`) to `otherBytes`, enforces exact byte reconciliation (`reconciliationVerified`), and computes 8-decimal `energySavedKWh` (`L539`) and 6-decimal `co2SavedGrams` (`L541`).
* **Near-Optimal Handling (`PASS`):** [`ActiveScanContext.js:6-15`](frontend/src/context/ActiveScanContext.js#L6-L15) `parseScoreNumber("98/100")` cleanly extracts `98`, and [`SimulatorPage.js:694-702, 742-748`](frontend/src/pages/SimulatorPage.js#L694-L748) evaluates `isNearOptimal` (`baseScore >= 95` or `/optimized`) and shows the near-optimal advisory banner. Presets (`quick`, `balanced`, `aggressive`) and individual sliders interactively update configuration state (`L442-L459`).
* **Gaps Found:**
  * [`SimulatorPage.js:947-956`](frontend/src/pages/SimulatorPage.js#L947-L956) subtracts 4-decimal `co2EstimateGrams` values instead of reading exact `result.comparison.co2SavedGrams` / `energySavedKWh` (unlike [`auditReportExport.js:154-166`](frontend/src/utils/auditReportExport.js#L154-L166)).
  * `loadSelectedScan` ([`SimulatorPage.js:434`](frontend/src/pages/SimulatorPage.js#L434)) silently swallows errors (`catch (_) {}`); switching scans overwrites `simulateGreenHosting` without resetting `activePreset` (`L429-L433`); clicking `View` on a saved simulation drops `comparisonSuite` (`L1438-L1456`).

---

### Module 3: AI Sustainability Agent — **PARTIAL / FAIL on Active Model Config**
*(Implemented in [`v2Agent.js`](backend/routes/v2Agent.js), [`sustainabilityAgentService.js`](backend/services/sustainabilityAgentService.js), and [`AiAgentPage.js`](frontend/src/pages/AiAgentPage.js).)*
* **Active Gemini Model ID (`FAIL` — High Priority):** [`backend/.env:17`](backend/.env#L17) configures `AI_MODEL=gemini-4-carbon` against `AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/` (`L16`), and `'gemini-4-carbon'` is hardcoded as the fallback literal in `sustainabilityAgentService.js:21`, `server.js:21`, `recommendations.js:9`, `seoRecommendations.js:101`, and `AiAgentPage.js:306`. Live calls fail (and `task-1412.log` also showed `429 RateLimitError` on advice calls), causing the deterministic telemetry fallback engine to trigger.
* **Scan Grounding & Fallback Architecture (`PASS`):** [`v2Agent.js:26-103`](backend/routes/v2Agent.js#L26-L103) and [`sustainabilityAgentService.js:55-717`](backend/services/sustainabilityAgentService.js#L55-L717) ground prompts in verified MySQL telemetry (`getRawAnalysisRow`), enforce strict JSON schema validation (`validateAgentResponse`, `L413-L506`), block `0-byte` scans from hitting Gemini (`L689-L695`), and label rule-based fallback output transparently (`provenance: 'RULE-BASED'`, `generationMode: 'deterministic_fallback'`).
* **Frontend Wiring (`PARTIAL`):** [`AiAgentPage.js`](frontend/src/pages/AiAgentPage.js#L50-L519) grounds views via `scanEvidence`, supports Simple/Detailed view toggles and `"Analyze Scan"` / `"Re-run Fresh Analysis"`, but offers scan-triggered structured audits only (no free-form chat/prompt box), and scan `<select>` `onChange` (`L244-L253`) filters out saved fallback reports.

---

### Module 4: `.zip` Website Optimizer & Before/After Validation — **PARTIAL**
*(Implemented in [`optimizationService.js`](backend/services/optimizationService.js), [`v2Optimization.js`](backend/routes/v2Optimization.js), [`validationService.js`](backend/services/validationService.js), [`v2Validation.js`](backend/routes/v2Validation.js), [`OptimizationPage.js`](frontend/src/pages/OptimizationPage.js), and [`ValidationPage.js`](frontend/src/pages/ValidationPage.js).)*
* **Real `.zip` Compression & Bundling (`PASS` with hardening gaps):** [`optimizationService.js:961-1242`](backend/services/optimizationService.js#L961-L1242) performs genuine asset compression using `sharp` (PNG/JPEG/WebP), `svgo`, `clean-css`, `terser`, and `html-minifier-terser` (`loading="lazy"` injection), enforces zip-slip/symlink/executable checks (`MAX_FILES=1000`, `MAX_UNCOMPRESSED_BYTES=100 MB`), and serves authenticated ZIP bundles via `GET /api/v2/optimization/runs/:id/download`.
* **Playwright Validation & Persistence (`PASS`):** [`validationService.js:262-415`](backend/services/validationService.js#L262-L415) executes repeated uncached Chromium scans (`mean`, `stdDev`, `min`, `max`, zero-safe percentage deltas), persists runs transactionally in [`v2DbService.js:412-496`](backend/services/v2DbService.js#L412-L496), and exports CSV/JSON reports.
* **Security & Functional Gaps Found:**
  * **[HIGH Security]** [`server.js:46, 128-130`](backend/server.js#L46) mounts `/controlled-site/runs` without authentication or origin isolation while Helmet CSP includes `'unsafe-inline'`, creating an unauthenticated file exposure (IDOR) and same-origin Stored XSS vector on the API origin.
  * **[MEDIUM]** `v2Optimization.js:39` uses `!nameOk && !mimeOk` instead of `||`; `optimizationService.js:1020` calls `entry.getData()` before checking uncompressed size (ZIP bomb risk); `optimizationService.js:1121-1126` uses regex comment stripping as a fallback if Terser throws; `GET /site-status` (`v2Optimization.js:67`) can pick a `zip_upload` run instead of a controlled demo run; `OptimizationPage.js:1244-1249` expects `op.originalFile`/`op.optimizedFile`/`op.operation` rather than `op.file`/`op.action` returned by `optimizeUploadedZip`.

---

### Module 5: Supervised CatBoost ML Predictor — **PASS**
* **Artifact & Bundle Verification (`PASS`):**
  * `backend/ml_models/catboost_carbon_v1.cbm` verified present and non-empty (`453,680` bytes).
  * [`catboost_bundle.json`](backend/ml_models/catboost_bundle.json#L1-L185): `engine: "catboost"`, `version: "v2.0.0-cbm"`, `1,214` samples (`14` real deduplicated DB scans + `1,200` calibrated corpus samples across `314` unique domain groups), 5-fold `GroupKFold`, `R2 = 0.9973`, `MAE = 0.003982`, `RMSE = 0.008576`, 21 non-zero tree feature importances.
  * [`train_catboost.py:172-205, 302-471`](backend/ml/train_catboost.py#L172-L471) spans `50 KB – 30,000 KB`, computes ground-truth CO₂ from the multi-factor physical energy formula anchored on SWD `0.06 kWh/GB` (`312`/`442`), and enforces `GroupKFold` without URL leakage.
  * [`predict_catboost.py:49-102`](backend/ml/predict_catboost.py#L49-L102) loads `.cbm` directly (no silent Ridge fallback) and extracts exact per-prediction Shapley values (`ShapValues`).
* **Score Calibration, Guards & Read-Only DB Semantics (`PASS`):** [`mlPredictorService.js:461-537`](backend/services/mlPredictorService.js#L461-L537) implements `decayK = 0.15 / ((0.06 * effectiveIntensity) / 1024)`, rejects `total_bytes <= 0` with HTTP `400` ([`v2Ml.js:98-102`](backend/routes/v2Ml.js#L98-L102)), builds structured `consistencyAnalysis`, and executes strictly read-only MySQL lookups (`getRawAnalysisRow`).
* **Live Endpoint Verification (`http://localhost:5000`, executed `2026-11-30`):**
  * `GET /api/v2/ml/status` -> HTTP `200` (`ACTIVE`, `catboost`, `v2.0.0-cbm`, `R2: 0.9973`, `MAE: 0.003982`, `sampleCount: 1214`).
  * `GET /api/v2/agent/reports?limit=3`, `/api/v2/simulations?limit=3`, `/api/v2/optimization/runs?limit=3`, `/api/v2/validation/experiments?limit=3` -> all HTTP `200`.
  * `POST /api/v2/ml/predict` with `{ features: { total_bytes: 0 } }` -> HTTP `400`: `"Cannot run ML prediction on a 0-byte scan (total_bytes must be > 0). Re-run the scan on an accessible URL."`

| Scan ID | URL | Green Host | Baseline Formula CO₂ / Score | CatBoost `.cbm` CO₂ / Score | Consistency Delta & Tier | Top Shapley Drivers |
|---:|---|---:|---|---|---|---:|
| **#40** | `https://www.instagram.com/` (`2.79 MB`) | `0` | `0.0722 g` (`66 / 100`) | `0.0718 g` (`66 / 100`, Grade `C`) | **`-0.5%`** · `ALIGNED` (`Normal Range (≤10% Expected)`) | `image_bytes` (`-0.0142`), `total_bytes` (`-0.0140`), `is_green_host` (`+0.0120`) |
| **#39** | `https://www.youtube.com/` (`4.47 MB`) | `1` | `0.0818 g` (`51 / 100`) | `0.0889 g` (`48 / 100`, Grade `E`) | **`+8.7%`** · `ALIGNED` (`Normal Range (≤10% Expected)`) | `is_green_host` (`-0.0190`), `script_bytes` (`+0.0162`), `image_bytes` (`-0.0160`) |
| **#3** | `https://www.urbancode.in/` (`13.08 MB`) | `0` | `0.3387 g` (`14 / 100`) | `0.3568 g` (`13 / 100`, Grade `F`) | **`+5.3%`** · `ALIGNED` (`Normal Range (≤10% Expected)`) | `image_bytes` (`+0.0614`), `page_load_time_ms` (`+0.0518`), `total_bytes` (`+0.0445`) |

*All 3 scans show tight deltas (`-0.5%`, `+8.7%`, `+5.3%`) and exact inverse directional consistency between `predictedCo2Grams` and `predictedCarbonScore`.*

* **Frontend UI Note (`PARTIAL` polish):** [`MlPredictorPage.js`](frontend/src/pages/MlPredictorPage.js#L139-L714) displays `topFeatureDrivers` cards in Simple mode (`L602-L640`) but omits that dedicated top-drivers highlight block in Detailed mode (showing global `featureImportances` + schema-ordered 21-row table), and triggers auto-predict on mount even if `history[0]` is a `0-byte` scan.

---

### Module 6: PDF Audit Report Export, SQL Security & Production Build — **PARTIAL**
* **Exact Byte Precision, `Other Files` & `??` Guards (`PASS` in export, `PARTIAL` in helpers):**
  * [`auditReportExport.js:58-183`](frontend/src/utils/auditReportExport.js#L58-L183) reads exact `totalBytes` with `1024^3` binary GB math, includes `Other Files` (`otherBytes`) across `simulationResult.baseline`, `rawScrapedData`, and legacy signature residual branches, and uses `??` / `!= null` cleanly so `0` values are never dropped.
  * *Gap in helper:* [`plainEnglishHelpers.js:40-41`](frontend/src/utils/plainEnglishHelpers.js#L40-L41) lacks a null check before `Number(co2Grams)`, coercing `null` to `0`.
* **Export Feature Completeness (`FAIL` for ML/SEO, `PARTIAL` for Simulation):**
  * [`auditReportExport.js:33-39, 196-265`](frontend/src/utils/auditReportExport.js#L33-L265) includes simulation savings deltas, **but** omits simulated target score/grade from Executive Summary, lacks ML (`CatBoost`) and SEO audit sections completely (`ScanReportView.js:403` does not pass `seo`), and renders 4 hardcoded bullets in Section 4 (`L256-L262`) rather than AI/SEO recommendations.
* **SQL Parameterization & Route Security (`PARTIAL`):**
  * `INSERT`/`UPDATE`/`WHERE` clauses in [`dbService.js`](backend/services/dbService.js#L141-L330) and [`v2DbService.js`](backend/services/v2DbService.js#L134-L585) use parameterized `?` placeholders.
  * However, `LIMIT ${safeLimit}` in 5 functions (`v2DbService.js:200, 267, 389, 557`, `dbService.js:250`) interpolates `Number(limit)` without `Math.trunc()`, so float query strings like `?limit=5.5` trigger SQL syntax errors (`500`).
  * [`routes/auth.js:20-55`](backend/routes/auth.js#L20-L55) lacks string/format validation on `/register` and `/login`, causing non-string/missing fields to trigger `500` in `bcrypt`.
* **Production Build (`PASS`):** `npm.cmd run build` in `D:\CarbonLens\frontend` exited with code `0` (`Compiled successfully.`, zero ESLint warnings/errors), verified via [`asset-manifest.json`](frontend/build/asset-manifest.json#L1-L13) (`main.5f090ed9.js` `238.98 kB` gzip, `main.c415caed.css` `5.93 kB` gzip).

---

## 3. Prioritized Tomorrow Work Plan (High / Medium / Low)

### High Priority (Fix First)
1. **Replace Invalid Gemini Model ID (`backend/.env:17` & fallback constants):**
   - Change `AI_MODEL=gemini-4-carbon` in `backend/.env` to a valid Gemini OpenAI-compatible model ID (e.g., `gemini-2.5-flash`) and remove `'gemini-4-carbon'` defaults from `sustainabilityAgentService.js:21`, `server.js:21`, `recommendations.js:9`, `seoRecommendations.js:101`, and `AiAgentPage.js:306`.
2. **Lock Down `/controlled-site/runs` Static Preview Route (`backend/server.js:46, 128-130`):**
   - Require user auth or HMAC-signed preview tokens with ownership checks, and enforce `Content-Security-Policy: sandbox allow-scripts` (without `allow-same-origin`) or a separate preview origin so uploaded `.zip` HTML/JS cannot perform same-origin API requests.
3. **Add Auth Input Validation (`backend/routes/auth.js:20-55`):**
   - Validate `name`, `email`, and `password` types/lengths upfront with HTTP `400` responses before `bcrypt` calls.

### Medium Priority (Reliability, Security & Calculation Parity)
4. **Close Remaining SSRF Vectors (`backend/services/analysisService.js:149, 279-326`):**
   - Attach the `page.route('**/*', ...)` `validatePublicHttpUrl` hook to Playwright inside `analyzeUrlSeoSuite`, and pass `allowControlledLocal` as an explicit boolean option rather than matching `url.includes('/controlled-site')`.
5. **Harden `.zip` Upload & Fix Optimizer Execution Log (`backend/routes/v2Optimization.js:39, 67`, `backend/services/optimizationService.js:1020-1024, 1121-1126`, `frontend/src/pages/OptimizationPage.js:1244-1249`):**
   - Fix `!nameOk && !mimeOk` to `!nameOk || !mimeOk` (+ ZIP magic-byte verification), bound decompression before buffering `entry.getData()`, drop the regex JS minification fallback, filter `GET /site-status` to non-`zip_upload` runs, and map `op.file`/`op.action` in `OptimizationPage.js`.
6. **Add Error Listener to CatBoost Worker & Guard `/ml/train` + Heavy Routes (`backend/services/mlPredictorService.js:169-218`, `backend/routes/v2Ml.js:25-39`, `backend/server.js:118`):**
   - Attach `proc.on('error', ...)` in `ensureCatBoostWorker()`, add an in-process mutex + atomic file rename to `/ml/train`, and apply `heavyScanLimiter` to `/ml/train`, `/optimization/run`, `/optimization/measure-browser`, `/agent/analyze`, and `/recommendations`.
7. **Integer-Cast `LIMIT` Queries & Fix Null Coercion (`v2DbService.js`, `dbService.js`, `AnalysisSummary.js:107`, `plainEnglishHelpers.js:40`):**
   - Use `Math.trunc` + bound `?` parameters for `LIMIT`, and check `co2Grams != null && co2Grams !== ""` before `Number(...)`.
8. **Align Simulator CO₂ Savings & Error Handling (`SimulatorPage.js:434, 947-956`):**
   - Read `result.comparison.co2SavedGrams` / `energySavedKWh` directly, surface `loadSelectedScan` errors, and keep `activePreset` synchronized when changing baseline scans.
9. **Integrate SEO, ML & Dynamic Actions into `auditReportExport.js` (`ScanReportView.js:403`, `MlPredictorPage.js`):**
   - Pass `seo` (and optional `mlPrediction`) into `downloadCarbonAuditReport`, render simulated post-optimization target metrics in Executive Summary, and populate Section 4 from AI/SEO recommendations.

### Low Priority (UI/UX & Telemetry Polish)
10. **Polish ML & Validation Views:** Render `topFeatureDrivers` summary cards in `MlPredictorPage.js` Detailed mode (`L601-L714`), avoid auto-predicting when `history[0]` is a `0-byte` scan (`L139-L145`), simplify technical labels in Simple mode (`C = D × e × I`, snake_case chart labels), and guard double-negative `--X%` formatting in `ValidationPage.js:330, 344, 358, 402`.
11. **Clean Up Remaining Minor Gaps:** Surface `DIAGNOSTIC_EXCEPTION` in `apiError.js:31`, keep `fallbackReason` untruncated in `v2DbService.js:158` (`TEXT` column), escape CSV formulas in `validationService.js:342`, exclude validation localhost repetitions from `/analysis/history`, include `Other Files` in `AnalysisSummary.js` asset charts, and update stale JSDoc in `v2Ml.js:15, 23`.
