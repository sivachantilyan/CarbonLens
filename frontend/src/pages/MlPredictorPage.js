import React, { useCallback, useEffect, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from "recharts";
import { getAnalysisHistory } from "../services/analysisService";
import {
  extractMlFeatures,
  getMlStatus,
  predictMlCarbon,
  trainMlModel,
} from "../services/v2Service";
import { getApiErrorMessage } from "../utils/apiError";
import { useViewMode } from "../context/ViewModeContext";
import { describeEcoScore } from "../utils/plainEnglishHelpers";
import { downloadCarbonAuditReport } from "../utils/auditReportExport";

const BAR_COLORS = ["#102B20", "#1E4A36", "#2F6F4E", "#4A7C59", "#B45309", "#991B1B"];

const DRIVER_META = {
  total_bytes: { label: "Total Page Transfer", note: "Overall bytes sent over wireline networks" },
  page_weight_mb: { label: "Page Weight (MB)", note: "Aggregate megabytes downloaded per load" },
  image_bytes: { label: "Photos & Images Weight", note: "Heavy raster assets increase transmission energy" },
  image_share_ratio: { label: "Image Share Ratio", note: "Proportion of total page weight spent on images" },
  script_bytes: { label: "JavaScript Execution Size", note: "Scripts drive non-linear CPU parsing & compile cost" },
  script_share_ratio: { label: "JavaScript Share Ratio", note: "Proportion of payload spent executing JS" },
  style_bytes: { label: "CSS Stylesheet Weight", note: "Render-blocking styling bytes parsed on load" },
  style_share_ratio: { label: "Stylesheet Share Ratio", note: "Proportion of payload in CSS stylesheets" },
  font_bytes: { label: "Custom Web Fonts", note: "Font asset bytes downloaded prior to text render" },
  other_bytes: { label: "HTML & Other Payloads", note: "Document markup, JSON, and API responses" },
  total_requests: { label: "Total HTTP Requests", note: "Connection setup and scheduling overhead" },
  third_party_requests: { label: "Third-Party Requests", note: "Cross-origin DNS/TLS & tracker overhead" },
  third_party_ratio: { label: "Third-Party Request Share", note: "Fraction of requests hitting external origins" },
  image_count: { label: "Image Request Count", note: "Individual image fetches initiated by browser" },
  script_count: { label: "Script Request Count", note: "Separate JS modules fetched and parsed" },
  style_count: { label: "Stylesheet Count", note: "Separate stylesheet requests blocking render" },
  font_count: { label: "Font File Count", note: "Individual font faces fetched per view" },
  ttfb_ms: { label: "Server Response Lag (TTFB)", note: "Origin compute delay inferred before first byte" },
  dom_content_loaded_ms: { label: "DOM Readiness Timing", note: "Time spent parsing DOM & blocking scripts" },
  page_load_time_ms: { label: "Full Page Load Duration", note: "Total client active load energy window" },
  is_green_host: { label: "Hosting Grid Greenness", note: "Renewable (312) vs standard grid intensity (442 gCO2e/kWh)" },
};

function formatDriverValue(driver) {
  const val = Number(driver?.value ?? 0);
  const feature = driver?.feature || "";
  if (feature === "is_green_host") {
    return val === 1 ? "Yes" : "No";
  }
  if (feature.endsWith("_bytes")) {
    return val >= 1024 * 1024
      ? `${(val / (1024 * 1024)).toFixed(2)} MB`
      : `${(val / 1024).toFixed(1)} KB`;
  }
  if (feature.endsWith("_ratio")) {
    return `${(val * 100).toFixed(1)}%`;
  }
  if (feature === "page_weight_mb") {
    return `${val.toFixed(2)} MB`;
  }
  if (feature.endsWith("_ms")) {
    return `${Math.round(val)} ms`;
  }
  return String(val);
}

export default function MlPredictorPage() {
  const { isSimple } = useViewMode();
  const [statusData, setStatusData] = useState(null);
  const [history, setHistory] = useState([]);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState("");
  const [extracted, setExtracted] = useState(null);
  const [predictResponse, setPredictResponse] = useState(null);

  const [loading, setLoading] = useState(true);
  const [extracting, setExtracting] = useState(false);
  const [predicting, setPredicting] = useState(false);
  const [retraining, setRetraining] = useState(false);
  const [retrainNotice, setRetrainNotice] = useState("");
  const [error, setError] = useState("");

  const runLivePrediction = useCallback(async (analysisIdVal, explicitFeatures = null) => {
    setError("");
    setPredicting(true);
    setPredictResponse(null);
    try {
      const res = await predictMlCarbon({
        analysisId: analysisIdVal ? Number(analysisIdVal) : null,
        features: explicitFeatures || null,
      });
      setPredictResponse({ ok: true, data: res });
      if (res?.features) {
        setExtracted({
          analysisId: res.analysisId ?? (analysisIdVal ? Number(analysisIdVal) : null),
          targetUrl: res.targetUrl || "Selected scan",
          modelStatus: res.modelStatus || "ACTIVE",
          features: res.features,
        });
      }
    } catch (err) {
      const status = err?.response?.status;
      const body = err?.response?.data;
      if (status === 503) {
        setPredictResponse({
          ok: false,
          status: body?.status || "MODEL_NOT_TRAINED",
          banner: body?.banner || "CatBoost Predictor (.cbm) — Training Pending",
          message:
            body?.message ||
            "No trained CatBoost (.cbm) artifact is loaded. Retrain to activate live predictions.",
        });
      } else {
        setError(getApiErrorMessage(err, "ML prediction request failed."));
      }
    } finally {
      setPredicting(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [mlStatus, scans] = await Promise.all([
          getMlStatus(),
          getAnalysisHistory(20),
        ]);
        if (cancelled) return;
        setStatusData(mlStatus);
        const scanList = Array.isArray(scans) ? scans : scans?.history || [];
        setHistory(scanList);
        if (scanList.length > 0) {
          const firstId = String(scanList[0].id);
          setSelectedAnalysisId(firstId);
          if (mlStatus?.trained) {
            await runLivePrediction(firstId, null);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(getApiErrorMessage(err, "Failed to load ML status."));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [runLivePrediction]);

  const handleExtractFeatures = async () => {
    if (!selectedAnalysisId) return;
    setError("");
    setExtracting(true);
    try {
      const res = await extractMlFeatures(Number(selectedAnalysisId));
      setExtracted(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Feature extraction failed."));
    } finally {
      setExtracting(false);
    }
  };

  const handlePredict = async () => {
    const featuresForCurrent =
      extracted?.analysisId && String(extracted.analysisId) === String(selectedAnalysisId)
        ? extracted.features
        : null;
    await runLivePrediction(selectedAnalysisId, featuresForCurrent);
  };

  const handleRetrain = async () => {
    setError("");
    setRetrainNotice("");
    setRetraining(true);
    try {
      const res = await trainMlModel();
      if (res?.modelStatus) {
        setStatusData(res.modelStatus);
      } else {
        const refreshed = await getMlStatus();
        setStatusData(refreshed);
      }
      setRetrainNotice(res?.message || "CatBoost (.cbm) model retrained successfully on latest scans.");
      if (selectedAnalysisId) {
        await runLivePrediction(selectedAnalysisId, null);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to retrain CatBoost model."));
    } finally {
      setRetraining(false);
    }
  };

  const activeFeatures =
    predictResponse?.data?.features ||
    (extracted?.analysisId && String(extracted.analysisId) === String(selectedAnalysisId)
      ? extracted.features
      : null);
  const featureEntries = activeFeatures ? Object.entries(activeFeatures) : [];
  const evalMetrics = statusData?.evaluationMetrics || statusData?.plannedEvaluationMetrics || {};
  const datasetSummary = statusData?.datasetSummary || {};
  const importanceMap = new Map(
    (statusData?.featureImportances || []).map((item) => [item.feature, item])
  );
  const contributionMap = new Map(
    (predictResponse?.data?.contributions || []).map((item) => [item.feature, item])
  );

  const importanceChartData = (statusData?.featureImportances || [])
    .slice(0, 8)
    .map((item) => ({
      name: isSimple
        ? DRIVER_META[item.feature]?.label || item.feature
        : item.feature,
      importancePct: Number(item.importancePct || 0),
    }));

  const isTrained = Boolean(statusData?.trained && statusData?.status === "ACTIVE");
  const pred = predictResponse?.ok ? predictResponse.data?.prediction : null;
  const predScoreInfo = pred ? describeEcoScore(pred.predictedCarbonScore, pred.sustainabilityGrade) : null;
  const topDrivers = Array.isArray(predictResponse?.data?.topFeatureDrivers)
    ? predictResponse.data.topFeatureDrivers
    : [];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6 text-[#102B20]">
      {/* Dark Canopy Header */}
      <header className="bg-[#123024] text-[#FAF8F3] border-2 border-[#1E4A36] rounded-none p-6 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#6EE7B7]">
              Module 5 · CatBoost Gradient Boosting Pipeline
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-normal tracking-tight text-[#FAF8F3]">
              CatBoost Carbon &amp; Sustainability Predictor
            </h1>
            <p className="text-sm text-[#FAF8F3]/80">
              {isSimple
                ? "Predicts per-visit carbon emissions and Eco-Score using a trained CatBoost decision-tree model across 21 website telemetry signals."
                : "21-feature CatBoostRegressor (.cbm) trained on deduplicated Aiven MySQL scans plus a 1,200-sample calibrated multi-domain corpus with 5-fold GroupKFold CV and Shapley attributions."}
            </p>
          </div>
          <button
            type="button"
            disabled={retraining || loading}
            onClick={handleRetrain}
            className="px-4 py-2.5 bg-[#0B2118] text-[#FAF8F3] border-2 border-[#FAF8F3] rounded-none text-xs font-bold tracking-[0.12em] uppercase hover:bg-[#FAF8F3] hover:text-[#102B20] transition-colors disabled:opacity-50"
          >
            {retraining ? "Training CatBoost..." : "Retrain on Latest Scans"}
          </button>
        </div>
      </header>

      {error && (
        <div className="p-4 bg-[#FAF8F3] border-2 border-[#991B1B] text-[#991B1B] rounded-none text-sm font-medium">
          {error}
        </div>
      )}

      {retrainNotice && (
        <div className="p-4 bg-[#123024] border-2 border-[#6EE7B7] text-[#FAF8F3] rounded-none text-sm font-medium">
          {retrainNotice}
        </div>
      )}

      {/* Model Readiness & Evaluation Strip */}
      {loading ? (
        <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-6 text-sm">
          Loading CatBoost ML Predictor status...
        </div>
      ) : (
        statusData && (
          <section
            className={
              isTrained
                ? "bg-[#123024] text-[#FAF8F3] border-2 border-[#1E4A36] rounded-none p-5 space-y-4"
                : "bg-[#FAF8F3] text-[#102B20] border-2 border-[#B45309] rounded-none p-5 space-y-4"
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#1E4A36] pb-3">
              <div>
                <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#6EE7B7]">
                  Model Artifact Registry
                </p>
                <h2 className="font-display text-lg font-normal">
                  {statusData.banner || "CatBoost Carbon Predictor"}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`font-metric text-xs font-bold tracking-[0.12em] uppercase px-3 py-1 border-2 rounded-none ${
                    isTrained
                      ? "bg-[#0B2118] text-[#6EE7B7] border-[#6EE7B7]"
                      : "bg-[#FAF8F3] text-[#B45309] border-[#B45309]"
                  }`}
                >
                  {statusData.status} · TRAINED: {String(statusData.trained).toUpperCase()}
                </span>
                {statusData.version && (
                  <span className="font-metric text-xs font-bold tracking-[0.12em] uppercase px-3 py-1 bg-[#0B2118] text-[#FAF8F3] border-2 border-[#1E4A36] rounded-none">
                    {statusData.version}
                  </span>
                )}
              </div>
            </div>

            {isSimple ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-4 space-y-1">
                  <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]/70">
                    Model Readiness
                  </p>
                  <p className="font-metric text-xl font-bold tabular-nums">
                    {isTrained ? "ACTIVE (.CBM)" : "PENDING"}
                  </p>
                  <p className="text-xs text-[#102B20]/80">
                    Trained on {datasetSummary.totalSamples || 0} samples (
                    {datasetSummary.realDbSamples || 0} deduplicated Aiven MySQL scans).
                  </p>
                </div>
                <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-4 space-y-1">
                  <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]/70">
                    Variance Explained (R²)
                  </p>
                  <p className="font-metric text-xl font-bold tabular-nums">
                    {evalMetrics.R2 != null ? `${(Number(evalMetrics.R2) * 100).toFixed(1)}% fit` : "—"}
                  </p>
                  <p className="text-xs text-[#102B20]/80">
                    Verified via {evalMetrics.crossValidationFolds || 5}-fold grouped cross-validation.
                  </p>
                </div>
                <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-4 space-y-1">
                  <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]/70">
                    Last Trained
                  </p>
                  <p className="font-metric text-sm font-bold tabular-nums">
                    {statusData.trainedAt
                      ? new Date(statusData.trainedAt).toLocaleString()
                      : "Not trained yet"}
                  </p>
                  <p className="text-xs text-[#102B20]/80">
                    Click &ldquo;Retrain on Latest Scans&rdquo; after running new audits.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-3">
                  <p className="text-xs font-bold tracking-[0.12em] uppercase">R² (GroupKFold)</p>
                  <p className="font-metric text-lg font-bold tabular-nums mt-1">
                    {evalMetrics.R2 != null ? evalMetrics.R2 : "N/A"}
                  </p>
                </div>
                <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-3">
                  <p className="text-xs font-bold tracking-[0.12em] uppercase">MAE (g CO2)</p>
                  <p className="font-metric text-lg font-bold tabular-nums mt-1">
                    {evalMetrics.MAE != null ? evalMetrics.MAE : "N/A"}
                  </p>
                </div>
                <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-3">
                  <p className="text-xs font-bold tracking-[0.12em] uppercase">RMSE (g CO2)</p>
                  <p className="font-metric text-lg font-bold tabular-nums mt-1">
                    {evalMetrics.RMSE != null ? evalMetrics.RMSE : "N/A"}
                  </p>
                </div>
                <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-3">
                  <p className="text-xs font-bold tracking-[0.12em] uppercase">Samples (DB/Corpus)</p>
                  <p className="font-metric text-lg font-bold tabular-nums mt-1">
                    {datasetSummary.totalSamples || 0}{" "}
                    <span className="text-xs font-normal">
                      ({datasetSummary.realDbSamples || 0}/{datasetSummary.calibratedBenchmarkSamples || 0})
                    </span>
                  </p>
                </div>
                <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-3">
                  <p className="text-xs font-bold tracking-[0.12em] uppercase">Feature Count</p>
                  <p className="font-metric text-lg font-bold tabular-nums mt-1">
                    {statusData.featureCount || 21}
                  </p>
                </div>
              </div>
            )}
          </section>
        )
      )}

      {/* Control Panel & Live Inference */}
      <section className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-6 space-y-5">
        <div className="border-b-2 border-[#102B20] pb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#1E4A36]">
              Inference &amp; Telemetry Controls
            </p>
            <h2 className="font-display text-xl font-normal text-[#102B20]">
              {isSimple
                ? "Live Eco-Score & Carbon Prediction"
                : "21-Feature Extraction & CatBoost Tree Inference Console"}
            </h2>
          </div>
          {statusData?.trainedAt && (
            <span className="font-metric text-xs tabular-nums text-[#102B20]/75">
              Trained: {new Date(statusData.trainedAt).toISOString()}
            </span>
          )}
        </div>

        <div className="bg-[#F2EFE7] border-2 border-[#102B20] rounded-none p-4 flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[240px]">
            <label className="block text-xs font-bold tracking-[0.12em] uppercase text-[#102B20] mb-1.5">
              Select Historical Scan
            </label>
            <select
              value={selectedAnalysisId}
              onChange={(e) => {
                setSelectedAnalysisId(e.target.value);
                setExtracted(null);
                setPredictResponse(null);
                setError("");
              }}
              className="w-full rounded-none border-2 border-[#102B20] px-3 py-2 text-sm bg-[#FAF8F3] text-[#102B20] font-metric"
            >
              {history.length === 0 ? (
                <option value="">No saved scans available</option>
              ) : (
                history.map((item) => (
                  <option key={item.id} value={item.id}>
                    #{item.id} · {item.url} (Score: {item.carbonScore ?? item.carbon_score ?? "N/A"})
                  </option>
                ))
              )}
            </select>
          </div>

          <button
            type="button"
            disabled={!selectedAnalysisId || extracting}
            onClick={handleExtractFeatures}
            className="px-4 py-2.5 rounded-none bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] text-xs font-bold tracking-[0.12em] uppercase hover:bg-[#102B20] hover:text-[#FAF8F3] transition-colors disabled:opacity-50"
          >
            {extracting ? "Extracting..." : "Extract 21 Features"}
          </button>

          <button
            type="button"
            disabled={predicting || !selectedAnalysisId}
            onClick={handlePredict}
            className="px-4 py-2.5 rounded-none bg-[#0B2118] text-[#FAF8F3] border-2 border-[#102B20] text-xs font-bold tracking-[0.12em] uppercase hover:bg-[#194231] transition-colors disabled:opacity-50"
          >
            {predicting ? "Running Inference..." : "Run Live Prediction"}
          </button>
        </div>

        {predictResponse && !predictResponse.ok && (
          <div className="p-4 bg-[#FAF8F3] border-2 border-[#B45309] rounded-none text-sm space-y-1">
            <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#B45309]">
              HTTP 503 · {predictResponse.status}
            </p>
            <p className="text-[#102B20]">{predictResponse.message}</p>
          </div>
        )}

        {/* Prediction Output */}
        {pred && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-[#123024] text-[#FAF8F3] border-2 border-[#1E4A36] rounded-none p-4 space-y-1">
                <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#6EE7B7]">
                  CatBoost CO2 / Visit
                </p>
                <p className="font-metric text-2xl font-bold tabular-nums">
                  {pred.predictedCo2Grams} g
                </p>
                <p className="text-xs text-[#FAF8F3]/75">
                  Model {predictResponse.data?.modelVersion} (.cbm inference)
                </p>
              </div>
              <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-4 space-y-1">
                <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]/70">
                  Predicted Eco-Score
                </p>
                <p className="font-metric text-2xl font-bold tabular-nums">
                  {pred.predictedCarbonScore} / 100
                </p>
                <p className="text-xs text-[#102B20]/80">
                  Grade {pred.sustainabilityGrade} · {pred.riskTier}
                </p>
              </div>
              <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-4 space-y-1">
                <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]/70">
                  Target URL &amp; Verdict
                </p>
                <p className="font-metric text-sm font-bold truncate">
                  {predictResponse.data?.targetUrl || extracted?.targetUrl || "Selected scan"}
                </p>
                <p className="text-xs text-[#102B20]/85">{predScoreInfo?.summary}</p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadCarbonAuditReport({
                        url:
                          predictResponse.data?.targetUrl ||
                          extracted?.targetUrl ||
                          "website",
                        mlPrediction: predictResponse.data,
                      })
                    }
                    className="px-3 py-1.5 rounded-none border-2 border-[#102B20] bg-[#123024] text-[#6EE7B7] text-xs font-semibold hover:bg-[#1E4A36] transition-colors"
                  >
                    Export Report
                  </button>
                </div>
              </div>
            </div>

            <div className="bg-[#F2EFE7] text-[#102B20] border-2 border-[#102B20] rounded-none p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#102B20] pb-2">
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
                    Model Consistency Delta (Δ%)
                  </p>
                  <span className="font-metric text-base font-bold tabular-nums text-[#102B20]">
                    {pred.consistencyDeltaPct > 0 ? "+" : ""}
                    {pred.consistencyDeltaPct ?? 0}%
                  </span>
                  <span className="text-xs font-metric text-[#102B20]/75">
                    (CatBoost {pred.predictedCo2Grams} g vs. formula {pred.formulaBaselineCo2Grams ?? "—"} g)
                  </span>
                </div>
                {pred.consistencyAnalysis?.statusLabel && (
                  <span
                    className={`font-metric text-xs font-bold tracking-[0.08em] uppercase px-2.5 py-1 border-2 rounded-none ${
                      pred.consistencyAnalysis.tier === "ALIGNED"
                        ? "bg-[#123024] text-[#6EE7B7] border-[#1E4A36]"
                        : pred.consistencyAnalysis.tier === "MODERATE_VARIANCE"
                          ? "bg-[#B45309]/10 text-[#92400E] border-[#B45309]"
                          : "bg-[#991B1B]/10 text-[#991B1B] border-[#991B1B]"
                    }`}
                  >
                    {pred.consistencyAnalysis.statusLabel}
                  </span>
                )}
              </div>
              {pred.consistencyAnalysis?.reason && (
                <p className="text-sm font-medium text-[#102B20]">
                  {pred.consistencyAnalysis.reason}
                </p>
              )}
              {pred.consistencyAnalysis?.assuranceNote && (
                <p className="text-xs text-[#102B20]/75">
                  {pred.consistencyAnalysis.assuranceNote}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Top Drivers / Feature Importance Chart */}
        {importanceChartData.length > 0 && (
          <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#102B20] pb-2">
              <p className="text-xs font-bold tracking-[0.12em] uppercase">
                Top Learned CatBoost Feature Importances (% Tree Gain Share)
              </p>
              <span className="font-metric text-xs tabular-nums">Top 8 Signals</span>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={importanceChartData}
                  layout="vertical"
                  margin={{ top: 8, right: 24, left: isSimple ? 160 : 120, bottom: 8 }}
                >
                  <CartesianGrid stroke="#D5CFC2" strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    tick={{ fill: "#102B20", fontSize: 11, fontFamily: "JetBrains Mono, monospace" }}
                    unit="%"
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={isSimple ? 185 : 135}
                    tick={{ fill: "#102B20", fontSize: 11, fontFamily: "JetBrains Mono, monospace" }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FAF8F3",
                      border: "2px solid #102B20",
                      borderRadius: 0,
                      color: "#102B20",
                      fontFamily: "JetBrains Mono, monospace",
                      fontSize: "12px",
                    }}
                    formatter={(value) => [`${value}%`, "Importance Share"]}
                  />
                  <Bar dataKey="importancePct" name="Importance %">
                    {importanceChartData.map((_, idx) => (
                      <Cell key={idx} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Feature Details: Real CatBoost Shapley Top 3 Signals (Simple & Detailed) + 21-Feature Telemetry Ledger in Detailed */}
        {featureEntries.length > 0 && (
          <div className="space-y-6 pt-2">
            {topDrivers.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
                  Top 3 Signals Driving This Prediction (
                  {predictResponse?.data?.targetUrl || extracted?.targetUrl})
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {topDrivers.slice(0, 3).map((driver) => {
                    const meta = DRIVER_META[driver.feature] || {
                      label: driver.feature,
                      note: "Measured telemetry signal evaluated by CatBoost trees",
                    };
                    const shiftSign = Number(driver.co2Contribution) >= 0 ? "+" : "";
                    return (
                      <div
                        key={driver.feature}
                        className="p-4 rounded-none bg-[#F2EFE7] border-2 border-[#102B20] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]/70">
                            {meta.label}
                          </p>
                          <span className="font-metric text-[11px] font-bold tabular-nums text-[#1E4A36]">
                            {shiftSign}
                            {Number(driver.co2Contribution).toFixed(4)} g CO2e
                          </span>
                        </div>
                        <p className="font-metric text-sm font-bold text-[#102B20] tabular-nums">
                          {formatDriverValue(driver)}
                        </p>
                        <p className="text-xs text-[#102B20]/80">
                          {meta.note} (Importance share: {driver.importancePct}%).
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {!isSimple && (
              <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
                  21-Feature Telemetry Vector &amp; CatBoost Shapley Attributions Ledger
                </p>
                <span className="font-metric text-xs tabular-nums text-[#102B20]">
                  {predictResponse?.data?.targetUrl || extracted?.targetUrl} · status:{" "}
                  {statusData?.status}
                </span>
              </div>
              <div className="overflow-x-auto max-h-[28rem] border-2 border-[#102B20] rounded-none bg-[#FAF8F3]">
                <table className="min-w-full text-sm border-collapse">
                  <thead className="bg-[#123024] text-[#FAF8F3] border-b-2 border-[#102B20] sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3 text-left text-xs font-bold tracking-[0.12em] uppercase">
                        Feature Key
                      </th>
                      <th className="py-2.5 px-3 text-left text-xs font-bold tracking-[0.12em] uppercase">
                        Unit
                      </th>
                      <th className="py-2.5 px-3 text-right text-xs font-bold tracking-[0.12em] uppercase">
                        Observed Value
                      </th>
                      <th className="py-2.5 px-3 text-right text-xs font-bold tracking-[0.12em] uppercase">
                        Tree Imp.
                      </th>
                      <th className="py-2.5 px-3 text-right text-xs font-bold tracking-[0.12em] uppercase">
                        Importance %
                      </th>
                      <th className="py-2.5 px-3 text-right text-xs font-bold tracking-[0.12em] uppercase">
                        Shapley CO2 (g)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {featureEntries.map(([key, val]) => {
                      const imp = importanceMap.get(key);
                      const contrib = contributionMap.get(key);
                      return (
                        <tr
                          key={key}
                          className="border-b-2 border-[#102B20] last:border-b-0 hover:bg-[#F2EFE7]"
                        >
                          <td className="py-2 px-3 font-metric text-xs font-semibold text-[#102B20]">
                            {key}
                          </td>
                          <td className="py-2 px-3 text-xs text-[#102B20]/75">
                            {imp?.unit || contrib?.unit || "—"}
                          </td>
                          <td className="py-2 px-3 font-metric text-xs text-right tabular-nums text-[#102B20]">
                            {String(val)}
                          </td>
                          <td className="py-2 px-3 font-metric text-xs text-right tabular-nums text-[#102B20]">
                            {imp?.treeImportance != null
                              ? Number(imp.treeImportance).toFixed(2)
                              : "—"}
                          </td>
                          <td className="py-2 px-3 font-metric text-xs text-right tabular-nums font-bold text-[#102B20]">
                            {imp?.importancePct != null ? `${imp.importancePct}%` : "—"}
                          </td>
                          <td className="py-2 px-3 font-metric text-xs text-right tabular-nums text-[#102B20]">
                            {contrib?.co2Contribution != null
                              ? `${contrib.co2Contribution >= 0 ? "+" : ""}${contrib.co2Contribution}`
                              : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
