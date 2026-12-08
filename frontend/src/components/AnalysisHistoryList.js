import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getAnalysisHistory } from "../services/analysisService";

function formatWhen(dateValue) {
  if (!dateValue) return "";
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function shortUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function HistoryItemContent({ item, isActive = false }) {
  return (
    <>
      <p className="font-semibold truncate">{shortUrl(item.url)}</p>
      <p
        className={`text-[11px] font-metric truncate ${
          isActive ? "text-[#FAF8F3]/80" : "text-[#102B20]/70"
        }`}
      >
        #{item.id} · {item.url}
      </p>
      <p
        className={`text-[11px] font-metric tabular-nums mt-0.5 ${
          isActive ? "text-[#6EE7B7]" : "text-[#102B20]/65"
        }`}
      >
        {formatWhen(item.createdAt)}
        {item.carbonScore != null ? ` · Score ${item.carbonScore}/100` : ""}
        {item.hasSeo ? " · SEO" : ""}
        {item.isLegacy ? " · Limited" : ""}
      </p>
    </>
  );
}

export default function AnalysisHistoryList({
  activeAnalysisId,
  refreshKey = 0,
  variant = "sidebar",
  onSelectAnalysis = null,
}) {
  const navigate = useNavigate();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const isHorizontal = variant === "horizontal";

  useEffect(() => {
    let cancelled = false;

    async function loadHistory() {
      setLoading(true);
      setError("");
      try {
        const data = await getAnalysisHistory();
        if (!cancelled) {
          setHistory(Array.isArray(data?.history) ? data.history : []);
        }
      } catch (err) {
        if (!cancelled) {
          const status = err?.response?.status;
          if (status === 404) {
            setError(
              "History API not found. Restart the backend server and refresh this page."
            );
          } else {
            setError(
              err?.response?.data?.error ||
                err?.message ||
                "Could not load history."
            );
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadHistory();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const handleOpen = (id) => {
    if (onSelectAnalysis) {
      onSelectAnalysis(id);
    } else {
      navigate(`/dashboard?analysisId=${id}`);
    }
  };

  const heading = isHorizontal ? "Recent Analyses" : "Recent Analyses";
  const headingClass = isHorizontal
    ? "text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]"
    : "text-[11px] font-bold tracking-[0.12em] uppercase text-[#526058] mb-2";

  return (
    <div
      className={
        isHorizontal
          ? "space-y-4"
          : "mt-2 px-4 py-3 border-t border-[#D8D2C5]"
      }
    >
      <h2 className={headingClass}>{heading}</h2>

      {loading && (
        <p className={`text-[#102B20]/70 ${isHorizontal ? "text-sm" : "text-xs"}`}>
          Loading history...
        </p>
      )}

      {!loading && error && (
        <p className={`text-[#991B1B] ${isHorizontal ? "text-sm" : "text-xs"}`}>
          {error}
        </p>
      )}

      {!loading && !error && history.length === 0 && (
        <p className={`text-[#102B20]/70 ${isHorizontal ? "text-sm" : "text-xs"}`}>
          No saved analyses yet.
        </p>
      )}

      {!loading && !error && history.length > 0 && isHorizontal && (
        <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
          {history.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleOpen(item.id)}
              className="min-w-[230px] max-w-[270px] shrink-0 text-left rounded-none px-4 py-3 text-sm border-2 border-[#102B20] bg-[#FAF8F3] text-[#102B20] hover:bg-[#123024] hover:text-[#FAF8F3] transition-colors group"
            >
              <p className="font-semibold truncate">{shortUrl(item.url)}</p>
              <p className="text-[11px] font-metric truncate text-[#102B20]/70 group-hover:text-[#FAF8F3]/80">
                #{item.id} · {item.url}
              </p>
              <p className="text-[11px] font-metric tabular-nums mt-0.5 text-[#102B20]/65 group-hover:text-[#6EE7B7]">
                {formatWhen(item.createdAt)}
                {item.carbonScore != null ? ` · Score ${item.carbonScore}/100` : ""}
                {item.hasSeo ? " · SEO" : ""}
              </p>
            </button>
          ))}
        </div>
      )}

      {!loading && !error && history.length > 0 && !isHorizontal && (
        <ul className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
          {history.map((item) => {
            const isActive = String(item.id) === String(activeAnalysisId);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => handleOpen(item.id)}
                  className={`w-full text-left rounded-none px-2.5 py-2 text-sm border-2 transition-colors ${
                    isActive
                      ? "bg-[#123024] text-[#FAF8F3] border-[#102B20]"
                      : "bg-[#FAF8F3] text-[#102B20] border-transparent hover:border-[#102B20] hover:bg-[#F2EFE7]"
                  }`}
                >
                  <HistoryItemContent item={item} isActive={isActive} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
