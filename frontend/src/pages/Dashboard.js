import React, { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import UrlInputForm from "../components/UrlInputForm";
import AnalysisHistoryList from "../components/AnalysisHistoryList";
import AnalysisLoadingOverlay from "../components/AnalysisLoadingOverlay";
import ScanReportView from "../components/ScanReportView";
import { getAnalysisHistory, runAnalysis } from "../services/analysisService";
import { uploadOptimizationZip } from "../services/v2Service";
import { getApiErrorMessage } from "../utils/apiError";
import { parseScoreNumber, useActiveScan } from "../context/ActiveScanContext";
import { useUiTheme } from "../context/UiThemeContext";

function MozillaPixelEmblem() {
  return (
    <svg
      viewBox="0 0 160 160"
      className="w-36 h-36 sm:w-44 sm:h-44 shrink-0"
      role="img"
      aria-label="CarbonLens Pixel Grid Leaf Emblem"
    >
      <rect width="160" height="160" fill="#161616" stroke="#FFFFFF" strokeWidth="2" />
      <rect x="20" y="20" width="24" height="24" fill="#FFF1F8" />
      <rect x="44" y="20" width="24" height="24" fill="#00D230" />
      <rect x="68" y="20" width="24" height="24" fill="#00D230" />
      <rect x="92" y="20" width="24" height="24" fill="#00D230" />
      <rect x="116" y="20" width="24" height="24" fill="#FAF0E6" />

      <rect x="20" y="44" width="24" height="24" fill="#00D230" />
      <rect x="44" y="44" width="24" height="24" fill="#FFFFFF" />
      <rect x="68" y="44" width="24" height="24" fill="#00D230" />
      <rect x="92" y="44" width="24" height="24" fill="#FFFFFF" />
      <rect x="116" y="44" width="24" height="24" fill="#00D230" />

      <rect x="20" y="68" width="24" height="24" fill="#00D230" />
      <rect x="44" y="68" width="24" height="24" fill="#00D230" />
      <rect x="68" y="68" width="24" height="24" fill="#161616" />
      <rect x="92" y="68" width="24" height="24" fill="#00D230" />
      <rect x="116" y="68" width="24" height="24" fill="#FFF1F8" />

      <rect x="20" y="92" width="24" height="24" fill="#FAF0E6" />
      <rect x="44" y="92" width="24" height="24" fill="#00D230" />
      <rect x="68" y="92" width="24" height="24" fill="#FFFFFF" />
      <rect x="92" y="92" width="24" height="24" fill="#00D230" />
      <rect x="116" y="92" width="24" height="24" fill="#161616" />

      <rect x="20" y="116" width="24" height="24" fill="#161616" />
      <rect x="44" y="116" width="24" height="24" fill="#FFFFFF" />
      <rect x="68" y="116" width="24" height="24" fill="#00D230" />
      <rect x="92" y="116" width="24" height="24" fill="#FAF0E6" />
      <rect x="116" y="116" width="24" height="24" fill="#00D230" />
    </svg>
  );
}

function SteppedPixelDivider() {
  const blocks = [
    ["#161616", "#161616", "#00D230", "#161616", "#FFF1F8", "#161616", "#FAF0E6", "#161616", "#00D230", "#161616", "#161616", "#FFF1F8", "#161616", "#00D230", "#161616", "#FAF0E6"],
    ["#FAFAFA", "#161616", "#FAFAFA", "#00D230", "#FAFAFA", "#161616", "#FAFAFA", "#FFF1F8", "#FAFAFA", "#161616", "#00D230", "#FAFAFA", "#FAF0E6", "#FAFAFA", "#161616", "#FAFAFA"],
  ];
  return (
    <div className="w-full overflow-hidden border-b border-[#161616] bg-[#FAFAFA]" aria-hidden="true">
      {blocks.map((row, rIdx) => (
        <div key={rIdx} className="grid grid-cols-8 sm:grid-cols-[repeat(16,minmax(0,1fr))] h-3.5">
          {row.map((color, cIdx) => (
            <div key={cIdx} style={{ backgroundColor: color }} />
          ))}
        </div>
      ))}
    </div>
  );
}

const MODULE_LINKS = [
  {
    to: "/agent",
    num: "MODULE 01",
    title: "AI Sustainability Agent",
    desc: "Asset-level issue diagnosis and prioritized engineering recommendations.",
  },
  {
    to: "/simulator",
    num: "MODULE 02",
    title: "What-If Simulator",
    desc: "Model image, JS, CSS, and request reductions at 10K to 1M monthly visitors.",
  },
  {
    to: "/optimization",
    num: "MODULE 03",
    title: "Website Optimizer",
    desc: "Automated ZIP compression, file-by-file byte receipts, and live preview.",
  },
  {
    to: "/validation",
    num: "MODULE 04",
    title: "Statistical Validation",
    desc: "Repeated Playwright benchmarks comparing original vs optimized builds.",
  },
  {
    to: "/ml",
    num: "MODULE 05",
    title: "ML Carbon Predictor",
    desc: "Supervised carbon & score inference with 21-feature telemetry extraction.",
  },
];

function isFirewallBlockedError(message) {
  return /EMPTY_CAPTURE|HTTP 403|blocked automated capture|firewall|0 bytes/i.test(
    String(message || "")
  );
}

function isValidHttpUrl(val) {
  try {
    const u = new URL(val);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export default function Dashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeAnalysisId = searchParams.get("analysisId") || "";
  const initialUrl = searchParams.get("url") || "";

  const { setActiveScan } = useActiveScan();
  const { isMozilla } = useUiTheme();
  const [loading, setLoading] = useState(false);
  const [loadingUrl, setLoadingUrl] = useState("");
  const [error, setError] = useState("");
  const [savedScans, setSavedScans] = useState([]);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [freshReport, setFreshReport] = useState(null);
  const [zipFile, setZipFile] = useState(null);
  const [zipUploading, setZipUploading] = useState(false);
  const [zipAudit, setZipAudit] = useState(null);
  const autoRanUrlRef = useRef("");

  useEffect(() => {
    let cancelled = false;
    async function loadSavedList() {
      try {
        const data = await getAnalysisHistory(30);
        if (!cancelled) {
          setSavedScans(Array.isArray(data?.history) ? data.history : []);
        }
      } catch {
        // Handled cleanly inside AnalysisHistoryList if offline
      }
    }
    loadSavedList();
    return () => {
      cancelled = true;
    };
  }, [historyRefreshKey]);

  const handleAnalyze = async (url) => {
    setError("");
    setZipAudit(null);
    setLoadingUrl(url);
    setLoading(true);
    try {
      const data = await runAnalysis(url);
      const recordId =
        data?.DATABASE_RECORD_ID ??
        data?.data?.DATABASE_RECORD_ID ??
        data?.result?.DATABASE_RECORD_ID;

      if (!recordId) {
        throw new Error("Analysis response missing DATABASE_RECORD_ID.");
      }

      const idStr = String(recordId);
      const score = parseScoreNumber(
        data?.PHASE_2_ENVIRONMENTAL_RECONSTRUCTION?.RECONSTRUCTED_METRICS
          ?.CARBON_EFFICIENCY_SCORE
      );

      setFreshReport({ id: idStr, data, url });
      setActiveScan({ id: idStr, url, score });
      setHistoryRefreshKey((v) => v + 1);
      setSearchParams({ analysisId: idStr });
    } catch (err) {
      setError(
        err?.response?.data?.DIAGNOSTIC_EXCEPTION ||
          err?.response?.data?.error ||
          err?.response?.data?.message ||
          err?.message ||
          "Analysis failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (
      initialUrl &&
      isValidHttpUrl(initialUrl) &&
      autoRanUrlRef.current !== initialUrl
    ) {
      autoRanUrlRef.current = initialUrl;
      setSearchParams({}, { replace: true });
      void handleAnalyze(initialUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUrl]);

  const handleZipFilePick = (file) => {
    setError("");
    if (!file) return;
    if (!/\.zip$/i.test(file.name)) {
      setError("Please select a valid .zip archive.");
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      setError("Selected ZIP archive exceeds the 30 MB limit.");
      return;
    }
    setZipFile(file);
  };

  const handleUploadZipFromDashboard = async (e, overrideFile = null) => {
    if (e?.preventDefault) e.preventDefault();
    const targetFile = overrideFile || zipFile;
    if (!targetFile) {
      setError("Please choose a .zip website bundle first.");
      return;
    }
    setError("");
    setZipUploading(true);
    try {
      const res = await uploadOptimizationZip(targetFile);
      const dashboardAudit = res.dashboardAudit;
      if (!dashboardAudit?.analysis) {
        throw new Error("Server did not return a Dashboard audit report for the uploaded ZIP.");
      }
      const auditUrl = res.run?.siteName || targetFile.name;
      const beforeScore = parseScoreNumber(
        dashboardAudit.analysis?.PHASE_2_ENVIRONMENTAL_RECONSTRUCTION
          ?.RECONSTRUCTED_METRICS?.CARBON_EFFICIENCY_SCORE
      );
      const persistedRunId = res.run?.id != null ? String(res.run.id) : null;
      const zipScanId =
        dashboardAudit.analysis.DATABASE_RECORD_ID ||
        (persistedRunId ? `ZIP-${persistedRunId}` : "ZIP-LOCAL");
      setZipAudit({
        run: res.run,
        analysis: dashboardAudit.analysis,
        seo: dashboardAudit.seo || null,
        url: auditUrl,
        persistenceError: res.persistenceError || null,
      });
      setFreshReport(null);
      if (persistedRunId) {
        setActiveScan({
          id: zipScanId,
          url: auditUrl,
          score: beforeScore,
        });
        setSearchParams({ analysisId: String(zipScanId) });
      } else {
        setSearchParams({});
      }
    } catch (err) {
      setError(
        getApiErrorMessage(err, "ZIP bundle upload & audit failed. Please try another archive.")
      );
    } finally {
      setZipUploading(false);
    }
  };

  const handleSelectScanFromBar = (nextId) => {
    setError("");
    setFreshReport(null);
    setZipAudit(null);
    if (!nextId) {
      setSearchParams({});
      return;
    }
    const found = savedScans.find((item) => String(item.id) === String(nextId));
    if (found) {
      setActiveScan({
        id: found.id,
        url: found.url,
        score: parseScoreNumber(found.carbonScore),
      });
    }
    setSearchParams({ analysisId: String(nextId) });
  };

  const handleNewScan = () => {
    setError("");
    setFreshReport(null);
    setZipAudit(null);
    setZipFile(null);
    setSearchParams({});
  };

  const showMozillaWorkspace = isMozilla && !activeAnalysisId && !zipAudit;

  const savedScanSwitcher = (
    <section className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div className="flex-1 min-w-[240px]">
        <label
          htmlFor="saved-scan-selector"
          className="block text-xs font-bold tracking-[0.12em] uppercase text-[#102B20] mb-1.5"
        >
          Saved Scan Reports
        </label>
        <select
          id="saved-scan-selector"
          value={activeAnalysisId}
          onChange={(e) => handleSelectScanFromBar(e.target.value)}
          className="w-full px-3 py-2 rounded-none border-2 border-[#102B20] bg-white text-[#102B20] font-metric text-sm focus:outline-none"
        >
          <option value="">-- Start a new scan or pick a saved report --</option>
          {savedScans.map((item) => (
            <option key={item.id} value={String(item.id)}>
              #{item.id} — {item.url} —{" "}
              {item.carbonScore != null ? `${item.carbonScore}/100` : "N/A"}
            </option>
          ))}
        </select>
      </div>

      <button
        type="button"
        onClick={handleNewScan}
        className="px-4 py-2.5 rounded-none border-2 border-[#102B20] bg-[#0B2118] text-[#FAF8F3] text-xs font-bold tracking-[0.1em] uppercase hover:bg-[#194231] transition-colors shrink-0"
      >
        + New Scan
      </button>
    </section>
  );

  const zipUploadForm = (
    <form
      id="dashboard-zip-upload"
      onSubmit={handleUploadZipFromDashboard}
      className="bg-[#FAF8F3] text-[#102B20] px-6 py-4 rounded-[2px] border-2 border-[#102B20] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="space-y-0.5 min-w-0">
        <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#1E4A36]">
          Or Upload .zip Bundle (Offline / Firewall-Proof Audit)
        </p>
        <p className="text-xs text-[#102B20]/75">
          Upload a static site archive containing <code>index.html</code> (max 30 MB) to run the full Carbon &amp; SEO Audit + asset compression directly here.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <label className="px-3 py-2 rounded-[2px] border-2 border-[#102B20] bg-[#F2EFE7] text-xs font-semibold text-[#102B20] cursor-pointer hover:bg-[#EAE4D7]">
          <span>{zipFile ? zipFile.name : "Choose .zip File"}</span>
          <input
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            disabled={zipUploading}
            onChange={(e) => handleZipFilePick(e.target.files?.[0])}
          />
        </label>
        <button
          type="submit"
          disabled={zipUploading || !zipFile}
          className="px-4 py-2 rounded-[2px] bg-[#123024] text-[#FAF8F3] border-2 border-[#102B20] text-xs font-bold tracking-[0.08em] uppercase hover:bg-[#1E4A36] disabled:opacity-50 transition-colors"
        >
          {zipUploading ? "Auditing .zip..." : "Upload .zip Bundle →"}
        </button>
      </div>
    </form>
  );

  const errorAlertBox = error ? (
    <div className="p-4 rounded-none bg-[#123024] text-[#FCA5A5] text-sm border-2 border-[#991B1B] space-y-3">
      <p>{error}</p>
      {isFirewallBlockedError(error) && (
        <form
          onSubmit={handleUploadZipFromDashboard}
          className="p-3 rounded-none bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#991B1B]">
              Firewall Blocked Live Capture — Upload .zip Bundle Instead
            </p>
            <p className="text-xs text-[#102B20]/80 mt-0.5">
              Select a local website <code>.zip</code> build to generate the full Sustainability &amp; SEO Audit directly on this Dashboard.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="px-3 py-1.5 rounded-none border-2 border-[#102B20] bg-[#F2EFE7] text-xs font-semibold text-[#102B20] cursor-pointer hover:bg-[#EAE4D7]">
              <span>{zipFile ? zipFile.name : "Select .zip"}</span>
              <input
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                disabled={zipUploading}
                onChange={(e) => handleZipFilePick(e.target.files?.[0])}
              />
            </label>
            <button
              type="submit"
              disabled={zipUploading || !zipFile}
              className="px-3.5 py-1.5 rounded-none bg-[#991B1B] text-[#FAF8F3] border-2 border-[#102B20] text-xs font-bold uppercase tracking-[0.08em] hover:bg-[#7F1D1D] disabled:opacity-50"
            >
              {zipUploading ? "Auditing..." : "Audit .zip Now →"}
            </button>
          </div>
        </form>
      )}
    </div>
  ) : null;

  if (showMozillaWorkspace) {
    return (
      <div className="w-full bg-[#FAFAFA] text-[#161616]">
        <AnalysisLoadingOverlay active={loading} mode="performance" url={loadingUrl} />

        {/* Full-Width Editorial Hero Band */}
        <section className="bg-[#161616] text-white">
          <div className="max-w-7xl mx-auto px-4 py-10 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-5">
              <p className="text-xs font-bold tracking-[0.18em] uppercase text-[#00D230]">
                CarbonLens 2.0 · Web Sustainability Telemetry
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-bold leading-[1.04] tracking-tight text-white">
                Measure the real
                <br />
                carbon cost of the web.
              </h1>
              <p className="text-sm sm:text-base text-[#D4D4D4] max-w-2xl leading-relaxed">
                Capture live Chromium network bytes, SWD grid emissions, Green Web Foundation hosting status,
                CatBoost 21-feature Shapley predictions, and firewall-proof .zip optimizations from one studio.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#mozilla-scanner-band"
                  className="px-5 py-2.5 bg-[#00D230] text-[#161616] border border-[#00D230] rounded-[2px] text-xs font-bold tracking-[0.12em] uppercase hover:bg-white hover:border-white transition-colors"
                >
                  Run Live URL Audit →
                </a>
                <a
                  href="#dashboard-zip-upload"
                  className="px-5 py-2.5 bg-transparent text-white border border-white/50 rounded-[2px] text-xs font-bold tracking-[0.12em] uppercase hover:border-[#00D230] hover:text-[#00D230] transition-colors"
                >
                  Upload .zip Bundle
                </a>
              </div>
            </div>
            <div className="lg:col-span-4 flex lg:justify-end">
              <MozillaPixelEmblem />
            </div>
          </div>
        </section>

        {/* Stepped Pixel Transition Edge */}
        <SteppedPixelDivider />

        {/* Editorial Workspace & Archive Bands */}
        <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
          {savedScanSwitcher}

          <section
            id="mozilla-scanner-band"
            className="bg-[#FFF1F8] border border-[#161616] p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#161616]">
              <div>
                <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#161616]">
                  Live URL &amp; Offline Archive Scanner
                </p>
                <p className="text-xs text-[#414141] mt-0.5">
                  Run a real Playwright capture or audit a local static <code>.zip</code> archive directly.
                </p>
              </div>
              <span className="text-[11px] font-metric font-semibold px-2.5 py-1 bg-[#161616] text-[#00D230]">
                SWD 0.06 kWh/GB · GWF v3
              </span>
            </div>

            <UrlInputForm onSubmit={handleAnalyze} loading={loading} initialUrl={initialUrl} />
            {zipUploadForm}
            {errorAlertBox}
          </section>

          <section className="grid grid-cols-1 md:grid-cols-3 border border-[#161616] bg-[#FAF0E6] divide-y md:divide-y-0 md:divide-x divide-[#161616]">
            <div className="p-5 space-y-1.5">
              <p className="text-[11px] font-metric font-bold tracking-[0.12em] uppercase text-[#414141]">
                01 · PLAYWRIGHT TELEMETRY
              </p>
              <h2 className="font-display text-lg font-bold text-[#161616]">
                Wire-Level Capture
              </h2>
              <p className="text-xs text-[#414141] leading-relaxed">
                1366×768 headless Chromium inspection with SSRF guards, stealth headers, TTFB &amp; byte-accurate resource logs.
              </p>
            </div>
            <div className="p-5 space-y-1.5">
              <p className="text-[11px] font-metric font-bold tracking-[0.12em] uppercase text-[#414141]">
                02 · SWD v4 + GWF v3
              </p>
              <h2 className="font-display text-lg font-bold text-[#161616]">
                312 / 442 gCO₂e/kWh Grid
              </h2>
              <p className="text-xs text-[#414141] leading-relaxed">
                Audits renewable hosting via Green Web Foundation v3 and computes per-visit &amp; annual footprint transparently.
              </p>
            </div>
            <div className="p-5 space-y-1.5">
              <p className="text-[11px] font-metric font-bold tracking-[0.12em] uppercase text-[#414141]">
                03 · CATBOOST .CBM PREDICTOR
              </p>
              <h2 className="font-display text-lg font-bold text-[#161616]">
                21-Signal Shapley ML
              </h2>
              <p className="text-xs text-[#414141] leading-relaxed">
                Gradient-boosted `.cbm` regressor trained on live MySQL website scans with exact per-prediction Shapley attributions.
              </p>
            </div>
          </section>

          <div className="bg-white text-[#161616] rounded-none p-5 border border-[#161616]">
            <AnalysisHistoryList
              variant="horizontal"
              refreshKey={historyRefreshKey}
              onSelectAnalysis={(id) => handleSelectScanFromBar(id)}
            />
          </div>

          <section className="space-y-3">
            <div className="flex items-center justify-between border-b border-[#161616] pb-2">
              <h2 className="text-xs font-bold tracking-[0.14em] uppercase text-[#161616]">
                OPTIMIZATION &amp; VERIFICATION MODULES
              </h2>
              <span className="text-[11px] font-metric text-[#414141]">5 PIPELINE STAGES</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {MODULE_LINKS.map((mod) => (
                <Link
                  key={mod.to}
                  to={mod.to}
                  className="bg-white border border-[#161616] rounded-none p-5 hover:bg-[#FFF1F8] transition-colors block"
                >
                  <p className="text-xs font-metric font-bold tracking-[0.12em] uppercase text-[#414141]">
                    {mod.num}
                  </p>
                  <h3 className="font-display text-lg font-bold text-[#161616] mt-1">
                    {mod.title}
                  </h3>
                  <p className="text-xs text-[#414141] mt-1.5 leading-relaxed">
                    {mod.desc}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      <AnalysisLoadingOverlay active={loading} mode="performance" url={loadingUrl} />

      {/* Persistent Saved Scan Reports Switcher */}
      {savedScanSwitcher}

      {activeAnalysisId ? (
        <ScanReportView
          analysisId={activeAnalysisId}
          initialAnalysis={
            zipAudit &&
            String(zipAudit.analysis?.DATABASE_RECORD_ID || `ZIP-${zipAudit.run?.id}`) ===
              String(activeAnalysisId)
              ? zipAudit.analysis
              : freshReport?.id === String(activeAnalysisId)
              ? freshReport.data
              : null
          }
          initialUrl={
            zipAudit &&
            String(zipAudit.analysis?.DATABASE_RECORD_ID || `ZIP-${zipAudit.run?.id}`) ===
              String(activeAnalysisId)
              ? zipAudit.url
              : freshReport?.id === String(activeAnalysisId)
              ? freshReport.url
              : ""
          }
          initialSeo={
            zipAudit &&
            String(zipAudit.analysis?.DATABASE_RECORD_ID || `ZIP-${zipAudit.run?.id}`) ===
              String(activeAnalysisId)
              ? zipAudit.seo
              : null
          }
          isZipAudit={
            Boolean(
              zipAudit &&
                String(zipAudit.analysis?.DATABASE_RECORD_ID || `ZIP-${zipAudit.run?.id}`) ===
                  String(activeAnalysisId)
            ) || String(activeAnalysisId).startsWith("ZIP-")
          }
          zipRun={
            zipAudit &&
            String(zipAudit.analysis?.DATABASE_RECORD_ID || `ZIP-${zipAudit.run?.id}`) ===
              String(activeAnalysisId)
              ? zipAudit.run
              : null
          }
          onNewScan={handleNewScan}
          onSelectHistory={(id) => handleSelectScanFromBar(id)}
          historyRefreshKey={historyRefreshKey}
          onHistoryRefresh={() => setHistoryRefreshKey((v) => v + 1)}
        />
      ) : zipAudit ? (
        <ScanReportView
          analysisId={zipAudit.analysis.DATABASE_RECORD_ID}
          initialAnalysis={zipAudit.analysis}
          initialUrl={zipAudit.url}
          initialSeo={zipAudit.seo}
          isZipAudit
          zipRun={zipAudit.run}
          onNewScan={handleNewScan}
          onSelectHistory={(id) => handleSelectScanFromBar(id)}
          historyRefreshKey={historyRefreshKey}
          onHistoryRefresh={() => setHistoryRefreshKey((v) => v + 1)}
        />
      ) : (
        <div className="space-y-8">
          <header className="bg-[#123024] border-2 border-[#1E4A36] rounded-none p-6 space-y-2">
            <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#6EE7B7]">
              SCANNER WORKSPACE
            </p>
            <h1 className="font-display text-3xl font-normal tracking-tight text-[#FAF8F3]">
              Analyze a website
            </h1>
            <p className="text-sm text-[#FAF8F3]/75">
              Capture live Playwright transfer weight, CO2 per pageview, green hosting status, and SEO health.
            </p>
          </header>

          <div className="space-y-3">
            <UrlInputForm onSubmit={handleAnalyze} loading={loading} initialUrl={initialUrl} />
            {zipUploadForm}
          </div>

          {errorAlertBox}

          <div className="bg-[#FAF8F3] text-[#102B20] rounded-none p-5 border-2 border-[#102B20]">
            <AnalysisHistoryList
              variant="horizontal"
              refreshKey={historyRefreshKey}
              onSelectAnalysis={(id) => handleSelectScanFromBar(id)}
            />
          </div>

          <section className="pt-2 space-y-4">
            <h2 className="text-xs font-bold tracking-[0.14em] uppercase text-[#6EE7B7]">
              OPTIMIZATION &amp; VERIFICATION MODULES
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {MODULE_LINKS.map((mod) => (
                <Link
                  key={mod.to}
                  to={mod.to}
                  className="bg-[#123024] border-2 border-[#1E4A36] rounded-none p-5 hover:border-[#6EE7B7] transition-colors"
                >
                  <p className="text-xs font-metric font-bold tracking-[0.12em] uppercase text-[#6EE7B7]">
                    {mod.num}
                  </p>
                  <h3 className="font-display text-lg font-normal text-[#FAF8F3] mt-1">
                    {mod.title}
                  </h3>
                  <p className="text-xs text-[#FAF8F3]/75 mt-1.5">
                    {mod.desc}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
