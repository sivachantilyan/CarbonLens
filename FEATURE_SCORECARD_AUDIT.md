# CarbonLens 2.0 — Feature & Security Scorecard Audit (Fixed 100-Point Rubric)

**Audit Date:** 2026-12-06  
**Audit Mode:** Strictly READ-ONLY (zero source files modified, zero database writes, zero `git push`, `backend/ml_models/catboost_bundle.json` untouched).  

## Scoring Rubric (Fixed per Module / Subsystem)
- **Functional Completeness:** `/35`
- **Technical & Mathematical Accuracy:** `/25`
- **Security & Input Hardening:** `/25`
- **UI/UX & Error Resilience:** `/15`
- **Total:** `/100`

---

## Executive `/100` Summary Scorecard

| Area | Functional (`/35`) | Technical & Math (`/25`) | Security (`/25`) | UI/UX & Resilience (`/15`) | Total (`/100`) |
|---|---:|---:|---:|---:|---:|
| **1. Dashboard** (`Dashboard.js`, `ScanReportView.js`, `analysis*`) | 31 | 22 | 15 | 9 | **77 / 100** |
| **2. Simulator** (`SimulatorPage.js`, `simulationService.js`) | 29 | 24 | 20 | 13 | **86 / 100** |
| **3. Agent** (`AiAgentPage.js`, `sustainabilityAgentService.js`, `recommendations*`) | 31 | 22 | 15 | 13 | **81 / 100** |
| **4. Optimizer** (`OptimizationPage.js`, `optimizationService.js`, `v2Optimization.js`) | 30 | 21 | 14 | 11 | **76 / 100** |
| **5. Validation** (`ValidationPage.js`, `validationService.js`, `v2Validation.js`) | 31 | 24 | 15 | 11 | **81 / 100** |
| **6. ML** (`MlPredictorPage.js`, `mlPredictorService.js`, `ml/*.py`, `catboost_bundle.json`) | 33 | 22 | 19 | 12 | **86 / 100** |
| **Shared Auth, Middleware & Infra** (`server.js`, `auth*`, `db*`, `api.js`, `Dockerfile`) | 29 | 23 | 15 | 12 | **79 / 100** |
| **Overall Composite Mean** | **30.6** | **22.6** | **16.1** | **11.6** | **81 / 100** *(80.9)* |

---

## 1. Dashboard — **77 / 100**
*(Files: `frontend/src/pages/Dashboard.js`, `frontend/src/components/ScanReportView.js`, `AnalysisSummary.js`, `AnalysisHistoryList.js`, `frontend/src/index.css`, `backend/routes/analysis.js`, `backend/services/analysisService.js`, `normalizationService.js`, `crawlerService.js`, `dbService.js`, `backend/utils/urlValidator.js`)*

| Category | Score | Pass Checks | Exact Point Deductions & Evidence |
|---|---:|---|---|
| **Functional Completeness** | **31 / 35** | **PASS:** Live Playwright capture, GWF v3 + `VERIFIED_GREEN_PROVIDERS`, SEO crawler, inline `.zip` WAF fallback, `ZIP-<id>` DB reload hydration (`ScanReportView.js:109-135`), PDF/HTML export, `SIMPLE \| DETAILED` & `CLASSIC \| MOZILLA` modes. | **`-2`**: When DB save fails on ZIP upload, `Dashboard.js:244` sets `ZIP-LOCAL` in `ActiveScanContext`; returning via navbar hits `GET /analysis/ZIP-LOCAL` -> `404` (`ScanReportView.js:109-138`).<br>**`-1`**: `savedScanSwitcher` (`Dashboard.js:306-319`) has no option for active `ZIP-*` scans, and ZIP SEO marks `legalCompliance: {}` (`optimizationService.js:1239`) as `"No"` (`SeoReport.js:287`).<br>**`-1`**: `PATCH /analysis/:id/ai-suggestions` (`routes/analysis.js:368-373`) drops `aiProvenance`, mislabeling reloaded fallback advice as `"AI-GENERATED · Gemini"` (`ScanReportView.js:198-218`). |
| **Technical & Mathematical Accuracy** | **22 / 25** | **PASS:** Verified SWD constants (`0.06 kWh/GB`, `312/442 gCO2e/kWh`, `0.15` decay curve) in `normalizationService.js:34-37`, `saveAnalysisResult` `0-byte` guard (`dbService.js:153-168`), `422 EMPTY_CAPTURE`. | **`-1`**: Detailed view omits per-visit kWh/CO₂ metrics (`AnalysisSummary.js:433-462`), and Simple view maps `"Hosting"`/`"Caching"` AI categories to `"Other Files"` (`plainEnglishHelpers.js:92-151`).<br>**`-1`**: `getAnalysisHistory` (`dbService.js:295-300`) excludes valid `<1 KB` HTML-only scans; `describePageWeight` (`plainEnglishHelpers.js:22`) renders `<512 B` valid pages as `"0 KB"`.<br>**`-1`**: `blockedByHttpStatus` (`analysisService.js:285-292`) misses multi-asset WAF challenges (`>3` requests or `>=32 KB`). |
| **Security & Input Hardening** | **15 / 25** | **PASS:** Initial `validatePublicHttpUrl` blocks localhost, RFC1918, `169.254.169.254`, `::1`, `fc00::/7`, `fe80::/10`; `heavyScanLimiter` active. | **`-4` [Critical]**: `installPlaywrightSsrfGuard` (`analysisService.js:76-104`) calls `route.continue()`, letting Chromium follow HTTP `301/302/307/308` redirects to `169.254.169.254` or `127.0.0.1` without re-validating.<br>**`-3` [High]**: DNS rebinding (TOCTOU) between `validatePublicHttpUrl` (`urlValidator.js:128-144`) and `axios`/`route.continue()` second DNS lookups (`crawlerService.js:25`).<br>**`-1`**: `isPrivateOrReservedIp` (`urlValidator.js:28-48`) misses SIIT (`::ffff:0:127.0.0.1`), NAT64, 6to4, Teredo, and RFC benchmark CIDRs.<br>**`-1`**: `isControlledLocalUrl` (`urlValidator.js:59`) uses `href.startsWith(configuredBase)` without a `/` boundary.<br>**`-1`**: Non-integer `:id` / `analysis_id` unvalidated in `routes/analysis.js:284,301,355,383`. |
| **UI/UX & Error Resilience** | **9 / 15** | **PASS:** Uniform `max-w-7xl` layout across Classic & Mozilla workspace, loading overlays, `Number.isFinite` `0.00 MB` empty-capture banner (`AnalysisSummary.js:134-145`). | **`-2` [High]**: Mozilla hover contrast collapse in `AnalysisHistoryList.js:150-160` (`index.css:96-101` forces white bg with `group-hover` cream/mint text, `~1.05:1`).<br>**`-2` [High]**: Illegible `#6EE7B7` `"Back to dashboard"` link on `#FAFAFA` (`ScanReportView.js:382`, `~1.48:1`) and invisible header button borders/disabled hovers (`L433-480`, `index.css:96-128`).<br>**`-1`**: Redundant `25s` retry on `ERR_CONNECTION_REFUSED` + conflated 422 message (`analysisService.js:212-247,288-292`).<br>**`-1`**: Uncaught Promise rejection on `downloadOptimizedZip` buttons (`ScanReportView.js:441,613`). |

---

## 2. Simulator — **86 / 100**
*(Files: `frontend/src/pages/SimulatorPage.js`, `backend/routes/v2Simulations.js`, `backend/services/simulationService.js`, `backend/services/v2DbService.js`)*

| Category | Score | Pass Checks | Exact Point Deductions & Evidence |
|---|---:|---|---|
| **Functional Completeness** | **29 / 35** | **PASS:** Scenarios A–D + Green Hosting, presets, live preview, DB persistence, `View` restores boolean `scenarioConfig` + `comparisonSuite`, HTML report export (`seo` included). | **`-3`**: Disabled scenario slider values are discarded by `runWhatIfSimulation` (`simulationService.js:353-415`) and reset to catalog defaults upon `View` (`SimulatorPage.js:161-181`).<br>**`-3`**: Missing `PATCH` (rename/update) and `DELETE` endpoints & UI controls for saved simulations (`v2Simulations.js:1-190`, `SimulatorPage.js:1421-1509`). |
| **Technical & Mathematical Accuracy** | **24 / 25** | **PASS:** Multiplicative compounding (`computeCompoundedReductionPct`, `L174-194`), non-overlapping Scenario D `otherBytes`/request reductions, strict integer byte conservation (`reconciliationVerified`), SWD alignment. | **`-1`**: Tiny baselines (`totalBytes <= 4`) can round to `simTotalBytes === 0` throwing `EMPTY_CAPTURE` (`simulationService.js:444`); 4G download constant differs (`10 Mbps` frontend vs `25 Mbps` backend). |
| **Security & Input Hardening** | **20 / 25** | **PASS:** `authenticateToken` + `WHERE user_id = ?` on `GET /baseline/:scanId`, `POST /preview`, `POST /`, `GET /`, and `GET /:id` (`v2Simulations.js:39,59,161,179`, `v2DbService.js:139,270,281`). | **`-2`**: Missing rate limiter on `/api/v2/simulations*` (`server.js:132`).<br>**`-2`**: Unbounded `simulationName` (`VARCHAR(200)`) / `targetUrl` (`VARCHAR(512)`) and unvalidated custom `baselineMetrics` (`v2Simulations.js:68-70,114-139`, `SimulatorPage.js:695-700`).<br>**`-1`**: `LIMIT ${safeLimit}` string interpolation (`v2DbService.js:267,272`; clamped integer `1..200`). |
| **UI/UX & Error Resilience** | **13 / 15** | **PASS:** `max-w-7xl` layout, Simple/Detailed parity, clears `selectedBaselineSummary` when `baselineAnalysisId` is `null` (`SimulatorPage.js:1461-1463`), near-optimal guidance (`baseScore >= 95`). | **`-1`**: `Promise.all` initialization (`SimulatorPage.js:372-376`) aborts all dropdowns if one endpoint fails.<br>**`-1`**: Silent `catch (_) {}` when `comparisonSuite` reload fails on `View` (`SimulatorPage.js:1483-1496`). |

---

## 3. AI Agent — **81 / 100**
*(Files: `frontend/src/pages/AiAgentPage.js`, `backend/routes/v2Agent.js`, `backend/services/sustainabilityAgentService.js`, `backend/routes/recommendations.js`, `backend/routes/seoRecommendations.js`, `backend/services/v2DbService.js`)*

| Category | Score | Pass Checks | Exact Point Deductions & Evidence |
|---|---:|---|---|
| **Functional Completeness** | **31 / 35** | **PASS:** `gemini-3-flash-preview` aligned across `.env` and code, strict `validateAgentResponse`, explicit `deterministic_fallback`, `TEXT` `fallback_reason`, `<select>` loads both Gemini & fallback reports, `Export Report` wired (`AiAgentPage.js:289-339`). | **`-2`**: `ScanReportView.js:207-218` caches `telemetry_fallback` suggestions permanently into `AI_SUSTAINABILITY_OPTIMIZATIONS`, blocking automatic Gemini retry on reload.<br>**`-2`**: Missing `DELETE /api/v2/agent/reports/:id` + dead unmounted router in `seoRecommendations.js:210`. |
| **Technical & Mathematical Accuracy** | **22 / 25** | **PASS:** Evidence-grounded citations, `callWithTimeout`, `HIGH -> MEDIUM -> LOW` sorting, deduplication (`sustainabilityAgentService.js:429-522`). | **`-2`**: Unvalidated JSON recommendation item schemas in `recommendations.js:318-332` and `seoRecommendations.js:180-189`.<br>**`-1`**: `AiAgentPage.js:327-328` export fallback checks `estimatedEnergyKWh`/`co2Grams` instead of `energyEstimateKWh`/`co2EstimateGrams`; `validateAgentResponse` preserves unknown `resourceCategory` (`L487-488`). |
| **Security & Input Hardening** | **15 / 25** | **PASS:** `AI_API_KEY` strictly server-side (absent from `frontend/.env` and `frontend/src/**`); `user_id` ownership enforced on agent endpoints. | **`-5` [High]**: Prompt injection & missing type validation: `POST /recommendations` interpolates up to 1 MB of unvalidated `metrics` (`L236-279`, string `pageWeightMB` -> `TypeError` -> silent `200` fallback); `sustainabilityAgentService.js:188,631` lacks `targetUrl` length/newline sanitization; `seoRecommendations.js:116-120` lacks per-keyword length caps & untrusted delimiters.<br>**`-3`**: IP-only `heavyScanLimiter` (`60/15m`) lacks per-user quota (`server.js:126-131`), plus `LIMIT ${safeLimit}` (`v2DbService.js:205`).<br>**`-2`**: Raw SDK `error.message` saved to `fallback_reason` & shown in UI (`sustainabilityAgentService.js:770`, `AiAgentPage.js:372`). |
| **UI/UX & Error Resilience** | **13 / 15** | **PASS:** Clear `RULE-BASED` vs `AI-GENERATED` provenance badges, Simple/Detailed views, graceful fallback, `max-w-7xl` layout. | **`-1`**: `getAnalysisHistory(30)` vs `getAgentReports(20)` mismatch + `<select>` `onChange` doesn't sync `?analysisId=` (`AiAgentPage.js:69-70,240-254`).<br>**`-1`**: Minor classic hex tint inconsistencies under Mozilla theme (`index.css`). |

---

## 4. Optimizer — **76 / 100**
*(Files: `frontend/src/pages/OptimizationPage.js`, `backend/routes/v2Optimization.js`, `backend/services/optimizationService.js`, `backend/server.js` `/controlled-site/*`)*

| Category | Score | Pass Checks | Exact Point Deductions & Evidence |
|---|---:|---|---|
| **Functional Completeness** | **30 / 35** | **PASS:** `Sharp`, `SVGO`, `CleanCSS` v2, `Terser`, HTML minifier + lazy loading, side-by-side sandboxed iframe/tab previews, ZIP download, `robotsTxt.found`/`sitemapXml.found` audit flags. | **`-2`**: `.htm` (`index.htm`) allowed by `walkFiles` (`L86`) & minifier (`L1399`) but rejected at upload gate (`L1341,1353`); `index.html/` directory causes `EISDIR` (`L1491`).<br>**`-2`**: `GET /runs` returns broken `FAILED` runs (`v2Optimization.js:497-520`), and no `DELETE /runs/:id` exists.<br>**`-1`**: Preview query-param token fails on JS `fetch()` / root-relative `/assets/...` inside opaque-origin sandbox (`server.js:201-241`). |
| **Technical & Mathematical Accuracy** | **21 / 25** | **PASS:** Exact category byte totals (`summarizeDirectory`), before/after SWD calculations, `previewToken` wiring. | **`-2`**: `<img .../>` self-closing regex breaks markup (`<img ... / loading="lazy">`) and HTML optimization overwrites `outBuf` even if larger (`optimizationService.js:1399-1418`).<br>**`-1`**: Contradictory `status: 'SUCCESS'` on failed `Terser` file rows while marking run `'PARTIAL_SUCCESS'`, plus silent HTML/CSS failure swallowing (`L1407-1459,1615`).<br>**`-1`**: `runControlledOptimization` rasterizes `.svg` with `sharp` instead of `svgo` (`L438-458`); 0-byte ZIP throws `422 EMPTY_CAPTURE` instead of `400` (`L1482-1489`). |
| **Security & Input Hardening** | **14 / 25** | **PASS:** `PK\x03\x04` magic bytes, Zip-Slip `path.resolve` check, Unix symlink (`0o120000`) & executable blocking, `user_id` isolation, `zipDownloadLimiter`, `RUNS_SANDBOX_CSP` (`sandbox allow-scripts` without `allow-same-origin`), `403` enumeration block. | **`-5` [Critical]**: Synchronous `AdmZip.getData()` Zip-bomb OOM DoS before checking `data.length > 100 MB`, plus full-archive RAM buffering (`validatedEntries`, `memoryStorage`, `zip.toBuffer()`, `optimizationService.js:1261,1316-1338`, `v2Optimization.js:49-51,477-479`).<br>**`-3` [High]**: Post-extraction errors & failed DB persistence leave orphaned directories on disk (`optimizationService.js:1358-1630`, `v2Optimization.js:359,434-451`).<br>**`-2`**: Preview tokens share `JWT_SECRET` & pass `authMiddleware.js` + leak via URL query strings (`server.js:172-297`).<br>**`-1`**: Unauthenticated legacy `/controlled-site/original` & `/optimized` routes (`server.js:236-237`), unvalidated `\0` filenames, & `LIMIT ${safeLimit}` (`v2DbService.js:394`). |
| **UI/UX & Error Resilience** | **11 / 15** | **PASS:** `withPreviewToken` on iframes & tabs (`OptimizationPage.js:33-37,455-503`), layout toggle, `max-w-7xl`. | **`-2` [High]**: Mozilla theme erases dark-header `Back to Dashboard` borders (`OptimizationPage.js:181,187`) and kills white button hover states (`L266`, `index.css:96-114`).<br>**`-1`**: Tiny `energySavedKWh` renders in scientific notation (`OptimizationPage.js:328`).<br>**`-1`**: `downloadOptimizedZip` uses `responseType: "blob"`, breaking refresh retry & server JSON error text (`v2Service.js:129-141`). |

---

## 5. Validation — **81 / 100**
*(Files: `frontend/src/pages/ValidationPage.js`, `backend/routes/v2Validation.js`, `backend/services/validationService.js`, `backend/services/v2DbService.js`, `backend/utils/urlValidator.js`)*

| Category | Score | Pass Checks | Exact Point Deductions & Evidence |
|---|---:|---|---|
| **Functional Completeness** | **31 / 35** | **PASS:** 1–10 repetition Playwright validation, supports both uploaded ZIP runs and built-in controlled benchmark (`optimizationRunId: null`), CSV & JSON exports, experiment history. | **`-2`**: Silent fallback to `research/test-website` when a specified `optimizationRunId` lacks isolated `index.html` artifacts (`v2Validation.js:96-107`, `validationService.js:277-286`).<br>**`-2`**: Missing `DELETE` route/UI for experiments & invalid `?format=` silently returns JSON instead of `400` (`v2Validation.js:187-218`). |
| **Technical & Mathematical Accuracy** | **24 / 25** | **PASS:** SWD v4 (`0.06`, `312/442`) + `0.15` decay provenance (`validationService.js:121-126`), sample `stdDev` (`n - 1`), division-by-zero protection, zero stale hardcoded CatBoost numbers. | **`-1`**: `LandingPage.js:36-40,140-196` illustrative specimen card values are approximate rather than exact SWD formula outputs. |
| **Security & Input Hardening** | **15 / 25** | **PASS:** `authenticateToken` + `user_id` ownership on all validation/export routes (`v2Validation.js:66,154,172,193`, `v2DbService.js:560,571`), `heavyScanLimiter` on `POST /run`. | **`-4` [High]**: `isControlledLocalUrl` (`urlValidator.js:52-68`) `startsWith(configuredBase)` prefix bypass leaks `controlledAuthToken` during `allowControlledLocal` runs (`analysisService.js:94-100`).<br>**`-3` [Medium]**: CSV formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`) in `exportExperimentToCsv` (`validationService.js:345-351,386-391`).<br>**`-2`**: Unthrottled `GET /experiments/:id/export` (`server.js:138-139`) & `LIMIT ${safeLimit}` (`v2DbService.js:562`).<br>**`-1`**: `research/test-website` missing from `./backend` Docker build context (`Dockerfile:19`). |
| **UI/UX & Error Resilience** | **11 / 15** | **PASS:** `formatDeltaPct` (`ValidationPage.js:24-32`) prevents `--X%` / `+-X%`, benchmark runnable with 0 ZIP uploads, `max-w-7xl` layout. | **`-2` [High]**: `responseType: "blob"` on `exportValidationExperiment` breaks auto JWT refresh & hides server JSON error messages (`v2Service.js:173-179`, `ValidationPage.js:123-142`).<br>**`-2`**: History table skips `formatDeltaPct` (`ValidationPage.js:452`), Delta cell hardcoded green on regressions (`L406`), and UI hides per-rep scans & `stdDev`/`min`/`max`. |

---

## 6. ML (CatBoost) — **86 / 100**
*(Files: `frontend/src/pages/MlPredictorPage.js`, `backend/services/mlPredictorService.js`, `backend/routes/v2Ml.js`, `backend/ml/train_catboost.py`, `backend/ml/predict_catboost.py`, `backend/ml_models/catboost_bundle.json`)*

| Category | Score | Pass Checks | Exact Point Deductions & Evidence |
|---|---:|---|---|
| **Functional Completeness** | **33 / 35** | **PASS:** Live `CatBoostRegressor` `.cbm` (`453,680` B) on 45 real scans + 1,200 benchmark samples, `--worker` IPC, Shapley attributions (`ShapValues`), Simple+Detailed `topFeatureDrivers`, `Export Report` wired. | **`-1`**: `train_catboost.py:435` reads `.env` only, ignoring `os.environ` in containerized envs.<br>**`-1`**: `MlPredictorPage.js` does not sync `?analysisId=` or `ActiveScanContext`. |
| **Technical & Mathematical Accuracy** | **22 / 25** | **PASS:** Verified `catboost_bundle.json`: `realDbSamples: 45`, `totalSamples: 1245`, `uniqueDomainGroups: 345`, 5-fold `GroupKFold`, `R² = 0.994`, `MAE = 0.004499`, `RMSE = 0.012713`. | **`-2`**: `is_green_host` evaluation inconsistency (`=== 1` at `mlPredictorService.js:538` vs `Boolean(...)` at `L549`).<br>**`-1`**: Ground truth relies predominantly on 1,200 synthetic formula samples; UI subtitle hardcodes `"1,200-sample"` (`MlPredictorPage.js:252`). |
| **Security & Input Hardening** | **19 / 25** | **PASS:** `spawn` uses argument arrays (zero `shell: true`, `L193,295`), `isTrainingInProgress` `409` mutex, `120000 ms` train timeout, `15000 ms` worker timeout, `PYTHON_PATH` prioritization skipping `WindowsApps` stub, `heavyScanLimiter` on `/train` & `/predict`, numeric validation. | **`-3` [High]**: `train_catboost.py:208-231` ignores `DB_SSL_CA_PEM` and silently disables SSL if `ca_path` is absent (fails open).<br>**`-2`**: `v2Ml.js:79-146` falsy-skips `analysisId: 0`, spreads extra keys, leaves ratios/`is_green_host > 1`/`targetUrl` unbounded.<br>**`-1`**: `POST /api/v2/ml/extract-features` not wrapped in `heavyScanLimiter` (`server.js:141-143`); `/train` shares `60/15m` rate quota. |
| **UI/UX & Error Resilience** | **12 / 15** | **PASS:** Clean `503` un-trained & `409` active-training states, humanized `DRIVER_META` labels, `"Yes"`/`"No"` `is_green_host`. | **`-1`**: Wedged single-threaded worker is not reset via `resetCatBoostWorker()` after `15000 ms` timeout (`mlPredictorService.js:261-279`).<br>**`-1`**: Axios lacks explicit `130000 ms` timeout on `trainMlModel()` & `retrainNotice` persists across scan switches (`MlPredictorPage.js:183-204`).<br>**`-1`**: Wide fixed chart margins (`margin.left: 160`, `YAxis width: 185`) cramp narrow screens. |

---

## 7. Shared Auth, Middleware & Infrastructure — **79 / 100**
*(Files: `backend/server.js`, `backend/middleware/authMiddleware.js`, `backend/routes/auth.js`, `backend/db.js`, `backend/services/dbService.js`, `v2DbService.js`, `frontend/src/services/api.js`, `frontend/src/context/AuthContext.js`, `backend/Dockerfile`, `frontend/nginx.conf`, `backend/package.json`)*

| Category | Score | Pass Checks | Exact Point Deductions & Evidence |
|---|---:|---|---|
| **Functional Completeness** | **29 / 35** | **PASS:** JWT access/refresh rotation, Axios single-flight `refreshPromise` lock (`api.js:31-69`), Aiven SSL (`DB_SSL_CA_PEM` in `db.js`), PlayWright + Python 3 + CatBoost in `Dockerfile`. | **`-3` [High]**: `research/test-website` sits outside `./backend` Docker context & `certs/ca.pem` is `.dockerignore`d (`Dockerfile:19`, `docker-compose.yml:3-4`).<br>**`-2` [High]**: Zero executable unit/integration/E2E tests (`backend` `npm test` exits `1`) + corrupt UTF-16 `"description"` & wrong `"main": "index.js"` in `backend/package.json:4-9`.<br>**`-1`**: `AuthContext` state desyncs when Axios rotates `localStorage.accessToken` silently. |
| **Technical & Mathematical Accuracy** | **23 / 25** | **PASS:** Fail-fast startup checks (`FRONTEND_ORIGIN`, `PORT`, `JWT_SECRET`, `JWT_REFRESH_SECRET` at `server.js:35-46`), `trust proxy`, `1mb` JSON limit. | **`-1`**: `analysis.js:338` invokes `await ensureHistoryColumns()` on every `GET /analysis/history`.<br>**`-1`**: `database-aiven.sql:28` caps `websites.url` at `VARCHAR(255)` vs `512` in v2 tables. |
| **Security & Input Hardening** | **15 / 25** | **PASS:** Strict CORS allowlist, `authLimiter` on `/login`/`/register`/`/refresh`, strict `RUNS_SANDBOX_CSP` (no `allow-same-origin`). | **`-3` [High]**: `authMiddleware.js:15-21` accepts `controlled_run_preview` tokens signed with `JWT_SECRET` (missing `purpose` guard).<br>**`-3` [High]**: `auth.js:93-175` bcrypt-hashes ~150-byte refresh JWTs (72-byte truncation ignores signature & `jti` tail).<br>**`-2`**: Cookie-backed `/refresh` & `/logout` lack CSRF custom-header/token defense (`sameSite: 'none'`) + `localStorage` `accessToken` XSS exposure.<br>**`-2`**: `nginx.conf` lacks security headers; `/logout` lacks `authLimiter`; `LIMIT ${safeLimit}` interpolated in 5 SQL queries; `Dockerfile` runs as `root`. |
| **UI/UX & Error Resilience** | **12 / 15** | **PASS:** Unified `'Invalid email or password.'` login error, sanitized production `500` responses, clean dual-theme toggle in `Navbar`. | **`-2` [High]**: Mozilla mode `.cl-navbar` `.border-[#285943]` & `.bg-[#123024]` turn `#161616` on `#161616`, hiding navbar borders & user badge (`Navbar.js:32,136,143,176,184,226`, `index.css:74-133`).<br>**`-1`**: `api.js` lacks default timeout & Blob unwrapping on download errors. |

---

## Top Priorities to Raise Composite Score from `81 / 100` to `95+ / 100`

1. **Critical Security:** Fix Playwright `3xx` redirect SSRF bypass via `route.fetch({ maxRedirects: 0 })` + per-hop validation (`analysisService.js`), and stream ZIP decompression/downloads to eliminate `AdmZip.getData()` Zip-bomb OOM (`optimizationService.js`, `v2Optimization.js`).
2. **High Security & Auth:** Separate `previewToken` signing secret & block `purpose` tokens in `authMiddleware.js`; replace 72-byte `bcrypt` refresh token hashing with `SHA-256` (`auth.js`); enforce `/` boundaries on `isControlledLocalUrl` (`urlValidator.js`) and pin DNS sockets; merge `os.environ` & `DB_SSL_CA_PEM` into `train_catboost.py`; validate AI prompt payloads & sanitize untrusted text (`recommendations.js`, `seoRecommendations.js`).
3. **High UX & Downloads:** Fix Mozilla CSS override conflicts (`index.css`, `AnalysisHistoryList.js`, `Navbar.js`, `ScanReportView.js`, `OptimizationPage.js`) and unwrap `Blob` JSON errors in `api.js` so exports refresh JWTs and show readable errors.
4. **Tests & Docker:** Add unit/integration suites (`node --test` / Jest / `pytest`), clean up post-extraction optimization artifacts, and align `Dockerfile` build context with `research/test-website`.
