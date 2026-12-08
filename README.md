<div align="center">

# CarbonLens 2.0

**Full-Stack Web Carbon Intelligence, Empirical Asset Optimization & CatBoost Telemetry Platform**

<p>
  <img src="https://img.shields.io/badge/React-18.3.1-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="React 18.3.1" />
  <img src="https://img.shields.io/badge/Node.js-Express_5.2.1-123024?style=flat-square&logo=express&logoColor=6EE7B7" alt="Express 5.2.1" />
  <img src="https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square&logo=python&logoColor=FFD43B" alt="Python 3.12" />
  <img src="https://img.shields.io/badge/CatBoost-R%C2%B2_0.994-16A34A?style=flat-square" alt="CatBoost R2 0.994" />
  <img src="https://img.shields.io/badge/Playwright-1.61.1-2EAD33?style=flat-square&logo=playwright&logoColor=white" alt="Playwright 1.61.1" />
  <img src="https://img.shields.io/badge/MySQL-Aiven_SSL-4479A1?style=flat-square&logo=mysql&logoColor=white" alt="Aiven MySQL" />
  <img src="https://img.shields.io/badge/AI-Gemini_3_Flash-4285F4?style=flat-square&logo=googlegemini&logoColor=white" alt="Gemini AI" />
  <img src="https://img.shields.io/badge/Methodology-SWD_v4-0F766E?style=flat-square" alt="SWD v4 Methodology" />
</p>

[Architecture](#system-architecture) ·
[Core Modules](#6-core-modules) ·
[Mathematical Methodology](#scientific--mathematical-methodology) ·
[Empirical Benchmarks](#empirical-benchmarks--visual-showcase) ·
[Security Hardening](#enterprise-security--engineering-hardening) ·
[Quick Start](#quick-start--environment-setup) ·
[Roadmap](#roadmap)

</div>

---

## Executive Overview

**CarbonLens 2.0** measures, simulates, optimizes, empirically validates, and predicts the digital carbon footprint of web applications using live Chromium telemetry, deterministic asset engineering, Google Gemini AI, and gradient-boosted machine learning. Every metric in the UI separates **`MEASURED`** disk/browser evidence from **`CALCULATED`** Sustainable Web Design (SWD v4) estimates, **`SIMULATED`** projections, and **`AI-GENERATED`** / **`RULE-BASED`** recommendations.

| Metric Category | Verified Value on Disk | Grounding Source |
| :--- | :--- | :--- |
| **A-to-Z Audit Readiness** | **`95.6 / 100`** composite across all 7 audited areas (`93–98 / 100`) | [`A_TO_Z_SYSTEM_AND_PAPER_AUDIT.md`](./A_TO_Z_SYSTEM_AND_PAPER_AUDIT.md) |
| **CatBoost ML Accuracy** | **`R² = 0.994`**, **`MAE = 0.004499`**, **`RMSE = 0.012713`** (`1,245` samples, `345` unique domain groups) | [`backend/ml_models/catboost_bundle.json`](./backend/ml_models/catboost_bundle.json) |
| **Verified Optimization Impact** | **`99.06%`** controlled-site payload reduction (`18,256,665 B → 170,946 B`, Score `7 → 98`) in repeated cache-disabled Chromium runs | [`research/results/module3_data_integrity_measurements.json`](./research/results/module3_data_integrity_measurements.json) |
| **Dual-Theme Workspace** | **Classic Botanical Dark** & **Mozilla Editorial Light** (`carbonlens_ui_theme`) + **Simple / Detailed** density modes (`carbonlens_view_mode`) | [`UiThemeContext.js`](./frontend/src/context/UiThemeContext.js) · [`ViewModeContext.js`](./frontend/src/context/ViewModeContext.js) |

---

## System Architecture

```mermaid
flowchart LR
    Client["React 18.3.1 Dual-UI Client<br/>Classic Botanical Dark · Mozilla Editorial Light"]
    API["Express 5.2.1 REST API<br/>JWT Auth · Rate Limiting · SSRF Guards"]
    Playwright["Playwright Chromium 1.61.1<br/>Live URL Scan · SEO Crawl · Multi-Run Validation"]
    Optimizer["Real Asset Pipeline<br/>Sharp WebP · Terser · CleanCSS · SVGO · HTML Minifier"]
    ML["Persistent Python 3.12 Worker<br/>CatBoost (.cbm) · 21 Features · Shapley Values"]
    AI["Gemini AI Engine<br/>gemini-3-flash-preview · Rule Fallback"]
    External["Green Web Foundation API<br/>greencheck/v3 Domain Lookup"]
    DB[("Aiven MySQL (SSL)<br/>v1 Analysis + v2 Experiments & ML Logs")]

    Client -->|"Axios + Refresh Interceptor"| API
    API --> Playwright
    API --> Optimizer
    API -->|"stdin/stdout JSONL"| ML
    API --> AI
    Playwright --> External
    API -->|"mysql2 Parameterized SQL"| DB
```

---

## 6 Core Modules

| # | Module & Route | Core Capabilities | Engine / Verification |
| :-: | :--- | :--- | :--- |
| **1** | **Dashboard & Live/ZIP Scanner**<br/>`/dashboard` · `/analysis/:id` | Headless Playwright Chromium byte/request/timing capture, Green Web Foundation grid check, SWD v4 energy/CO₂ & Eco-Score, full SEO crawler (`robots.txt`, `sitemap.xml`, metadata), ZIP bundle audit, and HTML sustainability report export. | `analysisService.js`, `crawlerService.js`, `normalizationService.js` |
| **2** | **What-If Carbon & Performance Simulator**<br/>`/simulator` | Interactive category sliders with multiplicative compounding, green-hosting toggle (`312` vs `442 gCO₂e/kWh`), monthly traffic projections (`10K / 100K / 1M`), byte-conserved comparisons, and saved scenario snapshots. | `simulationService.js`, `v2Simulations.js` |
| **3** | **AI Sustainability Agent**<br/>`/agent` | Telemetry-grounded recommendations separating measured facts, engineering inferences, and general guidance using Gemini with sanitized untrusted-metadata delimiters and automatic deterministic rule-based fallback. | `sustainabilityAgentService.js`, `v2Agent.js`, `recommendations.js` |
| **4** | **Asset & `.zip` Bundle Optimizer**<br/>`/optimization` | Bounded `.zip` upload extraction (`adm-zip`) running `sharp` (WebP/AVIF compression), `terser` (JS minification), `clean-css` (CSS minification), `svgo` (SVG optimization), `html-minifier-terser`, lazy-loading injection, live side-by-side preview, and streaming `.zip` download. | `optimizationService.js`, `zipStream.js`, `v2Optimization.js` |
| **5** | **Empirical Before-and-After Validation**<br/>`/validation` | Repeated cache-disabled Playwright Chromium experiments (`N` runs) comparing isolated original vs. optimized deployments with sample mean, sample standard deviation (`n - 1`), and CSV/JSON telemetry export. | `validationService.js`, `v2Validation.js` |
| **6** | **CatBoost ML Carbon & Eco-Score Predictor**<br/>`/ml` · `/ml-predictor` | Extracts 21 byte, ratio, request, timing, and hosting features; runs sub-20ms persistent Python 3.12 inference (`catboost_carbon_v1.cbm`); outputs exact Shapley feature attributions and SWD baseline delta diagnostics. | `mlPredictorService.js`, `predict_catboost.py`, `train_catboost.py`, `v2Ml.js` |

---

## Scientific & Mathematical Methodology

All baseline sustainability metrics follow the **Sustainable Web Design (SWD) v4** operational model implemented in [`backend/services/normalizationService.js`](./backend/services/normalizationService.js):

- **Operational Energy per Visit:**

$$E_{\text{visit}} = D_{\text{GB}} \times 0.06\ \text{kWh/GB}$$

- **Operational Carbon Emissions per Visit:**

$$C_{\text{visit}} = E_{\text{visit}} \times I_{\text{grid}}$$

where $I_{\text{grid}} = 312\ \text{gCO}_2\text{e/kWh}$ for Green Web Foundation verified hosts and $I_{\text{grid}} = 442\ \text{gCO}_2\text{e/kWh}$ for standard grid hosts.

- **Exponential Eco-Score ($0\text{–}100$):**

$$S = \text{round}\left(100 \cdot e^{-0.15 \cdot D_{\text{MB}}}\right)$$

- **Simulator Multiplicative Category Compounding:**

$$r_{\text{combined}} = 1 - \prod_{i} (1 - r_i)$$

with conservative category caps (`90%` images, `85%` JavaScript, `85%` CSS) and strict byte conservation across all asset buckets.

- **CatBoost Multi-Factor ML Model:** Uses a `CatBoostRegressor` (`iterations=400`, `depth=6`, `learning_rate=0.05`, `5-fold GroupKFold` over `345` normalized domain groups) trained on `45` real deduplicated Aiven MySQL scans and `1,200` calibrated benchmark profiles (`1,245` total samples), achieving **`R² = 0.994`**, **`MAE = 0.004499 g`**, and **`RMSE = 0.012713 g`** with live Shapley attributions (`Pool(..., type='ShapValues')`).

---

## Empirical Benchmarks & Visual Showcase

### Controlled Website Optimization (`MEASURED · BROWSER` & `CALCULATED`)

Verified in Playwright Chromium `149.0.7827.55` (`1280×720`, `disableCache: true`, `waitUntil: load`) via [`research/results/module3_data_integrity_measurements.json`](./research/results/module3_data_integrity_measurements.json) & [`MODULE3_DATA_INTEGRITY_RESULTS.md`](./MODULE3_DATA_INTEGRITY_RESULTS.md):

| Metric | Provenance | Original Site | Optimized Site | Delta |
| :--- | :--- | ---: | ---: | :--- |
| **Total Payload** | `MEASURED · BROWSER` | `18,256,665 B` (`17.4109 MB`) | `170,946 B` (`0.1630 MB`) | **`-99.06%`** (`-18,085,719 B`) |
| **Images (`sharp` → WebP)** | `MEASURED · DISK` | `17,925,665 B` (`7` files) | `156,878 B` (`7` files) | **`-99.12%`** |
| **JavaScript (`terser`)** | `MEASURED · DISK` | `116,808 B` (`3` files) | `3,211 B` (`2` files) | **`-97.25%`** |
| **CSS (`clean-css`)** | `MEASURED · DISK` | `207,398 B` (`3` files) | `4,024 B` (`2` files) | **`-98.06%`** |
| **HTTP Requests** | `MEASURED · BROWSER` | `14` | `12` | **`-2` requests** |
| **Page Load / DOM Ready** | `MEASURED · BROWSER` | `1,700 ms` / `1,274 ms` | `401 ms` / `339 ms` | **`-76.4%`** load time |
| **Energy / CO₂ per Visit** | `CALCULATED` | `0.00102017 kWh` / `0.4509 g` | `0.00000955 kWh` / `0.0042 g` | **`-0.4467 g CO₂`** |
| **Eco-Score & Grade** | `CALCULATED` | `7 / 100` (`Grade F`) | `98 / 100` (`Grade A+`) | **`+91 pts`** |

### Sample Real-World Public Website Scans

Selected entries from the 42-site real-world benchmark in [`research/results/ieee_real_website_benchmark.csv`](./research/results/ieee_real_website_benchmark.csv):

| Target Website | Page Size (MB) | Eco-Score | CO₂ / Visit (g) | Green Host |
| :--- | ---: | ---: | ---: | :---: |
| `https://docs.python.org/3` | `0.028 MB` | `100 / 100` | `0.0005 g` | Yes |
| `https://www.websitecarbon.com` | `0.392 MB` | `94 / 100` | `0.0072 g` | Yes |
| `https://www.mozilla.org/en-us` | `1.463 MB` | `80 / 100` | `0.0267 g` | Yes |
| `https://react.dev` | `2.177 MB` | `72 / 100` | `0.0564 g` | No |
| `https://www.nasa.gov` | `23.041 MB` | `3 / 100` | `0.5967 g` | No |

### Visual Captures (`research/figures/`)

| Optimizer Pipeline UI | Controlled Original Baseline | Controlled Optimized Output |
| :---: | :---: | :---: |
| <img src="research/figures/module3_optimization_ui.png" alt="CarbonLens Optimizer UI" width="290" /> | <img src="research/figures/controlled_site_original.png" alt="Controlled Site Original" width="290" /> | <img src="research/figures/controlled_site_optimized.png" alt="Controlled Site Optimized" width="290" /> |

---

## Enterprise Security & Engineering Hardening

- **Playwright & Crawler SSRF Defense:** Intercepts every browser request (`analysisService.js`), aborts `media`/`websocket`/`eventsource`, prevents unvalidated HTTP `3xx` redirects (`maxRedirects: 0`, up to 5 hops validated via `validatePublicHttpUrl`), and pins socket DNS resolution via `ssrfSafeLookup` in `crawlerService.js` to block localhost, loopback, link-local metadata IPs, and private ranges.
- **ZIP Extraction & Streaming Hardening:** Enforces `PK\x03\x04` magic bytes, `30 MB` Multer upload cap, `100 MB` bounded raw inflation limit (`zlib.inflateRawSync`), `1,000`-file ceiling, symlink/executable blocking, Zip-Slip boundary checks, and disconnect cleanup (`res.once('close')`) in `zipStream.js`.
- **Token & Session Isolation:** Separates short-lived `controlled_run_preview` tokens (`previewToken.js`) from user auth tokens (`authMiddleware.js` rejects scoped `purpose` claims); hashes rotated refresh tokens (`jti` UUIDs) with `SHA-256` and compares digests via `crypto.timingSafeEqual` (while supporting legacy bcrypt `$2[aby]$` tokens).
- **AI Prompt & Export Safety:** Strips control characters and encapsulates external metadata in `<untrusted_site_metadata>` JSON delimiters; escapes CSV cells matching `/^[=+\-@\t\r]/` in validation exports to neutralize spreadsheet formula injection.
- **Database & Transport Security:** Uses parameterized `mysql2` prepared statements across all v1/v2 queries, SSL CA validation for Aiven MySQL, Helmet security headers, and route-specific `express-rate-limit` throttles.

---

## Quick Start & Environment Setup

### Prerequisites
- **Node.js 18+** & **npm**
- **Python 3.12** (for CatBoost ML inference & retraining)
- **MySQL 8.0** (local MySQL or Aiven MySQL with SSL CA certificate)
- **Google AI Studio Gemini API Key** (optional; system falls back to deterministic evidence rules if omitted)

### 1. Database Schema
```bash
# Local MySQL (v1 schema) or backend/database-aiven.sql for Aiven MySQL
mysql -u root -p < backend/database.sql
# CarbonLens 2.0 v2 tables (also auto-applied idempotently on backend boot)
mysql -u root -p < backend/migrations/001_carbonlens_v2_tables.sql
```

### 2. Python 3.12 ML Environment
```bash
python -m pip install -r backend/ml/requirements.txt
# Includes: catboost>=1.2.7, scikit-learn>=1.5.0, numpy>=1.26.0, mysql-connector-python>=9.0.0
```

### 3. Backend (`backend/.env`)
```bash
cd backend
cp .env.example .env
npm install
npx playwright install chromium
npm start
# Default API URL: http://localhost:5000
```

### 4. Frontend (`frontend/.env`)
```bash
cd frontend
cp .env.example .env
# Set REACT_APP_API_URL=http://localhost:5000
npm install
npm start
# Default App URL: http://localhost:3000
```

### Environment Variable Reference (`backend/.env` & `frontend/.env`)

| File | Variable | Purpose |
| :--- | :--- | :--- |
| `backend/.env` | `PORT`, `FRONTEND_ORIGIN` | Express server port (`5000`) and comma-separated CORS allowlist |
| `backend/.env` | `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL / Aiven database connection credentials |
| `backend/.env` | `DB_SSL`, `DB_SSL_CA`, `DB_SSL_CA_PEM` | SSL mode and CA certificate path (`./certs/ca.pem`) or inline PEM |
| `backend/.env` | `JWT_SECRET`, `JWT_REFRESH_SECRET` | Access & refresh token signing secrets |
| `backend/.env` | `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, `AI_TIMEOUT_MS` | Google Gemini OpenAI-compatible credentials & timeout config |
| `backend/.env` | `PYTHON_PATH` | Optional explicit path to Python 3.12 executable for CatBoost worker |
| `frontend/.env` | `REACT_APP_API_URL` | Backend base URL consumed by Axios (`http://localhost:5000`) |

<details>
<summary><strong>API Endpoint Reference (Mounted Express v1 & CarbonLens 2.0 v2 Routes)</strong></summary>

- **Auth (`/auth`)**
  - `POST /auth/register` · `POST /auth/login` · `POST /auth/refresh` · `POST /auth/logout`
- **v1 Scan, SEO & AI (`/analysis`, `/recommendations`)**
  - `POST /analysis` · `POST /analysis/seo-audit` · `GET /analysis/history` · `PATCH /analysis/:id/ai-suggestions` · `GET /analysis/:id`
  - `POST /recommendations`
- **v2 AI Agent (`/api/v2/agent`)**
  - `POST /api/v2/agent/analyze` · `GET /api/v2/agent/reports` · `GET /api/v2/agent/reports/:analysisId`
- **v2 Simulator (`/api/v2/simulations`)**
  - `GET /api/v2/simulations/scenarios` · `GET /api/v2/simulations/baseline/:scanId` · `POST /api/v2/simulations/preview` · `POST /api/v2/simulations` · `GET /api/v2/simulations` · `GET /api/v2/simulations/:id`
- **v2 Optimizer (`/api/v2/optimization`)**
  - `GET /api/v2/optimization/site-status` · `POST /api/v2/optimization/run` · `POST /api/v2/optimization/measure-browser` · `POST /api/v2/optimization/upload` · `POST /api/v2/optimization/upload-zip` · `GET /api/v2/optimization/runs` · `GET /api/v2/optimization/runs/:id` · `GET /api/v2/optimization/runs/:id/download`
- **v2 Validation (`/api/v2/validation`)**
  - `POST /api/v2/validation/run` · `GET /api/v2/validation/experiments` · `GET /api/v2/validation/experiments/:id` · `GET /api/v2/validation/experiments/:id/export`
- **v2 CatBoost ML (`/api/v2/ml`)**
  - `GET /api/v2/ml/status` · `POST /api/v2/ml/train` · `POST /api/v2/ml/extract-features` · `POST /api/v2/ml/predict`

</details>

---

## Roadmap

- **Module F: Carbon-Aware Infrastructure Optimization (Planned):** Extend static Green Web Foundation boolean hosting checks (`312` vs `442 gCO₂e/kWh`) with live regional/temporal grid intensity telemetry, cloud/edge region placement optimization, and infrastructure-level carbon reduction recommendations.
- **Post-Audit Polish Queue:** Resolve the remaining minor UI/telemetry edge cases logged in [`A_TO_Z_SYSTEM_AND_PAPER_AUDIT.md`](./A_TO_Z_SYSTEM_AND_PAPER_AUDIT.md) (Mozilla shell `.cl-app-shell` cascade override, same-element badge selector rules, `.htm` browser telemetry detection, and simulator disclaimer contrast in editorial light mode).
