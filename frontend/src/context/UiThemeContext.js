import React, { createContext, useContext, useEffect, useState } from "react";

const STORAGE_KEY = "carbonlens_ui_theme";
const UiThemeContext = createContext(null);

function normalizeTheme(value) {
  return value === "mozilla" ? "mozilla" : "classic";
}

export function UiThemeProvider({ children }) {
  const [uiTheme, setUiThemeState] = useState(() => {
    try {
      const saved = normalizeTheme(localStorage.getItem(STORAGE_KEY));
      if (typeof document !== "undefined") {
        document.documentElement.setAttribute("data-ui-theme", saved);
      }
      return saved;
    } catch {
      return "classic";
    }
  });

  useEffect(() => {
    const normalized = normalizeTheme(uiTheme);
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-ui-theme", normalized);
    }
    try {
      localStorage.setItem(STORAGE_KEY, normalized);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [uiTheme]);

  const setUiTheme = (next) => {
    setUiThemeState(normalizeTheme(next));
  };

  const toggleUiTheme = () => {
    setUiThemeState((prev) => (prev === "mozilla" ? "classic" : "mozilla"));
  };

  return (
    <UiThemeContext.Provider
      value={{
        uiTheme,
        isClassic: uiTheme === "classic",
        isMozilla: uiTheme === "mozilla",
        setUiTheme,
        toggleUiTheme,
      }}
    >
      {children}
    </UiThemeContext.Provider>
  );
}

export function useUiTheme() {
  const ctx = useContext(UiThemeContext);
  if (!ctx) {
    throw new Error("useUiTheme must be used inside UiThemeProvider");
  }
  return ctx;
}
