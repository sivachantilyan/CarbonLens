import React, { useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useViewMode } from "../context/ViewModeContext";
import { useUiTheme } from "../context/UiThemeContext";
import { extractHostnameLabel, useActiveScan } from "../context/ActiveScanContext";

function desktopNavLinkClass({ isActive }) {
  return `py-1 border-b-2 text-xs font-semibold tracking-[0.1em] uppercase whitespace-nowrap transition-colors ${
    isActive
      ? "border-[#6EE7B7] text-[#FAF8F3]"
      : "border-transparent text-[#FAF8F3]/75 hover:text-[#FAF8F3]"
  }`;
}

function mobileNavLinkClass({ isActive }) {
  return `block px-3 py-2 border-l-2 text-xs font-semibold tracking-[0.1em] uppercase whitespace-nowrap transition-colors ${
    isActive
      ? "border-[#6EE7B7] bg-[#123024] text-[#FAF8F3]"
      : "border-transparent text-[#FAF8F3]/75 hover:text-[#FAF8F3] hover:bg-[#123024]/60"
  }`;
}

export default function Navbar() {
  const { isAuthenticated, user, logout } = useAuth();
  const { viewMode, setViewMode } = useViewMode();
  const { uiTheme, isMozilla, setUiTheme } = useUiTheme();
  const { activeScan, clearActiveScan } = useActiveScan();

  const renderThemeToggle = (ariaLabel = "UI theme") => (
    <div
      className="inline-flex items-center border border-[#285943] bg-[#123024] rounded-none whitespace-nowrap"
      role="group"
      aria-label={ariaLabel}
    >
      <button
        type="button"
        onClick={() => setUiTheme("classic")}
        className={`text-[11px] font-bold tracking-wider uppercase px-2.5 py-1 whitespace-nowrap rounded-none transition-colors ${
          uiTheme === "classic"
            ? "bg-[#FAF8F3] text-[#0B2118]"
            : "text-[#FAF8F3]/75 hover:text-[#FAF8F3]"
        }`}
      >
        CLASSIC
      </button>
      <button
        type="button"
        onClick={() => setUiTheme("mozilla")}
        className={`text-[11px] font-bold tracking-wider uppercase px-2.5 py-1 whitespace-nowrap rounded-none transition-colors ${
          uiTheme === "mozilla"
            ? isMozilla
              ? "bg-[#00D230] text-[#161616]"
              : "bg-[#FAF8F3] text-[#0B2118]"
            : "text-[#FAF8F3]/75 hover:text-[#FAF8F3]"
        }`}
      >
        MOZILLA
      </button>
    </div>
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    setMobileOpen(false);
    clearActiveScan();
    await logout();
    navigate("/login");
  };

  const dashboardTarget = activeScan?.id
    ? `/dashboard?analysisId=${activeScan.id}`
    : "/dashboard";
  const activeHostname = activeScan?.url
    ? extractHostnameLabel(activeScan.url)
    : "site";

  const currentSearch = new URLSearchParams(location.search);
  const isViewingActiveScanOnDashboard =
    Boolean(activeScan?.id) &&
    location.pathname === "/dashboard" &&
    String(currentSearch.get("analysisId") || "") === String(activeScan.id);

  const showActivePill = Boolean(activeScan?.id) && !isViewingActiveScanOnDashboard;
  const userEmail = user?.email || "Account";
  const userInitial = String(userEmail).trim().charAt(0).toUpperCase() || "U";

  const navItems = [
    { to: dashboardTarget, label: "DASHBOARD" },
    { to: "/simulator", label: "SIMULATOR" },
    { to: "/agent", label: "AGENT" },
    { to: "/optimization", label: "OPTIMIZER" },
    { to: "/validation", label: "VALIDATION" },
    { to: "/ml", label: "ML" },
  ];

  return (
    <header className="cl-navbar sticky top-0 z-40 bg-[#0B2118] border-b-2 border-[#1E4A36]">
      <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-4 flex-nowrap">
        {/* Left/Center: Brand Mark + 6 Concise Module Links */}
        <div className="flex items-center gap-7 min-w-0 flex-nowrap">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2.5 shrink-0 whitespace-nowrap"
          >
            <span className="w-7 h-7 rounded-none bg-[#FAF8F3] text-[#0B2118] grid place-items-center font-display font-bold text-sm">
              C
            </span>
            <span className="text-sm font-bold tracking-[0.14em] uppercase text-[#FAF8F3] whitespace-nowrap">
              CARBONLENS
            </span>
          </Link>

          {isAuthenticated && (
            <nav className="hidden lg:flex items-center gap-5 flex-nowrap">
              {navItems.map((item) => (
                <NavLink key={item.label} to={item.to} className={desktopNavLinkClass}>
                  {item.label}
                </NavLink>
              ))}
            </nav>
          )}
        </div>

        {/* Right: Compact Desktop Controls */}
        <div className="hidden lg:flex items-center gap-2.5 shrink-0 flex-nowrap">
          {isAuthenticated ? (
            <>
              {showActivePill && (
                <Link
                  to={`/dashboard?analysisId=${activeScan.id}`}
                  title={`Return to audit report #${activeScan.id} (${activeScan.url || activeHostname})`}
                  className="border border-[#285943] text-[#86EFAC] hover:bg-[#123024] text-[11px] font-metric px-2.5 py-1 whitespace-nowrap rounded-none transition-colors max-w-[190px] truncate"
                >
                  #{activeScan.id} · {activeHostname} ↗
                </Link>
              )}

              <div
                className="inline-flex items-center border border-[#285943] bg-[#123024] rounded-none whitespace-nowrap"
                role="group"
                aria-label="Global view mode"
              >
                <button
                  type="button"
                  onClick={() => setViewMode("simple")}
                  className={`text-[11px] font-bold tracking-wider uppercase px-2.5 py-1 whitespace-nowrap rounded-none transition-colors ${
                    viewMode === "simple"
                      ? "bg-[#FAF8F3] text-[#0B2118]"
                      : "text-[#FAF8F3]/75 hover:text-[#FAF8F3]"
                  }`}
                >
                  SIMPLE
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("detailed")}
                  className={`text-[11px] font-bold tracking-wider uppercase px-2.5 py-1 whitespace-nowrap rounded-none transition-colors ${
                    viewMode === "detailed"
                      ? "bg-[#FAF8F3] text-[#0B2118]"
                      : "text-[#FAF8F3]/75 hover:text-[#FAF8F3]"
                  }`}
                >
                  DETAILED
                </button>
              </div>

              {renderThemeToggle("UI theme")}

              <span
                title={userEmail}
                aria-label={`Signed in as ${userEmail}`}
                className="w-7 h-7 border border-[#285943] bg-[#123024] text-[#FAF8F3] grid place-items-center text-[11px] font-bold font-metric uppercase whitespace-nowrap rounded-none cursor-default"
              >
                {userInitial}
              </span>

              <button
                type="button"
                onClick={handleLogout}
                className="border border-[#285943] text-[#FAF8F3] hover:bg-[#FAF8F3] hover:text-[#0B2118] text-[11px] font-bold tracking-[0.1em] uppercase px-3 py-1 whitespace-nowrap rounded-none transition-colors"
              >
                LOGOUT
              </button>
            </>
          ) : (
            <>
              {renderThemeToggle("UI theme")}
              <Link
                to="/login"
                className="px-3 py-1 text-xs font-semibold tracking-[0.1em] uppercase text-[#FAF8F3]/80 hover:text-[#FAF8F3] whitespace-nowrap"
              >
                Sign In
              </Link>
              <Link
                to="/dashboard"
                className="px-3 py-1 border border-[#FAF8F3] bg-[#FAF8F3] text-[#0B2118] hover:bg-[#EAE4D7] text-[11px] font-bold tracking-[0.1em] uppercase whitespace-nowrap rounded-none transition-colors"
              >
                Open Dashboard
              </Link>
            </>
          )}
        </div>

        {/* Mobile Toggle (< lg) */}
        <div className="flex lg:hidden items-center gap-2 shrink-0 flex-nowrap">
          {isAuthenticated ? (
            <>
              {showActivePill && (
                <Link
                  to={`/dashboard?analysisId=${activeScan.id}`}
                  onClick={() => setMobileOpen(false)}
                  className="border border-[#285943] text-[#86EFAC] text-[11px] font-metric px-2 py-1 whitespace-nowrap rounded-none max-w-[140px] truncate"
                >
                  #{activeScan.id} · {activeHostname} ↗
                </Link>
              )}
              <button
                type="button"
                onClick={() => setMobileOpen((prev) => !prev)}
                aria-expanded={mobileOpen}
                aria-label="Toggle navigation menu"
                className="border border-[#285943] text-[#FAF8F3] hover:bg-[#123024] text-[11px] font-bold tracking-[0.1em] uppercase px-3 py-1 whitespace-nowrap rounded-none"
              >
                {mobileOpen ? "CLOSE" : "MENU"}
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="px-2.5 py-1 text-[11px] font-semibold tracking-[0.1em] uppercase text-[#FAF8F3]/80 hover:text-[#FAF8F3] whitespace-nowrap"
              >
                Sign In
              </Link>
              <Link
                to="/dashboard"
                className="px-2.5 py-1 border border-[#FAF8F3] bg-[#FAF8F3] text-[#0B2118] text-[11px] font-bold tracking-[0.1em] uppercase whitespace-nowrap rounded-none"
              >
                Dashboard
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Collapsible Mobile Drawer (< lg) */}
      {isAuthenticated && mobileOpen && (
        <div className="cl-navbar-drawer lg:hidden border-t border-[#1E4A36] bg-[#0B2118] px-6 py-4 space-y-4">
          <nav className="grid grid-cols-2 gap-1.5">
            {navItems.map((item) => (
              <NavLink
                key={item.label}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={mobileNavLinkClass}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#1E4A36]">
            <div
              className="inline-flex items-center border border-[#285943] bg-[#123024] rounded-none"
              role="group"
              aria-label="Mobile view mode"
            >
              <button
                type="button"
                onClick={() => setViewMode("simple")}
                className={`text-[11px] font-bold tracking-wider uppercase px-2.5 py-1 whitespace-nowrap rounded-none ${
                  viewMode === "simple"
                    ? "bg-[#FAF8F3] text-[#0B2118]"
                    : "text-[#FAF8F3]/75"
                }`}
              >
                SIMPLE
              </button>
              <button
                type="button"
                onClick={() => setViewMode("detailed")}
                className={`text-[11px] font-bold tracking-wider uppercase px-2.5 py-1 whitespace-nowrap rounded-none ${
                  viewMode === "detailed"
                    ? "bg-[#FAF8F3] text-[#0B2118]"
                    : "text-[#FAF8F3]/75"
                }`}
              >
                DETAILED
              </button>
            </div>

            {renderThemeToggle("Mobile UI theme")}

            <div className="flex items-center gap-2.5">
              <span className="text-xs font-metric text-[#FAF8F3]/75 truncate max-w-[160px]">
                {userEmail}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="border border-[#285943] text-[#FAF8F3] hover:bg-[#FAF8F3] hover:text-[#0B2118] text-[11px] font-bold tracking-[0.1em] uppercase px-3 py-1 whitespace-nowrap rounded-none"
              >
                LOGOUT
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
