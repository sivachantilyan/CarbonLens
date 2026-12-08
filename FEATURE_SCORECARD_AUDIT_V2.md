# CarbonLens 2.0 — Post-Hardening V2 Forensic Scorecard Audit

**Audit Date:** 2026-12-06  
**Audit Mode:** Strictly READ-ONLY re-audit following the security, stability, & Mozilla contrast remediation pass (zero source files modified, zero database writes, zero `git push`, `backend/ml_models/catboost_bundle.json` untouched: `realDbSamples: 45`, `totalSamples: 1245`, `R² = 0.994`).  
**Baseline:** [FEATURE_SCORECARD_AUDIT.md](file:///D:/CarbonLens/FEATURE_SCORECARD_AUDIT.md) (V1)

## Rubric (Fixed `/100` per Area)
- **Functional Completeness:** `/35`
- **Technical & Mathematical Accuracy:** `/25`
- **Security & Input Hardening:** `/25`
- **UI/UX & Error Resilience:** `/15`

---

## Executive Before vs. After `/100` Comparison Table

| Area | Functional (`/35`) | Tech & Math (`/25`) | Security (`/25`) | UI/UX (`/15`) | V1 Score | V2 Score | Delta |
|---|---:|---:|---:|---:|---:|---:|---:|
| **1. Dashboard** (`Dashboard.js`, `ScanReportView.js`, `analysis*`, `urlValidator.js`) | 31 | 21 | 19 | 12 | 77 | **83 / 100** | **+6** |
| **2. Simulator** (`SimulatorPage.js`, `simulationService.js`, `v2Simulations.js`) | 33 | 24 | 23 | 13 | 86 | **93 / 100** | **+7** |
| **3. Agent** (`AiAgentPage.js`, `sustainabilityAgentService.js`, `recommendations*`) | 31 | 23 | 21 | 12 | 81 | **87 / 100** | **+6** |
| **4. Optimizer** (`OptimizationPage.js`, `optimizationService.js`, `v2Optimization.js`, `zipStream.js`) | 27 | 21 | 21 | 12 | 76 | **81 / 100** | **+5** |
| **5. Validation** (`ValidationPage.js`, `validationService.js`, `v2Validation.js`) | 29 | 24 | 23 | 13 | 81 | **89 / 100** | **+8** |
| **6. ML** (`MlPredictorPage.js`, `mlPredictorService.js`, `v2Ml.js`, `ml/*.py`) | 32 | 23 | 24 | 13 | 86 | **92 / 100** | **+6** |
| **Shared Auth, Middleware, API & UI** (`server.js`, `auth*`, `previewToken.js`, `api.js`, `index.css`) | 33 | 24 | 23 | 11 | 79 | **91 / 100** | **+12** |
| **Overall Composite Mean** | **30.9** | **22.9** | **22.0** | **12.3** | **81** *(80.9)* | **88 / 100** *(88.0)* | **+7** |

---

## Direct Code Verification of Claimed Remediations

| Remediation Claim | Verified Status | Evidence & Regression Notes |
|---|---|---|
| `analysisService.js` HTTP `3xx` redirect SSRF guard (`route.fetch`) + `host` strip + `scopedRunPrefix` | **PARTIAL (Regression)** | Implemented at `L78-153`, but `route.fulfill({ response })` leaves `window.location` & `response.url()` at pre-redirect URL (`thirdPartyRequests` miscount); `POST→GET` leaves stale `content-length`; unguarded `route.abort` on `browser.close()`. |
| `crawlerService.js` DNS lookup pinning (`ssrfSafeLookup`) | **PASS** | `ssrfHttpAgent`/`ssrfHttpsAgent` bind `ssrfSafeLookup` (`L9-10, 22-54`), handling `opts.all: true` and verifying all A/AAAA IPs (`urlValidator.js:79-134`). |
| `urlValidator.js` `/` path boundary (`isControlledLocalUrl`) | **PASS** | Exact `origin` + `pathname === basePath \|\| startsWith(basePath + '/')` enforced at `L52-77`. |
| `Dashboard.js` skips persisting `ZIP-LOCAL` | **PARTIAL (Bypassed)** | `Dashboard.js:255-264` skips `setActiveScan`, but `ScanReportView.js:93` unconditionally persists `ZIP-zip-<ts>` to `ActiveScanContext`/`localStorage`. |
| `optimizationService.js` bounded ZIP inflation (`inflateZipEntryBounded`) & `runRootDir` cleanup | **PASS** | `zlib.inflateRawSync(..., { maxOutputLength })` (`L1264-1290`), `multer.diskStorage` (`v2Optimization.js:48-79`), and full `try/catch` cleanup (`L1366-1688`). |
| `zipStream.js` & `v2Optimization.js` streaming ZIP download | **PARTIAL (Bugs)** | Writes valid Deflate + CRC32 + Data Descriptor (`L1-136`), but ignores `res` `'close'`/`'error'` (disconnect hangs Promise & leaks FD) and `v2Optimization.js:512` calls `res.status(500)` after headers flush (`ERR_HTTP_HEADERS_SENT`). |
| `optimizationService.js` `<img .../>`, HTML shrink guard, `index.htm`, `isFile()`, `FALLBACK` | **PARTIAL (`.htm` broken)** | `<img .../>` (`L1444`), HTML shrink (`L1457`), `isFile()` (`L1257`), and `FALLBACK` (`L1498`) work, **except** `succeededCount: operations.length` (`L1662`) overcounts fallbacks, and `.replace(/index\.html$/, entryHtmlName)` (`L1592-1593`) is a no-op because serve paths end in `/`. |
| `validationService.js` & `v2Validation.js` strict `400` artifact check & CSV formula escape | **PARTIAL (`.htm` broken)** | Strict `400` (`v2Validation.js:90-105`) and `csvEscape` (`validationService.js:353-360`) work cleanly, **except** `.replace(/index\.html$/, ...)` (`v2Validation.js:108,110`) fails for `index.htm` builds (`server.js:279,306` only serve `index.html`). |
| `simulationService.js` disabled slider preservation + length caps | **PASS** | Preserves all 4 scenarios in `validatedAssumptions` (`L357-409`) while zeroing disabled savings; `simulationName` (`<=200`) & `targetUrl` (`<=512`) capped (`L555-559`, `v2DbService.js:225-228`). |
| `recommendations.js` / `seoRecommendations.js` / `sustainabilityAgentService.js` hardening | **PASS (Edge cases)** | Numeric `400` checks (`recommendations.js:355-389`), `targetUrl` (`<=256`) sanitization (`L186-191`), `<untrusted_site_metadata>` JSON delimiters (`seoRecommendations.js:115-138`), and sanitized `fallbackReason`. |
| `mlPredictorService.js` / `v2Ml.js` / `train_catboost.py` hardening | **PARTIAL (Worker race)** | `analysisId === 0` `400` (`v2Ml.js:79-94`), 21-key whitelist + `[0, 1]`/`0|1` bounds, unified `isGreenHost` (`L539-557`), `os.environ` + `DB_SSL_CA_PEM` `0o600` temp PEM + fail-closed SSL (`train_catboost.py:218-323,463`). Remaining bug: dying `proc1` `exit`/`error` after `resetCatBoostWorker()` can reject active requests on newly spawned `proc2`. |
| `previewToken.js` / `authMiddleware.js` / `auth.js` | **PASS (Minor gap)** | Isolated HMAC/env preview secret (`previewToken.js`), `authMiddleware.js` rejects `purpose`/bad `id` (`403`), SHA-256 `timingSafeEqual` refresh hashing + legacy bcrypt fallback (`auth.js:99-189`). (`server.js:173-202` still lets `?previewToken=` fall back to `JWT_SECRET`.) |
| `api.js` Blob unwrapping & `index.css` Mozilla contrast | **PARTIAL (Regression)** | `parseErrorData` unwraps JSON Blobs before refresh (`api.js:52-88`). Hovering non-active horizontal cards works cleanly, **but** hovering the **active** sidebar history `<button>` (`AnalysisHistoryList.js:177` + `index.css:176,199-203`) flips bg to `#00d230` while child `#6EE7B7` stays `#00d230` (**1.0:1 invisible!**). |

---

## Module-by-Module V2 Breakdown & Remaining Deductions

### 1. Dashboard — **83 / 100** *(V1: 77, +6)*
- **Functional (`31/35`):** `-2` `route.fulfill` keeps pre-redirect `window.location` & breaks relative subresources; `-1` `ScanReportView.js:93` writes unpersisted `ZIP-zip-<ts>` into `ActiveScanContext` despite `Dashboard.js` fix; `-1` unguarded `route.abort()` on closed browser (`analysisService.js:150-153`).
- **Tech & Math (`21/25`):** `-2` pre-redirect `response.url()` misclassifies `thirdPartyRequests` & `POST→GET` keeps `content-length` (`analysisService.js:112-142`); `-1` `crawlerService.js:234` relative hrefs use pre-redirect `currentUrl`; `-1` `normalizationService.js:158` lacks `encodeURIComponent(domain)`.
- **Security (`19/25`):** `-3` Playwright `route.fetch()` lacks DNS IP pinning (TOCTOU); `-2` `isPrivateOrReservedIp` misses NAT64/6to4/Teredo/`::/96` IPv4-compatible ranges (`urlValidator.js:28-48`); `-1` `baseHeaders` forwards cookies/origin across redirects.
- **UI/UX (`12/15`):** `-1` `zipAudit.persistenceError` stored at `Dashboard.js:252` but never rendered; `-1` `ZIP-zip-<ts>` breaks reload; `-1` duplicate inline `.zip` upload forms when WAF error renders.

### 2. Simulator — **93 / 100** *(V1: 86, +7 — Target Met)*
- **Functional (`33/35`):** `-2` `useEffect` `[initialAnalysisId]` (`SimulatorPage.js:373-414, 492`) re-runs `loadInit()` when first preview calls `setSearchParams`; no `PATCH`/`DELETE` routes.
- **Tech & Math (`24/25`):** `-1` `computeTopImpactVerdict` (`SimulatorPage.js:195`) rounds CO₂ to 4 decimals instead of using `comparison.co2SavedGrams`; `validatePercentage` coerces `""` to `0`.
- **Security (`23/25`):** `-2` `v2Simulations.js:136` exposes `dbErr.message` in dev & `v2DbService.js:276` interpolates clamped `LIMIT`; `validatePercentage` coerces `true`/`[]`.
- **UI/UX (`13/15`):** `-2` `"Loading scans..."` flash after first preview when `?analysisId` was initially empty; `<input>` missing `maxLength={200}` (`SimulatorPage.js:695`).

### 3. AI Agent — **87 / 100** *(V1: 81, +6)*
- **Functional (`31/35`):** `-2` `AiAgentPage.js:63-105, 149` re-triggers `loadInitial()` on `setSearchParams` after clicking **"Re-run Fresh Analysis"**, immediately setting `cachedFlag(true)` (`"Loaded from saved database report"`); `-1` `AiAgentPage.js:327-328` export fallback reads `estimatedEnergyKWh`/`co2Grams` instead of `energyEstimateKWh`/`co2EstimateGrams`; `-1` `seoRecommendations.js:122` crashes `500` if `keywords` is non-array.
- **Tech & Math (`23/25`):** `-2` `recommendations.js:355-389` misses `timeToFirstByteMs`/`thirdPartyRequests` and accepts bool/whitespace/array via `Number()`; `v2Agent.js:69` coerces malformed `scanData` like `"abc"` to `0` instead of `400`.
- **Security (`21/25`):** `-2` `v2Agent.js:95,105` exposes raw `dbErr.message`/`error.message`; `-2` `</untrusted_site_metadata>` unescaped in `seoRecommendations.js:128-137` & `v2DbService.js:205` clamped `LIMIT`.
- **UI/UX (`12/15`):** `-3` fresh re-run falsely displays cached banner & flashes `"Loading saved scans..."`.

### 4. Optimizer — **81 / 100** *(V1: 76, +5)*
- **Functional (`27/35`):** `-3` `index.htm` previews, telemetry, and validation 404 due to `.replace(/index\.html$/, ...)` no-op (`optimizationService.js:1592-1593`) + hardcoded `index.html` (`server.js:279,306`); `-2` `zipStream.js` disconnect hang/FD leak + `v2Optimization.js:512` `ERR_HTTP_HEADERS_SENT`; `-2` `succeededCount: operations.length` (`optimizationService.js:1662`) counts `FALLBACK` as success + HTML shrinkage silently drops `loading="lazy"`; `-1` `AdmZip(zipFilePath)` 30 MB RAM read + `zlib.crc32` Node >=20.15 assumption.
- **Tech & Math (`21/25`):** `-2` `succeededCount` miscount; `-1` `/\bloading\s*=/i` matches `data-loading=`; `-1` `action` says minify even when reverted to `origBuf`.
- **Security (`21/25`):** `-2` orphaned `'PENDING'` DB row if `updateOptimizationRunResult` fails; `-1` inline SVG scripts in `Open in New Tab ↗`; `-1` `previewToken` in query string.
- **UI/UX (`12/15`):** `-1` `index.htm` 404 inside preview iframe; `-1` mid-stream download failure corrupts `.zip`; `-1` `persisted === false` hides download without retry.

### 5. Validation — **89 / 100** *(V1: 81, +8)*
- **Functional (`29/35`):** `-4` `.htm` validation fails end-to-end (`v2Validation.js:108,110` `.replace(/index\.html$/, ...)` no-op + `server.js:306` 404); `-2` `experimentName: null` serializes to `"null"` (`v2Validation.js:119`).
- **Tech & Math (`24/25`):** `-1` unconditional `ensureOriginalBaselineExists()` on ZIP validation (`validationService.js:283`).
- **Security (`23/25`):** `-2` `v2Validation.js:131,138` returns raw `dbErr.message` in `persistenceError` & `v2DbService.js:566` clamped `LIMIT`.
- **UI/UX (`13/15`):** `-2` `ValidationPage.js:65-67` auto-selects `FAILED` ZIP runs whose artifacts were deleted (`400` until manually changed).

### 6. ML — **92 / 100** *(V1: 86, +6)*
- **Functional (`32/35`):** `-2` stale `proc1` `exit`/`error`/`stdout` race in `mlPredictorService.js:170-256` can kill active `proc2` requests right after `resetCatBoostWorker()`; `-1` partial explicit `features` defaults missing features to `0` instead of deriving `page_weight_mb`/ratios.
- **Tech & Math (`23/25`):** `-2` training labels derive from analytical multi-factor CO₂ formula + calibrated corpus rather than physical wattmeter telemetry.
- **Security (`24/25`):** `-1` minor `analysisId: true` (`Number(true) === 1`) and `[]`/`"   "` numeric coercions (`v2Ml.js:83, 147-160`).
- **UI/UX (`13/15`):** `-2` Mozilla-mode invisible borders on `#0B2118` header `"Retrain on Latest Scans"` button (`MlPredictorPage.js:259`) and status badges (`L305, 312`).

### 7. Shared Auth, Middleware, API & Mozilla UI — **91 / 100** *(V1: 79, +12)*
- **Functional (`33/35`):** `-1` `rewriteRelativePreviewUrls` omits dynamic JS `fetch()`/`import` calls inside `sandbox="allow-scripts"`; `-1` `auth.js:132` uses `req.cookies.refreshToken` without optional chaining (`?.`).
- **Tech & Math (`24/25`):** `-1` `index.css` `button.bg-[#123024]:hover` and same-element `.bg-[#123024]`/`.text-[#6EE7B7]` CSS specificity collisions.
- **Security (`23/25`):** `-2` `server.js:173-202` allows full `JWT_SECRET` access tokens inside `?previewToken=` query param; refresh JWTs omit `purpose: 'refresh'` claim.
- **UI/UX (`11/15`):** `-3` Mozilla active sidebar history item hover regression (`AnalysisHistoryList.js:177` + `index.css:176,199-203` turns bg `#00d230` while `#6EE7B7` stays `#00d230` — **1.0:1 invisible**!); `-1` minor `#102B20`/`#123024` leaks in `Navbar.js:136`, `Login.js:79`, `OptimizationPage.js:480`.

---

## High-ROI Cleanup Checklist Before Implementing Module F (Optional ~15 min)
1. **Fix `.htm` entry paths & `succeededCount`:** Append `${entryHtmlName}` directly in `optimizationService.js:1592-1593` and `v2Validation.js:108,110` (instead of `.replace(/index\.html$/, ...)`), add `index: ['index.html', 'index.htm']` in `server.js:279,306`, and compute `succeededCount` accurately (`optimizationService.js:1662`).
2. **Fix `zipStream.js` disconnect cleanup & `ERR_HTTP_HEADERS_SENT`:** Listen to `res.once('close'/'error')` in `zipStream.js` and guard `if (res.headersSent) return res.destroy(error);` in `v2Optimization.js:512`.
3. **Fix Mozilla active-sidebar hover & `MlPredictorPage` border:** Override child text to `#161616` inside hovered `button.bg-[#123024]:hover` (`index.css`), and keep header `.bg-[#0B2118]` borders `#4a4a4a` in Mozilla mode.
4. **Fix `proc1`/`proc2` worker race & `SimulatorPage`/`AiAgentPage` `setSearchParams` reload flash:** Scope `pendingRequests` per spawned worker (`if (workerProcess !== proc) return;`) in `mlPredictorService.js`, decouple `loadInit()` from `setSearchParams` in `SimulatorPage.js`/`AiAgentPage.js`, fix `AiAgentPage.js:327-328` export keys, guard `ScanReportView.js:93` against unpersisted IDs, and block `JWT_SECRET` fallback on query `?previewToken=` (`server.js:173-202`).
