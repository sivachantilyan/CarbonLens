import React, { useEffect, useMemo, useState } from "react";

const PERFORMANCE_STEPS = [
  "Connecting to website",
  "Measuring page weight & speed",
  "Checking green hosting",
  "Calculating carbon score",
  "Opening your report",
];

const SEO_STEPS = [
  "Scanning robots.txt & sitemap",
  "Discovering pages",
  "Analyzing meta & structure",
  "Checking mobile & compliance",
  "Building SEO report",
];

function formatHost(url) {
  if (!url) return "your website";
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return url;
  }
}

export default function AnalysisLoadingOverlay({ active, mode = "performance", url = "" }) {
  const steps = mode === "seo" ? SEO_STEPS : PERFORMANCE_STEPS;
  const stepMs = mode === "seo" ? 4000 : 2500;

  const [currentStep, setCurrentStep] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const host = useMemo(() => formatHost(url), [url]);

  useEffect(() => {
    if (!active) {
      setCurrentStep(0);
      setElapsedSeconds(0);
      return;
    }

    const stepTimer = setInterval(() => {
      setCurrentStep((prev) => Math.min(prev + 1, steps.length - 1));
    }, stepMs);

    const elapsedTimer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => {
      clearInterval(stepTimer);
      clearInterval(elapsedTimer);
    };
  }, [active, stepMs, steps.length]);

  if (!active) return null;

  const progress = Math.round(((currentStep + 1) / steps.length) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2118]/80 px-4"
      role="dialog"
      aria-modal="true"
      aria-busy="true"
      aria-label={mode === "seo" ? "SEO audit in progress" : "Analysis in progress"}
    >
      <div className="rounded-none bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] max-w-md w-full p-6 space-y-5">
        <div className="flex items-center gap-4 border-b-2 border-[#102B20] pb-4">
          <div
            className="h-11 w-11 rounded-none border-2 border-[#102B20] bg-[#123024] flex items-center justify-center shrink-0"
            aria-hidden
          >
            <span className="h-4 w-4 rounded-none border-2 border-[#6EE7B7] border-t-transparent animate-spin" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#1E4A36]">
              {mode === "seo" ? "SEO Crawler Pipeline" : "Live Browser Audit"}
            </p>
            <p className="font-display text-lg font-normal text-[#102B20] leading-snug">
              {mode === "seo" ? "Running SEO audit" : "Analyzing website"}
            </p>
            <p className="font-metric text-xs text-[#102B20]/75 truncate">{host}</p>
          </div>
        </div>

        <div>
          <div className="flex justify-between items-center text-xs font-bold tracking-[0.12em] uppercase text-[#102B20] mb-2">
            <span className="font-metric tabular-nums">
              Step {currentStep + 1} of {steps.length}
            </span>
            <span className="font-metric tabular-nums">{progress}%</span>
          </div>
          <div className="h-2 rounded-none bg-[#E4DFD3] overflow-hidden">
            <div
              className="h-full rounded-none bg-[#102B20] transition-all duration-500 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <ul className="space-y-2">
          {steps.map((label, index) => {
            const isDone = index < currentStep;
            const isCurrent = index === currentStep;

            return (
              <li
                key={index}
                className={`flex items-start gap-2.5 text-sm transition-colors ${
                  isCurrent
                    ? "text-[#102B20] font-semibold"
                    : isDone
                      ? "text-[#1E4A36]"
                      : "text-[#102B20]/40"
                }`}
              >
                <span
                  className={`mt-0.5 shrink-0 font-metric text-xs font-bold ${
                    isDone
                      ? "text-[#1E4A36]"
                      : isCurrent
                        ? "text-[#102B20]"
                        : "text-[#102B20]/30"
                  }`}
                  aria-hidden
                >
                  {isDone ? "✓" : isCurrent ? "→" : "·"}
                </span>
                <span>{label}</span>
              </li>
            );
          })}
        </ul>

        <div className="border-t-2 border-[#102B20] pt-3 flex items-center justify-between gap-2 text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]/80">
          <span>
            Elapsed:{" "}
            <span className="font-metric tabular-nums text-[#102B20]">{elapsedSeconds}s</span>
          </span>
          <span className="text-[11px] font-medium tracking-[0.06em] uppercase text-[#102B20]/70">
            Measuring live browser telemetry
          </span>
        </div>
      </div>
    </div>
  );
}
