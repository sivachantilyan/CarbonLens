# CarbonLens 2.0 — Comprehensive A-to-Z Full-Stack Audit & Scorecard (Verified Run)

**Audit Timestamp:** 2026-12-02  
**Audit Scope:** Strictly read-only forensic inspection across all 10 engineering domains (`backend/`, `frontend/`, `ml_models/`, Aiven MySQL telemetry, `frontend/build`, and live `http://localhost:5000` API probes) following the latest remediation cycle. Zero source files were modified and zero database records were altered.  
**Composite Score:** **`86.5 / 100 (Grade B+)`** — Production-grade physics, ML, security, and live Gemini execution; remaining deductions come strictly from cross-module wiring edge cases and UI polish bugs listed below.

---

## 1. Executive Scorecard Summary

| # | Audit Domain | Weight | Score | Grade | Status & Key Evidence |
|---|---|---:|---:|:---:|---|
| **A** | **SWD Carbon & Eco-Score Physics Engine** | 12% | **11.5 / 12** | **A+** | Exact `0.06 kWh/GB`, `312/442`, `0.15` decay, `1024^3`, `calculateGrade()`, `plainEnglishHelpers.js` null guard |
| **B** | **Playwright Live Telemetry & WAF / `0-Byte` Guards** | 12% | **10.5 / 12** | **A-** | `422 EMPTY_CAPTURE`, realistic desktop context + retry, SSRF guard on perf & SEO scans, DB cleanup verified |
| **C** | **Green Web Foundation & Hosting Migration Intelligence** | 8% | **7.5 / 8** | **A** | GWF v3, dynamic `kg CO2/yr` savings, `VERIFIED_GREEN_PROVIDERS` catalog in backend + UI + AI prompt |
| **D** | **Supervised CatBoost ML Predictor & Shapley Explainability** | 15% | **14.0 / 15** | **A+** | `R² = 0.9973`, `MAE = 0.003982 g`, `1,214` samples (`5-fold GroupKFold`), live `.cbm` + Shapley verified (`HTTP 200`) |
| **E** | **What-If Optimization Simulator** | 10% | **9.0 / 10** | **A** | Multiplicative compounding, `reconciliationVerified`, `result.comparison` UI parity, error surfacing |
| **F** | **AI Sustainability Agent (Gemini Integration & Fallback)** | 10% | **8.5 / 10** | **B+** | Live `gemini-3-flash-preview` verified (`HTTP 200`, `provenance: "AI-GENERATED"`, `4` recs), schema validator + fallback |
| **G** | **`.zip` Website Optimizer & Dashboard Fallback UX** | 10% | **8.0 / 10** | **B** | Real `Sharp`/`SVGO`/`CleanCSS`/`Terser` pipeline, inline Dashboard `.zip` + WAF fallback, demo UI removed, `allZip: true` |
| **H** | **PDF Audit Report Export & Multi-Module Parity** | 8% | **5.5 / 8** | **C+** | `otherBytes`, `??` guards, target cards, dynamic Section 4 & SEO/ML table; `ML_PREDICTION` never populated from scan view |
| **I** | **Application Security, SSRF, ZIP-Bomb & Auth Hardening** | 10% | **8.5 / 10** | **A-** | Live `401`/`403` + `RUNS_SANDBOX_CSP` on `/controlled-site/runs`, auth `400`, parameterized `?` SQL + `Math.trunc` `LIMIT` |
| **J** | **Verdant UI/UX Consistency & Production Build Health** | 5% | **3.5 / 5** | **B-** | Clean `npm.cmd run build` (`0` errors / `0` ESLint warnings); `ValidationPage` `--X%` & `MlPredictorPage` view-mode bugs |
| | **TOTAL COMPOSITE SCORE** | **100%** | **86.5 / 100** | **B+** | **Core Engine, ML, Auth & Live Gemini Verified** |

---

## 2. Live Execution & Build Verification Snapshot

* **Frontend Production Build (`npm.cmd run build` in `D:\CarbonLens\frontend`):** Exited with code `0` (`Compiled successfully.`, zero ESLint warnings; gzip output `239.17 kB` JS `main.c2db97d5.js`, `6.02 kB` CSS `main.55fc260a.css`).
* **Live API Probes (`http://localhost:5000`, read-only):**
  * `GET /api/v2/ml/status` → `HTTP 200` (`engine: "catboost"`, `R2: 0.9973`, `MAE: 0.003982`, `sampleCount: 1214`).
  * `POST /api/v2/ml/predict` (`analysisId: 40`, `instagram.com`) → `HTTP 200` (`co2: 0.0718 g`, `score: 66`, `consistencyDeltaPct: -0.5%`, `tier: "ALIGNED"`).
  * `POST /api/v2/agent/analyze` (`analysisId: 40`) → `HTTP 200` (`provenance: "AI-GENERATED"`, `generationMode: "gemini"`, `modelName: "gemini-3-flash-preview"`, `4` recommendations).
  * Security & Auth Probes → `GET /controlled-site/runs/13/1/original/` (unauthenticated) → `401`; `GET /controlled-site/runs/` → `403`; cross-user IDOR (`user 99` requesting `user 13`) → `403`; `POST /auth/login` invalid payload → `400`.
  * `GET /api/v2/optimization/runs?limit=20` → `HTTP 200` (`allZip: true`).

---

## 3. A-to-Z Domain-by-Domain Forensic Findings

### A. SWD Carbon & Eco-Score Physics Engine (`11.5 / 12` — A+)
* **Verified:**
  * [`backend/services/normalizationService.js`](backend/services/normalizationService.js#L34-L142): Enforces `ENERGY_KWH_PER_GB = 0.06`, `CARBON_INTENSITY_GREEN = 312`, `CARBON_INTENSITY_STANDARD = 442`, `SCORE_DECAY_COEFFICIENT = 0.15`, binary gigabyte divisor (`1024^3`), `calculateGrade()`, and `422 EMPTY_CAPTURE` rejection when `!(totalBytes > 0)`.
  * [`frontend/src/utils/plainEnglishHelpers.js`](frontend/src/utils/plainEnglishHelpers.js#L39-L59): Explicitly guards `co2Grams != null && co2Grams !== ""` before `Number(...)` so `null` does not coerce to `0`.
* **Remaining Minor Flaws (`-0.5`):**
  * [`backend/services/mlPredictorService.js`](backend/services/mlPredictorService.js#L499-L500) duplicates constants `312`, `442`, `0.15`, `0.06`, `1024` inline instead of importing from `normalizationService.js`.
  * [`backend/services/dbService.js`](backend/services/dbService.js#L95-L98) `buildLegacyAnalysisPayload` omits `CO2_ESTIMATE_GRAMS` even though `row.co2` is selected in `getAnalysisById` (`L323`).

### B. Playwright Live Telemetry & WAF / `0-Byte` Guards (`10.5 / 12` — A-)
* **Verified:**
  * [`backend/services/analysisService.js`](backend/services/analysisService.js#L11-L286,L354-L357): Uses `AutomationControlled`-disabled desktop Chrome (`1366x768`, `en-IN`, `Asia/Kolkata`, masked `navigator.webdriver`), smart `domcontentloaded` retry after failed/blocked `networkidle`, `installPlaywrightSsrfGuard` in **both** `analyzeUrlPerformanceOnly` and `analyzeUrlSeoSuite`, and `emptyCapture` detection (`totalBytes <= 0` or `mainStatus >= 400 && totalRequests <= 3 && totalBytes < 32768`).
  * [`backend/routes/analysis.js`](backend/routes/analysis.js#L206-L213,L259-L266) returns `422 EMPTY_CAPTURE`; [`backend/services/dbService.js`](backend/services/dbService.js#L153-L168,L295-L300) blocks `<= 0` inserts and filters `getAnalysisHistory`; [`frontend/src/components/AnalysisSummary.js`](frontend/src/components/AnalysisSummary.js#L138-L212,L406-L415) displays `"Blocked / Empty Capture (0 B)"`.
* **Remaining Flaws (`-1.5`):**
  * [`backend/services/analysisService.js`](backend/services/analysisService.js#L234-L237): Retry `page.goto` is not wrapped in `try/catch`, so a second navigation timeout surfaces as HTTP `500` instead of `422 EMPTY_CAPTURE`.
  * [`frontend/src/components/AnalysisSummary.js`](frontend/src/components/AnalysisSummary.js#L136): `parseFloat(...) || null` converts `0.00 MB` to `null` on legacy rows lacking `rawScrapedData.totalBytes`, preventing `weightInfo.formatted === "0 KB"` from triggering `isEmptyCapture`.
  * [`backend/services/dbService.js`](backend/services/dbService.js#L298-L300): Pages `< 0.001 MB` (`~1 KB`) with zero image/script/style/font bytes are filtered out of history even if HTTP 200.

### C. Green Web Foundation & Hosting Migration Intelligence (`7.5 / 8` — A)
* **Verified:**
  * [`backend/services/normalizationService.js`](backend/services/normalizationService.js#L39-L72,L147-L207): Queries GWF v3 (`2500 ms` timeout), exports `VERIFIED_GREEN_PROVIDERS` (Google Cloud Platform, Cloudflare Pages / Workers, GreenGeeks, Kualo, DreamHost) and `GREEN_WEB_DIRECTORY_URL`, and returns `recommendedGreenProviders: []` when green.
  * [`backend/routes/analysis.js`](backend/routes/analysis.js#L138-L144), [`backend/services/dbService.js`](backend/services/dbService.js#L83-L94), and [`frontend/src/components/AnalysisSummary.js`](frontend/src/components/AnalysisSummary.js#L148-L311,L465-L507) display exact 100K/mo annual `kg CO2/yr` savings and expandable migration options when `!isGreenHost`.
* **Remaining Flaws (`-0.5`):**
  * Detailed view in [`AnalysisSummary.js`](frontend/src/components/AnalysisSummary.js#L477-L494) omits direct `provider.url` links (`Provider sustainability details ↗`) that Simple view renders (`L283-L292`).
  * GWF timeout/error falls back silently to `false` without flagging `"unverified"`.

### D. Supervised CatBoost ML Predictor & Shapley Explainability (`14.0 / 15` — A+)
* **Verified:**
  * [`backend/ml/train_catboost.py`](backend/ml/train_catboost.py#L61-L63,L298-L537) & [`backend/ml_models/catboost_bundle.json`](backend/ml_models/catboost_bundle.json#L1-L56): `1,214` samples (`14` deduplicated MySQL scans + `1,200` synthetic `50–30,000 KB` corpus across `314` domain groups), 5-fold `GroupKFold`, `R² = 0.9973`, `MAE = 0.003982`, `RMSE = 0.008576`, atomic `.tmp` + `os.replace`.
  * [`backend/ml/predict_catboost.py`](backend/ml/predict_catboost.py#L49-L102), [`backend/services/mlPredictorService.js`](backend/services/mlPredictorService.js#L163-L294,L487-L505), and [`backend/routes/v2Ml.js`](backend/routes/v2Ml.js#L25-L123): Persistent `.cbm` Shapley worker with `proc.on('error')` + `stdin` error handling, `isTrainingInProgress` (`409` mutex), calibrated `decayK`, and `400` 0-byte rejection.
* **Remaining Flaws (`-1.0`):**
  * Predictions run in `MlPredictorPage.js` are ephemeral (not stored in DB or linked back to `analysis`), and `MlPredictorPage.js` has no export button or `ActiveScanContext` write-back.

### E. What-If Optimization Simulator (`9.0 / 10` — A)
* **Verified:**
  * [`backend/services/simulationService.js`](backend/services/simulationService.js#L174-L194,L401-L546): Multiplicative category compounding, `otherBytes`/first-party request isolation, `reconciliationVerified`, and invariant byte-conservation assertion.
  * [`frontend/src/pages/SimulatorPage.js`](frontend/src/pages/SimulatorPage.js#L425-L439,L698-L753,L948-L969): `parseScoreNumber` (`>= 95`) near-optimal handling, exact `result.comparison.co2SavedGrams` & `energySavedKWh` usage, error surfacing in `loadSelectedScan`, and `activePreset` reset on scan change.
* **Remaining Flaws (`-1.0`):**
  * Clicking `View` on a saved simulation ([`SimulatorPage.js`](frontend/src/pages/SimulatorPage.js#L1451-L1452)) clears `comparisonSuite(null)` (hiding the comparison chart), and `hydrateSimulation` (`v2DbService.js:246-264`) omits `disclaimer`.

### F. AI Sustainability Agent (`8.5 / 10` — B+)
* **Verified:**
  * [`backend/.env`](backend/.env#L17) (`AI_MODEL=gemini-3-flash-preview`), [`sustainabilityAgentService.js`](backend/services/sustainabilityAgentService.js#L25,L429-L645), `server.js:22`, `recommendations.js:9`, `seoRecommendations.js:101`, and `AiAgentPage.js:306` all align cleanly on `gemini-3-flash-preview` and inject `VERIFIED_GREEN_PROVIDERS` into prompts when `!isGreenHost`.
  * Live execution on Scan `#40` verified `provenance: "AI-GENERATED"`, `generationMode: "gemini"`, `4` structured recommendations.
* **Remaining Flaws (`-1.5`):**
  * Single-shot scan audit only (no multi-turn conversational chat input in `AiAgentPage.js` or backend endpoint).
  * `AiAgentPage.js:244-246` dropdown `onChange` filters strictly to `generationMode === "gemini"`, ignoring saved deterministic fallback reports that initial load (`L82-L84`) renders; `v2DbService.js:158-160` still truncates `fallbackReason` to 250 chars on a `TEXT` column.

### G. `.zip` Website Optimizer & Dashboard Fallback UX (`8.0 / 10` — B)
* **Verified:**
  * [`frontend/src/pages/Dashboard.js`](frontend/src/pages/Dashboard.js#L12-L16,L114-L169,L254-L356) & [`frontend/src/components/ScanReportView.js`](frontend/src/components/ScanReportView.js#L48-L564): Inline `.zip` bundle card, automatic inline fallback inside red WAF/firewall `EMPTY_CAPTURE` banners, immediate full Sustainability & SEO report rendering, Before → After score/grade banner, and `.zip` download.
  * [`backend/services/optimizationService.js`](backend/services/optimizationService.js#L973-L1528) & [`backend/routes/v2Optimization.js`](backend/routes/v2Optimization.js#L19-L65,L339-L514): Real `sharp`/`svgo`/`CleanCSS`/`Terser`/`html-minifier-terser` pipeline, pre-`getData()` entry header check, `PK\x03\x04` magic-byte check, `!nameOk || !mimeOk`, dual `/upload` + `/upload-zip` endpoints, and `GET /runs` strictly filtered to `zip_upload`.
  * [`frontend/src/pages/OptimizationPage.js`](frontend/src/pages/OptimizationPage.js#L589-L595) & [`ValidationPage.js`](frontend/src/pages/ValidationPage.js#L198-L280): GreenPulse/controlled demo mode completely removed; Execution Log maps `op.file`/`op.action`.
* **Remaining Flaws (`-2.0`):**
  * [`optimizationService.js:1234-1237`](backend/services/optimizationService.js#L1234-L1237): Sets `robotsTxt: { present }` and `sitemapXml: { present }`, while `AuditChecklistGrid.js:53,62` reads `.found` (always rendering `Not found` on ZIP audits).
  * [`ScanReportView.js:489-510`](frontend/src/components/ScanReportView.js#L489-L510): Pipeline Cards 2 & 3 still link to `/simulator?analysisId=ZIP-<id>` and `/agent?analysisId=ZIP-<id>`, which fail positive-integer validation (`400`) on those pages.
  * [`Dashboard.js:153,201`](frontend/src/pages/Dashboard.js#L153,L201): `zipAudit` keeps `max-w-5xl` container instead of `max-w-7xl` and does not show a warning banner if `res.persisted === false`; optimization-stage errors in `optimizationService.js` don't delete temp run dirs.

### H. PDF Audit Report Export & Multi-Module Parity (`5.5 / 8` — C+)
* **Verified:**
  * [`frontend/src/utils/auditReportExport.js`](frontend/src/utils/auditReportExport.js#L33-L366): Exact `otherBytes` & `??` nullish precision, Simulated Post-Optimization Target cards (`L196-L215`), dynamic Section 4 AI/SEO recommendations (`L266-L286`), and Section 5 SEO & ML table (`L217-L264`). `ScanReportView.js:418-423` passes `{ url, analysis, seo, mlPrediction }`.
* **Remaining Flaws (`-2.5`):**
  * `analysis?.ML_PREDICTION` (`ScanReportView.js:422`) is never populated by backend or frontend, so ScanReportView exports always read `"ML prediction not included in this snapshot."`.
  * `MlPredictorPage.js` and `AiAgentPage.js` lack `Export Report` triggers, `SimulatorPage.js:1064-1070` omits `seo`, and the export downloads `.html` requiring browser `Ctrl+P` rather than a native `.pdf`.

### I. Application Security, SSRF, ZIP-Bomb & Auth Hardening (`8.5 / 10` — A-)
* **Verified:**
  * [`backend/server.js`](backend/server.js#L82-L195): `authorizeControlledRunAccess` protects `/controlled-site/runs/:userId/:runId` (`401`/`403`/`404`), blocks bare `/controlled-site/runs` enumeration (`403`), enforces `RUNS_SANDBOX_CSP` without `allow-same-origin`, and mounts `heavyScanLimiter` across heavy POST endpoints.
  * [`backend/routes/auth.js`](backend/routes/auth.js#L17-L85): Upfront `400` validation before `bcrypt` and `409` duplicate handling.
  * [`backend/services/v2DbService.js`](backend/services/v2DbService.js#L200,L267,L389,L557) & [`dbService.js`](backend/services/dbService.js#L278): Parameterized `?` SQL + `Math.trunc` clamped `LIMIT`.
* **Remaining Flaws (`-1.5`):**
  * `POST /auth/refresh` (`server.js:106-108`) and `GET /api/v2/optimization/runs/:id/download` (`v2Optimization.js:459`) are not rate-limited; `app.set('trust proxy', 1)` is unset in `server.js` for proxied production hosts.
  * `OptimizationPage.js:462,483` `<iframe sandbox="allow-scripts">` omits `allow-same-origin` without propagating a subresource token, so relative CSS/JS/img subresources inside the preview iframe can fail with `401` under strict cookie policies on HTTP dev.

### J. Verdant UI/UX Consistency & Production Build Health (`3.5 / 5` — B-)
* **Verified:**
  * `npm.cmd run build` passes cleanly (`0` errors, `0` ESLint warnings); [`ViewModeContext.js`](frontend/src/context/ViewModeContext.js#L3-L53) persists Simple vs. Detailed mode in `localStorage`.
* **Remaining Bugs (`-1.5`):**
  * [`ValidationPage.js:333,347,361,405`](frontend/src/pages/ValidationPage.js#L331-L407): Unconditionally prepends `"-"` / `"+"`, rendering `--X%` or `+-X%` when a metric regresses (negative reduction/change).
  * [`MlPredictorPage.js:220-230,508-714`](frontend/src/pages/MlPredictorPage.js#L508-L714): Detailed mode omits `topFeatureDrivers` summary cards, while Simple mode renders raw `snake_case` `BarChart` feature keys (`total_bytes`, `page_weight_mb`) and `(1)`/`(0)` text.

---

## 4. Remaining Remediation Backlog (To Push `86.5` → `97+ / 100`)

| Priority | File(s) | Exact Remaining Issue | Expected Gain |
|---|---|---|---:|
| **High** | `ValidationPage.js:331-407` | Replace `-${val}%` with a signed delta formatter (`formatDeltaPct`) eliminating `--X%` / `+-X%` | `+0.8 pt` |
| **High** | `ScanReportView.js:489-510`, `optimizationService.js:1234-1237` | Disable/hide `/simulator` & `/agent` pipeline links on `isZipAudit` and use `robotsTxt: { found }`, `sitemapXml: { found }` for `AuditChecklistGrid` | `+1.5 pts` |
| **Medium** | `MlPredictorPage.js:508-714`, `auditReportExport.js` | Show `topFeatureDrivers` in Detailed mode, humanize `BarChart` labels in Simple mode, and add `Export Report` button to `MlPredictorPage.js` | `+2.0 pts` |
| **Medium** | `server.js`, `auth.js`, `OptimizationPage.js` | Add rate limit on `/auth/refresh` & `/runs/:id/download`, set `trust proxy`, and pass scoped preview cookie/token cleanly for ZIP preview subresources | `+1.5 pts` |
| **Medium** | `analysisService.js:234-237`, `AnalysisSummary.js:136` | Wrap retry `page.goto` in `try/catch` (`422` fallback) and fix `parseFloat(...) \|\| null` zero coercion on legacy weight strings | `+1.5 pts` |
| **Low** | `SimulatorPage.js:1451`, `AiAgentPage.js:244`, `AnalysisSummary.js:477` | Add Saved Simulation `comparisonSuite` reload + `seo` export in Simulator, align `AiAgentPage` dropdown cache, and add `provider.url` links in Detailed view | `+1.5 pts` |
