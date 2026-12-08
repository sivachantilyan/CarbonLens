import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

const STORAGE_KEY = "carbonlens_active_scan";
const OPT_RUN_STORAGE_KEY = "carbonlens_active_optimization_run_id";
const ActiveScanContext = createContext(null);

const GENERIC_MATCH_TOKENS = new Set([
  "site",
  "sample",
  "test",
  "demo",
  "localhost",
  "web",
  "app",
  "home",
  "index",
  "build",
  "dist",
  "www",
]);

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeOptimizationRunId(raw) {
  if (raw === null || raw === undefined || raw === "") return null;
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return String(num);
}

export function doesOptimizationRunMatchScan(run, scan) {
  if (!run || !scan || run.status === "FAILED") return false;

  const linkedAnalysisId =
    run.selectedOperations?.analysisId ?? run.summary?.analysisId ?? null;
  if (linkedAnalysisId != null && String(linkedAnalysisId) === String(scan.id)) {
    return true;
  }

  const activeHost = extractHostnameLabel(scan.url).toLowerCase();
  if (!activeHost || activeHost === "site") return false;

  const linkedUrl = run.selectedOperations?.targetUrl || run.summary?.targetUrl;
  if (linkedUrl) {
    const runHost = extractHostnameLabel(linkedUrl).toLowerCase();
    if (runHost && runHost === activeHost) return true;
  }

  const rawName = String(
    run.siteName ||
      run.selectedOperations?.originalFilename ||
      run.summary?.originalFilename ||
      ""
  )
    .toLowerCase()
    .replace(/\.zip$/i, "")
    .trim();

  if (!rawName) return false;

  const dashedHost = activeHost.replace(/\./g, "-");
  const underscoredHost = activeHost.replace(/\./g, "_");
  if (
    rawName === activeHost ||
    rawName.includes(activeHost) ||
    rawName.includes(dashedHost) ||
    rawName.includes(underscoredHost)
  ) {
    return true;
  }

  const primaryLabel = activeHost.split(".")[0] || "";
  if (primaryLabel.length >= 4 && !GENERIC_MATCH_TOKENS.has(primaryLabel)) {
    const tokenPattern = new RegExp(
      `(^|[^a-z0-9])${escapeRegExp(primaryLabel)}([^a-z0-9]|$)`
    );
    if (tokenPattern.test(rawName)) {
      return true;
    }
  }

  return false;
}

export function findMatchingOptimizationRun(runs, scan) {
  if (!Array.isArray(runs) || !scan) return null;
  return runs.find((run) => doesOptimizationRunMatchScan(run, scan)) || null;
}

export function parseScoreNumber(raw) {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? Math.round(raw) : null;
  }
  const match = String(raw).match(/(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) ? Math.round(num) : null;
}

export function extractHostnameLabel(url) {
  if (!url) return "site";
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return String(url).replace(/^(https?:\/\/)?(www\.)?/i, "").split("/")[0] || "site";
  }
}

function normalizeScanEntry(entry) {
  if (!entry || !entry.id) return null;
  const id = String(entry.id).trim();
  if (!id) return null;
  return {
    id,
    url: String(entry.url || ""),
    score: parseScoreNumber(entry.score),
  };
}

export function ActiveScanProvider({ children }) {
  const [activeScan, setActiveScanState] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return normalizeScanEntry(JSON.parse(raw));
    } catch {
      return null;
    }
  });

  const [activeOptimizationRunId, setActiveOptimizationRunIdState] = useState(() => {
    try {
      return normalizeOptimizationRunId(sessionStorage.getItem(OPT_RUN_STORAGE_KEY));
    } catch {
      return null;
    }
  });
  const activeScanRef = useRef(activeScan);
  activeScanRef.current = activeScan;

  useEffect(() => {
    try {
      if (activeScan) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(activeScan));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [activeScan]);

  useEffect(() => {
    try {
      if (activeOptimizationRunId) {
        sessionStorage.setItem(OPT_RUN_STORAGE_KEY, String(activeOptimizationRunId));
      } else {
        sessionStorage.removeItem(OPT_RUN_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [activeOptimizationRunId]);

  const setActiveScan = useCallback((entry) => {
    const normalized = normalizeScanEntry(entry);
    if (!normalized) return;
    const prev = activeScanRef.current;
    if (
      prev &&
      prev.id === normalized.id &&
      prev.url === normalized.url &&
      prev.score === normalized.score
    ) {
      return;
    }
    if (!prev || prev.id !== normalized.id) {
      setActiveOptimizationRunIdState(null);
    }
    setActiveScanState(normalized);
  }, []);

  const clearActiveScan = useCallback(() => {
    setActiveScanState(null);
    setActiveOptimizationRunIdState(null);
  }, []);

  const setActiveOptimizationRunId = useCallback((runId) => {
    const normalized = normalizeOptimizationRunId(runId);
    setActiveOptimizationRunIdState(normalized);
  }, []);

  const clearActiveOptimizationRunId = useCallback(() => {
    setActiveOptimizationRunIdState(null);
  }, []);

  return (
    <ActiveScanContext.Provider
      value={{
        activeScan,
        setActiveScan,
        clearActiveScan,
        activeOptimizationRunId,
        setActiveOptimizationRunId,
        clearActiveOptimizationRunId,
      }}
    >
      {children}
    </ActiveScanContext.Provider>
  );
}

export function useActiveScan() {
  const ctx = useContext(ActiveScanContext);
  if (!ctx) {
    throw new Error("useActiveScan must be used inside ActiveScanProvider");
  }
  return ctx;
}
