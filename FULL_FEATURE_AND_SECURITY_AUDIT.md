# CarbonLens 2.0 — Full Technical, Functional, UX & Security Audit

**Audit Date:** 2026-12-06  
**Scope:** Strictly READ-ONLY end-to-end inspection of all 6 modules (`Dashboard`, `Simulator`, `Agent`, `Optimizer`, `Validation`, `ML`), theme UX (`Classic` & `Mozilla`), shared backend middleware, database queries, Docker/Nginx config, and frontend API client (`D:\CarbonLens`).  
**Constraints Respected:** Zero application source files modified, zero database writes, zero `git push`, `backend/ml_models/catboost_bundle.json` untouched.

---

## Executive Summary

| Module / Domain | Verdict | Critical | High | Medium | Low / Polish | Key Strength | Top Risk |
|---|---|---:|---:|---:|---:|---|---|
| **1. Dashboard** (`Scan` & Theme UX) | **PARTIAL** | 1 | 4 | 10 | 3 | Live Playwright capture, SWD v4 (`0.06`, `312/442`, `0.15`), GWF v3, `EMPTY_CAPTURE` 422, dual-UI toggle | Playwright HTTP `3xx` redirect SSRF bypass; Mozilla hover/border contrast regressions |
| **2. Simulator** (`What-If`) | **PARTIAL** | 0 | 0 | 3 | 2 | Multiplicative compounding, integer byte conservation, `user_id` scoping on reads/creates | Disabled scenario sliders discarded on save; no `PATCH`/`DELETE` routes |
| **3. AI Agent** (`Gemini` + Fallback) | **PARTIAL** | 0 | 1 | 4 | 1 | `AI_API_KEY` strictly server-side; strict `validateAgentResponse` + deterministic fallback | Unbounded prompt injection & unvalidated `metrics` in `/recommendations` |
| **4. Optimizer** (`.zip` Engine) | **PARTIAL** | 1 | 1 | 7 | 3 | Real `Sharp`/`SVGO`/`CleanCSS`/`Terser` compression; Zip-Slip/symlink checks; per-user isolation | `AdmZip.getData()` OOM Zip-bomb DoS before actual uncompressed size check |
| **5. Validation** (`Benchmarks`) | **PARTIAL** | 0 | 2 | 2 | 3 | SWD v4 equation consistency; no stale hardcoded CatBoost numbers; `user_id` ownership | `isControlledLocalUrl` prefix bypass; broken Blob error/JWT refresh on exports |
| **6. ML** (`CatBoost`) | **PASS (gaps)** | 0 | 1 | 1 | 3 | `spawn` argument arrays (no `shell: true`); 409 mutex + `120s` train / `15s` worker timeout; `45` real scans, `R² = 0.994` | `train_catboost.py` ignores `os.environ` & `DB_SSL_CA_PEM`, fails open on missing CA |
| **7. Cross-Cutting Infra & Security** | **PARTIAL** | 0 | 3 | 4 | 2 | `JWT_SECRET` startup checks; CORS allowlist; Axios single-flight `refreshPromise` lock | `authMiddleware.js` accepts preview JWTs; `bcrypt` 72-byte refresh truncation; `Dockerfile` build context |
| **Totals** | — | **2** | **12** | **31** | **17** | — | — |

---

## Findings by Severity

### CRITICAL (2)

#### C1. Playwright HTTP `3xx` Redirect SSRF Bypass (`Dashboard`)
- **Files & Lines:** `backend/services/analysisService.js:76-104, 204, 360-363`
- **Mechanism & Risk:** `installPlaywrightSsrfGuard` intercepts initial requests via `page.route('**/*', ... => route.continue())` and calls `validatePublicHttpUrl(req.url())`. Once `route.continue()` hands off to Chromium's network stack, Chromium follows HTTP `301`/`302`/`303`/`307`/`308` redirects internally **without** re-invoking `page.route`. A malicious external URL returning `302 Location: http://169.254.169.254/latest/meta-data/` or `http://127.0.0.1:5000/...` bypasses SSRF checks in both `analyzeUrlPerformanceOnly` (leaking target URL/status/byte size into `TOP_HEAVY_ASSETS` at `backend/routes/analysis.js:245`) and `analyzeUrlSeoSuite` (scraping internal DOM headings/title via `extractMetadata` at `analysisService.js:372`).
- **Remediation:** Do not rely on `route.continue()` for untrusted redirects. Either use `route.fetch({ maxRedirects: 0 })` and manually follow redirects up to N hops while running `validatePublicHttpUrl(location)` at each hop before `route.fulfill({ response })`, or inspect `request.redirectedFrom()`/`response.url()` and abort/fail the scan on any non-public hop, combined with OS/VPC egress blocks on `169.254.0.0/16`, `127.0.0.0/8`, and RFC1918 ranges.

#### C2. Unbounded Memory Inflation / Zip-Bomb DoS via `AdmZip.getData()` (`Optimizer` & `Dashboard .zip`)
- **Files & Lines:** `backend/services/optimizationService.js:1261, 1284, 1316-1338`, `backend/routes/v2Optimization.js:49-51, 477-479`
- **Mechanism & Risk:** `optimizeUploadedZip` checks `entry.header?.size` against `MAX_UNCOMPRESSED_BYTES` (`100 MB`) at lines `1316-1320`, then synchronously calls `entry.getData()` at line `1322` **before** checking `data.length` (`L1323`). A 30 MB ZIP with spoofed `header.size = 1` containing highly compressed zeros can force `AdmZip.getData()` to allocate gigabytes of RAM, crashing Node.js (OOM DoS). Additionally, `validatedEntries` holds every decompressed file in RAM simultaneously alongside `req.file.buffer` (`memoryStorage`) and `GET /runs/:id/download` buffers the entire output ZIP via `zip.toBuffer()` (`v2Optimization.js:478`).
- **Remediation:** Use `multer.diskStorage` (cleaning temp files in `finally`), extract entries via streaming (`yauzl`/`unzipper` + byte-counting `Transform` stream that aborts the instant cumulative decompressed bytes exceed `100 MB`), write validated entries directly to disk, and stream `/runs/:id/download` via `archiver` piped to `res`.

---

### HIGH (12)

#### H1. DNS Rebinding (TOCTOU) Between Validation & Sockets (`Dashboard` / `Validation`)
- **Files & Lines:** `backend/utils/urlValidator.js:128-144`, `backend/services/crawlerService.js:18-48`, `backend/services/analysisService.js:78-103`
- **Risk:** `validatePublicHttpUrl` resolves DNS via `dns.promises.lookup`, validates IPs, then passes the unpinned hostname URL to `axios.get` (`crawlerService.js:25`) and Chromium (`route.continue()`), both of which perform a second unvalidated DNS lookup when connecting. A TTL=0 DNS record flipping from a public IP to `127.0.0.1` or `169.254.169.254` bypasses SSRF controls.
- **Remediation:** Attach a custom `http.Agent`/`https.Agent` `lookup` function in `crawlerService.js` validating and pinning the resolved IP, and pin validated IPs for Playwright via `--host-resolver-rules` or Node-backed `route.fulfill`.

#### H2. Prefix-Match Bypass in `isControlledLocalUrl` Leaks Auth Token (`Validation` / `Dashboard`)
- **Files & Lines:** `backend/utils/urlValidator.js:52-68`, `backend/services/analysisService.js:94-100`
- **Risk:** `isControlledLocalUrl` checks `href.startsWith(configuredBase)` without a `/` path boundary. If `CONTROLLED_SITE_BASE_URL` is configured, `${configuredBase}.attacker.com/...` passes `isControlledLocalUrl`, bypasses `validatePublicHttpUrl`, and causes `installPlaywrightSsrfGuard` (`analysisService.js:94-100`) to attach `authorization: Bearer ${controlledAuthToken}` to an attacker host during `allowControlledLocal` runs.
- **Remediation:** Compare `parsedUrl.origin === baseUrl.origin` and `(parsedUrl.pathname === basePath || parsedUrl.pathname.startsWith(basePath + '/'))`, and only attach `controlledAuthToken` when targeting the exact `/controlled-site/runs/${userId}/${runId}/` prefix.

#### H3. Prompt Injection & Missing Input Type Validation Across AI Endpoints (`Agent`)
- **Files & Lines:** `backend/routes/recommendations.js:236-279, 346-353`, `backend/services/sustainabilityAgentService.js:188, 631`, `backend/routes/seoRecommendations.js:116-120`
- **Risk:**
  1. `POST /recommendations` accepts up to 1 MB of unvalidated `req.body.metrics` and interpolates fields directly into the Gemini prompt (`metrics.pageWeightMB?.toFixed(2)` throws `TypeError` on strings -> caught -> silently returns HTTP `200` fallback instead of `400`).
  2. `sustainabilityAgentService.js:188, 631` interpolates `scan.targetUrl` verbatim into `buildAgentPrompt` with no length cap or newline/control-character sanitization.
  3. `seoRecommendations.js:116-120` slices `keywords` to 25 items without per-keyword length caps or newline/delimiter escaping—enabling indirect prompt injection from crawled websites' `<title>` and `<meta>` tags.
- **Remediation:** Strictly validate numeric types (`400` on bad types) and caps in `recommendations.js`; sanitize/cap `targetUrl` (`<= 256` chars, strip control chars/newlines) in `sustainabilityAgentService.js`; truncate/sanitize each keyword (`<= 60` chars) and wrap untrusted page metadata inside delimited JSON blocks in `seoRecommendations.js`.

#### H4. Orphaned Files Under `backend/storage/optimizations/` on Post-Extraction Failures (`Optimizer`)
- **Files & Lines:** `backend/services/optimizationService.js:1358-1630`, `backend/routes/v2Optimization.js:359, 434-451`
- **Risk:** Cleanup (`fs.rmSync`) in `optimizeUploadedZip` only wraps extraction (`L1285-1362`). Post-extraction failures (e.g. a directory named `index.html/` throwing `EISDIR` at `L1491`, or `EMPTY_CAPTURE` on 0-byte files at `L1482`, or DB `createPendingOptimizationRun` failure falling back to `zip-${Date.now()}`) leave orphaned original/optimized directories permanently on disk.
- **Remediation:** Wrap the full `optimizeUploadedZip` execution in a single `try/catch` removing `path.dirname(originalDir)` on error, and prune disk folders in `v2Optimization.js` whenever DB persistence fails or a run errors.

#### H5. `train_catboost.py` Ignores `os.environ` / `DB_SSL_CA_PEM` & Silently Drops SSL (`ML`)
- **Files & Lines:** `backend/ml/train_catboost.py:66-76, 208-231, 435`
- **Risk:** `train_catboost.py` only parses `backend/.env` (which is excluded by `backend/.dockerignore:3`), never reads `os.environ`, ignores `DB_SSL_CA_PEM`, and skips SSL if `ca_path` is absent (`L228`) instead of failing closed like `backend/db.js:30-34`. In Docker/PaaS deployments, retraining silently drops all 45 real Aiven MySQL scans (`realDbSamples: 0`) or attempts unverified connections.
- **Remediation:** Merge `os.environ` into `env_map`, support `DB_SSL_CA_PEM` via a temporary `0o600` PEM file unlinked in `finally`, and fail closed when `DB_SSL !== 'false'` and no CA certificate exists.

#### H6. Preview Tokens Share `JWT_SECRET`, Bypass `authMiddleware.js`, & Leak in Query Strings (`Security` / `Optimizer`)
- **Files & Lines:** `backend/middleware/authMiddleware.js:15-21`, `backend/routes/v2Optimization.js:10-17, 420, 513, 539`, `backend/routes/v2Validation.js:88-94`, `backend/server.js:172-297`
- **Risk:** `signControlledPreviewToken` signs `{ purpose: 'controlled_run_preview', userId, runId }` with `process.env.JWT_SECRET`. `authMiddleware.js` only checks `jwt.verify(..., process.env.JWT_SECRET)` without checking `user.purpose` or `user.id`—allowing a preview token to pass API auth checks (`req.user.id === undefined` -> `mysql2` bind error / 500). Furthermore, `?previewToken=<jwt>` appears in query URLs, logs, browser history, and rewritten HTML/CSS.
- **Remediation:** Sign preview tokens with an isolated secret (`JWT_PREVIEW_SECRET` or HMAC-derived key), explicitly reject `user?.purpose` or invalid `user?.id` (`403`) in `authMiddleware.js`, and prefer short-lived path-scoped cookies or path tokens instead of query strings.

#### H7. `bcryptjs` 72-Byte Truncation on `refreshToken` Hashing (`Auth Security`)
- **Files & Lines:** `backend/routes/auth.js:93-104, 150-157, 165-175`
- **Risk:** `refreshToken` is an ~150+ byte HS256 JWT, but `auth.js` hashes it with `bcrypt.hash` / `bcrypt.compare`. `bcryptjs` truncates inputs after **72 bytes**—ignoring `iat`, `exp`, the end of `jti`, and the entire JWT signature, weakening token-rotation comparison fidelity.
- **Remediation:** Store and verify `crypto.createHash('sha256').update(refreshToken).digest('hex')` instead of 72-byte `bcrypt`.

#### H8. Docker Build Context Excludes `research/test-website` & `certs/ca.pem` (`Infra`)
- **Files & Lines:** `backend/Dockerfile:19`, `docker-compose.yml:3-4`, `backend/.dockerignore:6`, `backend/services/optimizationService.js:29`
- **Risk:** `optimizationService.js:29` expects `../../research/test-website`, which resolves outside `/app` when building `./backend` context in `docker-compose.yml`, and `backend/.dockerignore` excludes `certs/ca.pem`. Standalone Docker builds lose controlled benchmark assets and require `DB_SSL_CA_PEM`.
- **Remediation:** Copy `research/test-website` into the backend context/image (adjusting `TEST_SITE_ROOT`) or seed it explicitly in `Dockerfile`, and document `DB_SSL_CA_PEM` across both Node and Python.

#### H9. Broken Blob Error Parsing & Automatic JWT Refresh on Downloads/Exports (`Validation` & `Optimizer` UI)
- **Files & Lines:** `frontend/src/services/v2Service.js:129-141, 173-179`, `frontend/src/pages/ValidationPage.js:123-142`, `frontend/src/utils/apiError.js:2-3`, `frontend/src/services/api.js:57-63`
- **Risk:** `exportValidationExperiment` and `downloadOptimizedZip` set `responseType: "blob"`. When the API returns JSON errors (`401` expired token, `404`, `500`), `error.response.data` is a `Blob` rather than parsed JSON—so `api.js` fails to detect `"Invalid token"` for automatic `/auth/refresh` rotation, and `getApiErrorMessage` displays generic Axios errors.
- **Remediation:** In `api.js` response interceptor, detect `error.response?.data instanceof Blob` with JSON/text content-type, await `.text()` + `JSON.parse`, and pass parsed `{ error, message }` into both refresh-retry detection and downstream callers.

#### H10. Invisible Text on Hover in `AnalysisHistoryList` Horizontal Cards Under Mozilla Theme (`UX`)
- **Files & Lines:** `frontend/src/components/AnalysisHistoryList.js:150-160`, `frontend/src/index.css:96-101`, `frontend/src/pages/Dashboard.js:516-522`
- **Risk:** `index.css:97` forces `.bg-[#FAF8F3] { background-color: #ffffff !important; }` in Mozilla mode, blocking `hover:bg-[#123024]` while `group-hover:text-[#FAF8F3]/80` and `group-hover:text-[#6EE7B7]` still turn child text white and pale mint on white (**~1.05:1** contrast), rendering hovered scan cards unreadable.
- **Remediation:** Remove `!important` utility overrides or explicitly define `[data-ui-theme="mozilla"]` `:hover` rules setting dark card fill (`#161616`) with `#ffffff` / `#00d230` child text.

#### H11. Vanishing Borders & Badges in `Navbar` Under Mozilla Theme (`UX`)
- **Files & Lines:** `frontend/src/index.css:74-77, 110-133`, `frontend/src/components/Navbar.js:32, 136, 143, 176, 184, 226, 305`
- **Risk:** Because `.cl-navbar`, `.bg-[#123024]`, and `.border-[#285943]` are all mapped to `#161616 !important`, toggle group borders, the Active Scan pill border, user initial badge (`#161616` on `#161616`), `LOGOUT`, and `MENU` borders disappear completely against the `#161616` navbar.
- **Remediation:** Give `.cl-navbar` dedicated surface/border colors in Mozilla mode (e.g. `.cl-navbar .border-\[\#285943\] { border-color: #4a4a4a !important; }`, `.cl-navbar .bg-\[\#123024\] { background-color: #242424 !important; }`).

#### H12. Illegible `#6EE7B7` Error Link on `#FAFAFA` & Missing Dark-Header Button Borders (`UX`)
- **Files & Lines:** `frontend/src/components/ScanReportView.js:382, 433, 442, 465, 471, 480`, `frontend/src/pages/OptimizationPage.js:181, 187, 266`, `frontend/src/index.css:96-128`
- **Risk:** On `/analysis/:id` errors without `onNewScan`, `ScanReportView.js:382` renders `"Back to dashboard"` in `#6EE7B7` on `#FAFAFA` (**~1.48:1** contrast). Dark header buttons (`border-[#1E4A36]` -> `#161616`) lose borders on `#161616` headers, and `.bg-[#FAF8F3] !important` kills hover feedback on `#FAF8F3` header buttons.
- **Remediation:** Add light-surface fallback `[data-ui-theme="mozilla"] .text-\[\#6EE7B7\] { color: #007a1c !important; }`, lighten header borders (`#4a4a4a`), and migrate literal hex overrides to CSS custom properties without `!important`.

---

### MEDIUM (31, Consolidated by Subsystem)

#### Dashboard & SSRF
1. **Unchecked IPv4-translated / NAT64 / 6to4 / Teredo / benchmark IPv6 & IPv4 ranges** (`backend/utils/urlValidator.js:5-48`): Parse IPv6 as 128-bit `BigInt` to block `::/96`, `::ffff:0:0:0/96`, `64:ff9b::/96`, `2001::/32`, `2002::/16`, `fec0::/10`, and `192.0.0.0/24`, `198.18.0.0/15`, documentation CIDRs.
2. **Multi-asset WAF / Cloudflare challenge pages (`>3` requests or `>=32 KB`) scored as real pages** (`backend/services/analysisService.js:225-226, 285-292`): Reject `401`/`403`/`429`/`>=500` or challenge interstitial markers regardless of asset count/weight.
3. **Unnecessary 25s–27s retry on hard TCP/DNS/TLS errors & conflated 422 message** (`analysisService.js:212-247, 288-292`): Only retry `domcontentloaded` on timeouts/soft blocks, returning distinct `502`/`504` messages on transport errors vs `422` on WAF captures.
4. **`ZIP-LOCAL` / unsaved `ZIP-*` active-scan round-trip triggers `404 /analysis/ZIP-LOCAL`** (`Dashboard.js:243-258`, `ScanReportView.js:109-138`): Do not persist `ZIP-LOCAL` into `ActiveScanContext` / URL when `res.run?.id` is missing.
5. **Unhandled promise rejection on `downloadOptimizedZip` in `ScanReportView.js:441, 613`**: Wrap in `try/catch` with loading/error UI state.
6. **ZIP SEO false negatives (`legalCompliance: {}` rendered as `"No"`, empty `socialLinks`) & lost AI provenance (`aiProvenance`) on reload** (`optimizationService.js:1214-1242`, `SeoReport.js:268-360`, `ScanReportView.js:198-218`, `routes/analysis.js:368-373`).
7. **Mozilla Theme hover overrides broken on `#F2EFE7`/`#FAF8F3` buttons, `border-transparent` sidebar items, & unstyled `#0B2118`/`#102B20`/`#86EFAC` classes** (`index.css:96-108`, `AnalysisHistoryList.js:178`, `UrlInputForm.js:52`, `AnalysisLoadingOverlay.js:64,76`, `Login.js:79`).

#### Simulator
8. **Disabled scenario slider values discarded on save & reset to defaults on `View`** (`simulationService.js:353-415`, `SimulatorPage.js:161-181`): Persist disabled scenario slider assumptions separately from active savings calculations.
9. **Missing `PATCH` / `DELETE` routes & UI controls for saved simulations (and agent/optimization/validation records)** (`v2Simulations.js:1-190`, `v2DbService.js:222-298`, `SimulatorPage.js:1421-1509`).
10. **Unbounded `simulationName` / `targetUrl` lengths cause `ER_DATA_TOO_LONG` (`500`)** (`v2Simulations.js:68-70, 114-139`, `v2DbService.js:234-235`, `SimulatorPage.js:695-700`).

#### AI Agent
11. **Raw Gemini/OpenAI SDK errors saved to `fallback_reason` & displayed in UI** (`sustainabilityAgentService.js:770`, `recommendations.js:372`, `seoRecommendations.js:194`, `AiAgentPage.js:372`): Map to sanitized error category strings while keeping raw diagnostics server-side.
12. **Weak Gemini JSON item validation in `/recommendations` & `seoRecommendations.js`, plus permanent fallback caching in `ScanReportView.js:207-218`** (`recommendations.js:318-332`, `seoRecommendations.js:180-189`).
13. **IP-only rate limit (`60/15m`) allows rotating-IP quota exhaustion & unmounted dead route in `seoRecommendations.js:210`** (`server.js:90-97, 126-131`).

#### Optimizer
14. **`<img .../>` self-closing tag corruption (`<img ... / loading="lazy">`) & unconditional HTML overwrite increasing bytesSaved negatively** (`optimizationService.js:1399-1418`).
15. **`.htm` (`index.htm`) allowed by `walkFiles`/minifier but rejected by `index.html` gate (`L1341, 1353, 1491`) & `index.html/` directory causing `EISDIR` 500** (`optimizationService.js:86, 1341-1356, 1491`, `v2Optimization.js:282, 287`).
16. **Silent HTML/CSS minifier failures & contradictory `status: 'SUCCESS'` on failed `Terser` rows while marking run `'PARTIAL_SUCCESS'`** (`optimizationService.js:1407-1459, 1615`, `OptimizationPage.js:528-535`).
17. **`GET /api/v2/optimization/runs` includes `FAILED` runs & `OptimizationPage.js:328` shows raw scientific notation (`1.2e-7`)** (`v2Optimization.js:497-520`, `OptimizationPage.js:327-348, 685`).
18. **`runControlledOptimization` converts `.svg` with `sharp` instead of `svgo` & `optimizeUploadedZip` skips `.gif`/`.avif`** (`optimizationService.js:83, 438-458, 1378-1441`).
19. **Null bytes (`\0`) in ZIP entry names & missing `.hta`/`.wasm` in `BLOCKED_EXECUTABLE_EXTS`** (`optimizationService.js:945-947`).

#### Validation
20. **Silent fallback to `research/test-website` benchmark when `optimizationRunId` lacks isolated `index.html` files** (`v2Validation.js:96-107`, `validationService.js:277-286`).
21. **CSV formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`) in `exportExperimentToCsv`** (`validationService.js:345-351, 386-391`).

#### ML & Cross-Cutting Infra
22. **SQL `LIMIT ${safeLimit}` interpolation in 5 DB queries** (`dbService.js:278, 302`, `v2DbService.js:200, 205, 267, 272, 389, 394, 557, 562`): Integer-clamped `[1..200]` so safe today, but replace with parameterized `LIMIT ?` (`dbPool.query` or `String(safeLimit)`).
23. **`POST /api/v2/ml/predict` `analysisId: 0` falsy-skip, non-whitelisted extra feature keys, unbounded ratios, & `is_green_host` (`=== 1` vs `Boolean`) CO₂/score mismatch** (`v2Ml.js:79-146`, `mlPredictorService.js:538, 549`).
24. **Missing rate limiting on `/auth/logout`, `/api/v2/ml/extract-features`, `/api/v2/simulations*`, `/api/v2/validation/experiments/:id/export`, & all `GET` endpoints (including synchronous HTML/CSS rewriting under `/controlled-site/runs`)** (`server.js:82-143`).
25. **CSRF exposure on cookie-backed `/auth/refresh` & `/auth/logout` (`sameSite: 'none'` without custom-header/CSRF check) + `localStorage` `accessToken`** (`auth.js:7-15, 128-233`, `api.js:24, 42`).
26. **`frontend/nginx.conf:1-13` missing HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `CSP`, `server_tokens off`) & backend Helmet `'unsafe-inline'`** (`server.js:48-62`).
27. **Single-threaded CatBoost `--worker` stays wedged if one call times out at `15000 ms`** (`mlPredictorService.js:261-279`, `predict_catboost.py:81-97`): Call `resetCatBoostWorker()` on timeout.

---

### LOW / POLISH (17)

1. **`normalizationService.js:84-94, 158`**: `isLocalOrPrivateHost` misses `172.16-31.*` / `169.254.*` / `.internal`; GWF URL lacks `encodeURIComponent(domain)`.
2. **`Dashboard.js:306-319` & `analysisService.js:249-274`**: `savedScanSwitcher` hides active `ZIP-*` IDs; `page.evaluate` lacks `.catch(() => null)`.
3. **`Dashboard.js:369, 476-477`**: `errorAlertBox` loses red error text in Mozilla mode and renders duplicate inline `.zip` form alongside `#dashboard-zip-upload`.
4. **`SimulatorPage.js:1483-1496` & `server.js:132`**: Silent `catch (_) {}` when `comparisonSuite` reload fails; no rate limit on `/api/v2/simulations`.
5. **`AiAgentPage.js:327-328`**: Export reads `evidence?.estimatedEnergyKWh`/`co2Grams` instead of `energyEstimateKWh`/`co2EstimateGrams`.
6. **`v2Optimization.js:85-102` & `server.js:201-241`**: `GET /site-status?runId=` skips DB run validation; sandboxed JS `fetch()` inside previews fails without token in URL path.
7. **`optimizationService.js:1482-1489` & `v2Optimization.js:390-401`**: 0-byte ZIP throws `422 EMPTY_CAPTURE` instead of `400`; `dashboardAudit` mixes disk SWD bytes with browser timings.
8. **`v2Validation.js:187-218`**: Invalid `?format=` silently defaults to JSON instead of `400`.
9. **`ValidationPage.js:406`**: Delta column hardcoded green even on performance regressions.
10. **`LandingPage.js:36-40, 140-196`**: Illustrative `storefront.example.com` telemetry specimen numbers are approximate rather than exact `0.15` SWD output.
11. **`api.js:12-16` & `AuthContext.js:7-22`**: Missing default Axios timeout (130s needed for `/ml/train`) and `AuthContext` state desync after background `refreshAccessToken()`.
12. **`backend/Dockerfile:1-23`**: Container runs as `root` with no `USER` or `HEALTHCHECK`.
13. **`MlPredictorPage.js:183-204, 252, 426-431`**: Subtitle hardcodes `"1,200-sample"` instead of reading `datasetSummary`; `retrainNotice` persists across scan switches.
14. **`backend/routes/v2Ml.js:15`**: Stale JSDoc mentions `carbon_predictor_v1.json` instead of `catboost_bundle.json`.
15. **`backend/routes/analysis.js:284, 301, 355, 383`**: Unvalidated non-integer `:id` / `analysis_id` returns `404`/`500` instead of `400`.
16. **`backend/.env.example:11-15`**: Exposes concrete Aiven hostname/port/user instead of placeholder strings (no password/key leaked).
17. **`backend/package.json:4`**: UTF-16LE null-byte artifacts in `"description"` (`"B\u0000a\u0000..."`).

---

## Verified Passed Controls Checklist

- **`AI_API_KEY` / Secrets Isolation:** Zero backend secrets in `frontend/.env` (`REACT_APP_API_URL=http://localhost:5000` only) or `frontend/src/**`; `.gitignore` excludes `.env*` & private keys; `backend/certs/ca.pem` is a public X.509 CA cert only.
- **ML Execution Safety:** `mlPredictorService.js` invokes Python strictly via `child_process.spawn` argument arrays (zero `shell: true`), enforces `isTrainingInProgress` mutex (`409`), `120000 ms` train timeout, `15000 ms` worker timeout, and `resolvePythonExecutable()` WindowsApps stub filtering.
- **CatBoost Bundle Alignment:** `catboost_bundle.json` reflects `realDbSamples: 45`, `calibratedBenchmarkSamples: 1200`, `totalSamples: 1245`, `R2: 0.994`, `MAE: 0.004499`, `featureCount: 21`, with matching inference & Shapley extraction in `predict_catboost.py`.
- **SWD v4 Consistency & Clean Validation Metrics:** Normalization, Simulation, and Validation share `0.06 kWh/GB`, `312 / 442 gCO2e/kWh`, and `0.15` decay; zero stale hardcoded CatBoost numbers in Validation/UI.
- **Startup Assertions & Axios Lock:** `server.js:35-46` validates `FRONTEND_ORIGIN`, `PORT`, `JWT_SECRET`, and `JWT_REFRESH_SECRET` at boot; `api.js:31-69` implements single-flight `refreshPromise` lock.
- **Simulator `restoreConfigFromSaved`:** Handles boolean `scenarioConfig` values accurately for enabled scenarios and enforces `user_id` ownership across existing endpoints.
