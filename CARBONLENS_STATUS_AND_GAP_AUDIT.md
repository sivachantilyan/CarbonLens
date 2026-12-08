# CarbonLens 2.0 — End-to-End Forensic Status & Gap Audit

**Audit Date:** 2026-12-06  
**Scope:** Strictly read-only code, build, artifact, security, and live-endpoint audit across `D:\CarbonLens\backend` and `D:\CarbonLens\frontend` (zero application files modified, zero database rows altered, zero `git push` operations).  
**Live Server Note:** `http://127.0.0.1:5000` was down at audit start, started temporarily to run read-only HTTP smoke checks, and stopped cleanly afterward.

---

## Executive Scorecard

| Domain / Module | Score | Status | Summary |
|---|---:|---|---|
| **Module 1:** Live Carbon & SEO Audit | **86 / 100** | PARTIAL | SWD constants, GWF v3, `VERIFIED_GREEN_PROVIDERS`, `422 EMPTY_CAPTURE`, Playwright stealth, SSRF guards, retry `try/catch`, and `0.00 MB` UI banner verified; `<1 KB` history filter exclusion, multi-request WAF stub blind spot, SEO-scan WAF check, and Detailed CO₂ parity gaps remain. |
| **Module 2:** What-If Optimization Simulator | **85 / 100** | PARTIAL | Multiplicative compounding, integer byte conservation, `comparison`/`comparisonSuite`, `View` suite restore, and `seo` export verified; saved-simulation `View` bug re-enables disabled boolean scenarios (`restoreConfigFromSaved`), plus minor init/edge-case gaps. |
| **Module 3:** AI Sustainability Agent | **87 / 100** | PARTIAL | `gemini-3-flash-preview` aligned across `.env`, server, routes, services, and UI; strict JSON schema validation, explicit deterministic fallback, untruncated `fallbackReason`, and fallback selection verified; `AiAgentPage.js` lacks Export Report button. |
| **Module 4:** `.zip` Optimizer & Dashboard Fallback | **88 / 100** | PASS (with gaps) | `Sharp`/`SVGO`/`CleanCSS`/`Terser`, Zip-Slip/symlink/executable guards, `crawlerConfigurations` `{ found, present }`, 2h signed `previewToken` + sandboxed previews, inline Dashboard `.zip` upload, `ZIP-*` pipeline guard, and zero `GreenPulse` leftovers verified; `AdmZip.getData()` pre-inflation RAM limit, `.svg` bucketing, and `ZIP-*` navbar 404 remain. |
| **Module 5:** CatBoost ML Predictor | **89 / 100** | PASS (with gaps) | `catboost_carbon_v1.cbm` (`453,680` B) and `catboost_bundle.json` (`R² = 0.9973`, `MAE = 0.003982`, 1,214 samples, 5-fold `GroupKFold`), real `ShapValues` via `--worker` IPC, Simple+Detailed `topFeatureDrivers`, `DRIVER_META`, and `Export Report` verified; `backend/Dockerfile` omits Python/CatBoost, no training timeout, un-ratelimited `/predict`. |
| **Module 6:** Export, Validation, Security, Build & Tests | **77 / 100** | PARTIAL | `auditReportExport.js` standalone ML fallbacks + `escapeHtml()` XSS safety, `formatDeltaPct`, `trust proxy`, `authLimiter` (incl. `/auth/refresh`), `zipDownloadLimiter`, `RUNS_SANDBOX_CSP`, SSRF checks, and clean `npm.cmd run build` verified; missing `JWT_SECRET` startup check, Axios refresh race, email enumeration, `500` detail leaks, zero automated test suites, and stale v1 docs remain. |
| **Composite System Score** | **85 / 100** *(85.3)* | **DEMO-READY / PRE-PRODUCTION** | Core full-stack architecture and all 6 CarbonLens 2.0 modules work end-to-end; hardening, automated testing, Docker parity, and updated documentation remain before production or IEEE submission. |

---

## 1. What Is Done & How It Is Implemented (Modules 1–6)

### Module 1: Live Website Carbon & SEO Audit
- **SWD Constants & Score Formula (`backend/services/normalizationService.js`):**
  - Verified `ENERGY_KWH_PER_GB = 0.06` (`L34`), `CARBON_INTENSITY_GREEN = 312` (`L35`), `CARBON_INTENSITY_STANDARD = 442` (`L36`), and `SCORE_DECAY_COEFFICIENT = 0.15` (`L37`) in `carbonScore = Math.round(100 * Math.exp(-0.15 * totalWeightMB))` (`L121`, `L139`).
  - *Clarification:* `0.15` is the score-curve weight decay coefficient (not an SWD repeat-visit caching decay factor), and annual-visit baseline scaling (`100,000/mo` = `1,200,000/yr`) lives in frontend helpers/components (`AnalysisSummary.js:150,156`, `plainEnglishHelpers.js:39,50`, `SimulatorPage.js:352,947`, `auditReportExport.js:40,162`) rather than `normalizationService.js`.
  - `calculateGrade(score)` (`L74-L82`) maps `>=95 A+`, `>=90 A`, `>=80 B`, `>=65 C`, `>=50 D`, `>=35 E`, `<35 F`.
- **Green Web Foundation v3 & Verified Green Providers (`normalizationService.js`):**
  - `checkGreenHosting(url)` (`L147-L170`) short-circuits localhost/private IPs (`L150-L152`) and queries `https://api.thegreenwebfoundation.org/api/v3/greencheck/${domain}` (`timeout: 2500`, `L158-L165`).
  - `VERIFIED_GREEN_PROVIDERS` (`L41-L72`) exports 5 verified providers (`Google Cloud Platform`, `Cloudflare Pages / Workers`, `GreenGeeks`, `Kualo`, `DreamHost`) with `{ name, tier, credential, url }` plus `GREEN_WEB_DIRECTORY_URL` (`L39`), returned only when `!calc.isGreenHost` (`L206-L207`).
- **`0-byte` `EMPTY_CAPTURE` Guards (`normalizationService.js`, `dbService.js`, `routes/analysis.js`):**
  - `createEmptyCaptureError` (`normalizationService.js:96-101`, `statusCode = 422`, `code = 'EMPTY_CAPTURE'`) is enforced in both `calculateSustainabilityMetrics` (`L109-L112`) and `normalizeAnalysisData` (`L181-L184`).
  - `dbService.js:153-168` (`saveAnalysisResult`) rejects `totalBytes <= 0` or `pageWeightMB <= 0` with `422 EMPTY_CAPTURE`. `getAnalysisHistory` (`L295-L300`) filters out `0-byte` rows.
  - `routes/analysis.js:206-213, 259-266` returns HTTP `422` `{ SESSION_STATUS: 'EMPTY_CAPTURE', error }`.
- **Playwright Stealth, Retry & SSRF (`backend/services/analysisService.js`):**
  - `CHROMIUM_LAUNCH_OPTIONS` (`L11-L23`) includes `'--disable-blink-features=AutomationControlled'` (`L20`).
  - `createRealisticBrowserContext` (`L29-L45`) configures Chrome 131 Win64 `userAgent`, `{ width: 1366, height: 768 }`, `locale: 'en-IN'`, `timezoneId: 'Asia/Kolkata'`, `Accept-Language`, and `navigator.webdriver = undefined` init script (`L40-L42`) across both `analyzeUrlPerformanceOnly` (`L125`) and `analyzeUrlSeoSuite` (`L359`).
  - Secondary `domcontentloaded` (`25000 ms`) + `2000 ms` settle retry is wrapped in `try/catch` (`L228-L246`).
  - `installPlaywrightSsrfGuard` (`L76-L104`) validates every `http://`/`https://` navigation/subresource/redirect via `validatePublicHttpUrl` in both `analyzeUrlPerformanceOnly` (`L204`) and `analyzeUrlSeoSuite` (`L360-L363`), backed by `routes/analysis.js:185,292` and manual redirect validation in `crawlerService.js:23,43,149,173`.
- **Dashboard Empty-Capture & Provider Cards (`frontend/src/components/AnalysisSummary.js`):**
  - `L134-L145` uses `Number.isFinite(parsedTransmittedMb)` so `0.00 MB` preserves numeric `0` -> `"0 KB"` -> `isEmptyCapture === true`, rendering the red `"Blocked / Empty Capture (0 B)"` banner in Simple (`L198-L207`) and Detailed (`L409-L418`) views.
  - Green Hosting migration `<details>` cards render `VERIFIED_GREEN_PROVIDERS` and `Provider sustainability details ↗` links in both Simple (`L249-L314`) and Detailed (`L468-L522`) views.

### Module 2: What-If Optimization Simulator
- **Simulation Engine (`backend/services/simulationService.js`):**
  - `computeCompoundedReductionPct` (`L174-L194`) compounds enabled technique percentages multiplicatively (`remainingFactor *= 1 - pctVal / 100`) up to per-category caps (`90%` Images, `85%` JS, `85%` CSS). Scenario D (`L400-L470`) reduces third-party requests, first-party requests, and `otherBytes` separately to avoid double-counting Scenarios A–C.
  - Byte conservation invariants (`L261-L286`, `L418-L450`, `L544-L546`) enforce exact sum equality (`simTotalBytes === baseline.totalBytes - totalBytesSaved`) and set `comparison.reconciliationVerified`.
  - `runScenarioComparisonSuite` (`L576-L610`) computes individual vs combined breakdowns (`comparisonSuite`).
- **Simulator UI (`frontend/src/pages/SimulatorPage.js`):**
  - Renders `result.comparison` per-visit and annual savings (`L947-L972`, `L1121-L1329`).
  - `View` button on saved simulations (`L1450-L1489`) restores form inputs and invokes `previewSimulation(..., includeComparisonSuite: true)` to restore `comparisonSuite`.
  - `downloadCarbonAuditReport` (`L1061-L1072`) receives `{ url, analysis, seo, simulationResult, culprits, monthlyVisitors }`.

### Module 3: AI Sustainability Agent
- **Model & Endpoint Alignment:**
  - `backend/.env` (`L16-17`) uses `AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/` and `AI_MODEL=gemini-3-flash-preview`.
  - Matching defaults (`'gemini-3-flash-preview'`) verified in `backend/server.js:23`, `backend/services/sustainabilityAgentService.js:24-26`, `backend/routes/recommendations.js:8-10`, `backend/routes/seoRecommendations.js:101`, and `frontend/src/pages/AiAgentPage.js:306`.
- **Schema Validation, Deterministic Fallback & Persistence:**
  - `extractFirstJsonObject` (`L402-L423`) and `validateAgentResponse` (`sustainabilityAgentService.js:429-522`) enforce strict non-empty JSON fields, priority/difficulty enums (`HIGH|MEDIUM|LOW`), deduplication, and <= 6 recommendations.
  - Missing key, zero-byte telemetry, timeout, API errors, or invalid schemas drop cleanly to `buildDeterministicFallbackReport` (`L524-L609`) with `provenance: 'RULE-BASED'`, `generationMode: 'deterministic_fallback'`, and explicit disclaimer (`L562-L568`).
  - `backend/services/v2DbService.js:122-128, 158-160` alters `fallback_reason` to `TEXT` and persists untruncated `report.fallbackReason` strings (no `.slice(0, 250)`).
  - `frontend/src/pages/AiAgentPage.js:238-254` loads both Gemini and deterministic fallback saved reports on `<select>` change without filtering out fallbacks.

### Module 4: `.zip` Optimizer & Dashboard Fallback
- **Backend Optimizer & Security (`backend/services/optimizationService.js`, `backend/routes/v2Optimization.js`):**
  - Real compression (`optimizationService.js:1362-1462`): `SVGO` (`.svg`), `Sharp` (`.png` palette/compression 9, `.jpg`/`.jpeg` mozjpeg 78, `.webp` 78), `html-minifier-terser` + `loading="lazy"` injection (`.html`/`.htm`), `CleanCSS` level 2 (`.css`), and `Terser` (`.js`/`.mjs`).
  - Security checks: Multer 30 MB file cap (`v2Optimization.js:51`), `.zip` MIME/ext filter (`L52-L66`), `PK\x03\x04` magic-byte check (`L19-28, 339-341`), `MAX_FILES = 1000` (`optimizationService.js:1267,1272-1274`), symlink (`0o120000`), path traversal (`Zip-Slip`), and blocked executable rejection (`L945-947, 1286-1313`), and `MAX_UNCOMPRESSED_BYTES` 100 MB cap (`L1268, 1315-1325`).
  - `buildZipDashboardAudit` (`L1234-1237`) populates `crawlerConfigurations.robotsTxt` and `sitemapXml` with `{ found, present }` boolean flags.
  - `signControlledPreviewToken(userId, runId)` (`v2Optimization.js:10-17`, 2h TTL) is returned on ZIP uploads, `GET /runs`, and `GET /runs/:id`.
- **Dashboard `.zip` Fallback, Pipeline Guards & Preview (`ScanReportView.js`, `Dashboard.js`, `OptimizationPage.js`):**
  - Inline `.zip` upload appears both inside `Dashboard.js:284-315` scan card and inside the red WAF/`EMPTY_CAPTURE` error banner (`L12-16, 318-356`).
  - `ScanReportView.js:397-452, 489-507` hides live-URL-only buttons and renders non-link pipeline cards for `/simulator` & `/agent` when `isZipAudit || String(propAnalysisId || "").startsWith("ZIP-")`.
  - `OptimizationPage.js:33-37, 455-503` wraps iframe `src` and `Open in New Tab` `href` with `withPreviewToken()`.
  - Full read-through of all backend and frontend files confirmed **zero leftover `GreenPulse` demo UI/code**.

### Module 5: CatBoost ML Predictor
- **Model Artifacts & Python Inference (`backend/ml_models/`, `backend/ml/`):**
  - `backend/ml_models/catboost_carbon_v1.cbm` (`453,680` B) and `backend/ml_models/catboost_bundle.json` (`v2.0.0-cbm`, `trainedAt: 2026-11-29T20:59:47.127733+00:00`) verified.
  - Evaluation metrics: `R² = 0.9973`, `MAE = 0.003982`, `RMSE = 0.008576`, `crossValidationFolds = 5` (`GroupKFold` across `314` domain groups, `1,214` total samples = `14` deduplicated DB scans + `1,200` calibrated synthetic samples across `21` features).
  - `backend/ml/predict_catboost.py:57-97` supports `--worker` persistent JSON-lines IPC and returns per-prediction `shapValues` (21 values) + `shapBaseValue` from `CatBoostRegressor.get_feature_importance(type="ShapValues")`.
- **Node Worker & UI (`mlPredictorService.js`, `v2Ml.js`, `MlPredictorPage.js`):**
  - `mlPredictorService.js:165-257` manages persistent `--worker` process, handles `error`/`stderr`/`exit` events, cleans up `pendingRequests`, and applies a `15000 ms` timeout. `trainModel()` (`L262-308`) guards concurrent training (`409`) and resets the worker.
  - `MlPredictorPage.js` renders `topDrivers` (`L620-661`) in both Simple and Detailed views, humanizes chart labels via `DRIVER_META` in Simple mode (`L221-228, L584-595`), formats `is_green_host` as `"Yes"` / `"No"` (`L53-55`), and wires `Export Report` (`L509-523`) to `downloadCarbonAuditReport`.

### Module 6: PDF/HTML Report Export, Validation, Security & Build
- **HTML/Print Export (`frontend/src/utils/auditReportExport.js`):**
  - `L59-90`, `L134-142`, and `L193-214` provide standalone `mlPrediction` fallbacks for Carbon Score, Grade, Page Weight, CO₂/visit, `breakdownRows`, and Annual Impact `totalBytes` / `co2PerVisit`. All dynamic interpolations pass through `escapeHtml()` (`L3-10`).
- **Validation Page (`frontend/src/pages/ValidationPage.js`):**
  - `formatDeltaPct(value, isHigherBetter)` (`L24-32`) prevents `--X%` / `+-X%` artifacts across reduction and score metrics; CSV/JSON export wired (`L128-139`).
- **Security & SQL Controls (`backend/server.js`, `dbService.js`, `v2DbService.js`):**
  - `app.set('trust proxy', 1)` (`server.js:27`), `helmet` + strict `CORS` allowlist (`L42-71`), `express.json({ limit: '1mb' })` (`L73`).
  - Rate limiters: `authLimiter` (15/15m on `/auth/login`, `/auth/register`, `/auth/refresh`), `heavyScanLimiter` (60/15m on scan/optimization/validation/AI/train endpoints), `zipDownloadLimiter` (60/15m on `/api/v2/optimization/runs/:id/download`).
  - `/controlled-site/runs/:userId/:runId` (`L146-289`) enforces JWT/previewToken user+run scope (`401`/`403`), sets `RUNS_SANDBOX_CSP = "sandbox allow-scripts; default-src 'self' 'unsafe-inline' data: blob:"` (no `allow-same-origin`), and injects `?previewToken=` on relative `.html`/`.css` subresources; directory enumeration under `/controlled-site/runs` returns `403` (`L290-292`).
  - All `WHERE`/`INSERT`/`UPDATE` values use `?` parameterized placeholders (list queries interpolate integer-clamped `LIMIT ${safeLimit}` `[1..200]`).
- **Frontend Production Build:**
  - `npm.cmd run build` in `D:\CarbonLens\frontend` exited with code `0`, `Compiled successfully.` (`0` errors, `0` ESLint warnings, `239.86 kB` main JS / `6.03 kB` main CSS gzip).

---

## 2. Live Server Smoke Check Results (Read-Only)

| Check | Auth | HTTP Status | Verified Result |
|---|---|---:|---|
| `GET /` | None | **200** | `"CarbonLens 2.0 Backend is working!"` |
| `GET /api/v2/ml/status` | None / Bearer JWT | **401 / 200** | Returns `"ACTIVE"`, `v2.0.0-cbm`, `trained: true` when authenticated |
| `GET /api/analysis/history?limit=5` | None / Bearer JWT | **404 / 404** | **Note:** v1 history route is mounted at `/analysis/history` (not `/api/analysis/history`) |
| `GET /analysis/history?limit=5` | None / Bearer JWT | **401 / 200** | Returns non-zero-byte user scan history when authenticated |
| `GET /api/v2/optimization/runs?limit=5` | None / Bearer JWT | **401 / 200** | Returns ZIP upload optimization runs (with `previewToken`) |
| `GET /api/v2/agent/reports?limit=5` | Bearer JWT | **200** | Returns saved sustainability agent reports |
| `GET /api/v2/simulations?limit=5` | Bearer JWT | **200** | Returns `{"simulations":[]}` cleanly |
| `GET /api/v2/validation/experiments?limit=5` | Bearer JWT | **200** | Returns `{"experiments":[]}` cleanly |
| `GET /controlled-site/runs/` | None | **403** | `"Direct enumeration of optimization runs is forbidden."` |
| `GET /controlled-site/runs/1/1/original/` | None | **401** | `"Authentication required to access controlled run previews."` |

---

## 3. Remaining Code, Security, Infrastructure & UI Gaps

### High Priority
1. **Saved Simulation `View` Re-enables Disabled Scenarios (`frontend/src/pages/SimulatorPage.js:161-174` vs `backend/services/simulationService.js:562`):**
   - `runWhatIfSimulation` saves `scenarioConfig` as `{ scenarioKey: boolean }` (`enabledScenarios`), whereas `restoreConfigFromSaved` spreads `...(rawCfg[key] || {})` expecting an object. Spreading a boolean `false` is a no-op, leaving `enabled: true` from `buildInitialConfigFromCatalog` whenever a saved simulation had disabled scenarios.
2. **Missing `JWT_SECRET` & `JWT_REFRESH_SECRET` Startup Assertions (`backend/server.js:35-40`):**
   - Server checks `FRONTEND_ORIGINS` and `PORT` at boot, but silently starts if `JWT_SECRET` or `JWT_REFRESH_SECRET` is missing, causing runtime auth crashes.
3. **`backend/Dockerfile` Omits Python & CatBoost Dependencies (`backend/Dockerfile:1-16`):**
   - Container image only installs Node dependencies (`npm ci --omit=dev`) on `mcr.microsoft.com/playwright:v1.61.1-jammy` and never installs Python 3 or `backend/ml/requirements.txt`, breaking Module 5 in Docker/Render deploys.
4. **Zero Automated Test Suites (`backend/package.json:6-9`, `frontend/package.json:13-18`):**
   - `backend` `"test"` script exits `1` (plus UTF-16 null bytes in `"description"` and wrong `"main": "index.js"` at `L4-5`). `frontend` lacks `App.test.js`, `setupTests.js`, `@testing-library/react`, and unit/E2E suites (`backend/tests/` contains ad-hoc verification scripts, not an executable CI test suite).

### Medium Priority
5. **Synchronous `AdmZip.getData()` Inflates Before Size Cap (`backend/services/optimizationService.js:1286-1329`):**
   - A ZIP with spoofed small `entry.header.size` values inflates into RAM via `entry.getData()` before `totalUncompressed > MAX_UNCOMPRESSED_BYTES` rejects it, and valid early files hit disk before later entries fail validation.
6. **`.svg` & `.htm` Misclassified in `walkFiles` (`backend/services/optimizationService.js:82-86`):**
   - `.svg` files compressed by SVGO fall into `'other'` (`htmlAndOther`) instead of `'image'`, and `.htm` is excluded from HTML categorization despite minification at `L1390`.
7. **`ZIP-*` Round-Trip via `Navbar` / `ActiveScanContext` Triggers `404` (`frontend/src/pages/Dashboard.js:156-160`, `frontend/src/components/Navbar.js:38-40, 99, 176`):**
   - Returning to Dashboard via navbar pill passes `?analysisId=ZIP-<id>` without `initialAnalysis`, triggering `GET /analysis/ZIP-<id>` -> HTTP `404`.
8. **Missing Export Report Button on AI Agent Page (`frontend/src/pages/AiAgentPage.js:1-582`):**
   - `AiAgentPage.js` is the only module page not wired to `downloadCarbonAuditReport`.
9. **Axios Concurrent Refresh Race (`frontend/src/services/api.js:31-68` vs `backend/routes/auth.js:165-175`):**
   - Parallel 401/403 responses trigger simultaneous `/auth/refresh` requests without a single-flight `refreshPromise` lock, colliding with refresh-token rotation + `authLimiter`.
10. **Email Enumeration & Production Error Detail Leakage (`backend/routes/auth.js:76-85`, `analysis.js:270,331`, `seoRecommendations.js:229`, `v2Optimization.js:108,324`, `v2Simulations.js:136`):**
    - `/auth/login` still distinguishes `'User not found'` vs `'Invalid password'`; several `500` handlers return raw `error.message` / `DIAGNOSTIC_EXCEPTION`.
11. **History `<1 KB` Exclusion & WAF Stub Detection Limits (`backend/services/dbService.js:295-300`, `analysisService.js:226,286,370-372`):**
    - `getAnalysisHistory` drops valid HTML-only pages `<1 KB` (`page_size < 0.001` with 0 image/JS/CSS/font bytes).
    - WAF stub heuristic (`totalRequests <= 3 && totalBytes < 32 KB`) misses multi-asset Cloudflare/Akamai challenge pages, and `analyzeUrlSeoSuite` lacks WAF/HTTP `>=400` rejection.
12. **Module 5 Hardening (`mlPredictorService.js:262-308`, `v2Ml.js:77-108`, `server.js:135-136`, `train_catboost.py:218-230`):**
    - No timeout on `trainModel()` (can lock `isTrainingInProgress = true` on hang); `POST /api/v2/ml/predict` lacks `heavyScanLimiter` and strict numeric validation (strings cause Python `ValueError` -> `500`); `train_catboost.py` ignores `DB_SSL_CA_PEM`.
13. **Preview Static Edge Cases, Legacy `/controlled-site/original|optimized` & `nginx.conf` (`backend/server.js:211-289`, `frontend/nginx.conf`):**
    - Directory requests without a trailing slash (`/original`) serve `index.html` at `200` instead of redirecting to `/original/`, breaking relative paths; CSS `@import` and JS `fetch()` inside sandboxed previews aren't rewritten; `/controlled-site/original` & `/optimized` remain unauthenticated without `RUNS_SANDBOX_CSP`; `frontend/nginx.conf` omits security headers (`CSP`, `X-Content-Type-Options`, `Referrer-Policy`).
14. **UI Parity & Prompt Delimiters (`AnalysisSummary.js:433-462,651`, `plainEnglishHelpers.js:92-151`, `SimulatorPage.js:372-376,1457-1484`, `ValidationPage.js:287`, `seoRecommendations.js:118-120`):**
    - Detailed view omits per-visit kWh/CO₂ (`routes/analysis.js:148-149`), and Simple view maps `"Hosting"`/`"Caching"` AI categories to `"Other Files"`.
    - `SimulatorPage.js` keeps stale `selectedBaselineSummary` when viewing a saved simulation with `baselineAnalysisId: null` and fails all dropdowns if `Promise.all` hits one error.
    - `ValidationPage.js:287` disables the Run Validation button when `!optimizationRunId`, blocking built-in controlled benchmark testing when a user has 0 ZIP uploads.
    - `seoRecommendations.js:118-120` interpolates page metadata without untrusted-content delimiters.

### Low Priority
15. **`v2Agent.js` GET/cache omits `source` & `generatedAt` (`v2DbService.js:182-197`, `v2Agent.js:44-54,128-143`); `validateAgentResponse` preserves unknown `resourceCategory` (`L487-488`).**
16. **4G bandwidth assumption mismatch:** Backend `25 Mbps` (`analysisService.js:277`) vs frontend `10 Mbps` (`SimulatorPage.js:973`, `plainEnglishHelpers.js:25`).
17. **Export completeness & validation polish (`auditReportExport.js:199-211,251-270`, `ValidationPage.js:128-139,452-454`, `plainEnglishHelpers.js:164`):** Export omits `robots.txt`, `sitemap.xml`, OG/social, and legal checks; standalone ML export pairs CatBoost multi-factor CO₂ with wireline-only kWh; `ValidationPage` hides per-rep scans/`stdDev`, doesn't format history delta with `formatDeltaPct`, and returns raw Axios Blob errors on export failure.
18. **Parameterized `LIMIT ?`, DB schema & cleanup (`dbService.js:302`, `v2DbService.js:205,272,394,562`, `analysis.js:338,349,377`, `database-aiven.sql:28`, `v2Optimization.js:85-102`):** Replace clamped `LIMIT ${safeLimit}` interpolation with `?`; remove `ensureHistoryColumns()` from `GET /history`; widen `websites.url` from `255` to `512`; validate `:id` / `?runId=` as integers; add `(user_id, id)` indexes on v2 tables.
19. **Minor code/UI hygiene:** Guard `<512 B` valid bytes formatting as `"0 KB"` (`plainEnglishHelpers.js:22`); guard `simTotalBytes === 0` on tiny baselines (`simulationService.js:444`); check `minified.length < origBuf.length` on HTML minification (`optimizationService.js:1405`); clear `skipNextBaselineGreenSyncRef` properly (`SimulatorPage.js:1458`); update `legalCompliance: {}` in `buildZipDashboardAudit` (`optimizationService.js:1239`) and stale comments (`analysisService.js:110-111`, `sustainabilityAgentService.js:2`).

---

## 4. Prioritized Next Steps

1. **Immediate Bug & Security Patch Pass (1–2 hrs):**
   - Fix `restoreConfigFromSaved` in `SimulatorPage.js:161-174` to handle boolean `scenarioConfig` maps cleanly and clear `selectedBaselineSummary` when `baselineAnalysisId` is `null`.
   - Add startup `JWT_SECRET` / `JWT_REFRESH_SECRET` checks in `backend/server.js:35-40`, single-flight `refreshPromise` in `frontend/src/services/api.js`, unified `/auth/login` error, and sanitized `500` responses.
   - Fix `backend/Dockerfile` to install Python 3 + `backend/ml/requirements.txt`, add `trainModel()` timeout, validate numeric `/predict` inputs, and add `heavyScanLimiter` on `/api/v2/ml/predict`.
2. **Engine, Preview & UX Hardening Pass (2–3 hrs):**
   - Pre-validate ZIP entries and stream-limit decompression size in `optimizationService.js`, classify `.svg`/`.htm` properly, and fix `ZIP-*` `Navbar`/`ActiveScanContext` routing + trailing-slash preview redirect.
   - Wire `downloadCarbonAuditReport` into `AiAgentPage.js`, add controlled-benchmark fallback option in `ValidationPage.js:287`, parse Blob errors cleanly, and fix `<1 KB` history filtering & Detailed view CO₂ parity.
3. **Automated Test Suite & Repository Hygiene (2–4 hrs):**
   - Fix `backend/package.json` encoding & `"main": "server.js"`, configure `node --test` / Jest unit tests (SWD normalization, compounding & byte conservation invariants, ZIP-Slip/ZIP-bomb rejection, `formatDeltaPct`, JWT/RBAC/SSRF) + `pytest` for `predict_catboost.py` & `train_catboost.py`, and remove or gitignore untracked `catboost_info/` and temporary audit `.md` files.

---

## 5. Documentation & IEEE Conference Paper Deliverables

### A. Engineering Documentation Deliverables
1. **`README.md` (Root) Rewrite for CarbonLens 2.0:** Document all 6 modules, dual-mode Simple/Detailed UX, CatBoost ML `.venv` setup (`backend/ml/requirements.txt`), Playwright install, `backend/migrations/001_carbonlens_v2_tables.sql`, and architecture diagram.
2. **`backend/.env.example` & `LOCAL_ENV_SETUP_GUIDE.md` Sync:** Add all active variables (`AI_MODEL=gemini-3-flash-preview`, `AI_BASE_URL`, `AI_TIMEOUT_MS`, `PERFORMANCE_GOTO_TIMEOUT_MS`, `PERFORMANCE_SETTLE_MS`, `SEO_CRAWL_TIME_BUDGET_MS`, `SEO_MAX_CRAWL_PAGES`, `SEO_MAX_METADATA_PAGES`, `CONTROLLED_SITE_BASE_URL`, `CATBOOST_PYTHON_PATH`, `DB_SSL_CA_PEM`).
3. **API & Schema Reference (`docs/API_AND_SCHEMA.md`):** Document v1 (`/auth/*`, `/analysis/*`, `/recommendations/*`) vs v2 (`/api/v2/agent/*`, `/simulations/*`, `/optimization/*`, `/validation/*`, `/ml/*`), noting that `analysis` routes remain mounted under `/analysis` (not `/api/analysis`).

### B. IEEE Conference Paper Deliverables (Suggested Structure & Evidence Pack)
1. **System Architecture & Methodology Figures (High-Resolution PNG/SVG):**
   - End-to-end 6-module architecture diagram (Playwright Telemetry -> SWD Normalization & GWF v3 -> Multiplicative Simulator -> Sandboxed `.zip` Optimization Engine -> Gemini 3 Flash Schema-Validated Agent -> CatBoost 21-Feature Shapley Predictor -> Paired Statistical Validation).
   - Refresh UI/architecture figures building on existing assets under `research/figures/` (`controlled_site_original.png`, `controlled_site_optimized.png`, `module3_optimization_ui.png`).
2. **Controlled Benchmark Dataset & Ablation Table:**
   - Export updated **n-repetition paired evaluation** (`research/results/module3_data_integrity_measurements.csv` currently captures `18,256,665 B` -> `170,946 B`, carbon score `7` -> `98`, CO₂ `0.450915 g` -> `0.004222 g`, `14` -> `12` requests) plus **10+ live public websites** scanned across Module 1, simulated in Module 2, and validated across `N >= 5` iterations in Module 6 with mean, `stdDev`, `min`/`max`, and paired *p*-value / confidence intervals.
3. **ML Evaluation & Threat/Disclosure Clarity for Reviewers:**
   - Document CatBoost dataset composition explicitly (`14` real deduplicated MySQL scans + `1,200` multi-archetype calibrated synthetic samples across `314` unique domain groups, 5-fold `GroupKFold`, `R² = 0.9973`, `MAE = 0.003982`, `RMSE = 0.008576`) and present global feature importances alongside per-site Shapley waterfall/bar explanations so reviewers clearly distinguish calibrated analytical surrogate modeling from hardware power-meter ground truth.
   - Include fallback reliability benchmarks (Gemini schema validation pass rate vs deterministic telemetry fallback coverage) and threat-model mitigation table (SSRF DNS/IPv6 checks, Zip-Slip/ZIP-bomb caps, sandboxed `allow-scripts` preview isolation without `allow-same-origin`).
