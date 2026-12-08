import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  exportValidationExperiment,
  getOptimizationRuns,
  getValidationExperimentById,
  getValidationExperiments,
  runValidation,
} from "../services/v2Service";
import { getApiErrorMessage } from "../utils/apiError";
import { useViewMode } from "../context/ViewModeContext";
import {
  findMatchingOptimizationRun,
  useActiveScan,
} from "../context/ActiveScanContext";
import { describeValidationProof } from "../utils/plainEnglishHelpers";

function formatNumber(val, decimals = 2) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "—";
  return Number(val).toFixed(decimals);
}

function formatBytes(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "—";
  return `${Math.round(Number(val)).toLocaleString()} B`;
}

function formatDeltaPct(value, isHigherBetter = false) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "—";
  }
  const num = Number(value);
  const signed = isHigherBetter ? num : -num;
  if (signed > 0) return `+${signed}%`;
  return `${signed}%`;
}

export default function ValidationPage() {
  const { isSimple } = useViewMode();
  const {
    activeScan,
    activeOptimizationRunId,
    setActiveOptimizationRunId,
  } = useActiveScan();
  const [searchParams] = useSearchParams();
  const initialRunId =
    searchParams.get("optimizationRunId") || searchParams.get("runId") || "";
  const [runs, setRuns] = useState([]);
  const [experiments, setExperiments] = useState([]);
  const [activeExperiment, setActiveExperiment] = useState(null);

  const [experimentName, setExperimentName] = useState(
    "Controlled Website Before-and-After Validation"
  );
  const [optimizationRunId, setOptimizationRunId] = useState(initialRunId);
  const [repetitions, setRepetitions] = useState(3);

  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");

  const loadMatchingExperimentForRun = async (runIdVal, expList) => {
    if (!runIdVal) {
      setActiveExperiment(null);
      return;
    }
    const matchingExp = (expList || []).find(
      (exp) => String(exp.optimizationRunId) === String(runIdVal)
    );
    if (!matchingExp) {
      setActiveExperiment(null);
      return;
    }
    const detail = await getValidationExperimentById(matchingExp.id);
    setActiveExperiment(detail || matchingExp);
  };

  const loadInitial = async () => {
    setLoading(true);
    setError("");
    try {
      const [runsList, expList] = await Promise.all([
        getOptimizationRuns(15),
        getValidationExperiments(15),
      ]);
      const eligibleRuns = runsList.filter((r) => r?.status !== "FAILED");
      setRuns(eligibleRuns);
      setExperiments(expList);

      let resolvedRunId = "";
      if (
        initialRunId &&
        eligibleRuns.some((r) => String(r.id) === String(initialRunId))
      ) {
        resolvedRunId = String(initialRunId);
        setActiveOptimizationRunId(resolvedRunId);
      } else if (
        activeOptimizationRunId &&
        eligibleRuns.some((r) => String(r.id) === String(activeOptimizationRunId))
      ) {
        resolvedRunId = String(activeOptimizationRunId);
      } else if (activeScan) {
        const matchedRun = findMatchingOptimizationRun(eligibleRuns, activeScan);
        if (matchedRun) {
          resolvedRunId = String(matchedRun.id);
          setActiveOptimizationRunId(matchedRun.id);
        }
      } else if (eligibleRuns.length > 0) {
        resolvedRunId = String(eligibleRuns[0].id);
      }

      setOptimizationRunId(resolvedRunId);

      if (resolvedRunId) {
        await loadMatchingExperimentForRun(resolvedRunId, expList);
      } else if (!activeScan && expList.length > 0) {
        const detail = await getValidationExperimentById(expList[0].id);
        setActiveExperiment(detail || expList[0]);
      } else {
        setActiveExperiment(null);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load validation data."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeScan?.id]);

  const handleRunValidation = async (e) => {
    e.preventDefault();
    setError("");
    setWarning("");
    setRunning(true);
    try {
      const res = await runValidation({
        repetitions: Number(repetitions),
        experimentName: experimentName.trim() || "Controlled Website Validation",
        optimizationRunId: optimizationRunId ? Number(optimizationRunId) : null,
      });
      setActiveExperiment(res.experiment);
      if (res.persisted === false) {
        setWarning(
          `Validation completed, but database persistence failed: ${res.persistenceError || "Unknown error"
          }`
        );
      }
      const updatedList = await getValidationExperiments(15);
      setExperiments(updatedList);
    } catch (err) {
      setError(getApiErrorMessage(err, "Validation experiment failed."));
    } finally {
      setRunning(false);
    }
  };

  const handleSelectExperiment = async (id) => {
    setError("");
    setWarning("");
    try {
      const detail = await getValidationExperimentById(id);
      if (detail) {
        setActiveExperiment(detail);
        if (
          detail.optimizationRunId &&
          runs.some((r) => String(r.id) === String(detail.optimizationRunId))
        ) {
          const runStr = String(detail.optimizationRunId);
          setOptimizationRunId(runStr);
          setActiveOptimizationRunId(runStr);
        }
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load experiment details."));
    }
  };

  const handleRunSelectionChange = async (nextRunId) => {
    setOptimizationRunId(nextRunId);
    setActiveOptimizationRunId(nextRunId || null);
    setError("");
    setWarning("");
    try {
      await loadMatchingExperimentForRun(nextRunId, experiments);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load matching experiment."));
    }
  };

  const handleExport = async (format) => {
    if (!activeExperiment?.id) return;
    setExporting(true);
    setError("");
    try {
      const blob = await exportValidationExperiment(activeExperiment.id, format);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `carbonlens-validation-exp-${activeExperiment.id}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(getApiErrorMessage(err, `Failed to export ${format.toUpperCase()}.`));
    } finally {
      setExporting(false);
    }
  };

  const comp = activeExperiment?.comparison || {};
  const resComp = comp.resources || {};
  const sustComp = comp.sustainability || comp.calculatedEstimates || {};
  const perfComp = comp.performance || {};

  const comparisonRows = [
    {
      label: "Total Transferred Bytes",
      base: formatBytes(resComp.totalBytes?.baselineMean),
      opt: formatBytes(resComp.totalBytes?.optimizedMean),
      pct: resComp.totalBytes?.percentageReduction,
      provenance: "MEASURED",
    },
    {
      label: "Page Weight (MB)",
      base: formatNumber(resComp.pageWeightMB?.baselineMean, 4),
      opt: formatNumber(resComp.pageWeightMB?.optimizedMean, 4),
      pct: resComp.pageWeightMB?.percentageReduction,
      provenance: "MEASURED",
    },
    {
      label: "Total HTTP Requests",
      base: formatNumber(resComp.totalRequests?.baselineMean, 1),
      opt: formatNumber(resComp.totalRequests?.optimizedMean, 1),
      pct: resComp.totalRequests?.percentageReduction,
      provenance: "MEASURED",
    },
    {
      label: "Page Load Time (ms)",
      base: formatNumber(perfComp.pageLoadTimeMs?.baselineMean, 1),
      opt: formatNumber(perfComp.pageLoadTimeMs?.optimizedMean, 1),
      pct: perfComp.pageLoadTimeMs?.percentageReduction,
      provenance: "MEASURED",
    },
    {
      label: "Energy per View (kWh)",
      base: formatNumber(sustComp.energyUsedKWh?.baselineMean, 6),
      opt: formatNumber(sustComp.energyUsedKWh?.optimizedMean, 6),
      pct: sustComp.energyUsedKWh?.percentageReduction,
      provenance: "CALCULATED",
    },
    {
      label: "CO2 per View (g)",
      base: formatNumber(sustComp.co2EstimateGrams?.baselineMean, 4),
      opt: formatNumber(sustComp.co2EstimateGrams?.optimizedMean, 4),
      pct: sustComp.co2EstimateGrams?.percentageReduction,
      provenance: "CALCULATED",
    },
    {
      label: "Carbon Efficiency Score",
      base: formatNumber(sustComp.carbonScore?.baselineMean, 1),
      opt: formatNumber(sustComp.carbonScore?.optimizedMean, 1),
      pct: sustComp.carbonScore?.percentageChange,
      isHigherBetter: true,
      provenance: "CALCULATED",
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6 text-[#102B20]">
      <header className="bg-[#123024] border-2 border-[#1E4A36] rounded-none p-6 space-y-2 text-[#FAF8F3]">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#6EE7B7]">
          Module 4 · Empirical Verification
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-normal tracking-tight text-[#FAF8F3]">
          Before-and-After Validation Experiments
        </h1>
        <p className="text-sm text-[#FAF8F3]/75">
          Run repeated live Playwright Chromium scans comparing your original uploaded website archive
          against its optimized build under identical cache-disabled conditions.
        </p>
        {activeScan && (
          <div className="p-2.5 rounded-none bg-[#0B2118] border-2 border-[#1E4A36] text-xs text-[#FAF8F3]/85 flex flex-wrap items-center justify-between gap-2 mt-2">
            <span>
              <strong className="text-[#6EE7B7]">ACTIVE WEBSITE CONTEXT:</strong>{" "}
              <span className="font-mono">{activeScan.url || `Scan #${activeScan.id}`}</span> (Scan #{activeScan.id})
            </span>
            {optimizationRunId && (
              <span className="font-metric text-[#6EE7B7]">
                Target Run #{optimizationRunId}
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
      {warning && (
        <div className="p-3 rounded-none bg-[#FAF8F3] text-[#92400E] text-sm border-2 border-[#B45309]">
          {warning}
        </div>
      )}

      <form
        onSubmit={handleRunValidation}
        className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5 space-y-4"
      >
        <h2 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
          Configure Validation Experiment
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold tracking-[0.1em] uppercase text-[#102B20]/70 mb-1">
              Experiment Name
            </label>
            <input
              type="text"
              value={experimentName}
              onChange={(e) => setExperimentName(e.target.value)}
              maxLength={180}
              className="w-full rounded-none border-2 border-[#102B20] bg-[#F2EFE7] text-[#102B20] px-3 py-2 text-sm focus:outline-none focus:bg-[#FAF8F3]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold tracking-[0.1em] uppercase text-[#102B20]/70 mb-1">
              Uploaded .zip Optimization Run (Module 3)
            </label>
            <select
              value={optimizationRunId}
              onChange={(e) => handleRunSelectionChange(e.target.value)}
              className="w-full rounded-none border-2 border-[#102B20] bg-[#F2EFE7] text-[#102B20] px-3 py-2 text-sm focus:outline-none focus:bg-[#FAF8F3]"
            >
              <option value="">
                {activeScan
                  ? "Select a .zip optimization run (or built-in benchmark)..."
                  : "Built-in Controlled Benchmark (research/test-website)"}
              </option>
              {runs.map((r) => (
                <option key={r.id} value={r.id}>
                  Run #{r.id} · {r.siteName || "website.zip"} ({r.summary?.totalReductionPct ?? 0}% reduction)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold tracking-[0.1em] uppercase text-[#102B20]/70 mb-1">
              Repetitions (1–10)
            </label>
            <input
              type="number"
              min={1}
              max={10}
              value={repetitions}
              onChange={(e) => setRepetitions(e.target.value)}
              className="w-full rounded-none border-2 border-[#102B20] bg-[#F2EFE7] text-[#102B20] font-metric tabular-nums px-3 py-2 text-sm focus:outline-none focus:bg-[#FAF8F3]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={running || loading}
          className="px-4 py-2 rounded-none bg-[#123024] text-[#FAF8F3] border-2 border-[#102B20] text-sm font-semibold hover:bg-[#1E4A36] disabled:opacity-60"
        >
          {running ? "Running Playwright Scans..." : "Run Validation Experiment"}
        </button>
      </form>

      {!loading && activeScan && !optimizationRunId && !activeExperiment && (
        <section className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5 space-y-2">
          <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#1E4A36]">
            Active Website · #{activeScan.id}
          </p>
          <p className="text-sm text-[#102B20]">
            No <code>.zip</code> bundle uploaded yet for{" "}
            <strong className="font-mono break-all">{activeScan.url || `Scan #${activeScan.id}`}</strong>.{" "}
            <Link to="/optimization" className="font-semibold underline text-[#1E4A36]">
              Upload its static build <code>.zip</code> in Optimizer
            </Link>{" "}
            to validate it, or select a saved <code>.zip</code> run / experiment below.
          </p>
        </section>
      )}

      {!loading && optimizationRunId && !activeExperiment && (
        <section className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5 space-y-2">
          <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#1E4A36]">
            Run #{optimizationRunId} Ready for Validation
          </p>
          <p className="text-sm text-[#102B20]">
            No validation experiment has been recorded yet for Optimization Run <strong>#{optimizationRunId}</strong>.
            Click <strong>Run Validation Experiment</strong> above to capture repeated Playwright proof, or inspect another saved experiment below.
          </p>
        </section>
      )}

      {activeExperiment && (
        <section className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b-2 border-[#102B20]">
            <div>
              <h2 className="text-sm font-bold tracking-[0.08em] uppercase text-[#102B20]">
                {activeExperiment.experimentName}
                {activeExperiment.id ? ` (#${activeExperiment.id})` : ""}
              </h2>
              <p className="text-xs font-metric text-[#102B20]/70 mt-0.5">
                Repetitions: {activeExperiment.repetitions} · Status: {activeExperiment.status}
              </p>
            </div>
            {activeExperiment.id && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => handleExport("csv")}
                  className="px-3 py-1.5 rounded-none border-2 border-[#102B20] bg-[#F2EFE7] text-xs font-bold uppercase tracking-[0.08em] text-[#102B20] hover:bg-[#EAE4D7]"
                >
                  Export CSV
                </button>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => handleExport("json")}
                  className="px-3 py-1.5 rounded-none border-2 border-[#102B20] bg-[#F2EFE7] text-xs font-bold uppercase tracking-[0.08em] text-[#102B20] hover:bg-[#EAE4D7]"
                >
                  Export JSON
                </button>
              </div>
            )}
          </div>

          {isSimple ? (
            <div className="space-y-4">
              <div className="p-4 rounded-none bg-[#123024] border-2 border-[#1E4A36] text-sm text-[#FAF8F3]">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#6EE7B7] mb-1">
                  Verified Proof Summary
                </p>
                <p>{describeValidationProof(activeExperiment)}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                  <p className="text-xs text-[#102B20]/70 font-bold uppercase tracking-[0.1em]">
                    Page Weight Reduction
                  </p>
                  <p className="font-metric tabular-nums text-xl font-semibold text-[#102B20] mt-1">
                    {formatDeltaPct(resComp.totalBytes?.percentageReduction, false)}
                  </p>
                  <p className="text-xs font-metric tabular-nums text-[#102B20]/75 mt-0.5">
                    {formatBytes(resComp.totalBytes?.baselineMean)} →{" "}
                    {formatBytes(resComp.totalBytes?.optimizedMean)}
                  </p>
                </div>
                <div className="p-3.5 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                  <p className="text-xs text-[#102B20]/70 font-bold uppercase tracking-[0.1em]">
                    Load Time Change
                  </p>
                  <p className="font-metric tabular-nums text-xl font-semibold text-[#102B20] mt-1">
                    {formatDeltaPct(perfComp.pageLoadTimeMs?.percentageReduction, false)}
                  </p>
                  <p className="text-xs font-metric tabular-nums text-[#102B20]/75 mt-0.5">
                    {formatNumber(perfComp.pageLoadTimeMs?.baselineMean, 0)} ms →{" "}
                    {formatNumber(perfComp.pageLoadTimeMs?.optimizedMean, 0)} ms
                  </p>
                </div>
                <div className="p-3.5 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
                  <p className="text-xs text-[#102B20]/70 font-bold uppercase tracking-[0.1em]">
                    CO2 Saved Per Visit
                  </p>
                  <p className="font-metric tabular-nums text-xl font-semibold text-[#1E4A36] mt-1">
                    {formatDeltaPct(sustComp.co2EstimateGrams?.percentageReduction, false)}
                  </p>
                  <p className="text-xs text-[#102B20]/75 mt-0.5">
                    Verified across {activeExperiment.repetitions} test runs
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto border-2 border-[#102B20] rounded-none">
              <table className="min-w-full text-sm">
                <thead className="bg-[#123024] text-[#FAF8F3] text-xs font-bold tracking-[0.12em] uppercase border-b-2 border-[#102B20]">
                  <tr>
                    <th className="py-2 px-3 text-left">Metric</th>
                    <th className="py-2 px-3 text-left">Provenance</th>
                    <th className="py-2 px-3 text-right">Baseline Mean</th>
                    <th className="py-2 px-3 text-right">Optimized Mean</th>
                    <th className="py-2 px-3 text-right">Delta / Reduction</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-[#102B20]">
                  {comparisonRows.map((row) => (
                    <tr key={row.label} className="bg-[#FAF8F3]">
                      <td className="py-2 px-3 font-medium text-[#102B20]">{row.label}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`text-xs font-bold tracking-[0.08em] uppercase px-2 py-0.5 rounded-none border-2 ${row.provenance === "MEASURED"
                              ? "bg-[#123024] text-[#6EE7B7] border-[#102B20]"
                              : "bg-[#F2EFE7] text-[#102B20] border-[#102B20]"
                            }`}
                        >
                          {row.provenance}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-metric tabular-nums text-right text-[#102B20]">
                        {row.base}
                      </td>
                      <td className="py-2 px-3 font-metric tabular-nums text-right text-[#102B20]">
                        {row.opt}
                      </td>
                      <td className="py-2 px-3 font-metric tabular-nums text-right font-semibold text-[#1E4A36]">
                        {formatDeltaPct(row.pct, Boolean(row.isHigherBetter))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <section className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-none p-5 space-y-3">
        <h2 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
          Saved Validation Experiments ({experiments.length})
        </h2>
        {loading ? (
          <p className="text-sm text-[#102B20]/70">Loading experiments...</p>
        ) : experiments.length === 0 ? (
          <p className="text-sm text-[#102B20]/75">
            No validation experiments recorded yet. Run Module 3 optimization first, then run an experiment above.
          </p>
        ) : (
          <div className="overflow-x-auto border-2 border-[#102B20] rounded-none">
            <table className="min-w-full text-sm">
              <thead className="bg-[#123024] text-[#FAF8F3] text-xs font-bold tracking-[0.12em] uppercase border-b-2 border-[#102B20]">
                <tr>
                  <th className="py-2 px-3 text-left">ID</th>
                  <th className="py-2 px-3 text-left">Name</th>
                  <th className="py-2 px-3 text-right">Reps</th>
                  <th className="py-2 px-3 text-right">Bytes Reduction</th>
                  <th className="py-2 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-[#102B20]">
                {experiments.map((exp) => (
                  <tr key={exp.id} className="bg-[#FAF8F3]">
                    <td className="py-2 px-3 font-metric tabular-nums font-semibold text-[#102B20]">
                      #{exp.id}
                    </td>
                    <td className="py-2 px-3 text-[#102B20]">{exp.experimentName}</td>
                    <td className="py-2 px-3 font-metric tabular-nums text-right text-[#102B20]">
                      {exp.repetitions}
                    </td>
                    <td className="py-2 px-3 font-metric tabular-nums text-right text-[#102B20]">
                      {exp.comparison?.resources?.totalBytes?.percentageReduction != null
                        ? `${exp.comparison.resources.totalBytes.percentageReduction}%`
                        : "—"}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSelectExperiment(exp.id)}
                        className="text-[#102B20] font-semibold underline"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
