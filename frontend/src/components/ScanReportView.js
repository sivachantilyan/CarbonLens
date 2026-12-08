import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import AnalysisLoadingOverlay from "./AnalysisLoadingOverlay";
import AnalysisSummary from "./AnalysisSummary";
import SeoReport from "./SeoReport";
import AnalysisHistoryList from "./AnalysisHistoryList";
import {
  buildAiMetricsFromAnalysis,
  fetchPerformanceRecommendations,
  getAnalysisById,
  runSeoAudit,
  saveAiSuggestions,
} from "../services/analysisService";
import { downloadOptimizedZip, getOptimizationRunById } from "../services/v2Service";
import { getApiErrorMessage } from "../utils/apiError";
import { downloadCarbonAuditReport } from "../utils/auditReportExport";
import { parseScoreNumber, useActiveScan } from "../context/ActiveScanContext";
import { useViewMode } from "../context/ViewModeContext";

const DETAILED_PERFORMANCE_ITEMS = [
  { id: "environmental-metrics", label: "Environmental metrics" },
  { id: "speed-metrics", label: "Speed metrics" },
  { id: "network-traffic", label: "Network traffic" },
  {
    id: "ai-sustainability-suggestions",
    label: "AI sustainability suggestions",
    conditional: true,
  },
];

const DETAILED_SEO_ITEMS = [
  { id: "seo-overview", label: "SEO overview" },
  { id: "seo-meta", label: "Meta" },
  { id: "seo-content-structure", label: "Content structure" },
  { id: "seo-crawl-legal", label: "Audit checklist" },
  { id: "seo-open-graph", label: "Open Graph" },
  { id: "seo-social-links", label: "Social links" },
  { id: "seo-keywords", label: "Keywords", conditional: true },
  { id: "seo-ai-suggestions", label: "AI structural suggestions", conditional: true },
];

export default function ScanReportView({
  analysisId: propAnalysisId,
  initialAnalysis = null,
  initialUrl = "",
  initialSeo = null,
  initialIsLegacy = false,
  isZipAudit = false,
  zipRun = null,
  onNewScan = null,
  onSelectHistory = null,
  historyRefreshKey = 0,
  onHistoryRefresh = null,
}) {
  const { isSimple } = useViewMode();
  const { activeScan, setActiveScan, clearActiveScan } = useActiveScan();
  const hasMatchingInitial =
    Boolean(initialAnalysis) &&
    String(
      initialAnalysis?.DATABASE_RECORD_ID ??
      initialAnalysis?.data?.DATABASE_RECORD_ID ??
      propAnalysisId
    ) === String(propAnalysisId);

  const [analysis, setAnalysis] = useState(hasMatchingInitial ? initialAnalysis : null);
  const [url, setUrl] = useState(hasMatchingInitial ? initialUrl : "");
  const [seo, setSeo] = useState(hasMatchingInitial ? initialSeo : null);
  const [hydratedZipRun, setHydratedZipRun] = useState(zipRun);
  const effectiveIsZipAudit = isZipAudit || String(propAnalysisId || "").startsWith("ZIP-");
  const effectiveZipRun = zipRun || hydratedZipRun;
  const [isLegacy, setIsLegacy] = useState(hasMatchingInitial ? initialIsLegacy : false);
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(Boolean(propAnalysisId) && !hasMatchingInitial);
  const [error, setError] = useState("");
  const [localHistoryTick, setLocalHistoryTick] = useState(0);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiProvenance, setAiProvenance] = useState("");
  const [aiRetryTick, setAiRetryTick] = useState(0);
  const [activeSectionId, setActiveSectionId] = useState("");

  useEffect(() => {
    if (!propAnalysisId) return;

    if (hasMatchingInitial) {
      setAnalysis(initialAnalysis);
      setUrl(initialUrl);
      setSeo(initialSeo || null);
      setHydratedZipRun(zipRun || null);
      setIsLegacy(Boolean(initialIsLegacy));
      setPageLoading(false);
      setError("");
      const isEphemeralZipId = /^ZIP-(LOCAL|zip-\d+)/i.test(String(propAnalysisId || "").trim());
      if (!isEphemeralZipId) {
        setActiveScan({
          id: propAnalysisId,
          url: initialUrl,
          score:
            initialAnalysis?.PHASE_2_ENVIRONMENTAL_RECONSTRUCTION?.RECONSTRUCTED_METRICS
              ?.CARBON_EFFICIENCY_SCORE,
        });
      }
      return;
    }

    let cancelled = false;

    async function loadSavedAnalysis() {
      setPageLoading(true);
      setError("");
      try {
        const zipMatch = /^ZIP-(\d+)$/i.exec(String(propAnalysisId || "").trim());
        if (zipMatch) {
          const runId = Number(zipMatch[1]);
          const runRecord = await getOptimizationRunById(runId);
          if (cancelled) return;
          const dashboardAudit = runRecord?.summary?.dashboardAudit;
          if (!runRecord || !dashboardAudit?.analysis) {
            throw new Error("Uploaded ZIP audit report was not found.");
          }
          const loadedUrl = runRecord.siteName || dashboardAudit.analysis?.TARGET_HOST || "website.zip";
          const loadedScore = parseScoreNumber(
            dashboardAudit.analysis?.PHASE_2_ENVIRONMENTAL_RECONSTRUCTION?.RECONSTRUCTED_METRICS
              ?.CARBON_EFFICIENCY_SCORE
          );
          setHydratedZipRun(runRecord);
          setAnalysis(dashboardAudit.analysis);
          setUrl(loadedUrl);
          setSeo(dashboardAudit.seo || null);
          setIsLegacy(false);
          setActiveScan({
            id: `ZIP-${runRecord.id}`,
            url: loadedUrl,
            score: loadedScore,
          });
          return;
        }

        const record = await getAnalysisById(propAnalysisId);
        if (cancelled) return;

        const loadedUrl = record.url || "";
        const loadedScore = parseScoreNumber(
          record?.analysis?.PHASE_2_ENVIRONMENTAL_RECONSTRUCTION?.RECONSTRUCTED_METRICS
            ?.CARBON_EFFICIENCY_SCORE
        );
        setHydratedZipRun(null);
        setAnalysis(record.analysis);
        setUrl(loadedUrl);
        setSeo(record.seo || null);
        setIsLegacy(Boolean(record.isLegacy));
        setActiveScan({
          id: record.analysisId || propAnalysisId,
          url: loadedUrl,
          score: loadedScore,
        });
      } catch (err) {
        if (!cancelled) {
          const status = err?.response?.status;
          if ((status === 404 || status === 403) && activeScan?.id === String(propAnalysisId)) {
            clearActiveScan();
          }
          setAnalysis(null);
          setError(
            getApiErrorMessage(err, "Failed to load saved analysis.")
          );
        }
      } finally {
        if (!cancelled) {
          setPageLoading(false);
        }
      }
    }

    loadSavedAnalysis();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propAnalysisId, hasMatchingInitial, initialAnalysis, initialUrl, initialSeo, initialIsLegacy]);

  useEffect(() => {
    if (!analysis || isLegacy || effectiveIsZipAudit) return;

    const existing = Array.isArray(analysis.AI_SUSTAINABILITY_OPTIMIZATIONS)
      ? analysis.AI_SUSTAINABILITY_OPTIMIZATIONS
      : [];
    if (existing.length > 0) return;

    let cancelled = false;

    async function loadAiSuggestions() {
      setAiError("");
      setAiLoading(true);
      try {
        const metrics = buildAiMetricsFromAnalysis(analysis);
        const result = await fetchPerformanceRecommendations(metrics);
        const suggestions = Array.isArray(result) ? result : result?.suggestions || [];
        if (cancelled) return;

        if (result?.source || result?.provider) {
          setAiProvenance(result.source || result.provider);
        }

        if (!suggestions.length) {
          setAiError("AI engine returned no recommendations for this scan.");
          return;
        }

        setAnalysis((prev) =>
          prev
            ? {
              ...prev,
              AI_SUSTAINABILITY_OPTIMIZATIONS: suggestions,
            }
            : prev
        );

        if (propAnalysisId) {
          void saveAiSuggestions(propAnalysisId, suggestions).catch(() => { });
        }
      } catch (err) {
        if (!cancelled) {
          setAiError(
            getApiErrorMessage(err, "AI sustainability recommendations could not be generated.")
          );
        }
      } finally {
        if (!cancelled) {
          setAiLoading(false);
        }
      }
    }

    loadAiSuggestions();

    return () => {
      cancelled = true;
    };
  }, [analysis, propAnalysisId, isLegacy, effectiveIsZipAudit, aiRetryTick]);

  const suggestions = Array.isArray(analysis?.AI_SUSTAINABILITY_OPTIMIZATIONS)
    ? analysis.AI_SUSTAINABILITY_OPTIMIZATIONS
    : [];
  const payloads = Array.isArray(
    analysis?.PHASE_1_RAW_SOCKET_INTERCEPTION?.EXTRACTED_PAYLOAD_SIGNATURES
  )
    ? analysis.PHASE_1_RAW_SOCKET_INTERCEPTION.EXTRACTED_PAYLOAD_SIGNATURES
    : [];

  const seoReport = seo?.SEO_METRICS_REPORT || {};
  const seoKeywords = Array.isArray(seoReport.keywords) ? seoReport.keywords : [];
  const seoSuggestions = Array.isArray(seo?.AI_STRUCTURAL_OPTIMIZATIONS)
    ? seo.AI_STRUCTURAL_OPTIMIZATIONS
    : [];

  const { visiblePerformanceNavItems, visibleSeoNavItems, allSectionIds } = useMemo(() => {
    const hasAiBlock = suggestions.length > 0 || aiLoading || Boolean(aiError);

    const perfItems = isSimple
      ? [
        { id: "analysis-overview", label: "Site Health Summary" },
        ...(payloads.length > 0
          ? [{ id: "network-traffic", label: "What's Slowing This Page Down" }]
          : []),
        ...(hasAiBlock
          ? [{ id: "ai-sustainability-suggestions", label: "AI Recommendations" }]
          : []),
      ]
      : DETAILED_PERFORMANCE_ITEMS.filter(
        (item) => !item.conditional || hasAiBlock
      );

    const seoItems = isSimple
      ? [{ id: seo ? "seo-overview" : "seo-audit", label: "SEO Overview & Checklist" }]
      : seo
        ? DETAILED_SEO_ITEMS.filter((item) => {
          if (!item.conditional) return true;
          if (item.id === "seo-keywords") return seoKeywords.length > 0;
          if (item.id === "seo-ai-suggestions") return seoSuggestions.length > 0;
          return true;
        })
        : [];

    let counter = 0;
    const numberedPerf = perfItems.map((item) => {
      counter += 1;
      return { ...item, num: String(counter).padStart(2, "0") };
    });
    const numberedSeo = seoItems.map((item) => {
      counter += 1;
      return { ...item, num: String(counter).padStart(2, "0") };
    });

    return {
      visiblePerformanceNavItems: numberedPerf,
      visibleSeoNavItems: numberedSeo,
      allSectionIds: [...numberedPerf, ...numberedSeo].map((i) => i.id),
    };
  }, [
    isSimple,
    suggestions.length,
    aiLoading,
    aiError,
    payloads.length,
    seo,
    seoKeywords.length,
    seoSuggestions.length,
  ]);

  useEffect(() => {
    if (!allSectionIds.length) return;
    setActiveSectionId((prev) =>
      prev && allSectionIds.includes(prev) ? prev : allSectionIds[0]
    );

    if (typeof IntersectionObserver === "undefined") return;

    const observedElements = allSectionIds
      .map((id) => document.getElementById(id))
      .filter(Boolean);
    if (!observedElements.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          setActiveSectionId(visible[0].target.id);
        }
      },
      {
        rootMargin: "-16% 0px -65% 0px",
        threshold: [0, 0.25],
      }
    );

    observedElements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [allSectionIds, analysis, pageLoading]);

  const handleSeoAudit = async () => {
    setError("");
    setLoading(true);
    try {
      const data = await runSeoAudit(propAnalysisId, url);
      setSeo(data);
      setLocalHistoryTick((v) => v + 1);
      if (onHistoryRefresh) onHistoryRefresh();
    } catch (err) {
      setError(
        getApiErrorMessage(err, "SEO audit failed. Please try again.")
      );
    } finally {
      setLoading(false);
    }
  };

  if (pageLoading) {
    return (
      <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-8 text-sm font-medium">
        Loading saved audit report #{propAnalysisId}...
      </div>
    );
  }

  if (!analysis && error) {
    return (
      <div className="space-y-4">
        <div className="p-4 rounded-none bg-[#123024] text-[#FCA5A5] text-sm border-2 border-[#991B1B]">
          {error}
        </div>
        {onNewScan ? (
          <button
            type="button"
            onClick={onNewScan}
            className="px-4 py-2 rounded-none border-2 border-[#FAF8F3] bg-[#0B2118] text-[#FAF8F3] text-xs font-bold tracking-[0.1em] uppercase hover:bg-[#FAF8F3] hover:text-[#102B20]"
          >
            Start New Scan
          </button>
        ) : (
          <Link
            to="/dashboard"
            className="inline-block text-sm font-semibold text-[#6EE7B7] hover:underline"
          >
            Back to dashboard
          </Link>
        )}
      </div>
    );
  }

  if (!analysis) {
    return null;
  }

  const scrollToSection = (sectionId) => {
    setActiveSectionId(sectionId);
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const p2 = analysis.PHASE_2_ENVIRONMENTAL_RECONSTRUCTION || {};
  const rec = p2.RECONSTRUCTED_METRICS || {};
  const co2Val =
    rec.CO2_ESTIMATE_GRAMS != null
      ? `${Number(rec.CO2_ESTIMATE_GRAMS).toFixed(4)} g`
      : "—";

  return (
    <div className="space-y-8">
      <AnalysisLoadingOverlay active={loading} mode="seo" url={url} />

      <header className="bg-[#123024] border-2 border-[#1E4A36] rounded-none px-6 py-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5 min-w-0 lg:max-w-lg">
            <p className="text-xs uppercase tracking-[0.2em] text-[#6EE7B7] font-semibold">
              CarbonLens Intelligence Report
            </p>
            <h1 className="font-display text-2xl xl:text-[26px] font-normal tracking-tight text-[#FAF8F3] lg:whitespace-nowrap">
              Website Sustainability &amp; SEO Audit
            </h1>
            <p className="text-sm text-[#FAF8F3]/80 font-mono break-all">{url}</p>
            <p className="text-xs text-[#FAF8F3]/60 font-mono">
              Record ID: {String(propAnalysisId)}
            </p>
          </div>
          <div className="flex flex-wrap lg:flex-nowrap items-center justify-start lg:justify-end gap-2.5 shrink-0">
            {!effectiveIsZipAudit && (
              <button
                onClick={handleSeoAudit}
                disabled={loading}
                className="px-3.5 py-2 rounded-none border-2 border-[#FAF8F3] bg-[#FAF8F3] text-[#0B2118] text-xs font-semibold whitespace-nowrap hover:bg-[#EAE4D7] disabled:opacity-60 transition-colors"
              >
                {loading ? "Running..." : seo ? "Re-run SEO Audit" : "Run SEO Audit"}
              </button>
            )}
            {effectiveIsZipAudit && effectiveZipRun?.id && (
              <button
                type="button"
                onClick={() => downloadOptimizedZip(effectiveZipRun.id)}
                className="px-3.5 py-2 rounded-none border-2 border-[#FAF8F3] bg-[#FAF8F3] text-[#0B2118] text-xs font-semibold whitespace-nowrap hover:bg-[#EAE4D7] transition-colors"
              >
                Download Optimized .zip
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                downloadCarbonAuditReport({
                  url,
                  analysis,
                  seo,
                  mlPrediction: analysis?.ML_PREDICTION || null,
                })
              }
              className="px-3.5 py-2 rounded-none border-2 border-[#6EE7B7]/60 bg-[#194231] text-xs font-semibold whitespace-nowrap text-[#6EE7B7] hover:bg-[#214A38] transition-colors"
            >
              Export Report
            </button>
            {!effectiveIsZipAudit && (
              <>
                <Link
                  to={`/agent?analysisId=${propAnalysisId}`}
                  className="px-3.5 py-2 rounded-none border-2 border-[#1E4A36] text-xs font-semibold whitespace-nowrap text-[#FAF8F3] hover:bg-[#194231] transition-colors"
                >
                  AI Agent
                </Link>
                <Link
                  to={`/simulator?analysisId=${propAnalysisId}`}
                  className="px-3.5 py-2 rounded-none border-2 border-[#1E4A36] text-xs font-semibold whitespace-nowrap text-[#FAF8F3] hover:bg-[#194231] transition-colors"
                >
                  Simulator
                </Link>
              </>
            )}
            {effectiveIsZipAudit && (
              <Link
                to="/optimization"
                className="px-3.5 py-2 rounded-none border-2 border-[#1E4A36] text-xs font-semibold whitespace-nowrap text-[#FAF8F3] hover:bg-[#194231] transition-colors"
              >
                Optimizer Details
              </Link>
            )}
            {onNewScan ? (
              <button
                type="button"
                onClick={onNewScan}
                className="px-3.5 py-2 rounded-none border-2 border-[#FAF8F3]/60 text-xs font-semibold whitespace-nowrap text-[#FAF8F3] hover:bg-[#194231] transition-colors"
              >
                New Scan
              </button>
            ) : (
              <Link
                to="/dashboard"
                className="px-3.5 py-2 rounded-none border-2 border-[#1E4A36] text-xs font-semibold whitespace-nowrap text-[#FAF8F3]/80 hover:bg-[#194231] transition-colors"
              >
                New Scan
              </Link>
            )}
          </div>
        </div>
      </header>

      <section className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-4">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#102B20] mb-3">
          CarbonLens Optimization Pipeline
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-none border-2 border-[#102B20] bg-[#123024] text-[#FAF8F3] p-3">
            <p className="text-xs font-bold tracking-[0.08em] uppercase text-[#6EE7B7]">
              1. Measure (Completed)
            </p>
            <p className="text-sm font-semibold font-metric tabular-nums text-[#FAF8F3] mt-1">
              {rec.CARBON_EFFICIENCY_SCORE ?? "—"} · {p2.TOTAL_TRANSMITTED_WEIGHT ?? "—"}
            </p>
            <p className="text-xs font-metric tabular-nums text-[#FAF8F3]/80 mt-0.5">
              CO₂/visit: {co2Val}
            </p>
          </div>
          {isZipAudit || String(propAnalysisId || "").startsWith("ZIP-") ? (
            <>
              <div className="rounded-none border-2 border-[#102B20]/50 bg-[#F2EFE7]/70 p-3">
                <p className="text-xs font-bold tracking-[0.08em] uppercase text-[#102B20]/75">
                  2. Simulate What-If
                </p>
                <p className="text-xs text-[#102B20]/70 mt-1">
                  Already optimized via .zip (Simulator available for live URL scans).
                </p>
              </div>
              <div className="rounded-none border-2 border-[#102B20]/50 bg-[#F2EFE7]/70 p-3">
                <p className="text-xs font-bold tracking-[0.08em] uppercase text-[#102B20]/75">
                  3. AI Fix Plan
                </p>
                <p className="text-xs text-[#102B20]/70 mt-1">
                  Bundle insights included below (Full AI Agent available for live URL scans).
                </p>
              </div>
            </>
          ) : (
            <>
              <Link
                to={`/simulator?analysisId=${propAnalysisId}`}
                className="rounded-none border-2 border-[#102B20] bg-[#F2EFE7] hover:bg-[#EAE4D7] p-3 transition-colors block"
              >
                <p className="text-xs font-bold tracking-[0.08em] uppercase text-[#102B20]">
                  2. Diagnose &amp; Simulate →
                </p>
                <p className="text-xs text-[#102B20]/80 mt-1">
                  Identify top bloat culprits &amp; model annual CO₂ savings.
                </p>
              </Link>
              <Link
                to={`/agent?analysisId=${propAnalysisId}`}
                className="rounded-none border-2 border-[#102B20] bg-[#F2EFE7] hover:bg-[#EAE4D7] p-3 transition-colors block"
              >
                <p className="text-xs font-bold tracking-[0.08em] uppercase text-[#102B20]">
                  3. AI Fix Plan →
                </p>
                <p className="text-xs text-[#102B20]/80 mt-1">
                  Get tailored Gemini engineering recommendations for this scan.
                </p>
              </Link>
            </>
          )}
          <Link
            to={
              effectiveIsZipAudit && effectiveZipRun?.id
                ? `/validation?optimizationRunId=${effectiveZipRun.id}`
                : "/optimization"
            }
            className="rounded-none border-2 border-[#102B20] bg-[#F2EFE7] hover:bg-[#EAE4D7] p-3 transition-colors block"
          >
            <p className="text-xs font-bold tracking-[0.08em] uppercase text-[#102B20]">
              4. Optimize &amp; Prove →
            </p>
            <p className="text-xs text-[#102B20]/80 mt-1">
              {effectiveIsZipAudit
                ? "Run multi-rep Playwright validation on your compressed build."
                : "Compress your site .zip & verify with Playwright benchmarks."}
            </p>
          </Link>
        </div>
      </section>

      {effectiveIsZipAudit &&
        (effectiveZipRun?.beforeAudit || effectiveZipRun?.summary?.beforeAudit) &&
        (effectiveZipRun?.afterAudit || effectiveZipRun?.summary?.afterAudit) && (
        <section className="bg-[#123024] text-[#FAF8F3] border-2 border-[#1E4A36] rounded-none p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#6EE7B7]">
              ZIP Bundle Before → After Compression Result
            </p>
            <p className="text-sm font-metric tabular-nums">
              Original:{" "}
              <strong>
                {(effectiveZipRun.beforeAudit || effectiveZipRun.summary.beforeAudit).carbonScore}/100 (Grade{" "}
                {(effectiveZipRun.beforeAudit || effectiveZipRun.summary.beforeAudit).grade})
              </strong>{" "}
              ({Number((effectiveZipRun.beforeAudit || effectiveZipRun.summary.beforeAudit).pageWeightMB).toFixed(2)} MB) → Optimized:{" "}
              <strong className="text-[#6EE7B7]">
                {(effectiveZipRun.afterAudit || effectiveZipRun.summary.afterAudit).carbonScore}/100 (Grade{" "}
                {(effectiveZipRun.afterAudit || effectiveZipRun.summary.afterAudit).grade})
              </strong>{" "}
              ({Number((effectiveZipRun.afterAudit || effectiveZipRun.summary.afterAudit).pageWeightMB).toFixed(2)} MB ·{" "}
              {effectiveZipRun.summary?.totalReductionPct ?? 0}% smaller)
            </p>
          </div>
          {effectiveZipRun.id && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => downloadOptimizedZip(effectiveZipRun.id)}
                className="px-3.5 py-2 rounded-none border-2 border-[#FAF8F3] bg-[#FAF8F3] text-[#0B2118] text-xs font-semibold hover:bg-[#EAE4D7]"
              >
                Download Optimized .zip
              </button>
              <Link
                to={`/validation?optimizationRunId=${effectiveZipRun.id}`}
                className="px-3.5 py-2 rounded-none border-2 border-[#6EE7B7]/60 bg-[#194231] text-xs font-semibold text-[#6EE7B7] hover:bg-[#214A38]"
              >
                Validate (Module 4) →
              </Link>
            </div>
          )}
        </section>
      )}

      {error && (
        <div className="p-3 rounded-none bg-[#FAF8F3] text-[#991B1B] text-sm border-2 border-[#991B1B]">
          {error}
        </div>
      )}

      {isLegacy && (
        <div className="p-3 rounded-none bg-[#FAF8F3] text-[#92400E] text-sm border-2 border-[#B45309]">
          This is an older analysis restored from saved database metrics. Speed
          metrics and AI suggestions are unavailable. Run a new analysis for the
          full report.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="hidden md:block lg:col-span-3">
          <div className="sticky top-20 bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-0">
            <h2 className="bg-[#102B20] text-[#FAF8F3] px-4 py-3 text-xs font-bold tracking-[0.14em] uppercase">
              REPORT SECTIONS
            </h2>

            <nav aria-label="Report sections">
              <p className="text-[11px] font-bold tracking-[0.12em] uppercase text-[#526058] px-4 pt-3 pb-1.5">
                01 / PERFORMANCE
              </p>
              <div>
                {visiblePerformanceNavItems.map((item) => {
                  const isActive = activeSectionId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => scrollToSection(item.id)}
                      className={`w-full text-left px-4 py-2 text-[13px] transition-colors border-l-4 flex items-center justify-between gap-2 ${isActive
                        ? "border-[#102B20] bg-[#EAE4D7] text-[#0B2118] font-bold"
                        : "border-transparent font-medium text-[#2C3E35] hover:bg-[#F2EFE7] hover:text-[#0B2118]"
                        }`}
                    >
                      <span className="truncate">{item.label}</span>
                      <span className="font-metric text-[11px] text-[#6B7A72] tabular-nums shrink-0">
                        {item.num}
                      </span>
                    </button>
                  );
                })}
              </div>

              {visibleSeoNavItems.length > 0 && (
                <div className="border-t border-[#D8D2C5] mt-1">
                  <p className="text-[11px] font-bold tracking-[0.12em] uppercase text-[#526058] px-4 pt-3 pb-1.5">
                    02 / SEO AUDIT
                  </p>
                  <div>
                    {visibleSeoNavItems.map((item) => {
                      const isActive = activeSectionId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => scrollToSection(item.id)}
                          className={`w-full text-left px-4 py-2 text-[13px] transition-colors border-l-4 flex items-center justify-between gap-2 ${isActive
                            ? "border-[#102B20] bg-[#EAE4D7] text-[#0B2118] font-bold"
                            : "border-transparent font-medium text-[#2C3E35] hover:bg-[#F2EFE7] hover:text-[#0B2118]"
                            }`}
                        >
                          <span className="truncate">{item.label}</span>
                          <span className="font-metric text-[11px] text-[#6B7A72] tabular-nums shrink-0">
                            {item.num}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </nav>

            <AnalysisHistoryList
              activeAnalysisId={propAnalysisId}
              refreshKey={historyRefreshKey + localHistoryTick}
              onSelectAnalysis={onSelectHistory}
            />
          </div>
        </aside>

        <main className="lg:col-span-9 space-y-8 text-[#102B20]">
          <section id="performance-summary" className="scroll-mt-24">
            <AnalysisSummary
              analysis={analysis}
              aiLoading={aiLoading}
              aiError={aiError}
              aiProvenance={aiProvenance}
              onRetryAi={() => setAiRetryTick((t) => t + 1)}
            />
          </section>

          <section id="seo-audit" className="scroll-mt-24">
            {seo ? (
              <SeoReport seo={seo} />
            ) : (
              !loading && (
                <div className="bg-[#FAF8F3] text-[#102B20]/80 border-2 border-[#102B20] rounded-none p-4 text-sm">
                  Click &quot;Run SEO audit&quot; to fetch the SEO report for this analysis.
                </div>
              )
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
