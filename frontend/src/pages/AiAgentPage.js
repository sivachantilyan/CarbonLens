import React, { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { getAnalysisById, getAnalysisHistory } from "../services/analysisService";
import {
  analyzeWithAgent,
  getAgentReports,
} from "../services/v2Service";
import { getApiErrorMessage } from "../utils/apiError";
import { downloadCarbonAuditReport } from "../utils/auditReportExport";
import { useViewMode } from "../context/ViewModeContext";
import { parseScoreNumber, useActiveScan } from "../context/ActiveScanContext";
import { translateAssetCategory } from "../utils/plainEnglishHelpers";

function badgeClass(value) {
  switch (String(value || "").toUpperCase()) {
    case "HIGH":
      return "bg-[#991B1B]/10 text-[#991B1B] border-[#991B1B]";
    case "MEDIUM":
      return "bg-[#B45309]/10 text-[#92400E] border-[#B45309]";
    case "LOW":
      return "bg-[#2F6F4E]/15 text-[#102B20] border-[#1E4A36]";
    default:
      return "bg-[#F2EFE7] text-[#102B20] border-[#102B20]";
  }
}

function formatKb(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(Number(bytes))) {
    return "Unavailable";
  }
  return `${(Number(bytes) / 1024).toFixed(1)} KB`;
}

const CHART_COLORS = ["#102B20", "#1E4A36", "#2F6F4E", "#B45309", "#991B1B"];

export default function AiAgentPage() {
  const { isSimple } = useViewMode();
  const { setActiveScan } = useActiveScan();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialAnalysisId =
    searchParams.get("analysisId") || searchParams.get("scanId") || "";

  const [history, setHistory] = useState([]);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState(initialAnalysisId);
  const [savedReports, setSavedReports] = useState([]);
  const [activeReport, setActiveReport] = useState(null);
  const [cachedFlag, setCachedFlag] = useState(false);

  const [loadingInit, setLoadingInit] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const internalSearchSyncRef = useRef(false);

  useEffect(() => {
    if (internalSearchSyncRef.current) {
      internalSearchSyncRef.current = false;
      return;
    }
    let cancelled = false;
    async function loadInitial() {
      setLoadingInit(true);
      setError("");
      try {
        const [histRes, reportsRes] = await Promise.all([
          getAnalysisHistory(30),
          getAgentReports(20),
        ]);
        if (cancelled) return;

        const items = Array.isArray(histRes?.history) ? histRes.history : [];
        setHistory(items);
        setSavedReports(reportsRes);

        const targetId =
          initialAnalysisId || (items.length > 0 ? String(items[0].id) : "");
        if (targetId) {
          setSelectedAnalysisId(targetId);
          const matching = reportsRes.find(
            (r) => String(r.analysisId) === String(targetId)
          );
          if (matching) {
            setActiveReport(matching);
            setCachedFlag(true);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            getApiErrorMessage(err, "Failed to load scan history or agent reports.")
          );
        }
      } finally {
        if (!cancelled) setLoadingInit(false);
      }
    }
    loadInitial();
    return () => {
      cancelled = true;
    };
  }, [initialAnalysisId]);

  useEffect(() => {
    if (!selectedAnalysisId) return;
    const match = history.find((item) => String(item.id) === String(selectedAnalysisId));
    if (match) {
      setActiveScan({
        id: match.id,
        url: match.url,
        score: parseScoreNumber(match.carbonScore ?? match.carbon_score),
      });
    } else if (
      activeReport &&
      String(activeReport.analysisId) === String(selectedAnalysisId)
    ) {
      setActiveScan({
        id: activeReport.analysisId,
        url: activeReport.targetUrl,
        score: parseScoreNumber(activeReport?.scanEvidence?.carbonScore),
      });
    }
  }, [selectedAnalysisId, history, activeReport, setActiveScan]);

  const handleRunAgent = async (forceRefresh = false) => {
    if (!selectedAnalysisId) {
      setError("Please select a saved website scan first.");
      return;
    }
    setError("");
    setAnalyzing(true);
    try {
      const res = await analyzeWithAgent({
        analysisId: Number(selectedAnalysisId),
        forceRefresh,
      });
      setActiveReport(res.report);
      setCachedFlag(Boolean(res.cached));
      if (res.persisted === false) {
        setError(
          `Analysis completed, but database persistence failed: ${res.persistenceError || "Unknown error"
          }`
        );
      }
      if (String(initialAnalysisId) !== String(selectedAnalysisId)) {
        internalSearchSyncRef.current = true;
        setSearchParams({ analysisId: selectedAnalysisId });
      }
      const updatedReports = await getAgentReports(20);
      setSavedReports(updatedReports);
    } catch (err) {
      setError(
        getApiErrorMessage(err, "AI Sustainability Agent failed to analyze scan.")
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const evidence = activeReport?.scanEvidence || null;
  const recommendations = Array.isArray(activeReport?.recommendations)
    ? activeReport.recommendations
    : [];
  const isFallback =
    activeReport?.source === "telemetry_fallback" ||
    activeReport?.generationMode === "deterministic_fallback";

  const resourceChartData =
    evidence && typeof evidence.totalBytes === "number"
      ? [
        { name: "Images", sizeKB: Number(((evidence.imageBytes ?? 0) / 1024).toFixed(2)) },
        { name: "JavaScript", sizeKB: Number(((evidence.scriptBytes ?? 0) / 1024).toFixed(2)) },
        { name: "CSS", sizeKB: Number(((evidence.styleBytes ?? 0) / 1024).toFixed(2)) },
        { name: "Fonts", sizeKB: Number(((evidence.fontBytes ?? 0) / 1024).toFixed(2)) },
        { name: "Other", sizeKB: Number(((evidence.otherBytes ?? 0) / 1024).toFixed(2)) },
      ]
      : [];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6 text-[#102B20]">
      <header className="bg-[#123024] border-2 border-[#1E4A36] rounded-none p-6 space-y-3 text-[#FAF8F3]">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#6EE7B7] font-semibold">
              CarbonLens 2.0 · Module 1
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-normal tracking-tight text-[#FAF8F3] mt-1">
              AI Sustainability Agent
            </h1>
            <p className="text-sm text-[#FAF8F3]/75 mt-1">
              Analyzes actual saved website scan telemetry to identify measurable
              inefficiencies, prioritize fixes, and explain engineering impact.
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
          <strong className="text-[#6EE7B7]">Advisory Notice:</strong> The AI Sustainability Agent only
          analyzes scan measurements and never modifies any live website. Energy
          and CO₂ values are calculated estimates (0.06 kWh/GB model), not direct
          physical measurements.
        </div>
      </header>

      {error && (
        <div className="p-3 rounded-none bg-[#FAF8F3] text-[#991B1B] text-sm border-2 border-[#991B1B]">
          {error}
        </div>
      )}

      <section className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5 space-y-4">
        <h2 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
          1. Select Real Website Scan Baseline
        </h2>

        {loadingInit ? (
          <p className="text-sm text-[#102B20]/70">Loading saved scans...</p>
        ) : history.length === 0 ? (
          <div className="p-4 rounded-none bg-[#F2EFE7] border-2 border-[#B45309] text-sm text-[#92400E]">
            No saved website scans found yet.{" "}
            <Link to="/dashboard" className="font-semibold underline">
              Run a website scan on the Dashboard first
            </Link>{" "}
            so the AI Sustainability Agent can analyze real measurements.
          </div>
        ) : (
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-end">
            <div className="flex-1">
              <label className="block text-xs font-bold tracking-[0.1em] uppercase text-[#102B20]/70 mb-1">
                Saved Scan Record
              </label>
              <select
                value={selectedAnalysisId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedAnalysisId(nextId);
                  setError("");
                  const matching = savedReports.find(
                    (r) => String(r.analysisId) === String(nextId)
                  );
                  if (matching) {
                    setActiveReport(matching);
                    setCachedFlag(true);
                  } else {
                    setActiveReport(null);
                    setCachedFlag(false);
                  }
                }}
                className="w-full px-3 py-2 border-2 border-[#102B20] rounded-none text-sm bg-[#F2EFE7] text-[#102B20] focus:outline-none focus:bg-[#FAF8F3]"
              >
                {history.map((item) => (
                  <option key={item.id} value={item.id}>
                    #{item.id} — {item.url} (Score: {item.carbonScore}/100)
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={analyzing || !selectedAnalysisId}
              onClick={() => handleRunAgent(false)}
              className="px-4 py-2 rounded-none bg-[#123024] text-[#FAF8F3] border-2 border-[#102B20] text-sm font-semibold hover:bg-[#1E4A36] disabled:opacity-60"
            >
              {analyzing ? "Analyzing..." : "Analyze Scan"}
            </button>
            <button
              type="button"
              disabled={analyzing || !selectedAnalysisId}
              onClick={() => handleRunAgent(true)}
              className="px-4 py-2 rounded-none bg-[#FAF8F3] border-2 border-[#102B20] text-[#102B20] text-sm font-semibold hover:bg-[#F2EFE7] disabled:opacity-60"
            >
              Re-run Fresh Analysis
            </button>
          </div>
        )}
      </section>

      {activeReport && (
        <div className="space-y-6">
          <section className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-[#102B20]">
              <div>
                <h2 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
                  Overall Sustainability Assessment
                </h2>
                <p className="text-xs font-metric text-[#102B20]/70 mt-1 break-all">
                  Target: {activeReport.targetUrl} · Analysis #{activeReport.analysisId}
                  {cachedFlag ? " · Loaded from saved database report" : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const scanRecord = activeReport.analysisId
                      ? await getAnalysisById(activeReport.analysisId).catch(() => null)
                      : null;
                    const baseAnalysis = scanRecord?.analysis || {
                      TARGET_HOST: activeReport.targetUrl,
                      PHASE_1_RAW_SOCKET_INTERCEPTION: {
                        TOTAL_REQUESTS: evidence?.totalRequests ?? null,
                        THIRD_PARTY_REQUESTS: evidence?.thirdPartyRequests ?? null,
                        ASSETS_TRANSMITTED_BYTES: {
                          IMAGES: evidence?.imageBytes ?? 0,
                          SCRIPTS: evidence?.scriptBytes ?? 0,
                          STYLESHEETS: evidence?.styleBytes ?? 0,
                          FONTS: evidence?.fontBytes ?? 0,
                        },
                      },
                      PHASE_2_ENVIRONMENTAL_RECONSTRUCTION: {
                        HOSTING_INFRASTRUCTURE: {
                          IS_GREEN_PROVIDER: Boolean(evidence?.isGreenHost),
                        },
                        RECONSTRUCTED_METRICS: {
                          TOTAL_TRANSMITTED_WEIGHT:
                            evidence?.pageWeightMB != null
                              ? `${Number(evidence.pageWeightMB).toFixed(2)} MB`
                              : null,
                          CARBON_EFFICIENCY_SCORE: evidence?.carbonScore ?? null,
                          ESTIMATED_ENERGY_KWH:
                            evidence?.energyEstimateKWh ?? evidence?.estimatedEnergyKWh ?? null,
                          CO2_ESTIMATE_GRAMS:
                            evidence?.co2EstimateGrams ?? evidence?.co2Grams ?? null,
                        },
                      },
                    };
                    const agentAiTips = (activeReport.recommendations || []).map((rec) => ({
                      impact: rec.priority || "MEDIUM",
                      category: rec.resourceCategory || "Optimization",
                      title: rec.issueIdentified || "Recommendation",
                      description: [
                        rec.generalSuggestion || rec.recommendedSolution,
                        rec.expectedImprovement,
                      ]
                        .filter(Boolean)
                        .join(" "),
                    }));
                    downloadCarbonAuditReport({
                      url: activeReport.targetUrl,
                      analysis: {
                        ...baseAnalysis,
                        AI_SUSTAINABILITY_OPTIMIZATIONS: agentAiTips,
                      },
                      seo: scanRecord?.seo || null,
                    });
                  }}
                  className="px-3 py-1 rounded-none border-2 border-[#102B20] bg-[#F2EFE7] text-xs font-bold tracking-[0.08em] uppercase text-[#102B20] hover:bg-[#EAE4D7]"
                >
                  Export Report
                </button>
                <span
                  className={`text-xs font-bold tracking-[0.08em] uppercase px-2.5 py-1 rounded-none border-2 ${isFallback
                      ? "bg-[#B45309]/10 text-[#92400E] border-[#B45309]"
                      : "bg-[#123024] text-[#6EE7B7] border-[#102B20]"
                    }`}
                >
                  {isFallback
                    ? "RULE-BASED · Deterministic Fallback Engine"
                    : `AI-GENERATED · ${activeReport.modelName || "gemini-3-flash-preview"}`}
                </span>
              </div>
            </div>

            {isFallback && activeReport.fallbackReason && (
              <div className="p-3 rounded-none bg-[#B45309]/10 border-2 border-[#B45309] text-xs text-[#92400E]">
                <strong>Provider Note:</strong> {activeReport.fallbackReason}
              </div>
            )}

            <p className="text-sm text-[#102B20]/90 leading-relaxed">
              {activeReport.overallAssessment}
            </p>

            {evidence && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 pt-2">
                <div className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                  <p className="text-[11px] font-bold tracking-[0.08em] text-[#102B20]/70 uppercase">
                    Page Weight (MEASURED)
                  </p>
                  <p className="text-sm font-semibold font-metric tabular-nums text-[#102B20] mt-0.5">
                    {evidence.pageWeightMB != null ? `${Number(evidence.pageWeightMB).toFixed(2)} MB` : "Unavailable"}
                  </p>
                  <p className="text-[11px] font-metric tabular-nums text-[#102B20]/70">
                    {evidence.totalBytes != null ? `${Number(evidence.totalBytes).toLocaleString()} B` : "—"}
                  </p>
                </div>
                <div className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                  <p className="text-[11px] font-bold tracking-[0.08em] text-[#102B20]/70 uppercase">
                    Images (MEASURED)
                  </p>
                  <p className="text-sm font-semibold font-metric tabular-nums text-[#102B20] mt-0.5">
                    {formatKb(evidence.imageBytes)}
                    {evidence.imageSharePct != null ? ` (${evidence.imageSharePct}%)` : ""}
                  </p>
                </div>
                <div className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                  <p className="text-[11px] font-bold tracking-[0.08em] text-[#102B20]/70 uppercase">
                    JavaScript (MEASURED)
                  </p>
                  <p className="text-sm font-semibold font-metric tabular-nums text-[#102B20] mt-0.5">
                    {formatKb(evidence.scriptBytes)}
                    {evidence.scriptSharePct != null ? ` (${evidence.scriptSharePct}%)` : ""}
                  </p>
                </div>
                <div className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                  <p className="text-[11px] font-bold tracking-[0.08em] text-[#102B20]/70 uppercase">
                    CSS (MEASURED)
                  </p>
                  <p className="text-sm font-semibold font-metric tabular-nums text-[#102B20] mt-0.5">
                    {formatKb(evidence.styleBytes)}
                    {evidence.styleSharePct != null ? ` (${evidence.styleSharePct}%)` : ""}
                  </p>
                </div>
                <div className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                  <p className="text-[11px] font-bold tracking-[0.08em] text-[#102B20]/70 uppercase">
                    Requests (MEASURED)
                  </p>
                  <p className="text-sm font-semibold font-metric tabular-nums text-[#102B20] mt-0.5">
                    {evidence.totalRequests ?? "Unavailable"} ({evidence.thirdPartyRequests ?? "—"} 3P)
                  </p>
                </div>
                <div className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                  <p className="text-[11px] font-bold tracking-[0.08em] text-[#102B20]/70 uppercase">
                    Score / CO₂ (CALCULATED)
                  </p>
                  <p className="text-sm font-semibold font-metric tabular-nums text-[#102B20] mt-0.5">
                    {evidence.carbonScore ?? "—"}/100 ·{" "}
                    {evidence.co2EstimateGrams != null ? `${Number(evidence.co2EstimateGrams).toFixed(4)} g` : "Unavailable"}
                  </p>
                </div>
              </div>
            )}

            {resourceChartData.length > 0 && (
              <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-4 mt-4">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#102B20] mb-3">
                  MEASURED Resource Breakdown from Saved Scan #{activeReport.analysisId} (KB)
                </p>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={resourceChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#D5CFC2" />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#102B20" }} />
                      <YAxis tick={{ fontSize: 12, fill: "#102B20" }} unit=" KB" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#FAF8F3",
                          border: "2px solid #102B20",
                          borderRadius: 0,
                          color: "#102B20",
                        }}
                        formatter={(v) => [`${v} KB`, "Measured Size"]}
                      />
                      <Bar dataKey="sizeKB">
                        {resourceChartData.map((entry, idx) => (
                          <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-xs font-bold tracking-[0.14em] uppercase text-[#6EE7B7]">
              Prioritized Recommendations ({recommendations.length})
            </h2>
            <div className="space-y-4">
              {recommendations.map((rec, idx) => (
                <article
                  key={idx}
                  className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-bold tracking-[0.08em] uppercase px-2.5 py-0.5 rounded-none border-2 ${badgeClass(
                          rec.priority
                        )}`}
                      >
                        PRIORITY: {rec.priority}
                      </span>
                      <span className="text-xs font-bold tracking-[0.08em] uppercase px-2.5 py-0.5 rounded-none border-2 border-[#102B20] bg-[#F2EFE7] text-[#102B20]">
                        {rec.resourceCategory}
                      </span>
                      <span className="text-xs text-[#102B20]/75">
                        Difficulty: <strong className="text-[#102B20]">{rec.estimatedImplementationDifficulty}</strong>
                      </span>
                    </div>
                  </div>

                  <h3 className="text-base font-semibold text-[#102B20]">
                    {rec.issueIdentified}
                  </h3>

                  {isSimple ? (
                    <div className="space-y-3 text-sm">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                          <p className="text-xs font-bold tracking-[0.1em] uppercase text-[#102B20] mb-1">
                            What to Change ({translateAssetCategory(rec.resourceCategory).label})
                          </p>
                          <p className="text-[#102B20]">
                            {rec.generalSuggestion || rec.recommendedSolution}
                          </p>
                        </div>
                        <div className="p-3 rounded-none bg-[#123024] text-[#FAF8F3] border-2 border-[#1E4A36]">
                          <p className="text-xs font-bold tracking-[0.1em] uppercase text-[#6EE7B7] mb-1">
                            Expected Benefit
                          </p>
                          <p className="text-[#FAF8F3]">{rec.expectedImprovement}</p>
                        </div>
                      </div>
                      <details className="rounded-none border-2 border-[#102B20] bg-[#F2EFE7] p-3 text-xs">
                        <summary className="cursor-pointer font-semibold text-[#102B20]">
                          Show developer code &amp; telemetry details
                        </summary>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3 text-sm">
                          <div className="p-2.5 rounded-none bg-[#FAF8F3] border-2 border-[#102B20]">
                            <p className="text-xs font-bold tracking-[0.08em] uppercase text-[#102B20]/70 mb-1">
                              Measured Facts
                            </p>
                            <p className="text-[#102B20]">
                              {rec.measuredFacts || rec.evidenceFromScan}
                            </p>
                          </div>
                          <div className="p-2.5 rounded-none bg-[#FAF8F3] border-2 border-[#102B20]">
                            <p className="text-xs font-bold tracking-[0.08em] uppercase text-[#102B20]/70 mb-1">
                              Engineering Inference
                            </p>
                            <p className="text-[#102B20]">
                              {rec.engineeringInference || rec.whyItMatters}
                            </p>
                          </div>
                        </div>
                      </details>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                      <div className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                        <p className="text-xs font-bold tracking-[0.08em] uppercase text-[#102B20]/70 mb-1">
                          Measured Facts (From Scan)
                        </p>
                        <p className="text-[#102B20]">
                          {rec.measuredFacts || rec.evidenceFromScan}
                        </p>
                      </div>
                      <div className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                        <p className="text-xs font-bold tracking-[0.08em] uppercase text-[#102B20]/70 mb-1">
                          Engineering Inference
                        </p>
                        <p className="text-[#102B20]">
                          {rec.engineeringInference || rec.whyItMatters}
                        </p>
                      </div>
                      <div className="p-3 rounded-none bg-[#123024] text-[#FAF8F3] border-2 border-[#1E4A36]">
                        <p className="text-xs font-bold tracking-[0.08em] uppercase text-[#6EE7B7] mb-1">
                          General Suggestion
                        </p>
                        <p className="text-[#FAF8F3]">
                          {rec.generalSuggestion || rec.recommendedSolution}
                        </p>
                      </div>
                      <div className="p-3 rounded-none bg-[#FAF8F3] border-2 border-[#1E4A36]">
                        <p className="text-xs font-bold tracking-[0.08em] uppercase text-[#1E4A36] mb-1">
                          Expected Direction of Improvement
                        </p>
                        <p className="text-[#102B20]">{rec.expectedImprovement}</p>
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {savedReports.length > 0 && (
        <section className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5 space-y-3">
          <h2 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
            Saved AI Agent Reports ({savedReports.length})
          </h2>
          <div className="overflow-x-auto border-2 border-[#102B20] rounded-none">
            <table className="min-w-full text-sm">
              <thead className="bg-[#123024] text-[#FAF8F3] text-xs font-bold tracking-[0.12em] uppercase border-b-2 border-[#102B20]">
                <tr>
                  <th className="py-2 px-3 text-left">Report</th>
                  <th className="py-2 px-3 text-left">Target URL</th>
                  <th className="py-2 px-3 text-left">Mode</th>
                  <th className="py-2 px-3 text-right">Items</th>
                  <th className="py-2 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-[#102B20]">
                {savedReports.map((rep) => (
                  <tr key={rep.id} className="bg-[#FAF8F3]">
                    <td className="py-2 px-3 font-metric tabular-nums font-semibold text-[#102B20]">
                      #{rep.id}
                    </td>
                    <td className="py-2 px-3 max-w-xs truncate text-[#102B20]">
                      {rep.targetUrl}
                    </td>
                    <td className="py-2 px-3 text-xs font-metric text-[#102B20]">
                      {rep.generationMode}
                    </td>
                    <td className="py-2 px-3 font-metric tabular-nums text-right text-[#102B20]">
                      {Array.isArray(rep.recommendations) ? rep.recommendations.length : 0}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveReport(rep);
                          setCachedFlag(true);
                          if (rep.analysisId) {
                            setSelectedAnalysisId(String(rep.analysisId));
                          }
                        }}
                        className="text-[#102B20] font-semibold underline"
                      >
                        Load
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
