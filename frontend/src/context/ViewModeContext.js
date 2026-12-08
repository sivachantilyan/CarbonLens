import React, { createContext, useContext, useEffect, useState } from "react";

const STORAGE_KEY = "carbonlens_view_mode";
const ViewModeContext = createContext(null);

export function ViewModeProvider({ children }) {
  const [viewMode, setViewModeState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === "detailed" ? "detailed" : "simple";
    } catch {
      return "simple";
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, viewMode);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [viewMode]);

  const setViewMode = (next) => {
    setViewModeState(next === "detailed" ? "detailed" : "simple");
  };

  const toggleViewMode = () => {
    setViewModeState((prev) => (prev === "simple" ? "detailed" : "simple"));
  };

  return (
    <ViewModeContext.Provider
      value={{
        viewMode,
        isSimple: viewMode === "simple",
        isDetailed: viewMode === "detailed",
        setViewMode,
        toggleViewMode,
      }}
    >
      {children}
    </ViewModeContext.Provider>
  );
}

export function useViewMode() {
  const ctx = useContext(ViewModeContext);
  if (!ctx) {
    throw new Error("useViewMode must be used inside ViewModeProvider");
  }
  return ctx;
}
