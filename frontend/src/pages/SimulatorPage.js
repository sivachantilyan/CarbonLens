import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { getAnalysisById, getAnalysisHistory } from "../services/analysisService";
import {
  getSavedSimulations,
  getSimulationScenarios,
  previewSimulation,
  saveSimulation,
} from "../services/v2Service";
import { getApiErrorMessage } from "../utils/apiError";
import { downloadCarbonAuditReport } from "../utils/auditReportExport";
import { useViewMode } from "../context/ViewModeContext";
import { parseScoreNumber, useActiveScan } from "../context/ActiveScanContext";

function buildInitialConfigFromCatalog(scenariosCatalog) {
  const next = {};
  for (const [scenarioKey, meta] of Object.entries(scenariosCatalog || {})) {
    const entry = { enabled: true };
    for (const [techKey, tech] of Object.entries(meta.techniques || {})) {
      entry[techKey] = tech.defaultPct;
    }
    next[scenarioKey] = entry;
  }
  return next;
}

const SCENARIO_SUBTITLES = {
  imageOptimization: "Shrink heavy photos & convert to modern WebP",
  javascriptOptimization: "Minify & remove unused JavaScript",
  cssOptimization: "Clean up & minify stylesheets",
  resourceRequestOptimization: "Cut third-party trackers & HTTP requests",
};

const STRATEGY_PRESETS = [
  {
    id: "quick",
    title: "Quick Wins",
    badge: "Low Effort",
    description: "Light image compression (25%), JS/CSS minification (25%), 10% request cleanup.",
    simpleTitle: "Light Cleanup",
    simpleBadge: "Easy Win",
    simpleDescription: "Compress heavy photos and trim bloated files — fast, zero-risk tweak.",
    simulateGreenHosting: false,
    config: {
      imageOptimization: {
        enabled: true,
        compressionPct: 25,
        webpConversionPct: 0,
        responsiveDeliveryPct: 0,
        removeUnusedImagesPct: 0,
      },
      javascriptOptimization: {
        enabled: true,
        minificationPct: 25,
        unusedJsReductionPct: 0,
        codeSplittingPct: 0,
        removeUnnecessaryScriptsPct: 0,
      },
      cssOptimization: {
        enabled: true,
        minificationPct: 25,
        unusedCssReductionPct: 0,
        stylesheetConsolidationPct: 0,
      },
      resourceRequestOptimization: {
        enabled: true,
        httpRequestReductionPct: 10,
        thirdPartyReductionPct: 10,
        resourceLoadingOptimizationPct: 10,
      },
    },
  },
  {
    id: "balanced",
    title: "Balanced Optimization",
    badge: "Recommended",
    description: "WebP + responsive images (35–40%), JS/CSS purging (30–35%), 25% request cleanup.",
    simpleTitle: "Standard Cleanup",
    simpleBadge: "Recommended",
    simpleDescription: "Optimize all images and remove unused code — best balance with zero visual changes.",
    simulateGreenHosting: false,
    config: {
      imageOptimization: {
        enabled: true,
        compressionPct: 35,
        webpConversionPct: 40,
        responsiveDeliveryPct: 25,
        removeUnusedImagesPct: 0,
      },
      javascriptOptimization: {
        enabled: true,
        minificationPct: 30,
        unusedJsReductionPct: 30,
        codeSplittingPct: 20,
        removeUnnecessaryScriptsPct: 0,
      },
      cssOptimization: {
        enabled: true,
        minificationPct: 30,
        unusedCssReductionPct: 35,
        stylesheetConsolidationPct: 15,
      },
      resourceRequestOptimization: {
        enabled: true,
        httpRequestReductionPct: 25,
        thirdPartyReductionPct: 30,
        resourceLoadingOptimizationPct: 20,
      },
    },
  },
  {
    id: "aggressive",
    title: "Aggressive Green Overhaul",
    badge: "Max Impact",
    description: "Maximum safe asset/request reductions + Verified Green Hosting ON (312 gCO₂/kWh).",
    simpleTitle: "Maximum Eco Overhaul",
    simpleBadge: "Max Impact",
    simpleDescription: "Deep asset compression plus clean renewable-energy web hosting for maximum carbon reduction.",
    simulateGreenHosting: true,
    config: {
      imageOptimization: {
        enabled: true,
        compressionPct: 60,
        webpConversionPct: 65,
        responsiveDeliveryPct: 60,
        removeUnusedImagesPct: 40,
      },
      javascriptOptimization: {
        enabled: true,
        minificationPct: 50,
        unusedJsReductionPct: 65,
        codeSplittingPct: 55,
        removeUnnecessaryScriptsPct: 50,
      },
      cssOptimization: {
        enabled: true,
        minificationPct: 50,
        unusedCssReductionPct: 75,
        stylesheetConsolidationPct: 40,
      },
      resourceRequestOptimization: {
        enabled: true,
        httpRequestReductionPct: 70,
        thirdPartyReductionPct: 80,
        resourceLoadingOptimizationPct: 50,
      },
    },
  },
];

function restoreConfigFromSaved(savedSim, catalog) {
  const base = buildInitialConfigFromCatalog(catalog);
  const rawCfg = savedSim?.scenarioConfig || {};
  const rawAssump = savedSim?.assumptions || {};
  const next = { ...base };
  for (const key of Object.keys(base)) {
    const cfgVal = rawCfg[key];
    const cfgPatch =
      typeof cfgVal === "boolean"
        ? { enabled: cfgVal }
        : cfgVal && typeof cfgVal === "object"
          ? cfgVal
          : {};
    next[key] = {
      ...base[key],
      ...(rawAssump[key] || {}),
      ...cfgPatch,
    };
  }
  return next;
}

function formatAnnualBandwidth(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB / yr";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB / yr`;
  return `${mb.toFixed(1)} MB / yr`;
}

function computeTopImpactVerdict(result) {
  if (!result?.baseline || !result?.simulated) return null;
  const b = result.baseline;
  const s = result.simulated;
  const totalBytesSaved = Math.max(0, (Number(b.totalBytes) || 0) - (Number(s.totalBytes) || 0));
  const co2Saved = Math.max(0, (Number(b.co2EstimateGrams) || 0) - (Number(s.co2EstimateGrams) || 0));

  const contributors = [
    {
      label: "Image Optimization (Scenario A)",
      simpleName: "Images & Photos",
      simpleAdvice: "Ask your developer to compress heavy photos and convert them to modern WebP format",
      bytesSaved: Math.max(0, (Number(b.imageBytes) || 0) - (Number(s.imageBytes) || 0)),
    },
    {
      label: "JavaScript Optimization (Scenario B)",
      simpleName: "Interactive Scripts",
      simpleAdvice: "Ask your developer to remove unused plugins and heavy scripts",
      bytesSaved: Math.max(0, (Number(b.scriptBytes) || 0) - (Number(s.scriptBytes) || 0)),
    },
    {
      label: "CSS Optimization (Scenario C)",
      simpleName: "Page Styling",
      simpleAdvice: "Ask your developer to clean up and minify unused stylesheet rules",
      bytesSaved: Math.max(0, (Number(b.styleBytes) || 0) - (Number(s.styleBytes) || 0)),
    },
    {
      label: "Resource & Request Cleanup (Scenario D)",
      simpleName: "External Plugins & Trackers",
      simpleAdvice: "Ask your developer to cut unnecessary third-party trackers and external requests",
      bytesSaved: Math.max(0, (Number(b.otherBytes) || 0) - (Number(s.otherBytes) || 0)),
    },
  ].sort((x, y) => y.bytesSaved - x.bytesSaved);

  const top = contributors[0];
  const greenSwitchedOn = !b.isGreenHost && Boolean(s.isGreenHost);

  if (totalBytesSaved < 512 && !greenSwitchedOn) {
    return {
      hasSavings: false,
      message:
        "Projected savings are near zero with the current settings. Enable one or more scenarios, pick a Strategy Preset, or select a heavier baseline scan.",
      simpleMessage:
        "Your projected savings are tiny with these settings. Try picking a different cleanup preset or selecting a heavier website scan.",
    };
  }

  if (totalBytesSaved < 512 && greenSwitchedOn) {
    return {
      hasSavings: true,
      topLabel: "Verified Green Hosting",
      simpleName: "Green Web Hosting",
      sharePct: 100,
      savedText: `${co2Saved.toFixed(4)} g CO₂/view`,
      savedSizeText: `${co2Saved.toFixed(4)} g CO₂ per visit`,
      simpleAdvice: "Ask your developer or host to move the site to a renewable-energy web host",
      detail:
        "Switching to a verified green host lowers grid carbon intensity from 442 to 312 gCO₂/kWh even when asset byte weight is already lean.",
    };
  }

  const sharePct = totalBytesSaved > 0 ? Math.round((top.bytesSaved / totalBytesSaved) * 100) : 0;
  const savedKbNum = top.bytesSaved / 1024;
  const savedKb = savedKbNum.toFixed(1);
  const savedSizeText =
    savedKbNum >= 1024 ? `${(savedKbNum / 1024).toFixed(1)} MB` : `${savedKb} KB`;
  return {
    hasSavings: true,
    topLabel: top.label,
    simpleName: top.simpleName,
    sharePct,
    savedText: `${savedKb} KB saved`,
    savedSizeText,
    simpleAdvice: top.simpleAdvice,
    detail: `Focus on ${top.label} first before spending engineering time on smaller asset categories.${greenSwitchedOn ? " Verified Green Hosting adds extra CO₂ reduction on top." : ""
      }`,
  };
}

function formatAssetSize(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return "0 KB";
  const kb = num / 1024;
  if (kb >= 1024) return `${(kb / 1024).toFixed(2)} MB`;
  return `${Math.round(kb)} KB`;
}

function extractTopCulprits(selectedBaselineSummary, result) {
  const candidates =
    result?.topHeavyAssets ||
    result?.baseline?.topHeavyAssets ||
    selectedBaselineSummary?.topHeavyAssets ||
    selectedBaselineSummary?.analysis?.PHASE_1_RAW_SOCKET_INTERCEPTION?.TOP_HEAVY_ASSETS ||
    selectedBaselineSummary?.analysis?.assetDetails ||
    result?.baseline?.assetDetails ||
    [];

  if (Array.isArray(candidates) && candidates.length > 0) {
    const perFile = candidates
      .filter((item) => item && Number(item.bytes) > 0)
      .slice()
      .sort((a, b) => Number(b.bytes) - Number(a.bytes))
      .slice(0, 3)
      .map((item) => {
        let filename = item.filename || item.name || item.url || "asset";
        if (!item.filename && item.url) {
          try {
            const u = new URL(item.url);
            filename = u.pathname.split("/").filter(Boolean).pop() || u.hostname;
          } catch (_) { }
        }
        return {
          filename: String(filename).slice(0, 48),
          resourceType: item.resourceType || item.type || "asset",
          sizeLabel: formatAssetSize(item.bytes),
          isCategory: false,
        };
      });
    if (perFile.length > 0) return perFile;
  }

  // Fallback for older DB scans without per-file asset lists: derive top 3 categories from baseline bytes
  const b = result?.baseline || {};
  const categoryItems = [
    { filename: "Images & Photos", resourceType: "image", bytes: Number(b.imageBytes) || 0 },
    { filename: "JavaScript Files", resourceType: "script", bytes: Number(b.scriptBytes) || 0 },
    { filename: "CSS Stylesheets", resourceType: "stylesheet", bytes: Number(b.styleBytes) || 0 },
    { filename: "Web Fonts", resourceType: "font", bytes: Number(b.fontBytes) || 0 },
    { filename: "Other Assets", resourceType: "other", bytes: Number(b.otherBytes) || 0 },
  ]
    .filter((c) => c.bytes > 0)
    .sort((a, bItem) => bItem.bytes - a.bytes)
    .slice(0, 3)
    .map((c) => ({
      filename: c.filename,
      resourceType: c.resourceType,
      sizeLabel: formatAssetSize(c.bytes),
      isCategory: true,
    }));

  return categoryItems;
}

function toKb(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(Number(bytes))) {
    return null;
  }
  return Number((Number(bytes) / 1024).toFixed(1));
}

export default function SimulatorPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialAnalysisId = searchParams.get("analysisId") || "";

  const [history, setHistory] = useState([]);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState(initialAnalysisId);
  const [selectedBaselineSummary, setSelectedBaselineSummary] = useState(null);
  const [catalog, setCatalog] = useState({});
  const [scenarioConfig, setScenarioConfig] = useState({});
  const [simulationName, setSimulationName] = useState(
    "Combined Optimization Scenario"
  );
  const [simulateGreenHosting, setSimulateGreenHosting] = useState(false);
  const { isSimple } = useViewMode();
  const { setActiveScan } = useActiveScan();
  const [activePreset, setActivePreset] = useState("custom");
  const [showAdvancedSliders, setShowAdvancedSliders] = useState(true);
  const [monthlyVisitors, setMonthlyVisitors] = useState(100000);
  const skipNextBaselineGreenSyncRef = useRef(false);
  const internalSearchSyncRef = useRef(false);

  const [result, setResult] = useState(null);
  const [resultOriginLabel, setResultOriginLabel] = useState("");
  const [comparisonSuite, setComparisonSuite] = useState(null);
  const [savedList, setSavedList] = useState([]);

  const [loadingInit, setLoadingInit] = useState(true);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    if (internalSearchSyncRef.current) {
      internalSearchSyncRef.current = false;
      return;
    }
    let cancelled = false;
    async function loadInit() {
      setLoadingInit(true);
      setError("");
      try {
        const [histRes, scenariosRes, savedRes] = await Promise.all([
          getAnalysisHistory(30),
          getSimulationScenarios(),
          getSavedSimulations(20),
        ]);
        if (cancelled) return;
        const items = Array.isArray(histRes?.history) ? histRes.history : [];
        setHistory(items);
        setCatalog(scenariosRes);
        setScenarioConfig((prev) =>
          Object.keys(prev).length > 0
            ? prev
            : buildInitialConfigFromCatalog(scenariosRes)
        );
        setSavedList(savedRes);

        const targetId =
          initialAnalysisId || (items.length > 0 ? String(items[0].id) : "");
        if (targetId) {
          setSelectedAnalysisId(targetId);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            getApiErrorMessage(err, "Failed to load simulator baseline data.")
          );
        }
      } finally {
        if (!cancelled) setLoadingInit(false);
      }
    }
    loadInit();
    return () => {
      cancelled = true;
    };
  }, [initialAnalysisId]);

  useEffect(() => {
    if (!selectedAnalysisId) return;
    let cancelled = false;
    async function loadSelectedScan() {
      try {
        const rec = await getAnalysisById(selectedAnalysisId);
        if (cancelled) return;
        setSelectedBaselineSummary(rec);
        setActiveScan({
          id: rec?.analysisId || selectedAnalysisId,
          url: rec?.url || "",
          score: parseScoreNumber(
            rec?.analysis?.PHASE_2_ENVIRONMENTAL_RECONSTRUCTION?.RECONSTRUCTED_METRICS
              ?.CARBON_EFFICIENCY_SCORE
          ),
        });
        if (skipNextBaselineGreenSyncRef.current) {
          skipNextBaselineGreenSyncRef.current = false;
          return;
        }
        setActivePreset("custom");
        const greenFlag = Boolean(
          rec?.analysis?.PHASE_2_ENVIRONMENTAL_RECONSTRUCTION
            ?.HOSTING_INFRASTRUCTURE?.IS_GREEN_PROVIDER
        );
        setSimulateGreenHosting(greenFlag);
      } catch (err) {
        if (!cancelled) {
          setError(getApiErrorMessage(err, "Failed to load selected scan baseline."));
        }
      }
    }
    loadSelectedScan();
    return () => {
      cancelled = true;
    };
  }, [selectedAnalysisId, setActiveScan]);

  const updateField = (scenarioKey, fieldKey, value) => {
    setActivePreset("custom");
    setScenarioConfig((prev) => ({
      ...prev,
      [scenarioKey]: {
        ...prev[scenarioKey],
        [fieldKey]: value,
      },
    }));
  };

  const applyPreset = (preset) => {
    setActivePreset(preset.id);
    setScenarioConfig(preset.config);
    setSimulateGreenHosting(preset.simulateGreenHosting);
    setSimulationName(`${preset.title} Simulation`);
    setShowAdvancedSliders(false);
  };

  const handleRunPreview = async () => {
    if (!selectedAnalysisId) {
      setError("Please select a saved scan first.");
      return;
    }
    setError("");
    setSuccessMsg("");
    setRunning(true);
    try {
      const data = await previewSimulation({
        baselineAnalysisId: Number(selectedAnalysisId),
        simulationName,
        simulateGreenHosting,
        includeComparisonSuite: true,
        scenarioConfig,
      });
      setResult(data.simulation);
      setResultOriginLabel("Live Preview Calculation (Not Yet Saved)");
      setComparisonSuite(data.comparisonSuite);
      if (String(initialAnalysisId) !== String(selectedAnalysisId)) {
        internalSearchSyncRef.current = true;
        setSearchParams({ analysisId: selectedAnalysisId });
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Simulation failed."));
    } finally {
      setRunning(false);
    }
  };

  const handleSaveSimulation = async () => {
    if (!selectedAnalysisId) {
      setError("Please select a saved scan first.");
      return;
    }
    setError("");
    setSuccessMsg("");
    setSaving(true);
    try {
      const data = await saveSimulation({
        baselineAnalysisId: Number(selectedAnalysisId),
        simulationName,
        simulateGreenHosting,
        includeComparisonSuite: true,
        scenarioConfig,
      });
      setResult(data.simulation);
      setResultOriginLabel(`Saved Simulation #${data.simulation?.id}`);
      setComparisonSuite(data.comparisonSuite);
      const updated = await getSavedSimulations(20);
      setSavedList(updated);
      setSuccessMsg(
        `Saved hypothetical simulation #${data.simulation?.id} to MySQL.`
      );
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to save simulation."));
    } finally {
      setSaving(false);
    }
  };

  const categoryChartData = result
    ? [
      {
        name: isSimple ? "Images & Photos" : "Images",
        OriginalKB: toKb(result.baseline.imageBytes),
        SimulatedKB: toKb(result.simulated.imageBytes),
      },
      {
        name: isSimple ? "Interactive Scripts" : "JavaScript",
        OriginalKB: toKb(result.baseline.scriptBytes),
        SimulatedKB: toKb(result.simulated.scriptBytes),
      },
      {
        name: isSimple ? "Page Styling" : "CSS",
        OriginalKB: toKb(result.baseline.styleBytes),
        SimulatedKB: toKb(result.simulated.styleBytes),
      },
      {
        name: "Fonts",
        OriginalKB: toKb(result.baseline.fontBytes),
        SimulatedKB: toKb(result.simulated.fontBytes),
      },
      {
        name: isSimple ? "Other Files" : "Other",
        OriginalKB: toKb(result.baseline.otherBytes),
        SimulatedKB: toKb(result.simulated.otherBytes),
      },
    ]
    : [];

  const scenarioComparisonChartData = comparisonSuite
    ? [
      {
        name: isSimple ? "Images" : "A: Images",
        ReductionPct:
          comparisonSuite.individual.imageOptimization.comparison
            .pageWeightReductionPct,
        ScoreGain:
          comparisonSuite.individual.imageOptimization.comparison.scoreDelta,
      },
      {
        name: isSimple ? "Scripts" : "B: JS",
        ReductionPct:
          comparisonSuite.individual.javascriptOptimization.comparison
            .pageWeightReductionPct,
        ScoreGain:
          comparisonSuite.individual.javascriptOptimization.comparison
            .scoreDelta,
      },
      {
        name: isSimple ? "Styling" : "C: CSS",
        ReductionPct:
          comparisonSuite.individual.cssOptimization.comparison
            .pageWeightReductionPct,
        ScoreGain:
          comparisonSuite.individual.cssOptimization.comparison.scoreDelta,
      },
      {
        name: isSimple ? "Plugins/Requests" : "D: Requests",
        ReductionPct:
          comparisonSuite.individual.resourceRequestOptimization.comparison
            .pageWeightReductionPct,
        ScoreGain:
          comparisonSuite.individual.resourceRequestOptimization.comparison
            .scoreDelta,
      },
      {
        name: isSimple ? "All Combined" : "Combined",
        ReductionPct:
          comparisonSuite.combined.comparison.pageWeightReductionPct,
        ScoreGain: comparisonSuite.combined.comparison.scoreDelta,
      },
    ]
    : [];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6 text-[#102B20]">
      <header className="bg-[#123024] border-2 border-[#1E4A36] rounded-none p-6 space-y-3 text-[#FAF8F3]">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#6EE7B7] font-semibold">
              CarbonLens 2.0 · Module 2
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-normal tracking-tight text-[#FAF8F3] mt-1">
              What-if Optimization Simulator
            </h1>
            <p className="text-sm text-[#FAF8F3]/75 mt-1">
              Explore hypothetical resource, energy, carbon, and score changes
              using real saved CarbonLens scans as your baseline.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start">
            <Link
              to="/dashboard"
              className="px-3 py-2 rounded-none border-2 border-[#1E4A36] bg-[#194231] text-sm font-medium text-[#FAF8F3] hover:bg-[#214A38]"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>

        <div className="p-3 rounded-none bg-[#0B2118]/70 border-2 border-[#1E4A36] text-xs text-[#FAF8F3]/80">
          <strong className="text-[#6EE7B7]">SIMULATED / HYPOTHETICAL RESULTS:</strong> Outputs calculated
          here are hypothetical projections based on user-configured reduction
          assumptions and the documented CarbonLens estimation formula. They do
          not modify any real website.
        </div>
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

      <section className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5 space-y-4">
        <h2 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
          1. Baseline Scan &amp; Simulation Name
        </h2>

        {loadingInit ? (
          <p className="text-sm text-[#102B20]/70">Loading scans...</p>
        ) : history.length === 0 ? (
          <div className="p-4 rounded-none bg-[#F2EFE7] border-2 border-[#B45309] text-sm text-[#92400E]">
            No saved website scans found.{" "}
            <Link to="/dashboard" className="font-semibold underline">
              Scan a website on the Dashboard first
            </Link>{" "}
            to run simulations on real measurements.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold tracking-[0.1em] uppercase text-[#102B20]/70 mb-1">
                Baseline Saved Scan
              </label>
              <select
                value={selectedAnalysisId}
                onChange={(e) => {
                  setSelectedAnalysisId(e.target.value);
                  setResult(null);
                  setResultOriginLabel("");
                  setComparisonSuite(null);
                  setError("");
                  setSuccessMsg("");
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
            <div>
              <label className="block text-xs font-bold tracking-[0.1em] uppercase text-[#102B20]/70 mb-1">
                Simulation Name
              </label>
              <input
                type="text"
                value={simulationName}
                onChange={(e) => setSimulationName(e.target.value)}
                className="w-full px-3 py-2 border-2 border-[#102B20] rounded-none text-sm bg-[#F2EFE7] text-[#102B20] focus:outline-none focus:bg-[#FAF8F3]"
              />
            </div>
          </div>
        )}

        {selectedBaselineSummary?.analysis && (() => {
          const baseScore = parseScoreNumber(
            selectedBaselineSummary.analysis
              ?.PHASE_2_ENVIRONMENTAL_RECONSTRUCTION?.RECONSTRUCTED_METRICS
              ?.CARBON_EFFICIENCY_SCORE
          );
          const baseUrl = String(selectedBaselineSummary.url || "");
          const isNearOptimal =
            (Number.isFinite(baseScore) && baseScore >= 95) ||
            baseUrl.includes("/optimized");

          return (
            <div className="space-y-2">
              <div className="text-xs text-[#102B20] bg-[#F2EFE7] border-2 border-[#102B20] rounded-none p-3 flex flex-wrap gap-4">
                <span>
                  <strong className="uppercase tracking-[0.06em]">Target:</strong>{" "}
                  <span className="font-mono">{selectedBaselineSummary.url}</span>
                </span>
                <span>
                  <strong className="uppercase tracking-[0.06em]">Baseline Weight:</strong>{" "}
                  <span className="font-metric tabular-nums">
                    {
                      selectedBaselineSummary.analysis
                        ?.PHASE_2_ENVIRONMENTAL_RECONSTRUCTION
                        ?.TOTAL_TRANSMITTED_WEIGHT
                    }
                  </span>
                </span>
                <span>
                  <strong className="uppercase tracking-[0.06em]">Score:</strong>{" "}
                  <span className="font-metric tabular-nums">
                    {
                      selectedBaselineSummary.analysis
                        ?.PHASE_2_ENVIRONMENTAL_RECONSTRUCTION?.RECONSTRUCTED_METRICS
                        ?.CARBON_EFFICIENCY_SCORE
                    }
                  </span>
                </span>
                <span>
                  <strong className="uppercase tracking-[0.06em]">Requests:</strong>{" "}
                  <span className="font-metric tabular-nums">
                    {
                      selectedBaselineSummary.analysis
                        ?.PHASE_1_RAW_SOCKET_INTERCEPTION?.INTERCEPTED_TRAFFIC
                        ?.TOTAL_NETWORK_REQUESTS_LOGGED
                    }
                  </span>
                </span>
              </div>
              {isNearOptimal && (
                <div className="text-xs text-[#102B20] bg-[#F2EFE7] border-2 border-[#1E4A36] rounded-none p-2.5">
                  <strong>Tip:</strong> This baseline is already near-optimal (95+ score). Select a
                  heavier live website scan (e.g., Spotify or an unoptimized site) to see larger
                  potential savings.
                </div>
              )}
            </div>
          );
        })()}
      </section>

      {history.length > 0 && (
        <section className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b-2 border-[#102B20]">
            <h2 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
              {isSimple
                ? "2. Choose Your Cleanup Strategy"
                : "2. Configure Optimization Scenarios & Assumptions"}
            </h2>
            {!isSimple && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#102B20] cursor-pointer">
                <input
                  type="checkbox"
                  checked={simulateGreenHosting}
                  onChange={(e) => {
                    setActivePreset("custom");
                    setSimulateGreenHosting(e.target.checked);
                  }}
                  className="h-4 w-4 rounded-none border-2 border-[#102B20] accent-[#123024]"
                />
                Simulate verified green hosting (312 vs 442 gCO₂/kWh)
              </label>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold tracking-[0.1em] uppercase text-[#102B20]/70">
              {isSimple
                ? "Pick a cleanup level to see how much faster and greener your site could be:"
                : "Choose a One-Click Strategy Preset:"}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {STRATEGY_PRESETS.map((preset) => {
                const isSelected = activePreset === preset.id;
                const title = isSimple ? preset.simpleTitle : preset.title;
                const badge = isSimple ? preset.simpleBadge : preset.badge;
                const desc = isSimple ? preset.simpleDescription : preset.description;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={`text-left rounded-none p-4 border-2 transition-colors ${isSelected
                        ? "border-[#102B20] bg-[#123024] text-[#FAF8F3]"
                        : "border-[#102B20] bg-[#F2EFE7] text-[#102B20] hover:bg-[#EAE4D7]"
                      }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-semibold text-sm ${isSelected ? "text-[#FAF8F3]" : "text-[#102B20]"
                          }`}
                      >
                        {title}
                      </span>
                      <span
                        className={`text-[10px] font-bold tracking-[0.08em] uppercase px-2 py-0.5 rounded-none border ${isSelected
                            ? "bg-[#194231] text-[#6EE7B7] border-[#6EE7B7]"
                            : preset.badge === "Recommended"
                              ? "bg-[#123024] text-[#6EE7B7] border-[#102B20]"
                              : "bg-[#FAF8F3] text-[#102B20] border-[#102B20]"
                          }`}
                      >
                        {badge}
                      </span>
                    </div>
                    <p
                      className={`text-xs mt-1.5 ${isSelected ? "text-[#FAF8F3]/80" : "text-[#102B20]/75"
                        }`}
                    >
                      {desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {!isSimple && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowAdvancedSliders((v) => !v)}
                className="text-xs font-bold tracking-[0.08em] uppercase text-[#102B20] underline"
              >
                {showAdvancedSliders
                  ? "▾ Hide Individual Sliders (Advanced)"
                  : "▸ Customize Individual Sliders (Advanced)"}
              </button>
            </div>
          )}

          {!isSimple && showAdvancedSliders && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {Object.entries(catalog).map(([scenarioKey, meta]) => {
                const cfg = scenarioConfig[scenarioKey] || {};
                const subtitle = SCENARIO_SUBTITLES[scenarioKey] || "";
                return (
                  <div
                    key={scenarioKey}
                    className="border-2 border-[#102B20] rounded-none p-4 space-y-3 bg-[#F2EFE7] text-[#102B20]"
                  >
                    <div className="pb-2 border-b-2 border-[#102B20]/20">
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="text-xs font-bold tracking-[0.1em] uppercase text-[#102B20]">
                          {meta.label}
                        </span>
                        <input
                          type="checkbox"
                          checked={Boolean(cfg.enabled)}
                          onChange={(e) =>
                            updateField(scenarioKey, "enabled", e.target.checked)
                          }
                          className="h-4 w-4 rounded-none border-2 border-[#102B20] accent-[#123024]"
                        />
                      </label>
                      {subtitle && (
                        <p className="text-xs text-[#102B20]/70 mt-0.5">{subtitle}</p>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      {Object.entries(meta.techniques || {}).map(
                        ([techKey, tech]) => {
                          const val = cfg[techKey] ?? tech.defaultPct;
                          return (
                            <div key={techKey} className="space-y-1">
                              <div className="flex justify-between text-xs">
                                <span className="text-[#102B20]/85">{tech.label}</span>
                                <span className="font-semibold font-metric tabular-nums text-[#102B20]">
                                  {val}%{" "}
                                  <span className="text-[#102B20]/55 font-normal">
                                    (max {tech.maxPct}%)
                                  </span>
                                </span>
                              </div>
                              <input
                                type="range"
                                min={tech.minPct}
                                max={tech.maxPct}
                                value={val}
                                disabled={!cfg.enabled}
                                onChange={(e) =>
                                  updateField(
                                    scenarioKey,
                                    techKey,
                                    Number(e.target.value)
                                  )
                                }
                                className="w-full accent-[#123024] disabled:opacity-40"
                              />
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              disabled={running}
              onClick={handleRunPreview}
              className="px-4 py-2 rounded-none bg-[#123024] text-[#FAF8F3] border-2 border-[#102B20] text-sm font-semibold hover:bg-[#1E4A36] disabled:opacity-60"
            >
              {running ? "Simulating..." : "Run What-if Simulation"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveSimulation}
              className="px-4 py-2 rounded-none bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] text-sm font-semibold hover:bg-[#F2EFE7] disabled:opacity-60"
            >
              {saving ? "Saving..." : "Run & Save Simulation to DB"}
            </button>
          </div>
        </section>
      )}

      {result && (() => {
        const verdict = computeTopImpactVerdict(result);
        const topCulprits = extractTopCulprits(selectedBaselineSummary, result);
        const annualVisits = monthlyVisitors * 12;
        const comp = result.comparison || {};
        const perVisitBytesSaved = Math.max(
          0,
          comp.bytesSaved != null
            ? Number(comp.bytesSaved)
            : (Number(result.baseline?.totalBytes) || 0) -
            (Number(result.simulated?.totalBytes) || 0)
        );
        const perVisitKwhSaved = Math.max(
          0,
          comp.energySavedKWh != null
            ? Number(comp.energySavedKWh)
            : (Number(result.baseline?.energyUsedKWh) || 0) -
            (Number(result.simulated?.energyUsedKWh) || 0)
        );
        const perVisitCo2Saved = Math.max(
          0,
          comp.co2SavedGrams != null
            ? Number(comp.co2SavedGrams)
            : (Number(result.baseline?.co2EstimateGrams) || 0) -
            (Number(result.simulated?.co2EstimateGrams) || 0)
        );
        const annualKwhSaved = perVisitKwhSaved * annualVisits;
        const annualCo2KgSaved = (perVisitCo2Saved * annualVisits) / 1000;
        const phoneCharges = Math.round(annualCo2KgSaved / 0.008);
        const mobileSpeedSeconds = perVisitBytesSaved / (1.25 * 1024 * 1024);
        const mobileSpeedLabel =
          mobileSpeedSeconds >= 0.1
            ? `~${mobileSpeedSeconds.toFixed(1)}s faster`
            : perVisitBytesSaved > 0
              ? "< 0.1s faster"
              : "0.0s";
        const cleanDisclaimer = String(result.disclaimer || "").replace(
          /^SIMULATED\s*\/\s*HYPOTHETICAL\s*RESULTS:\s*/i,
          ""
        );

        return (
          <section className="space-y-6">
            {verdict && (
              <div
                className={`rounded-none p-5 border-2 space-y-3 ${verdict.hasSavings
                    ? "bg-[#123024] border-[#1E4A36] text-[#FAF8F3]"
                    : "bg-[#FAF8F3] border-[#102B20] text-[#102B20]"
                  }`}
              >
                {verdict.hasSavings ? (
                  isSimple ? (
                    <p className="text-sm">
                      <span className="font-bold text-[#6EE7B7]">What to Fix First:</span> Your site&apos;s{" "}
                      <span className="font-bold">{verdict.simpleName}</span> are making the page
                      heavy (<span className="font-semibold font-metric tabular-nums">{verdict.sharePct}%</span> of your
                      potential savings). {verdict.simpleAdvice} — this single cleanup cuts page
                      weight by <span className="font-semibold font-metric tabular-nums">{verdict.savedSizeText}</span> without
                      changing how your site looks.
                    </p>
                  ) : (
                    <p className="text-sm">
                      <span className="font-bold text-[#6EE7B7]">Top Priority: {verdict.topLabel}</span> delivers{" "}
                      <span className="font-bold font-metric tabular-nums">{verdict.sharePct}%</span> of your total projected
                      weight reduction (<span className="font-semibold font-metric tabular-nums">{verdict.savedText}</span>).{" "}
                      {verdict.detail}
                    </p>
                  )
                ) : (
                  <p className="text-sm">{isSimple ? verdict.simpleMessage : verdict.message}</p>
                )}

                {topCulprits.length > 0 && (
                  <p
                    className={`text-xs rounded-none border-2 px-3 py-2 ${verdict.hasSavings
                        ? "text-[#FAF8F3] bg-[#0B2118] border-[#1E4A36]"
                        : "text-[#102B20] bg-[#F2EFE7] border-[#102B20]"
                      }`}
                  >
                    <span className="font-bold uppercase tracking-[0.06em]">
                      Biggest Culprits on This Page:
                    </span>{" "}
                    {topCulprits.map((c, idx) => (
                      <span key={`${c.filename}-${idx}`}>
                        {idx > 0 ? " · " : ""}
                        {idx + 1}. <code className="font-mono">{c.filename}</code> (
                        <span className="font-metric tabular-nums">{c.sizeLabel}</span>)
                      </span>
                    ))}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => navigate("/optimization")}
                    className="px-3.5 py-1.5 rounded-none bg-[#FAF8F3] text-[#0B2118] border-2 border-[#FAF8F3] text-xs font-semibold hover:bg-[#EAE4D7]"
                  >
                    Optimize Files Now (.zip) →
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        selectedAnalysisId ? `/agent?analysisId=${selectedAnalysisId}` : "/agent"
                      )
                    }
                    className={`px-3.5 py-1.5 rounded-none border-2 text-xs font-semibold ${verdict.hasSavings
                        ? "bg-[#194231] border-[#1E4A36] text-[#FAF8F3] hover:bg-[#214A38]"
                        : "bg-[#F2EFE7] border-[#102B20] text-[#102B20] hover:bg-[#EAE4D7]"
                      }`}
                  >
                    Get Exact AI Fix Steps →
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCarbonAuditReport({
                        url: result.targetUrl || selectedBaselineSummary?.url,
                        analysis: selectedBaselineSummary?.analysis || null,
                        seo: selectedBaselineSummary?.seo || null,
                        simulationResult: result,
                        culprits: topCulprits,
                        monthlyVisitors,
                      })
                    }
                    className={`px-3.5 py-1.5 rounded-none border-2 text-xs font-semibold ${verdict.hasSavings
                        ? "bg-[#194231] border-[#6EE7B7]/60 text-[#6EE7B7] hover:bg-[#214A38]"
                        : "bg-[#F2EFE7] border-[#102B20] text-[#102B20] hover:bg-[#EAE4D7]"
                      }`}
                  >
                    Download Audit Report
                  </button>
                </div>
              </div>
            )}

            {isSimple ? (
              <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b-2 border-[#102B20]">
                  <div>
                    <h3 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
                      Your Projected Website Impact
                    </h3>
                    <p className="text-xs text-[#102B20]/70 mt-0.5">
                      Everyday outcomes based on your monthly website traffic
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-[#102B20]/80 font-bold uppercase tracking-[0.08em] mr-1">
                      Monthly Visitors:
                    </span>
                    {[
                      { label: "10K", value: 10000 },
                      { label: "100K", value: 100000 },
                      { label: "1M", value: 1000000 },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setMonthlyVisitors(opt.value)}
                        className={`px-3 py-1 rounded-none font-metric font-semibold border-2 border-[#102B20] ${monthlyVisitors === opt.value
                            ? "bg-[#123024] text-[#FAF8F3]"
                            : "bg-[#F2EFE7] text-[#102B20] hover:bg-[#EAE4D7]"
                          }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                    <p className="text-xs text-[#102B20]/70 font-bold uppercase tracking-[0.08em]">
                      Mobile Load Speed Boost
                    </p>
                    <p className="text-xl font-semibold font-metric tabular-nums text-[#102B20] mt-1">
                      {mobileSpeedLabel}
                    </p>
                    <p className="text-xs text-[#1E4A36] font-semibold font-metric tabular-nums mt-1">
                      -{result.comparison.pageWeightReductionPct}% lighter on 4G
                    </p>
                  </div>
                  <div className="p-4 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                    <p className="text-xs text-[#102B20]/70 font-bold uppercase tracking-[0.08em]">
                      Annual Data Transfer Saved
                    </p>
                    <p className="text-xl font-semibold font-metric tabular-nums text-[#102B20] mt-1">
                      {formatAnnualBandwidth(perVisitBytesSaved * annualVisits)}
                    </p>
                    <p className="text-xs text-[#102B20]/70 mt-1">
                      Less data your servers have to send
                    </p>
                  </div>
                  <div className="p-4 rounded-none bg-[#123024] text-[#FAF8F3] border-2 border-[#1E4A36]">
                    <p className="text-xs text-[#6EE7B7] font-bold uppercase tracking-[0.08em]">
                      Annual Carbon Prevented
                    </p>
                    <p className="text-xl font-semibold font-metric tabular-nums text-[#FAF8F3] mt-1">
                      {annualCo2KgSaved.toFixed(1)} kg CO₂ / yr
                    </p>
                    <p className="text-xs text-[#FAF8F3]/80 font-metric tabular-nums mt-1">
                      Equal to ~{phoneCharges.toLocaleString()} full phone charges
                    </p>
                  </div>
                  <div className="p-4 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                    <p className="text-xs text-[#102B20]/70 font-bold uppercase tracking-[0.08em]">
                      Eco-Health Score
                    </p>
                    <p className="text-xl font-semibold font-metric tabular-nums text-[#102B20] mt-1">
                      {result.baseline.carbonScore ?? "—"} → {result.simulated.carbonScore ?? "—"} / 100
                    </p>
                    <p className="text-xs text-[#1E4A36] font-semibold mt-1">
                      Grade {result.baseline.grade ?? "—"} → Grade {result.simulated.grade ?? "—"}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <>

                <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b-2 border-[#102B20]">
                    <div>
                      <h3 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
                        Real-World Annual Impact at Scale
                      </h3>
                      <p className="text-xs text-[#102B20]/70 mt-0.5">
                        Translate per-visit savings into concrete annual impact for your site traffic
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-[#102B20]/80 font-bold uppercase tracking-[0.08em] mr-1">
                        Monthly Visitors:
                      </span>
                      {[
                        { label: "10K", value: 10000 },
                        { label: "100K", value: 100000 },
                        { label: "1M", value: 1000000 },
                      ].map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setMonthlyVisitors(opt.value)}
                          className={`px-3 py-1 rounded-none font-metric font-semibold border-2 border-[#102B20] ${monthlyVisitors === opt.value
                              ? "bg-[#123024] text-[#FAF8F3]"
                              : "bg-[#F2EFE7] text-[#102B20] hover:bg-[#EAE4D7]"
                            }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                      <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#102B20]/70">
                        Annual Bandwidth Saved
                      </p>
                      <p className="text-lg font-semibold font-metric tabular-nums text-[#102B20] mt-1">
                        {formatAnnualBandwidth(perVisitBytesSaved * annualVisits)}
                      </p>
                    </div>
                    <div className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                      <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#102B20]/70">
                        Annual Electricity Saved
                      </p>
                      <p className="text-lg font-semibold font-metric tabular-nums text-[#102B20] mt-1">
                        {annualKwhSaved.toFixed(1)} kWh / yr
                      </p>
                    </div>
                    <div className="p-3 rounded-none bg-[#123024] text-[#FAF8F3] border-2 border-[#1E4A36]">
                      <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#6EE7B7]">
                        Annual CO₂ Prevented
                      </p>
                      <p className="text-lg font-semibold font-metric tabular-nums text-[#FAF8F3] mt-1">
                        {annualCo2KgSaved.toFixed(1)} kg CO₂ / yr
                      </p>
                      <p className="text-[11px] font-metric tabular-nums text-[#FAF8F3]/80">
                        ≈ {phoneCharges.toLocaleString()} smartphone full charges
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                  <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-4">
                    <p className="text-xs font-bold tracking-[0.1em] text-[#102B20]/70 uppercase">
                      Page Weight (SIMULATED)
                    </p>
                    <p className="text-lg font-semibold font-metric tabular-nums text-[#102B20] mt-1">
                      {result.baseline.pageWeightMB != null
                        ? Number(result.baseline.pageWeightMB).toFixed(2)
                        : "—"}{" "}
                      →{" "}
                      {result.simulated.pageWeightMB != null
                        ? Number(result.simulated.pageWeightMB).toFixed(2)
                        : "—"}{" "}
                      MB
                    </p>
                    <p className="text-[11px] font-metric tabular-nums text-[#102B20]/70">
                      {result.baseline.totalBytes != null
                        ? Number(result.baseline.totalBytes).toLocaleString()
                        : "—"}{" "}
                      →{" "}
                      {result.simulated.totalBytes != null
                        ? Number(result.simulated.totalBytes).toLocaleString()
                        : "—"}{" "}
                      B
                    </p>
                    <p className="text-xs font-metric tabular-nums text-[#1E4A36] font-semibold mt-1">
                      -{result.comparison.pageWeightReductionPct}% projected
                    </p>
                  </div>
                  <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-4">
                    <p className="text-xs font-bold tracking-[0.1em] text-[#102B20]/70 uppercase">
                      Requests (SIMULATED)
                    </p>
                    <p className="text-lg font-semibold font-metric tabular-nums text-[#102B20] mt-1">
                      {result.baseline.totalRequests ?? "—"} →{" "}
                      {result.simulated.totalRequests ?? "—"}
                    </p>
                    <p className="text-[11px] font-metric tabular-nums text-[#102B20]/70">
                      3P: {result.baseline.thirdPartyRequests ?? "—"} →{" "}
                      {result.simulated.thirdPartyRequests ?? "—"}
                    </p>
                    <p className="text-xs font-metric tabular-nums text-[#1E4A36] font-semibold mt-1">
                      -{result.comparison.requestsReductionPct ?? 0}% projected
                    </p>
                  </div>
                  <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-4">
                    <p className="text-xs font-bold tracking-[0.1em] text-[#102B20]/70 uppercase">
                      Est. Energy (SIMULATED)
                    </p>
                    <p className="text-lg font-semibold font-metric tabular-nums text-[#102B20] mt-1">
                      {result.baseline.energyUsedKWh ?? "—"} →{" "}
                      {result.simulated.energyUsedKWh ?? "—"}
                    </p>
                    <p className="text-[11px] text-[#102B20]/70">kWh per visit</p>
                    <p className="text-xs font-metric tabular-nums text-[#1E4A36] font-semibold mt-1">
                      -{result.comparison.energyReductionPct}% projected
                    </p>
                  </div>
                  <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-4">
                    <p className="text-xs font-bold tracking-[0.1em] text-[#102B20]/70 uppercase">
                      Est. CO₂ (SIMULATED)
                    </p>
                    <p className="text-lg font-semibold font-metric tabular-nums text-[#102B20] mt-1">
                      {result.baseline.co2EstimateGrams != null
                        ? Number(result.baseline.co2EstimateGrams).toFixed(4)
                        : "—"}{" "}
                      →{" "}
                      {result.simulated.co2EstimateGrams != null
                        ? Number(result.simulated.co2EstimateGrams).toFixed(4)
                        : "—"}{" "}
                      g
                    </p>
                    <p className="text-[11px] font-metric tabular-nums text-[#102B20]/70">
                      Intensity: {result.baseline.carbonIntensity ?? "—"} →{" "}
                      {result.simulated.carbonIntensity ?? "—"} gCO₂/kWh
                    </p>
                    <p className="text-xs font-metric tabular-nums text-[#1E4A36] font-semibold mt-1">
                      -{result.comparison.co2ReductionPct}% projected
                    </p>
                  </div>
                  <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-4">
                    <p className="text-xs font-bold tracking-[0.1em] text-[#102B20]/70 uppercase">
                      Score (SIMULATED)
                    </p>
                    <p className="text-lg font-semibold font-metric tabular-nums text-[#102B20] mt-1">
                      {result.baseline.carbonScore ?? "—"} →{" "}
                      {result.simulated.carbonScore ?? "—"} / 100
                    </p>
                    <p className="text-xs font-metric tabular-nums text-[#1E4A36] font-semibold mt-1">
                      {result.comparison.scoreDelta >= 0 ? "+" : ""}
                      {result.comparison.scoreDelta} pts (Grade {result.simulated.grade})
                    </p>
                  </div>
                </div>
              </>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5">
                <h3 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20] mb-3">
                  {isSimple
                    ? "What's Making Your Website Heavy? (Before vs. After)"
                    : "Original vs. Simulated Asset Weight (KB) — Hypothetical"}
                </h3>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={categoryChartData}>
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
                      />
                      <Legend />
                      <Bar
                        dataKey="OriginalKB"
                        name={isSimple ? "Before" : "Original (Measured)"}
                        fill="#102B20"
                      />
                      <Bar
                        dataKey="SimulatedKB"
                        name={isSimple ? "After Cleanup" : "Simulated (Hypothetical)"}
                        fill="#2F6F4E"
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {scenarioComparisonChartData.length > 0 && (
                <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5">
                  <h3 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20] mb-3">
                    {isSimple
                      ? "Which Fix Gives You the Biggest Win?"
                      : "Scenario Comparison (% Page Weight Reduction) — Hypothetical"}
                  </h3>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={scenarioComparisonChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#D5CFC2" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#102B20" }} />
                        <YAxis tick={{ fontSize: 12, fill: "#102B20" }} unit="%" />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#FAF8F3",
                            border: "2px solid #102B20",
                            borderRadius: 0,
                            color: "#102B20",
                          }}
                        />
                        <Legend />
                        <Bar
                          dataKey="ReductionPct"
                          name={isSimple ? "Page Weight Saved %" : "Projected Weight Reduction %"}
                          fill="#1E4A36"
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>

            <p className="text-xs text-[#FAF8F3]/75 border-t-2 border-[#1E4A36] pt-3">
              Note: Projections above are simulated from real baseline scan telemetry
              {resultOriginLabel ? ` (${resultOriginLabel})` : ""} using the CarbonLens estimation
              formula without modifying any live website.
              {cleanDisclaimer ? ` ${cleanDisclaimer}` : ""}
            </p>
          </section>
        );
      })()}

      {savedList.length > 0 && (
        <section className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5 space-y-3">
          <h2 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
            Saved Simulations ({savedList.length})
          </h2>
          <div className="overflow-x-auto border-2 border-[#102B20] rounded-none">
            <table className="min-w-full text-sm">
              <thead className="bg-[#123024] text-[#FAF8F3] text-xs font-bold tracking-[0.12em] uppercase border-b-2 border-[#102B20]">
                <tr>
                  <th className="py-2 px-3 text-left">ID</th>
                  <th className="py-2 px-3 text-left">Name</th>
                  <th className="py-2 px-3 text-left">Target</th>
                  <th className="py-2 px-3 text-right">Weight Reduction</th>
                  <th className="py-2 px-3 text-right">Score Change</th>
                  <th className="py-2 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-[#102B20]">
                {savedList.map((sim) => (
                  <tr key={sim.id} className="bg-[#FAF8F3]">
                    <td className="py-2 px-3 font-metric tabular-nums font-semibold text-[#102B20]">
                      #{sim.id}
                    </td>
                    <td className="py-2 px-3 text-[#102B20]">{sim.simulationName}</td>
                    <td className="py-2 px-3 max-w-xs truncate text-[#102B20]">
                      {sim.targetUrl}
                    </td>
                    <td className="py-2 px-3 font-metric tabular-nums text-right text-[#102B20]">
                      {sim.comparison?.pageWeightReductionPct ?? "Unavailable"}
                      {sim.comparison?.pageWeightReductionPct != null ? "%" : ""}
                    </td>
                    <td className="py-2 px-3 font-metric tabular-nums text-right text-[#102B20]">
                      {sim.baseline?.carbonScore ?? "—"} →{" "}
                      {sim.simulated?.carbonScore ?? "—"}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          setComparisonSuite(null);
                          setError("");
                          setSuccessMsg("");
                          setActivePreset("custom");
                          if (sim.baselineAnalysisId) {
                            if (String(sim.baselineAnalysisId) !== String(selectedAnalysisId)) {
                              skipNextBaselineGreenSyncRef.current = true;
                            }
                            setSelectedAnalysisId(String(sim.baselineAnalysisId));
                          } else {
                            setSelectedBaselineSummary(null);
                            setSelectedAnalysisId("");
                          }
                          if (sim.simulationName) {
                            setSimulationName(sim.simulationName);
                          }
                          if (sim.simulated?.isGreenHost !== undefined) {
                            setSimulateGreenHosting(Boolean(sim.simulated.isGreenHost));
                          }
                          const restoredConfig = restoreConfigFromSaved(sim, catalog);
                          setScenarioConfig(restoredConfig);
                          setResult(sim);
                          setResultOriginLabel(`Loaded Saved Simulation #${sim.id}`);
                          if (sim.baselineAnalysisId) {
                            try {
                              const suiteRes = await previewSimulation({
                                baselineAnalysisId: Number(sim.baselineAnalysisId),
                                simulationName: sim.simulationName || "Saved Simulation",
                                simulateGreenHosting: Boolean(sim.simulated?.isGreenHost),
                                includeComparisonSuite: true,
                                scenarioConfig: restoredConfig,
                              });
                              if (suiteRes?.comparisonSuite) {
                                setComparisonSuite(suiteRes.comparisonSuite);
                              }
                            } catch (_) { }
                          }
                        }}
                        className="text-[#102B20] font-semibold underline"
                      >
                        View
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
