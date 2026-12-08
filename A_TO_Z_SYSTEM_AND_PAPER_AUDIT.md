# CarbonLens 2.0 — A-to-Z Forensic System, Security & Research-Gap Audit

**Audit Date:** 2026-12-08  
**Scope:** Strictly read-only forensic inspection of all 6 feature modules + shared auth, middleware, API client, SQL persistence, Dual-UI theme system, architecture/planning docs, and `D:\CarbonLens\research\`.  
**Constraints Respected:** Zero source edits, zero Aiven MySQL writes, zero `git push`, and `backend/ml_models/catboost_bundle.json` left untouched.

---

## Executive Summary & Overall Verdict

1. **Part 1 (End-to-End Engineering & Security Readiness):** **ALL 7 audited areas clear the 92+/100 production-readiness bar** after the V2 remediation pass, with scores ranging from **93/100 to 98/100** (mean **95.6 / 100**). No critical security vulnerabilities or broken end-to-end persistence loops remain, though **4 notable polish/edge-case bugs** were uncovered:
   - **Shared Dual-UI Shell (`frontend/src/index.css:63-66` vs `109-112`):** In Mozilla mode (`data-ui-theme="mozilla"`), `[data-ui-theme="mozilla"] .bg-[#0B2118]` appears *after* `.cl-app-shell` with identical `(0,2,0)` specificity and overrides the `#fafafa` shell background back to `#161616` on routes lacking their own `bg-[#FAFAFA]` wrapper (affecting report views on `Dashboard`, `OptimizationPage`, `MlPredictorPage`, `Login`, `Register`, `AnalysisResult`).
   - **Same-Element Badge Selector Miss (`frontend/src/index.css:190`):** `[data-ui-theme="mozilla"] .bg-[#123024] .text-[#6EE7B7]` uses a descendant combinator, missing elements that carry both `bg-[#123024]` and `text-[#6EE7B7]` on the same `<span>`/`<button>` (`AiAgentPage.js:368`, `ValidationPage.js:392`, `MlPredictorPage.js:305, 520, 546`, `AnalysisSummary.js:132`).
   - **Optimizer `index.htm` Telemetry Skip (`backend/services/optimizationService.js:909, 912`):** `measureControlledSitesInBrowser` checks `fs.existsSync(path.join(..., 'index.html'))` instead of `findEntryHtmlName(...)`, silently skipping Playwright measurements (`original = null`, `optimized = null`, `comparison = null`) for `.htm` ZIP bundles even though serve URLs now support `.htm`.
   - **Simulator Mozilla Disclaimer Contrast (`frontend/src/pages/SimulatorPage.js:1408`):** Renders `text-[#FAF8F3]/75` directly on the transparent `#fafafa` Mozilla shell background, making the disclaimer nearly invisible.
2. **Part 2 (Research Paper / Module F Extraction — Critical Documentation Gap Uncovered):**
   - **No IEEE research paper or manuscript file exists anywhere inside `D:\CarbonLens\research\` or `D:\CarbonLens\`.**
   - Direct directory/file inspection confirmed `D:\CarbonLens\research\` contains **only** `figures/` (3 PNGs), `results/` (2 CSVs + 1 JSON), and `test-website/` (`original/` + `optimized/`). No `.tex`, `.docx`, or `.txt` manuscript exists, and the only PDF anywhere in the repository is `D:\CarbonLens\FULL_FEATURE_AND_SECURITY_AUDIT.pdf`.
   - Full line-by-line inspection of `CARBONLENS_V2_ARCHITECTURE.md`, `CARBONLENS_V2_GAP_ANALYSIS.md`, `CARBONLENS_V2_IMPLEMENTATION_PLAN.md`, `CARBONLENS_CATBOOST_FUTURE_IMPLEMENTATION.md`, `README.md`, and all SQL schema/migration files confirmed **zero written specification** for **Module F: Carbon-Aware Infrastructure Optimization** or its **4 core features** on disk today.

---

## Part 1: Module-by-Module Forensic Scorecard (`/100`)

### Rubric
- **Functional Reality & End-to-End Execution:** `/35`
- **Technical, Algorithmic & Equation Integrity:** `/25`
- **Security, Resilience & Resource Hardening:** `/25`
- **UI/UX, Dual-Theme Consistency & Error Handling:** `/15`

| Module / Area | Functional (`/35`) | Tech & Equations (`/25`) | Security (`/25`) | UI/UX & Theme (`/15`) | Total (`/100`) | Clears `92+`? |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **1. Dashboard & Scanner** | 32 | 24 | 23 | 14 | **93 / 100** | **PASS (Yes)** |
| **2. Simulator** | 35 | 25 | 24 | 13 | **97 / 100** | **PASS (Yes)** |
| **3. AI Agent** | 34 | 24 | 23 | 14 | **95 / 100** | **PASS (Yes)** |
| **4. Optimizer** | 32 | 24 | 24 | 14 | **94 / 100** | **PASS (Yes)** |
| **5. Validation** | 35 | 25 | 24 | 14 | **98 / 100** | **PASS (Yes)** |
| **6. ML Predictor** | 35 | 25 | 24 | 14 | **98 / 100** | **PASS (Yes)** |
| **7. Shared Auth, Middleware, API & Dual-UI** | 33 | 25 | 24 | 12 | **94 / 100** | **PASS (Yes)** |

---

### Detailed Audit Breakdown & Remaining Issues

#### Area 1 — Module 1: Dashboard & Live/ZIP Scanner (`93 / 100`)
**Inspected Files:** `frontend/src/pages/Dashboard.js`, `frontend/src/components/ScanReportView.js`, `frontend/src/components/AnalysisSummary.js`, `frontend/src/components/AnalysisHistoryList.js`, `backend/services/analysisService.js`, `backend/services/crawlerService.js`, `backend/services/normalizationService.js`, `backend/utils/urlValidator.js`.

- **Verified Passes:**
  - Ephemeral ZIP ID guard (`ScanReportView.js:93-102`) prevents `ZIP-LOCAL` and unpersisted `ZIP-zip-<timestamp>` IDs from polluting `ActiveScanContext` / `localStorage`, and `Dashboard.js:255-264` gates `setActiveScan` / `?analysisId=` on `persistedRunId`.
  - Playwright SSRF guard (`analysisService.js:77-155`) intercepts all sub-resources, aborts `media`/`websocket`/`eventsource`, fetches manually with `route.fetch({ maxRedirects: 0 })`, validates up to 5 redirect hops with `validatePublicHttpUrl`, strips `host`, and scopes `Authorization` strictly to `scopedRunPrefix` (`lines 88-94, 118-123`).
  - Crawler SSRF guard (`crawlerService.js:9-54, 155-186`) pins resolved sockets via `ssrfSafeLookup` on custom `http.Agent`/`https.Agent` and re-validates child sitemaps, `robots.txt` `Sitemap:` targets, and redirect hops.
  - SWD v4 math (`0.06 kWh/GB`, `312` green / `442` standard gCO2e/kWh, `round(100 * exp(-0.15 * MB))`) in `normalizationService.js:34-40, 108-142` and Dual-Theme workspace styling in `Dashboard.js:414-560` & `AnalysisHistoryList.js:144-187` pass.
- **Remaining Deductions (`-7`):**
  1. **[-1.5] WAF JS-Challenge Heuristic Bypass (`backend/services/analysisService.js:276-277, 336-337`):** `blockedByHttpStatus = mainStatus >= 400 && metrics.totalRequests <= 3 && metrics.totalBytes < 32 * 1024` misses Cloudflare/Akamai 403/429/503 challenge interstitials that load `> 3` scripts or `> 32 KB`, scoring blocked interstitials as valid ultra-lean websites.
  2. **[-1.0] Unhandled `page.evaluate` on Destroyed Navigation Context (`backend/services/analysisService.js:300-325`):** If `page.goto` fails and Chromium destroys the execution frame, `page.evaluate(...)` can throw an uncaught error returning HTTP `500` instead of structured `422 EMPTY_CAPTURE`.
  3. **[-0.5] Silent `persistenceError` on ZIP Upload (`frontend/src/pages/Dashboard.js:252, 616-628`):** Captures `persistenceError: res.persistenceError || null` in `zipAudit` state but never displays a warning banner when DB persistence fails (unlike `OptimizationPage.js:108-113`).
  4. **[-1.0] `isLocalOrPrivateHost` Partial CIDR Coverage (`backend/services/normalizationService.js:84-94`):** Checks `localhost`, `127.0.0.1`, `::1`, `.local`, `10.*`, and `192.168.*`, but omits `172.16.0.0/12`, `169.254.0.0/16`, and `100.64.0.0/10` (currently mitigated upstream by `urlValidator.js` for public scans).
  5. **[-2.0] Playwright DNS Rebinding TOCTOU & SSRF Error Masking (`backend/services/analysisService.js:125, 279-297`):** `route.fetch()` resolves DNS independently of `validatePublicHttpUrl()`, leaving a narrow DNS-rebinding TOCTOU window (unlike `crawlerService.js`), and a blocked redirect hop (`route.abort('blockedbyclient')`) triggers a 2s retry and surfaces as `422 EMPTY_CAPTURE` instead of `400`.
  6. **[-1.0] Mozilla Shell Inheritance & Same-Element Badge Color (`Dashboard.js:563`, `index.css:109, 190`, `AnalysisSummary.js:132, 262, 282, 475, 494`):** Report views on `Dashboard` inherit `#161616` instead of `#fafafa` in Mozilla mode due to the `.cl-app-shell` CSS cascade bug; badges carrying both `bg-[#123024]` and `text-[#6EE7B7]` render `#ffffff` instead of `#00d230` (still legible).

---

#### Area 2 — Module 2: Carbon & Performance Simulator (`97 / 100`)
**Inspected Files:** `frontend/src/pages/SimulatorPage.js`, `backend/services/simulationService.js`, `backend/routes/v2Simulations.js`, `backend/services/v2DbService.js`, `frontend/src/index.css`.

- **Verified Passes:**
  - `internalSearchSyncRef` (`SimulatorPage.js:360, 373-377, 496-499`) prevents `setSearchParams({ analysisId })` from flashing/reloading state on preview.
  - Disabled slider percentages are validated and preserved in `assumptions` (`simulationService.js:360-409, 560-561`, applying `effectiveReductionPct: 0` when disabled), accurately restored via `restoreConfigFromSaved` (`SimulatorPage.js:161-181`), and protected against baseline sync overwrites via `skipNextBaselineGreenSyncRef` (`L359, 436-439, 1462-1464`).
  - Multiplicative compounding (`1 - Product(1 - r_i)` capped at `90%` images / `85%` JS / `85%` CSS) and strict byte conservation (`simTotalBytes === sum(simulated categories)`) hold (`simulationService.js:174-194, 278-286, 432-445, 539-541`).
  - All `v2Simulations.js` routes enforce `authenticateToken`, scope DB queries to `req.user.id`, and return `422` on 0-byte baselines.
- **Remaining Deductions (`-3`):**
  1. **[-2.0] Invisible Disclaimer in Mozilla Theme (`frontend/src/pages/SimulatorPage.js:1408`):** `<p className="text-xs text-[#FAF8F3]/75 border-t-2 border-[#1E4A36] pt-3">` sits directly on the `#fafafa` Mozilla shell without a dark card background, rendering near-white text on white.
  2. **[-1.0] Unconstrained Fallback `baselineMetrics` Input (`backend/routes/v2Simulations.js:68-70`):** Callers omitting `baselineAnalysisId` can supply arbitrary non-negative `baselineMetrics` (safely clamped in `toSafeNonNeg` and clearly labeled `SIMULATED / HYPOTHETICAL RESULTS`, low risk). *Minor UX nit:* `handleSaveSimulation` (`L507-536`) does not sync `setSearchParams` if saved before running preview.

---

#### Area 3 — Module 3: AI Sustainability Agent (`95 / 100`)
**Inspected Files:** `frontend/src/pages/AiAgentPage.js`, `backend/services/sustainabilityAgentService.js`, `backend/routes/v2Agent.js`, `backend/routes/recommendations.js`, `backend/routes/seoRecommendations.js`, `frontend/src/utils/auditReportExport.js`.

- **Verified Passes:**
  - `internalSearchSyncRef` (`AiAgentPage.js:62, 65-68, 153-156`) stops `setSearchParams({ analysisId })` from re-running `loadInitial` and clobbering `cachedFlag(false)` after a fresh regeneration (`handleRunAgent(true)`).
  - Print/HTML Export reads `evidence?.energyEstimateKWh ?? evidence?.estimatedEnergyKWh ?? null` and `evidence?.co2EstimateGrams ?? evidence?.co2Grams ?? null` (`AiAgentPage.js:334-337`), matching `sustainabilityAgentService.js:605-606`.
  - `recommendations.js:355-389` validates byte/count/score metrics strictly (`400` on non-finite, empty string, negative, or non-plain `rawScrapedData`); `seoRecommendations.js:115-137` serializes site metadata as bounded JSON inside `<untrusted_site_metadata>...</untrusted_site_metadata>`; all three AI services map `fallbackReason` to safe bucket strings without leaking raw error text (`seoRecommendations.js:211-216`, `recommendations.js:403-408`, `sustainabilityAgentService.js:772-777`).
- **Remaining Deductions (`-5`):**
  1. **[-1.0] Export Fallback Schema Mismatch & Stale Report on Query Switch (`frontend/src/pages/AiAgentPage.js:88-95, 312-340`):** When `scanRecord` is `null`, `baseAnalysis` puts `TOTAL_TRANSMITTED_WEIGHT` inside `RECONSTRUCTED_METRICS` and uses `ASSETS_TRANSMITTED_BYTES`, whereas `auditReportExport.js:74, 120, 193` expects `phase2.TOTAL_TRANSMITTED_WEIGHT`, `phase1.EXTRACTED_PAYLOAD_SIGNATURES`, and `AI_METRICS_INPUT.rawScrapedData`. Also `loadInitial()` does not reset `activeReport(null)` when `?analysisId=` changes externally to a scan without a saved report.
  2. **[-1.0] Secondary Telemetry Validation Gap (`backend/routes/recommendations.js:71, 80, 355-378`):** `timeToFirstByteMs` and `thirdPartyRequests` are omitted from the explicit validation arrays (coerced safely via `Number(...) || 0`, inconsistent with other fields).
  3. **[-2.0] Prompt Delimiter & Body Guard Consistency (`sustainabilityAgentService.js:638`, `seoRecommendations.js:233`):**
     - `sustainabilityAgentService.js:638` interpolates `scan.targetUrl` directly without `<untrusted_site_metadata>` delimiters (control characters are stripped and truncated to 256 chars at `L187-191`, mitigating severity).
     - `seoRecommendations.js:233` destructures `const { seoMetrics } = req.body;` without `|| {}` outside `try/catch` (if mounted and sent an empty body under Express 5.2.1, throws `500` instead of `400`).
  4. **[-1.0] Badge Contrast in Mozilla Theme (`AiAgentPage.js:368`, `frontend/src/index.css:190`):** Element has both `bg-[#123024]` and `text-[#6EE7B7]` on the same `<span>`, missing the descendant rule and falling back to `#007a1c` on `#161616` (~3.26:1 contrast).

---

#### Area 4 — Module 4: Asset Optimizer (`94 / 100`)
**Inspected Files:** `frontend/src/pages/OptimizationPage.js`, `backend/services/optimizationService.js`, `backend/routes/v2Optimization.js`, `backend/utils/zipStream.js`.

- **Verified Passes:**
  - `originalServePath` and `optimizedServePath` (`optimizationService.js:1254-1262, 1592-1593`) append `${entryHtmlName}` directly (`index.html` or `index.htm`).
  - `succeededCount` (`optimizationService.js:1498, 1662`) counts strictly `o.status === 'SUCCESS'`, excluding `'FALLBACK'`.
  - `zipStream.js:48-60, 208-212` and `v2Optimization.js:512-514` clean up streams on `res.once('close')` / `once('error')` and guard `if (res.headersSent) return res.destroy(error);`.
  - Upload extraction (`optimizationService.js:1264-1383`, `v2Optimization.js:12-79`) enforces `PK\x03\x04` magic bytes, 30 MB disk upload cap, symlink/executable rejection, Zip-Slip boundary checks, `MAX_FILES = 1000`, and bounded inflation capped at 100 MB total uncompressed.
- **Remaining Deductions (`-6`):**
  1. **[-2.0] `.htm` Browser Telemetry Silently Skipped (`backend/services/optimizationService.js:909, 912`):** `measureControlledSitesInBrowser` checks `fs.existsSync(path.join(targetOrigDir, 'index.html'))` and `fs.existsSync(path.join(targetDir, 'index.html'))` rather than `Boolean(findEntryHtmlName(...))`. Any `.htm` ZIP skips Playwright verification entirely (`original`, `optimized`, `comparison` all `null`).
  2. **[-1.0] Orphaned `PENDING` DB Row on Post-Optimization Save Failure (`backend/routes/v2Optimization.js:430-437`):** If `createPendingOptimizationRun` succeeds and `optimizeUploadedZip` succeeds, but `updateOptimizationRunResult` fails, the endpoint returns `201` (`persisted: false`) while leaving a permanent `PENDING` row with `{}` summary shown in `GET /runs` with `"Unavailable"` metrics.
  3. **[-0.5] Wrapper-Unwrap Same-Name Collision (`backend/services/optimizationService.js:1388-1398`):** A ZIP structured as `site/index.html` + `site/site/asset.js` moves `asset.js` into `originalDir/site/asset.js` and then `fs.rmSync(wrapperDir, { recursive: true, force: true })` deletes `originalDir/site`.
  4. **[-0.5] Decorative `alt=""` Flagged (`optimizationService.js:992`):** `inspectHtmlSeoSnapshot` counts decorative empty `alt=""` attributes as missing alt text.
  5. **[-1.0] Broad Multer MIME (`v2Optimization.js:60`):** Permits `application/octet-stream` (mitigated by `.zip` extension + `PK\x03\x04` magic-byte checks).
  6. **[-1.0] Mozilla Shell BG & `'FALLBACK'` Row Styling (`OptimizationPage.js:164, 597-604`):** Outer wrapper inherits `#161616` instead of `#FAFAFA` in Mozilla mode; `'FALLBACK'` operations share the red `#991B1B` styling of `'FAILED'`.

---

#### Area 5 — Module 5: Empirical Validation (`98 / 100`)
**Inspected Files:** `frontend/src/pages/ValidationPage.js`, `backend/services/validationService.js`, `backend/routes/v2Validation.js`, `backend/server.js`, `backend/services/v2DbService.js`.

- **Verified Passes:**
  - `.htm` serve paths work end-to-end across `v2Validation.js:92-110`, `server.js:158, 292` (`index: ['index.html', 'index.htm']`), and `validationService.js:262-268`.
  - `ValidationPage.js:63` filters out `FAILED` optimization runs from the dropdown.
  - `csvEscape` (`validationService.js:353-360`) neutralizes CSV formula injection (`^[=+\-@\t\r]`) and properly quotes delimiters.
  - Exact sample mean, `n - 1` `stdDev` (`L26-31`), safe zero-denominator delta calculations (`L54-66`), and transactional MySQL persistence (`v2DbService.js:416-500`) verified.
- **Remaining Deductions (`-2`):**
  1. **[-1.0] Backend Missing `FAILED` Run Rejection & Stale Query Selection (`v2Validation.js:66-71`, `ValidationPage.js:46, 66-68`):** Direct API requests against a `FAILED` run with leftover disk files are not rejected on status; frontend leaves an unlisted/failed `?optimizationRunId=` selected in state even after filtering `eligibleRuns`.
  2. **[-1.0] Same-Element Badge Contrast (`ValidationPage.js:392`, `index.css:190`):** `MEASURED` badge carries `bg-[#123024] text-[#6EE7B7]` on one `<span>`, falling back to `#007a1c` on `#161616` in Mozilla mode.

---

#### Area 6 — Module 6: CatBoost ML Predictor (`98 / 100`)
**Inspected Files:** `frontend/src/pages/MlPredictorPage.js`, `backend/services/mlPredictorService.js`, `backend/routes/v2Ml.js`, `backend/ml/train_catboost.py`, `backend/ml/predict_catboost.py`, `backend/ml_models/catboost_bundle.json`.

- **Verified Passes:**
  - Worker exit race eliminated: `ensureCatBoostWorker()` (`mlPredictorService.js:205-268`) scopes `localBuffer` and `localPending` (`proc._pendingRequests`) per spawned process `proc` and checks `workerProcess === proc` in `error`, `stdout`, and `exit` handlers.
  - `v2Ml.js:50-53, 79-94` catches `analysisId === 0`, negative IDs, and non-integers (`400`) even when `features` is supplied; `v2Ml.js:109-171` validates all 21 features with finite non-negative bounds, `[0, 1]` ratios, `total_bytes > 0`, and normalized `is_green_host`.
  - `mlPredictorService.js:554-560` keeps `isGreenHost` unified with `decayK` / `predictedCarbonScore`.
  - `train_catboost.py:231-250, 463-464` respects `os.environ` priority over `.env`, writes temp SSL CA PEMs with `0o600` permissions (cleaned up in `except` & `finally`), enforces `ssl_verify_cert = True`, and fails closed if CA certs are missing under SSL.
  - Verified `catboost_bundle.json`: `status: "ACTIVE"`, `trained: true`, `realDbSamples: 45`, `calibratedBenchmarkSamples: 1200`, `totalSamples: 1245`, `uniqueDomainGroups: 345`, `R2: 0.994`, `MAE: 0.004499`, `RMSE: 0.012713`, `featureCount: 21`, `crossValidationFolds: 5`.
- **Remaining Deductions (`-2`):**
  1. **[-1.0] Minor Coercion & Dead-Var Cleanup (`v2Ml.js:83`, `mlPredictorService.js:161, 166-168`):**
     - `analysisId: true` is not explicitly rejected before `Number(...)` in `v2Ml.js:83` (coerces to `1`, still ownership-checked).
     - `mlPredictorService.js:161` uses truthy `scanRow.is_green_host || scanRow.isGreenHost ? 1 : 0` (string `"0"` would evaluate truthy, though MySQL returns numeric `0`/`1`).
     - Unused module-level `workerBuffer` / `pendingRequests` variables remain at `mlPredictorService.js:166-168`.
  2. **[-1.0] Badge Contrast & Disabled/Hover State (`MlPredictorPage.js:289-294, 305, 450, 520, 546`):**
     - Same-element `bg-[#123024] text-[#6EE7B7]` and `bg-[#0B2118] text-[#6EE7B7]` buttons/badges render `#007a1c` on `#161616` in Mozilla mode (`index.css:190` descendant combinator miss).
     - `!isTrained` banner (`MlPredictorPage.js:289-294`) uses mint `text-[#6EE7B7]` on cream `bg-[#FAF8F3]` in Classic mode.
     - `Extract 21 Features` (`MlPredictorPage.js:450`) loses hover styling in Mozilla mode (`index.css:128` `!important`).

---

#### Area 7 — Shared Auth, Middleware, API & Dual-UI Shell (`94 / 100`)
**Inspected Files:** `backend/server.js`, `backend/middleware/authMiddleware.js`, `backend/routes/auth.js`, `backend/utils/previewToken.js`, `backend/services/v2DbService.js`, `backend/services/dbService.js`, `frontend/src/App.js`, `frontend/src/index.css`, `frontend/src/components/Navbar.js`, `frontend/src/services/api.js`, `frontend/src/context/AuthContext.js`.

- **Verified Passes:**
  - `?previewToken=` strictly validates dedicated `controlled_run_preview` tokens (`server.js:186-192`, `previewToken.js:4-42`), rejecting general `JWT_SECRET` tokens (`403`).
  - `authMiddleware.js:19-21` rejects tokens carrying unexpected `purpose` claims or invalid `user.id` (`403`).
  - `auth.js:99-107, 153-164` rotates SHA-256 refresh tokens with `jti` (`crypto.randomUUID()`), verifies SHA-256 digests using `crypto.timingSafeEqual`, and supports legacy `$2[aby]$` bcrypt refresh tokens.
  - `api.js:52-88` unwraps JSON `Blob` errors cleanly prior to deciding on silent token refresh.
  - Sidebar active hover (`index.css:114-126`) and `MlPredictorPage.js` Mozilla dark headers (`index.css:217-223`) render cleanly.
- **Remaining Deductions (`-6`):**
  1. **[-2.0] Critical Mozilla Shell CSS Cascade Bug (`frontend/src/App.js:24`, `frontend/src/index.css:63-66` vs `109-112`):** `.cl-app-shell` and `.bg-[#0B2118]` sit on the same root `<div>` with identical `(0,2,0)` specificity; `.bg-[#0B2118]` appears later in `index.css` and forces `#161616` background on any route without its own `bg-[#FAFAFA]` wrapper.
  2. **[-1.0] Dual-Theme Utility Gaps (`frontend/src/index.css:128, 190`):** Descendant selector `.bg-[#123024] .text-[#6EE7B7]` misses same-element badges, and `index.css:128` overrides button hover transitions.
  3. **[-2.0] Guest Mobile Theme Toggle & Refresh Context Sync (`Navbar.js:232-246`, `api.js:42`, `AuthContext.js:7-9`):** Unauthenticated mobile header omits `renderThemeToggle`; silent refresh updates `localStorage` without updating React `AuthContext.accessToken` state.
  4. **[-1.0] Header/Cookie Preview Token `purpose` Consistency (`backend/server.js:199-212`):** `authorizeControlledRunAccess` fallback does not reject arbitrary unexpected `purpose` claims identically to `authMiddleware.js:19`.

---

## Part 2: Research Paper & Tech/Idea Gap Analysis

### 1. Exact Inventory Finding for `D:\CarbonLens\research\` (Missing Manuscript / Module F Spec)

Strict filesystem inspection verified that **`D:\CarbonLens\research\` contains NO research paper, IEEE manuscript, `.tex`, `.docx`, `.pdf`, or Markdown specification document**:

| Path on Disk | Size / Contents | Purpose Observed |
| :--- | :--- | :--- |
| `D:\CarbonLens\research\figures\controlled_site_original.png` | `953,265 B` | Controlled site baseline screenshot |
| `D:\CarbonLens\research\figures\controlled_site_optimized.png` | `863,090 B` | Controlled site post-optimization screenshot |
| `D:\CarbonLens\research\figures\module3_optimization_ui.png` | `319,201 B` | Module 3/4 Optimizer UI capture |
| `D:\CarbonLens\research\results\ieee_real_website_benchmark.csv` | `1,851 B` (42 sites) | `url,page_size_mb,eco_score,co2_grams,is_green_host` (`docs.python.org/3` `0.028 MB` / `100` to `nasa.gov` `23.041 MB` / `3`) |
| `D:\CarbonLens\research\results\module3_data_integrity_measurements.csv` | `451 B` | Filesystem vs Playwright measurements (`18,256,665 B` -> `170,946 B`; score `7` -> `98`) |
| `D:\CarbonLens\research\results\module3_data_integrity_measurements.json` | `6,001 B` | Full Playwright/filesystem telemetry (`runId: 15`, `energySavedKWh: 0.00101062`, `co2SavedGrams: 0.446693`) |
| `D:\CarbonLens\research\test-website\{original,optimized}\` | HTML/CSS/JS/PNG | Static test site pair used for Module 3/4 benchmarking |

- **Documentation Check Across Repository:** Reading `CARBONLENS_V2_ARCHITECTURE.md`, `CARBONLENS_V2_GAP_ANALYSIS.md`, `CARBONLENS_V2_IMPLEMENTATION_PLAN.md`, `CARBONLENS_CATBOOST_FUTURE_IMPLEMENTATION.md`, `README.md`, and all SQL schema/migration files confirmed **zero occurrences** of **Carbon-Aware Infrastructure Optimization**, **Module F**, **WattTime**, **Electricity Maps**, workload/CI scheduling, or regional/CDN carbon-intensity routing.
- **Missing Artifact Consequence:** Under strict accuracy rules, the **exact 4 core features** of Carbon-Aware Infrastructure Optimization from the user's IEEE manuscript **cannot be invented or guessed** without the manuscript file itself. Please add the `.tex` / `.docx` / `.pdf` / `.md` manuscript to `D:\CarbonLens\research\` (or paste its Carbon-Aware Infrastructure Optimization section) before beginning Module F implementation.

---

### 2. Carbon-Aware Infrastructure Today vs. Full Carbon-Aware Scope

| Capability | Current Status in `D:\CarbonLens` | Verified Code Evidence | Tech / Idea Gap |
| :--- | :---: | :--- | :--- |
| Static Domain Green-Hosting Check | **Implemented** | `backend/services/normalizationService.js:147-170` (`checkGreenHosting`) | Queries `api.thegreenwebfoundation.org/api/v3/greencheck/{domain}` (2.5s timeout); boolean only. |
| Binary Grid Carbon Intensity | **Implemented** | `normalizationService.js:34-36, 117-120` | Static constants (`312` green vs `442` standard gCO2e/kWh); no live regional/temporal grid intensity (Electricity Maps / WattTime). |
| Green Hosting Recommendations | **Implemented** | `normalizationService.js:41-72`, `AnalysisSummary.js:16-47`, `sustainabilityAgentService.js:375-388` | Static 5-provider array (`VERIFIED_GREEN_PROVIDERS`); no dynamic region, PUE, or latency-vs-carbon trade-off engine. |
| What-If Green Hosting Toggle | **Implemented** | `simulationService.js:343-345` | Toggles `312` vs `442` gCO2e/kWh in hypothetical scenarios only. |
| **Module F: Carbon-Aware Infrastructure Optimization (4 Paper Features)** | **0% Implemented / Spec Missing** | Checked `backend/server.js:130-144`, `frontend/src/App.js:27-111`, `Navbar.js:90-97` | **No manuscript on disk**; no routes, DB tables, regional/temporal grid APIs, edge/CDN routing engine, or UI routes exist yet. |

---

### 3. Additional Tech Gaps & Idea Gaps Across Existing Docs vs. Codebase

1. **Server-Side PDF Audit Report (`pdfReportService.js` / `GET /api/v2/reports/:analysisId/pdf`) — Tech Gap:**
   - **Docs (`CARBONLENS_V2_ARCHITECTURE.md:177-180`, `CARBONLENS_V2_IMPLEMENTATION_PLAN.md:14, 21, 67`):** Specify `pdfkit` backend generation via `backend/routes/v2Reports.js`.
   - **Reality:** Absent in `backend/`; replaced client-side by `frontend/src/utils/auditReportExport.js:33-406` (`downloadCarbonAuditReport` print-ready HTML download).
2. **CatBoost ML Runtime & Scientific Training Data — Tech & Idea Gap:**
   - **Architecture Drift (Tech Gap):** `CARBONLENS_V2_ARCHITECTURE.md:170-175` and `CARBONLENS_CATBOOST_FUTURE_IMPLEMENTATION.md:19-41` describe an unimplemented FastAPI sidecar (`CATBOOST_SERVICE_URL=http://localhost:8001`). The actual codebase runs a live persistent Node `child_process` worker (`backend/services/mlPredictorService.js` -> `backend/ml/predict_catboost.py --worker`) and exposes `POST /api/v2/ml/train`.
   - **Formula Circularity (Idea Gap):** `CARBONLENS_CATBOOST_FUTURE_IMPLEMENTATION.md:94-98` warns that training on analytical formulas causes circularity and targets `1,500–5,000` real websites / RAPL hardware energy telemetry. Today `backend/ml/train_catboost.py:173-206, 326-470` trains on **45** real Aiven scans + **1,200** synthetic samples (`300` synthetic domains), with target CO2 derived from `compute_multifactor_physical_co2()` (`0.06 kWh/GB` × `312/442` × deterministic 3%–10% overhead multiplier) rather than physical RAPL/power measurements.
3. **Module 3/4 Scope Exceeds Docs (Reverse Tech Gap):**
   - `CARBONLENS_V2_ARCHITECTURE.md:143-159` only scoped the static controlled test site (`research/test-website/`). Production code exceeds the doc with full arbitrary user `.zip` optimization (`optimizationService.js`, `v2Optimization.js`), per-user isolated storage, signed preview URLs, and ZIP download.
4. **AI Model Drift Across Services — Tech Gap:**
   - `CARBONLENS_V2_ARCHITECTURE.md:52, 122` specifies Gemini 2.5 Flash + 20s timeout; runtime uses `gemini-3-flash-preview` + 30s (`sustainabilityAgentService.js:24-30`, `recommendations.js:8-14`) and `gemini-2.5-pro` (`seoRecommendations.js:101`).
5. **Planned `research/` Subdirectories & Reports Missing — Documentation Gap:**
   - `CARBONLENS_V2_IMPLEMENTATION_PLAN.md:22, 94-96` lists `research/{raw_scans,processed_data,experiments,tables,reports}` and `CARBONLENS_V2_{METHODOLOGY,TEST_REPORT,FINAL_IMPLEMENTATION_REPORT}.md`, none of which exist on disk.

---

## Pre-Module-F Quick Polish Checklist (Recommended First, ~10 min)

1. **`frontend/src/index.css` (`L63-66, L109-112, L128, L190`):** Move `[data-ui-theme="mozilla"] .cl-app-shell` below `.bg-[#0B2118]` (or increase selector specificity to `div.cl-app-shell`) so `#FAFAFA` applies uniformly across all routes; add same-element `.bg-[#123024].text-[#6EE7B7], .bg-[#0B2118].text-[#6EE7B7]` selector; restore hover on `.bg-[#FAF8F3].hover\:bg-\[\#102B20\]:hover`.
2. **`frontend/src/pages/SimulatorPage.js` (`L1408`):** Wrap the disclaimer in a readable container or conditional theme styling so it is legible on `#FAFAFA`.
3. **`backend/services/optimizationService.js` (`L909, L912`):** Check `Boolean(findEntryHtmlName(targetOrigDir))` / `Boolean(findEntryHtmlName(targetDir))` instead of hardcoded `'index.html'` so `.htm` bundles run Playwright browser telemetry.
4. **`backend/routes/v2Optimization.js` (`L430-437`) & `v2Validation.js` (`L66-71`):** Clean up / mark `FAILED` if `updateOptimizationRunResult` fails after creating a `PENDING` run, and reject `ownedRun.status === 'FAILED'` in `/api/v2/validation/run`.
5. **`frontend/src/pages/AiAgentPage.js` (`L88-95, L312-340`):** Clear `activeReport` if `?analysisId=` changes to an unaudited scan, and align fallback `baseAnalysis` keys with `auditReportExport.js`.
6. **Upload/Share the IEEE Paper Manuscript:** Place the manuscript file inside `D:\CarbonLens\research\` (or paste its Module F / Carbon-Aware Infrastructure Optimization text) so its 4 exact features, equations, APIs, DB schema, and UI design can be mapped cleanly before writing code.
