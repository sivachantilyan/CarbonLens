import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  API_BASE_URL,
  downloadOptimizedZip,
  getOptimizationRuns,
  uploadOptimizationZip,
} from "../services/v2Service";
import { getApiErrorMessage } from "../utils/apiError";
import { useViewMode } from "../context/ViewModeContext";
import {
  findMatchingOptimizationRun,
  useActiveScan,
} from "../context/ActiveScanContext";

function formatKB(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(Number(bytes))) {
    return "Unavailable";
  }
  return `${(Number(bytes) / 1024).toFixed(2)} KB`;
}

function formatBytes(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(Number(bytes))) {
    return "Unavailable";
  }
  return `${Number(bytes).toLocaleString()} B`;
}

function formatPct(pct) {
  if (pct === null || pct === undefined || Number.isNaN(Number(pct))) {
    return "N/A";
  }
  return `${pct}%`;
}

function withPreviewToken(url, previewToken) {
  if (!url || !previewToken) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}previewToken=${encodeURIComponent(previewToken)}`;
}

export default function OptimizationPage() {
  const { isSimple } = useViewMode();
  const {
    activeScan,
    activeOptimizationRunId,
    setActiveOptimizationRunId,
  } = useActiveScan();
  const [selectedZipFile, setSelectedZipFile] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploadingZip, setUploadingZip] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [previewLayout, setPreviewLayout] = useState("side-by-side"); // "side-by-side" | "original" | "optimized"

  const [runs, setRuns] = useState([]);
  const [activeRun, setActiveRun] = useState(null);
  const [runOriginLabel, setRunOriginLabel] = useState("");
  const prevScanIdRef = useRef(activeScan?.id || null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const resolveRunForContext = useCallback(
    (runsData, scan, preferredRunId) => {
      if (!Array.isArray(runsData) || runsData.length === 0) {
        setActiveRun(null);
        setRunOriginLabel("");
        return;
      }

      if (preferredRunId) {
        const preferred = runsData.find(
          (r) => String(r.id) === String(preferredRunId)
        );
        if (preferred) {
          setActiveRun(preferred);
          setRunOriginLabel(`Saved ZIP Run #${preferred.id}`);
          return;
        }
      }

      if (scan) {
        const matched = findMatchingOptimizationRun(runsData, scan);
        if (matched) {
          setActiveRun(matched);
          setRunOriginLabel(`Matched ZIP Run #${matched.id}`);
          setActiveOptimizationRunId(matched.id);
          return;
        }
        // Do not silently render an unrelated .zip under the active website's banner
        setActiveRun(null);
        setRunOriginLabel("");
        return;
      }

      setActiveRun(runsData[0]);
      setRunOriginLabel(`Saved ZIP Run #${runsData[0].id}`);
    },
    [setActiveOptimizationRunId]
  );

  const loadData = async (preserveActive = false) => {
    setLoading(true);
    if (!preserveActive) setError("");
    try {
      const runsData = await getOptimizationRuns(15);
      setRuns(runsData);
      if (!preserveActive) {
        resolveRunForContext(runsData, activeScan, activeOptimizationRunId);
      }
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Failed to load saved optimization runs.")
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const currentScanId = activeScan?.id || null;
    if (prevScanIdRef.current !== currentScanId) {
      prevScanIdRef.current = currentScanId;
      if (!loading) {
        resolveRunForContext(runs, activeScan, activeOptimizationRunId);
      }
    }
  }, [activeScan, activeOptimizationRunId, runs, loading, resolveRunForContext]);

  const handleZipFileSelect = (file) => {
    setError("");
    setSuccessMsg("");
    if (!file) return;
    if (!/\.zip$/i.test(file.name)) {
      setError("Please select a valid .zip archive.");
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      setError("Selected ZIP file exceeds the 30 MB maximum limit.");
      return;
    }
    setSelectedZipFile(file);
  };

  const handleUploadZip = async (e) => {
    e.preventDefault();
    if (!selectedZipFile) {
      setError("Please select a .zip website archive first.");
      return;
    }
    setError("");
    setSuccessMsg("");
    setUploadingZip(true);
    try {
      const res = await uploadOptimizationZip(selectedZipFile, {
        analysisId: activeScan?.id,
        targetUrl: activeScan?.url,
      });
      const run = res.run;
      setActiveRun(run);
      setRunOriginLabel(`ZIP Upload #${run?.id || "New"} (${selectedZipFile.name})`);
      if (run?.id) {
        setActiveOptimizationRunId(run.id);
      }
      if (res.persisted === false) {
        setError(
          `ZIP optimization completed, but database persistence failed: ${
            res.persistenceError || "Unknown error"
          }`
        );
      } else {
        setSuccessMsg(
          `Website ZIP optimized (${formatPct(
            run?.summary?.totalReductionPct
          )} disk reduction). Live before/after preview and download are ready.`
        );
      }
      await loadData(true);
    } catch (err) {
      setError(getApiErrorMessage(err, "ZIP upload optimization failed."));
    } finally {
      setUploadingZip(false);
    }
  };

  const handleDownloadZip = async (runId) => {
    if (!runId) return;
    setDownloadingZip(true);
    setError("");
    try {
      await downloadOptimizedZip(runId);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to download optimized ZIP."));
    } finally {
      setDownloadingZip(false);
    }
  };

  const selectedRunCats = activeRun?.summary?.byCategory
    ? [
        { key: "images", label: "Images" },
        { key: "javascript", label: "JavaScript" },
        { key: "css", label: "CSS" },
        ...(activeRun.summary.byCategory.htmlAndOther
          ? [{ key: "htmlAndOther", label: "HTML & Other" }]
          : []),
      ].map(({ key, label }) => {
        const c = activeRun.summary.byCategory[key];
        return {
          category: label,
          OriginalKB:
            c?.originalBytes != null ? Number((c.originalBytes / 1024).toFixed(2)) : null,
          OptimizedKB:
            c?.optimizedBytes != null ? Number((c.optimizedBytes / 1024).toFixed(2)) : null,
          reductionPct: c?.reductionPct ?? null,
        };
      })
    : [];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6 text-[#102B20]">
      <header className="bg-[#123024] border-2 border-[#1E4A36] rounded-none p-6 space-y-3 text-[#FAF8F3]">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#6EE7B7] font-semibold">
              CarbonLens 2.0 · Module 3
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-normal tracking-tight text-[#FAF8F3] mt-1">
              Website Carbon Optimization Engine
            </h1>
            <p className="text-sm text-[#FAF8F3]/75 mt-1">
              Upload your static website <code>.zip</code> to compress images, minify HTML/CSS/JS,
              measure live Chromium CO₂ savings, preview before &amp; after, and download the optimized build.
            </p>
          </div>
          <Link
            to="/dashboard"
            className="px-3 py-2 rounded-none border-2 border-[#1E4A36] bg-[#194231] text-sm font-medium text-[#FAF8F3] hover:bg-[#214A38] self-start"
          >
            Back to Dashboard
          </Link>
        </div>

        <div className="p-3 rounded-none bg-[#0B2118]/70 border-2 border-[#1E4A36] text-xs text-[#FAF8F3]/80">
          <strong className="text-[#6EE7B7]">ACTUAL FILE-LEVEL OPTIMIZATION:</strong> Upload your static website{" "}
          <code>.zip</code> archive below to audit SWD Eco-Score &amp; HTML SEO checks before and after real asset compression.
          All outputs are isolated per-user and per-run under <code>backend/storage/optimizations/</code> while keeping
          originals strictly immutable.
        </div>
        {activeScan && (
          <div className="p-2.5 rounded-none bg-[#0B2118] border-2 border-[#1E4A36] text-xs text-[#FAF8F3]/85 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="text-[#6EE7B7]">ACTIVE WEBSITE CONTEXT:</strong>{" "}
              <span className="font-mono">{activeScan.url || `Scan #${activeScan.id}`}</span> (Scan #{activeScan.id})
            </span>
            {activeRun?.id && (
              <span className="font-metric text-[#6EE7B7]">
                Linked Run #{activeRun.id} ({activeRun.siteName || "website.zip"})
              </span>
            )}
          </div>
        )}
      </header>

      {error && (
        <div className="p-3 rounded-none bg-[#FAF8F3] text-[#991B1B] text-sm border-2 border-[#991B1B]">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-none bg-[#FAF8F3] text-[#102B20] text-sm border-2 border-[#1E4A36]">
          {successMsg}
        </div>
      )}

      <section className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-6 space-y-5">
          <div>
            <h2 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
              Upload Static Website Archive (.zip)
            </h2>
            <p className="text-sm text-[#102B20]/80 mt-1">
              Upload a <code>.zip</code> containing <code>index.html</code> (max 30 MB). CarbonLens
              compresses PNG/JPG/WebP/SVG images, minifies HTML/CSS/JS, injects lazy loading,
              measures live Chromium transfer &amp; CO₂, and packages a downloadable build.
            </p>
          </div>

          <form onSubmit={handleUploadZip} className="space-y-4">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                handleZipFileSelect(e.dataTransfer?.files?.[0]);
              }}
              className={`block border-2 border-dashed rounded-none p-6 text-center cursor-pointer transition-colors ${
                dragOver
                  ? "border-[#1E4A36] bg-[#EAE4D7]"
                  : "border-[#102B20] hover:bg-[#EAE4D7] bg-[#F2EFE7]"
              }`}
            >
              <input
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(e) => handleZipFileSelect(e.target.files?.[0])}
              />
              <p className="text-sm font-semibold text-[#102B20]">
                {selectedZipFile
                  ? `Selected: ${selectedZipFile.name} (${formatKB(selectedZipFile.size)})`
                  : "Drag and drop your website .zip here, or click to browse"}
              </p>
              <p className="text-xs text-[#102B20]/70 mt-1">
                Max 30 MB · Symlinks, executables, and path-traversal entries are rejected
              </p>
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={uploadingZip || !selectedZipFile}
                className="px-4 py-2 rounded-none bg-[#123024] text-[#FAF8F3] border-2 border-[#102B20] text-sm font-semibold hover:bg-[#1E4A36] disabled:opacity-60"
              >
                {uploadingZip ? "Uploading, Optimizing & Measuring..." : "Upload & Optimize ZIP"}
              </button>
              {activeRun?.id && activeRun?.summary?.sourceType === "zip_upload" && (
                <>
                  <button
                    type="button"
                    disabled={downloadingZip}
                    onClick={() => handleDownloadZip(activeRun.id)}
                    className="px-4 py-2 rounded-none bg-[#FAF8F3] border-2 border-[#102B20] text-sm font-semibold text-[#102B20] hover:bg-[#F2EFE7] disabled:opacity-60"
                  >
                    {downloadingZip ? "Preparing ZIP..." : "Download Optimized ZIP"}
                  </button>
                  <Link
                    to={`/validation?optimizationRunId=${activeRun.id}`}
                    className="px-4 py-2 rounded-none bg-[#F2EFE7] border-2 border-[#102B20] text-sm font-semibold text-[#102B20] hover:bg-[#EAE4D7]"
                  >
                    Run Statistical Proof (Module 4) →
                  </Link>
                </>
              )}
            </div>

            {uploadingZip && (
              <div className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20] flex items-center gap-3 text-xs text-[#102B20]">
                <span className="h-4 w-4 rounded-none border-2 border-[#102B20] border-t-transparent animate-spin shrink-0" />
                <span>
                  Extracting archive → Compressing assets → Measuring real browser CO₂...
                </span>
              </div>
            )}
          </form>

          {activeRun?.summary?.sourceType === "zip_upload" && (
            <div className="space-y-6 pt-4 border-t-2 border-[#102B20]">
              <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                <div className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                  <p className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#102B20]/70">
                    Total Disk (Before → After)
                  </p>
                  <p className="text-sm font-semibold font-metric tabular-nums text-[#102B20] mt-0.5">
                    {formatKB(activeRun.summary.originalBytes)} →{" "}
                    <span className="text-[#1E4A36]">
                      {formatKB(activeRun.summary.optimizedBytes)}
                    </span>
                  </p>
                </div>
                <div className="p-3 rounded-none bg-[#123024] text-[#FAF8F3] border-2 border-[#1E4A36]">
                  <p className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#6EE7B7]">
                    Disk Reduction
                  </p>
                  <p className="text-base font-semibold font-metric tabular-nums text-[#FAF8F3] mt-0.5">
                    {formatPct(activeRun.summary.totalReductionPct)}
                  </p>
                </div>
                <div className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                  <p className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#102B20]/70">
                    Network Transfer
                  </p>
                  <p className="text-sm font-semibold font-metric tabular-nums text-[#102B20] mt-0.5">
                    {activeRun.summary.browserTelemetry?.original?.measuredBrowser?.totalBytes != null
                      ? `${formatKB(activeRun.summary.browserTelemetry.original.measuredBrowser.totalBytes)} → ${formatKB(activeRun.summary.browserTelemetry.optimized?.measuredBrowser?.totalBytes)}`
                      : "—"}
                  </p>
                </div>
                <div className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                  <p className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#102B20]/70">
                    Energy Saved (kWh)
                  </p>
                  <p className="text-base font-semibold font-metric tabular-nums text-[#102B20] mt-0.5">
                    {activeRun.summary.browserTelemetry?.comparison?.energySavedKWh != null
                      ? `${activeRun.summary.browserTelemetry.comparison.energySavedKWh}`
                      : "—"}
                  </p>
                </div>
                <div className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                  <p className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#102B20]/70">
                    CO₂ / View (Before → After)
                  </p>
                  <p className="text-sm font-semibold font-metric tabular-nums text-[#102B20] mt-0.5">
                    {activeRun.summary.browserTelemetry?.original?.calculatedEstimates?.co2EstimateGrams != null
                      ? `${activeRun.summary.browserTelemetry.original.calculatedEstimates.co2EstimateGrams}g → ${activeRun.summary.browserTelemetry.optimized?.calculatedEstimates?.co2EstimateGrams}g`
                      : "—"}
                  </p>
                </div>
                <div className="p-3 rounded-none bg-[#123024] text-[#FAF8F3] border-2 border-[#1E4A36]">
                  <p className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#6EE7B7]">
                    CO₂ Saved / View
                  </p>
                  <p className="text-base font-semibold font-metric tabular-nums text-[#FAF8F3] mt-0.5">
                    {activeRun.summary.browserTelemetry?.comparison?.co2SavedGrams != null
                      ? `${activeRun.summary.browserTelemetry.comparison.co2SavedGrams} g`
                      : "—"}
                  </p>
                </div>
              </div>

              {isSimple && (
                <div className="p-4 rounded-none bg-[#123024] border-2 border-[#1E4A36] text-sm text-[#FAF8F3]">
                  <span className="font-bold text-[#6EE7B7]">Optimization Complete:</span> Your website is{" "}
                  <span className="font-metric tabular-nums font-semibold">
                    {formatPct(activeRun.summary.totalReductionPct)}
                  </span>{" "}
                  lighter on disk (
                  <span className="font-metric tabular-nums">
                    {formatKB(activeRun.summary.originalBytes)} →{" "}
                    {formatKB(activeRun.summary.optimizedBytes)}
                  </span>
                  ). Preview both versions below and download your optimized ZIP.
                </div>
              )}

              {!isSimple &&
                Array.isArray(activeRun.summary.fileBreakdown) &&
                activeRun.summary.fileBreakdown.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
                      File-by-File Carbon Savings Receipt ({activeRun.summary.fileBreakdown.length} files)
                    </h3>
                    <div className="overflow-x-auto max-h-72 border-2 border-[#102B20] rounded-none">
                      <table className="min-w-full text-xs">
                        <thead className="bg-[#123024] text-[#FAF8F3] text-xs font-bold tracking-[0.12em] uppercase border-b-2 border-[#102B20]">
                          <tr>
                            <th className="py-2 px-3 text-left">File Path</th>
                            <th className="py-2 px-3 text-left">Type</th>
                            <th className="py-2 px-3 text-right">Original</th>
                            <th className="py-2 px-3 text-right">Optimized</th>
                            <th className="py-2 px-3 text-right">Saved</th>
                            <th className="py-2 px-3 text-right">Reduction</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y-2 divide-[#102B20]">
                          {activeRun.summary.fileBreakdown.map((item, idx) => (
                            <tr key={idx} className="bg-[#FAF8F3]">
                              <td className="py-1.5 px-3 font-mono text-[#102B20]">
                                {item.path || item.relativePath}
                              </td>
                              <td className="py-1.5 px-3">
                                <span className="px-1.5 py-0.5 rounded-none border border-[#102B20] bg-[#F2EFE7] text-[#102B20] uppercase font-bold">
                                  {item.type || item.category}
                                </span>
                              </td>
                              <td className="py-1.5 px-3 font-metric tabular-nums text-right text-[#102B20]">
                                {formatBytes(item.originalBytes)}
                              </td>
                              <td className="py-1.5 px-3 font-metric tabular-nums text-right text-[#102B20]">
                                {formatBytes(item.optimizedBytes)}
                              </td>
                              <td className="py-1.5 px-3 font-metric tabular-nums text-right text-[#1E4A36] font-semibold">
                                {formatBytes(item.bytesSaved)}
                              </td>
                              <td className="py-1.5 px-3 font-metric tabular-nums text-right text-[#1E4A36] font-semibold">
                                {formatPct(item.reductionPercent)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

              {activeRun.summary.originalServePath && activeRun.summary.optimizedServePath && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
                      Live Before / After Preview
                    </h3>
                    <div className="flex items-center gap-1.5 text-xs">
                      {["side-by-side", "original", "optimized"].map((layout) => (
                        <button
                          key={layout}
                          type="button"
                          onClick={() => setPreviewLayout(layout)}
                          className={`px-2.5 py-1 rounded-none border-2 border-[#102B20] font-semibold ${
                            previewLayout === layout
                              ? "bg-[#123024] text-[#FAF8F3]"
                              : "bg-[#F2EFE7] text-[#102B20] hover:bg-[#EAE4D7]"
                          }`}
                        >
                          {layout === "side-by-side"
                            ? "Side-by-Side"
                            : layout === "original"
                              ? "Original Only"
                              : "Optimized Only"}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div
                    className={`grid gap-4 ${
                      previewLayout === "side-by-side" ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1"
                    }`}
                  >
                    {previewLayout !== "optimized" && (
                      <div className="border-2 border-[#102B20] rounded-none overflow-hidden bg-[#FAF8F3]">
                        <div className="px-3 py-1.5 bg-[#F2EFE7] border-b-2 border-[#102B20] text-xs font-bold uppercase tracking-[0.08em] text-[#102B20] flex items-center justify-between">
                          <span>Original Build</span>
                          <a
                            href={withPreviewToken(
                              `${API_BASE_URL}${activeRun.summary.originalServePath}`,
                              activeRun.previewToken
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#102B20] underline"
                          >
                            Open in New Tab ↗
                          </a>
                        </div>
                        <iframe
                          title="Original Uploaded Website Preview"
                          src={withPreviewToken(
                            `${API_BASE_URL}${activeRun.summary.originalServePath}`,
                            activeRun.previewToken
                          )}
                          className="w-full h-72 bg-white"
                          sandbox="allow-scripts"
                        />
                      </div>
                    )}
                    {previewLayout !== "original" && (
                      <div className="border-2 border-[#102B20] rounded-none overflow-hidden bg-[#FAF8F3]">
                        <div className="px-3 py-1.5 bg-[#123024] border-b-2 border-[#102B20] text-xs font-bold uppercase tracking-[0.08em] text-[#6EE7B7] flex items-center justify-between">
                          <span>Optimized Build</span>
                          <a
                            href={withPreviewToken(
                              `${API_BASE_URL}${activeRun.summary.optimizedServePath}`,
                              activeRun.previewToken
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#FAF8F3] underline"
                          >
                            Open in New Tab ↗
                          </a>
                        </div>
                        <iframe
                          title="Optimized Uploaded Website Preview"
                          src={withPreviewToken(
                            `${API_BASE_URL}${activeRun.summary.optimizedServePath}`,
                            activeRun.previewToken
                          )}
                          className="w-full h-72 bg-white"
                          sandbox="allow-scripts"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

      {!loading && activeScan && !activeRun && (
        <section className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5 space-y-2">
          <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#1E4A36]">
            Active Website · #{activeScan.id}
          </p>
          <p className="text-sm text-[#102B20]">
            No <code>.zip</code> bundle uploaded yet for{" "}
            <strong className="font-mono break-all">{activeScan.url || `Scan #${activeScan.id}`}</strong>.
            Upload its static build <code>.zip</code> above to optimize &amp; preview it, or select a saved{" "}
            <code>.zip</code> project below.
          </p>
        </section>
      )}

      {activeRun && (
        <section className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-[#102B20]">
            <div>
              <h2 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
                Optimization Execution Log{" "}
                {activeRun.id ? `(#${activeRun.id})` : ""}{" "}
                {runOriginLabel && (
                  <span className="font-normal text-[#102B20]/70">
                    — {runOriginLabel}
                  </span>
                )}
              </h2>
              <p className="text-xs font-metric text-[#102B20]/75 mt-1">
                Status:{" "}
                <strong
                  className={
                    activeRun.status === "COMPLETED"
                      ? "text-[#1E4A36]"
                      : "text-[#991B1B]"
                  }
                >
                  {activeRun.status}
                </strong>{" "}
                · Original Preserved:{" "}
                <strong>
                  {activeRun.summary?.originalPreserved ? "YES" : "NO"}
                </strong>{" "}
                · Recorded Reduction:{" "}
                <strong>{formatPct(activeRun.summary?.totalReductionPct)}</strong>
                {activeRun.startedAt && (
                  <> · Recorded At: {new Date(activeRun.startedAt).toLocaleString()}</>
                )}
              </p>
            </div>
          </div>

          {selectedRunCats.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {selectedRunCats.map((c) => (
                <div
                  key={c.category}
                  className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]"
                >
                  <p className="font-bold uppercase tracking-[0.08em] text-[#102B20]">
                    {c.category}
                  </p>
                  <p className="font-metric tabular-nums text-[#102B20] mt-1">
                    {c.OriginalKB != null ? `${c.OriginalKB} KB` : "—"} →{" "}
                    {c.OptimizedKB != null ? `${c.OptimizedKB} KB` : "—"}
                  </p>
                  <p className="font-metric tabular-nums text-[#1E4A36] font-semibold">
                    Reduction: {formatPct(c.reductionPct)}
                  </p>
                </div>
              ))}
            </div>
          )}

          {Array.isArray(activeRun.errors) && activeRun.errors.length > 0 && (
            <div className="p-3 rounded-none bg-[#FAF8F3] border-2 border-[#991B1B] text-xs text-[#991B1B]">
              Errors: {JSON.stringify(activeRun.errors)}
            </div>
          )}

          <div className="overflow-x-auto border-2 border-[#102B20] rounded-none">
            <table className="min-w-full text-xs">
              <thead className="bg-[#123024] text-[#FAF8F3] text-xs font-bold tracking-[0.12em] uppercase border-b-2 border-[#102B20]">
                <tr>
                  <th className="py-2 px-3 text-left">Category</th>
                  <th className="py-2 px-3 text-left">Status</th>
                  <th className="py-2 px-3 text-left">Original File</th>
                  <th className="py-2 px-3 text-left">Optimized File</th>
                  <th className="py-2 px-3 text-left">Operation</th>
                  <th className="py-2 px-3 text-right">Orig KB</th>
                  <th className="py-2 px-3 text-right">Opt KB</th>
                  <th className="py-2 px-3 text-right">Reduction</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-[#102B20]">
                {(activeRun.operations || []).map((op, idx) => (
                  <tr key={idx} className="bg-[#FAF8F3]">
                    <td className="py-2 px-3 font-semibold text-[#102B20]">{op.category}</td>
                    <td className="py-2 px-3">
                      <span
                        className={`px-1.5 py-0.5 rounded-none border font-bold uppercase ${
                          op.status === "SUCCESS"
                            ? "bg-[#2F6F4E]/15 text-[#102B20] border-[#1E4A36]"
                            : "bg-[#991B1B]/10 text-[#991B1B] border-[#991B1B]"
                        }`}
                      >
                        {op.status}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-mono text-[#102B20]">
                      {op.originalFile || op.file || "—"}
                    </td>
                    <td className="py-2 px-3 font-mono text-[#102B20]">
                      {op.optimizedFile || op.file || "—"}
                    </td>
                    <td className="py-2 px-3 text-[#102B20]">
                      {op.operation || op.action || "—"}
                      {op.originalDimensions && op.optimizedDimensions && (
                        <span className="block text-[11px] font-metric text-[#102B20]/70">
                          Dimensions: {op.originalDimensions} →{" "}
                          {op.optimizedDimensions}
                        </span>
                      )}
                      {op.error && (
                        <span className="block text-[11px] text-[#991B1B]">
                          Error: {op.error}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 font-metric tabular-nums text-right text-[#102B20]">
                      {formatKB(op.originalBytes)}
                    </td>
                    <td className="py-2 px-3 font-metric tabular-nums text-right text-[#102B20]">
                      {formatKB(op.optimizedBytes)}
                    </td>
                    <td className="py-2 px-3 font-metric tabular-nums text-right font-semibold text-[#1E4A36]">
                      {formatPct(op.reductionPct)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5 space-y-3">
        <h2 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
          Saved .zip Optimization Runs ({runs.length})
        </h2>
        {loading && runs.length === 0 ? (
          <p className="text-sm text-[#102B20]/70">Loading saved .zip optimization runs...</p>
        ) : runs.length === 0 ? (
          <p className="text-sm text-[#102B20]/70">
            No uploaded .zip optimization runs recorded in database yet.
          </p>
        ) : (
          <div className="overflow-x-auto border-2 border-[#102B20] rounded-none">
            <table className="min-w-full text-sm">
              <thead className="bg-[#123024] text-[#FAF8F3] text-xs font-bold tracking-[0.12em] uppercase border-b-2 border-[#102B20]">
                <tr>
                  <th className="py-2 px-3 text-left">Run ID</th>
                  <th className="py-2 px-3 text-left">Status</th>
                  <th className="py-2 px-3 text-right">Original</th>
                  <th className="py-2 px-3 text-right">Optimized</th>
                  <th className="py-2 px-3 text-right">Reduction</th>
                  <th className="py-2 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-[#102B20]">
                {runs.map((run) => {
                  const isCurrentRun = activeRun && String(activeRun.id) === String(run.id);
                  return (
                    <tr
                      key={run.id}
                      className={isCurrentRun ? "bg-[#F2EFE7]" : "bg-[#FAF8F3]"}
                    >
                      <td className="py-2 px-3 font-metric tabular-nums font-semibold text-[#102B20]">
                        #{run.id}
                        {run.siteName ? (
                          <span className="ml-2 font-sans font-normal text-xs text-[#102B20]/75">
                            · {run.siteName}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2 px-3 text-xs font-metric text-[#102B20]">{run.status}</td>
                      <td className="py-2 px-3 font-metric tabular-nums text-right text-[#102B20]">
                        {formatKB(run.summary?.originalTotalBytes)}
                      </td>
                      <td className="py-2 px-3 font-metric tabular-nums text-right text-[#102B20]">
                        {formatKB(run.summary?.optimizedTotalBytes)}
                      </td>
                      <td className="py-2 px-3 font-metric tabular-nums text-right font-semibold text-[#1E4A36]">
                        {formatPct(run.summary?.totalReductionPct)}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveRun(run);
                            setRunOriginLabel(`Saved ZIP Run #${run.id}`);
                            if (run.id) {
                              setActiveOptimizationRunId(run.id);
                            }
                          }}
                          className="text-[#102B20] font-semibold underline"
                        >
                          {isCurrentRun ? "Inspecting" : "Inspect"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
