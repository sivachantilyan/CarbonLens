import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

const STORAGE_KEY = "carbonlens_active_scan";
const ActiveScanContext = createContext(null);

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

  const setActiveScan = useCallback((entry) => {
    const normalized = normalizeScanEntry(entry);
    if (!normalized) return;
    setActiveScanState((prev) => {
      if (
        prev &&
        prev.id === normalized.id &&
        prev.url === normalized.url &&
        prev.score === normalized.score
      ) {
        return prev;
      }
      return normalized;
    });
  }, []);

  const clearActiveScan = useCallback(() => {
    setActiveScanState(null);
  }, []);

  return (
    <ActiveScanContext.Provider
      value={{
        activeScan,
        setActiveScan,
        clearActiveScan,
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
