import api from "./api";

export const API_BASE_URL = (
  process.env.REACT_APP_API_URL ||
  process.env.REACT_APP_API_BASE_URL ||
  ""
).replace(/\/+$/, "");

// =============================================================================
// Module 1: AI Sustainability Agent (/api/v2/agent)
// =============================================================================
export async function analyzeWithAgent({ analysisId, scanData, forceRefresh = false }) {
  const { data } = await api.post("/api/v2/agent/analyze", {
    analysisId,
    scanData,
    forceRefresh,
  });
  return data;
}

export async function getAgentReports(limit = 20) {
  const { data } = await api.get("/api/v2/agent/reports", { params: { limit } });
  return data?.reports || [];
}

export async function getAgentReportByAnalysis(analysisId) {
  const { data } = await api.get(`/api/v2/agent/reports/${analysisId}`);
  return data?.report || null;
}

// =============================================================================
// Module 2: What-if Optimization Simulator (/api/v2/simulations)
// =============================================================================
export async function getSimulationScenarios() {
  const { data } = await api.get("/api/v2/simulations/scenarios");
  return data?.scenarios || {};
}

export async function previewSimulation(payload) {
  const { data } = await api.post("/api/v2/simulations/preview", payload);
  return data;
}

export async function saveSimulation(payload) {
  const { data } = await api.post("/api/v2/simulations", payload);
  return data;
}

export async function getSavedSimulations(limit = 25) {
  const { data } = await api.get("/api/v2/simulations", { params: { limit } });
  return data?.simulations || [];
}

export async function getSimulationById(id) {
  const { data } = await api.get(`/api/v2/simulations/${id}`);
  return data?.simulation || null;
}

// =============================================================================
// Module 3: Actual Website Optimization (/api/v2/optimization)
// =============================================================================
export async function getControlledSiteStatus(runId = null) {
  const params = runId ? { runId } : {};
  const { data } = await api.get("/api/v2/optimization/site-status", { params });
  return data?.site || null;
}

export async function runControlledOptimization(options) {
  const { data } = await api.post("/api/v2/optimization/run", options);
  if (!data?.run) return null;
  return {
    ...data.run,
    persisted: data.persisted !== false,
    persistenceError: data.persistenceError || null,
  };
}

export async function getOptimizationRuns(limit = 20) {
  const { data } = await api.get("/api/v2/optimization/runs", { params: { limit } });
  return data?.runs || [];
}

export async function getOptimizationRunById(id) {
  const { data } = await api.get(`/api/v2/optimization/runs/${id}`);
  return data?.run || null;
}

export async function measureControlledSitesBrowser(runId = null) {
  const payload = runId ? { runId } : {};
  const { data } = await api.post("/api/v2/optimization/measure-browser", payload);
  return data?.measurements
    ? {
        ...data.measurements,
        runId: data.runId || null,
        persisted: Boolean(data.persisted),
        persistenceError: data.persistenceError || null,
      }
    : null;
}

export async function uploadOptimizationZip(file, metadata = {}) {
  const formData = new FormData();
  formData.append("file", file);
  const parsedAnalysisId = Number(metadata?.analysisId);
  if (Number.isInteger(parsedAnalysisId) && parsedAnalysisId > 0) {
    formData.append("analysisId", String(parsedAnalysisId));
  }
  if (typeof metadata?.targetUrl === "string" && metadata.targetUrl.trim()) {
    formData.append("targetUrl", metadata.targetUrl.trim());
  }
  const { data } = await api.post("/api/v2/optimization/upload-zip", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return {
    run: data?.run || null,
    beforeAudit:
      data?.beforeAudit ||
      data?.run?.beforeAudit ||
      data?.run?.summary?.beforeAudit ||
      null,
    afterAudit:
      data?.afterAudit ||
      data?.run?.afterAudit ||
      data?.run?.summary?.afterAudit ||
      null,
    dashboardAudit:
      data?.dashboardAudit ||
      data?.run?.dashboardAudit ||
      data?.run?.summary?.dashboardAudit ||
      null,
    persisted: data?.persisted !== false,
    persistenceError: data?.persistenceError || null,
  };
}

export async function downloadOptimizedZip(runId) {
  const response = await api.get(`/api/v2/optimization/runs/${runId}/download`, {
    responseType: "blob",
  });
  const url = window.URL.createObjectURL(response.data);
  const a = document.createElement("a");
  a.href = url;
  a.download = `carbonlens-optimized-${runId}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

// =============================================================================
// Module 4: Before-and-After Validation (/api/v2/validation)
// =============================================================================
export async function runValidation({
  repetitions = 3,
  experimentName = "Controlled Website Before-and-After Validation",
  optimizationRunId = null,
}) {
  const { data } = await api.post("/api/v2/validation/run", {
    repetitions,
    experimentName,
    optimizationRunId: optimizationRunId || null,
  });
  return {
    experiment: data?.experiment || null,
    persisted: data?.persisted !== false,
    persistenceError: data?.persistenceError || null,
  };
}

export async function getValidationExperiments(limit = 20) {
  const { data } = await api.get("/api/v2/validation/experiments", { params: { limit } });
  return data?.experiments || [];
}

export async function getValidationExperimentById(id) {
  const { data } = await api.get(`/api/v2/validation/experiments/${id}`);
  return data?.experiment || null;
}

export async function exportValidationExperiment(id, format = "json") {
  const response = await api.get(`/api/v2/validation/experiments/${id}/export`, {
    params: { format },
    responseType: "blob",
  });
  return response.data;
}

// =============================================================================
// Module 5: CatBoost ML Predictor (/api/v2/ml)
// =============================================================================
export async function getMlStatus() {
  const { data } = await api.get("/api/v2/ml/status");
  return data;
}

export async function extractMlFeatures(analysisId) {
  const { data } = await api.post("/api/v2/ml/extract-features", { analysisId });
  return data;
}

export async function predictMlCarbon(payload) {
  const { data } = await api.post("/api/v2/ml/predict", payload);
  return data;
}

export async function trainMlModel() {
  const { data } = await api.post("/api/v2/ml/train");
  return data;
}
