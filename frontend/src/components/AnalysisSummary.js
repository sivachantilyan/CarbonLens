import React from "react";
import AssetBreakdownChart from "./charts/AssetBreakdownChart";
import PerformanceScoreDonut from "./charts/PerformanceScoreDonut";
import PerformanceWaterfallChart from "./charts/PerformanceWaterfallChart";
import { useViewMode } from "../context/ViewModeContext";
import {
  describeCarbonImpact,
  describeEcoScore,
  describePageWeight,
  translateAssetCategory,
} from "../utils/plainEnglishHelpers";

const DEFAULT_GREEN_DIRECTORY_URL =
  "https://www.thegreenwebfoundation.org/tools/directory/";

const DEFAULT_VERIFIED_GREEN_PROVIDERS = [
  {
    name: "Google Cloud Platform",
    tier: "Cloud & Edge",
    credential: "100% renewable energy match",
    url: "https://cloud.google.com/sustainability",
  },
  {
    name: "Cloudflare Pages / Workers",
    tier: "Cloud & Edge",
    credential: "Carbon-neutral global edge",
    url: "https://www.cloudflare.com/impact/",
  },
  {
    name: "GreenGeeks",
    tier: "Managed & Shared Hosting",
    credential: "300% renewable energy match",
    url: "https://www.greengeeks.com/",
  },
  {
    name: "Kualo",
    tier: "Managed & Shared Hosting",
    credential: "100% renewable energy, Green-e certified",
    url: "https://www.kualo.com/green-hosting",
  },
  {
    name: "DreamHost",
    tier: "Managed & Shared Hosting",
    credential: "100% renewable energy / RECs",
    url: "https://www.dreamhost.com/",
  },
];

function Stat({ label, value }) {
  return (
    <div className="bg-[#FAF8F3] text-[#102B20] p-4 rounded-none border-2 border-[#102B20]">
      <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]/70">
        {label}
      </p>
      <p className="mt-1 text-lg font-semibold font-metric tabular-nums text-[#102B20] break-words">
        {value ?? "—"}
      </p>
    </div>
  );
}

function Card({ title, right, children }) {
  return (
    <div className="bg-[#FAF8F3] text-[#102B20] p-4 rounded-none border-2 border-[#102B20]">
      <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b-2 border-[#102B20]">
        <h3 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
          {title}
        </h3>
        {right}
      </div>
      {children}
    </div>
  );
}

function formatSessionStatus(status) {
  const labels = {
    PERFORMANCE_ANALYSIS_COMPLETED: "Performance analysis successful",
    SEO_AUDIT_COMPLETED: "SEO audit successful",
    CRITICAL_VECTOR_FAILURE: "Analysis failed",
    SEO_AUDIT_FAILURE: "SEO audit failed",
  };

  if (!status) return "—";
  if (labels[status]) return labels[status];

  return String(status)
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/^\w/, (char) => char.toUpperCase());
}

export default function AnalysisSummary({
  analysis,
  aiLoading = false,
  aiError = "",
  aiProvenance = "",
  onRetryAi = null,
}) {
  const { isSimple } = useViewMode();
  if (!analysis) return null;

  const host = analysis.TARGET_HOST;
  const status = formatSessionStatus(analysis.SESSION_STATUS);
  const recordId = analysis.DATABASE_RECORD_ID;

  const phase1 = analysis.PHASE_1_RAW_SOCKET_INTERCEPTION || {};
  const traffic = phase1.INTERCEPTED_TRAFFIC || {};
  const payloads = Array.isArray(phase1.EXTRACTED_PAYLOAD_SIGNATURES)
    ? phase1.EXTRACTED_PAYLOAD_SIGNATURES
    : [];

  const phase2 = analysis.PHASE_2_ENVIRONMENTAL_RECONSTRUCTION || {};
  const hosting = phase2.HOSTING_INFRASTRUCTURE || {};
  const reconstructed = phase2.RECONSTRUCTED_METRICS || {};

  const phase3 = analysis.PHASE_3_SPEED_METRICS_TRANSCRIPT || {};
  const metrics = phase3.METRICS || {};

  const suggestions = Array.isArray(analysis.AI_SUSTAINABILITY_OPTIMIZATIONS)
    ? analysis.AI_SUSTAINABILITY_OPTIMIZATIONS
    : [];

  const isTelemetryFallback =
    aiProvenance === "telemetry_fallback" ||
    /fallback/i.test(String(aiProvenance || ""));
  const provenanceLabel = isTelemetryFallback
    ? "TELEMETRY FALLBACK · Scan-Derived Advice"
    : `AI-GENERATED${aiProvenance && aiProvenance !== "gemini" ? ` · ${aiProvenance}` : " · Gemini"}`;
  const provenanceBadgeClass = isTelemetryFallback
    ? "bg-[#B45309]/10 text-[#92400E] border-2 border-[#B45309]"
    : "bg-[#123024] text-[#6EE7B7] border-2 border-[#102B20]";

  const parsedTransmittedMb = parseFloat(
    String(phase2.TOTAL_TRANSMITTED_WEIGHT || "").replace(/ MB/i, "")
  );
  const weightInfo = describePageWeight({
    bytes: analysis?.AI_METRICS_INPUT?.rawScrapedData?.totalBytes,
    mb: Number.isFinite(parsedTransmittedMb) ? parsedTransmittedMb : null,
  });
  const rawTotalBytes = analysis?.AI_METRICS_INPUT?.rawScrapedData?.totalBytes;
  const isEmptyCapture =
    analysis?.SESSION_STATUS === "EMPTY_CAPTURE" ||
    (rawTotalBytes != null && Number(rawTotalBytes) <= 0) ||
    weightInfo.formatted === "0 KB";
  const scoreInfo = describeEcoScore(
    reconstructed.CARBON_EFFICIENCY_SCORE,
    reconstructed.SUSTAINABILITY_GRADE
  );
  const carbonInfo = describeCarbonImpact(reconstructed.CO2_ESTIMATE_GRAMS, 100000);
  const hasCo2Estimate =
    reconstructed.CO2_ESTIMATE_GRAMS != null && reconstructed.CO2_ESTIMATE_GRAMS !== "";
  const co2GramsNum = hasCo2Estimate ? Number(reconstructed.CO2_ESTIMATE_GRAMS) : NaN;
  const annualCo2Kg =
    Number.isFinite(co2GramsNum) && co2GramsNum >= 0
      ? (co2GramsNum * 100000 * 12) / 1000
      : null;
  const isGreenHost = Boolean(hosting.IS_GREEN_PROVIDER);
  const savedKgPerYear =
    annualCo2Kg !== null
      ? (annualCo2Kg * (isGreenHost ? 130 / 312 : 130 / 442)).toFixed(1)
      : null;
  const greenHostingSubtitle =
    savedKgPerYear !== null
      ? isGreenHost
        ? `Already saving ~${savedKgPerYear} kg CO2/yr (29% below standard grid)`
        : `Saves ~${savedKgPerYear} kg CO2/yr (29% less) on green hosting`
      : isGreenHost
        ? "Runs on renewable energy"
        : "Moving to green hosting cuts CO2 by ~29%";

  const recommendedGreenProviders = !isGreenHost
    ? Array.isArray(hosting.RECOMMENDED_GREEN_PROVIDERS) &&
      hosting.RECOMMENDED_GREEN_PROVIDERS.length > 0
      ? hosting.RECOMMENDED_GREEN_PROVIDERS
      : DEFAULT_VERIFIED_GREEN_PROVIDERS
    : [];
  const greenDirectoryUrl =
    hosting.GREEN_DIRECTORY_URL || DEFAULT_GREEN_DIRECTORY_URL;

  const impactColor = (impact) => {
    switch ((impact || "").toUpperCase()) {
      case "HIGH":
        return "bg-[#991B1B]/10 text-[#991B1B] border-2 border-[#991B1B]";
      case "MEDIUM":
        return "bg-[#B45309]/10 text-[#92400E] border-2 border-[#B45309]";
      case "LOW":
        return "bg-[#2F6F4E]/15 text-[#102B20] border-2 border-[#1E4A36]";
      default:
        return "bg-[#F2EFE7] text-[#102B20] border-2 border-[#102B20]";
    }
  };

  if (isSimple) {
    return (
      <section className="space-y-5">
        <div id="analysis-overview" className="scroll-mt-24 bg-[#FAF8F3] p-5 rounded-none border-2 border-[#102B20] space-y-4">
          {isEmptyCapture && (
            <div className="p-4 rounded-none bg-[#991B1B]/10 border-2 border-[#991B1B] text-[#991B1B] space-y-1">
              <p className="text-xs font-bold uppercase tracking-[0.12em]">
                Blocked / Empty Capture (0 B)
              </p>
              <p className="text-sm text-[#102B20]">
                Target site blocked automated capture or returned 0 bytes. Metrics below do not represent a valid efficiency score.
              </p>
            </div>
          )}
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#1E4A36]">
              Site Health Summary
            </p>
            <h3 className="font-display text-xl font-normal text-[#102B20] mt-1">
              {isEmptyCapture
                ? "Blocked / Empty Capture (0 B) — unable to score this scan."
                : scoreInfo.summary}
            </h3>
            <p className="text-sm text-[#102B20]/75 mt-1">{weightInfo.mobileLoadNote}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
              <p className="text-xs uppercase tracking-[0.1em] text-[#102B20]/70 font-bold">Page Weight</p>
              <p className="font-metric tabular-nums text-lg font-semibold text-[#102B20] mt-1">
                {weightInfo.formatted}
              </p>
              <p className="text-xs text-[#102B20]/70 mt-0.5">{weightInfo.verdict}</p>
            </div>
            <div className="p-3.5 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
              <p className="text-xs uppercase tracking-[0.1em] text-[#102B20]/70 font-bold">
                Annual Carbon (at 100K/mo)
              </p>
              <p className="font-metric tabular-nums text-lg font-semibold text-[#102B20] mt-1">
                {carbonInfo.annualKgText}
              </p>
              <p className="text-xs text-[#102B20]/70 mt-0.5">
                Equal to ~{carbonInfo.phoneCharges.toLocaleString()} phone charges
              </p>
            </div>
            <div className="p-3.5 rounded-none bg-[#F2EFE7] border-2 border-[#102B20]">
              <p className="text-xs uppercase tracking-[0.1em] text-[#102B20]/70 font-bold">Green Hosting</p>
              <p className="font-metric tabular-nums text-lg font-semibold text-[#102B20] mt-1">
                {isGreenHost ? "Verified Green" : "Standard Grid"}
              </p>
              <p className="text-xs text-[#102B20]/70 mt-0.5">
                {greenHostingSubtitle}
              </p>
            </div>
          </div>

          {!isGreenHost && !isEmptyCapture && recommendedGreenProviders.length > 0 && (
            <details className="bg-[#F2EFE7] border-2 border-[#102B20] rounded-none p-4 group">
              <summary className="cursor-pointer list-none flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#1E4A36]">
                    Recommended Verified Green Hosting Migration Options
                  </p>
                  <p className="text-xs text-[#102B20]/75 mt-0.5">
                    {savedKgPerYear !== null
                      ? `Switching to a Green Web Foundation–verified host cuts grid intensity by ~29% (~${savedKgPerYear} kg CO2/yr saved at 100K/mo).`
                      : "Switching to a Green Web Foundation–verified host cuts grid intensity by ~29% (442 → 312 gCO2/kWh)."}
                  </p>
                </div>
                <span className="text-xs font-bold uppercase tracking-[0.08em] px-2.5 py-1 rounded-none bg-[#123024] text-[#6EE7B7] border-2 border-[#102B20]">
                  View {recommendedGreenProviders.length} Providers
                </span>
              </summary>
              <div className="mt-4 pt-3 border-t-2 border-[#102B20]/20 space-y-2.5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {recommendedGreenProviders.map((provider) => (
                    <div
                      key={provider.name}
                      className="p-3 bg-[#FAF8F3] border-2 border-[#102B20] rounded-none flex flex-col justify-between gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-[#102B20]">
                            {provider.name}
                          </p>
                          <p className="text-[11px] uppercase tracking-[0.08em] font-bold text-[#102B20]/65">
                            {provider.tier}
                          </p>
                        </div>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-none bg-[#123024] text-[#6EE7B7] border border-[#102B20] shrink-0">
                          {provider.credential}
                        </span>
                      </div>
                      {provider.url && (
                        <a
                          href={provider.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-[#1E4A36] underline self-start hover:text-[#102B20]"
                        >
                          Provider sustainability details ↗
                        </a>
                      )}
                    </div>
                  ))}
                </div>
                <div className="pt-1 flex items-center justify-between flex-wrap gap-2 text-xs">
                  <span className="text-[#102B20]/70">
                    Source: Green Web Foundation verified hosting registry
                  </span>
                  <a
                    href={greenDirectoryUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-[#123024] underline hover:text-[#1E4A36]"
                  >
                    Browse Official Green Web Directory ↗
                  </a>
                </div>
              </div>
            </details>
          )}
        </div>

        {payloads.length > 0 && (
          <div id="network-traffic" className="scroll-mt-24 bg-[#FAF8F3] p-5 rounded-none border-2 border-[#102B20] space-y-4">
            <div>
              <h3 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
                What&apos;s Slowing This Page Down
              </h3>
              <p className="text-xs text-[#102B20]/70 mt-0.5">
                Taller bars show which file types make up most of your page&apos;s weight.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {payloads.map((p, i) => {
                const t = translateAssetCategory(p.CLASSIFICATION);
                return (
                  <div
                    key={i}
                    className="p-3 rounded-none bg-[#F2EFE7] border-2 border-[#102B20] space-y-1"
                  >
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-[#102B20]">{t.label}</span>
                      <span className="font-metric tabular-nums font-semibold text-[#102B20]">
                        {p.RAW_WEIGHT ?? "—"}
                      </span>
                    </div>
                    <p className="text-xs text-[#102B20]/70">{t.whyItMatters}</p>
                  </div>
                );
              })}
            </div>
            <AssetBreakdownChart payloads={payloads} />
          </div>
        )}

        {(suggestions.length > 0 || aiLoading || aiError) && (
          <div id="ai-sustainability-suggestions" className="scroll-mt-24">
            <Card
              title="Plain-English AI Recommendations"
              right={
                suggestions.length > 0 && !aiLoading && (
                  <span className={`text-xs font-bold tracking-[0.08em] uppercase px-2 py-0.5 rounded-none ${provenanceBadgeClass}`}>
                    {provenanceLabel}
                  </span>
                )
              }
            >
              {aiLoading ? (
                <p className="text-sm text-[#102B20]/70">Generating recommendations...</p>
              ) : aiError ? (
                <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-none bg-[#B45309]/10 border-2 border-[#B45309] text-sm text-[#92400E]">
                  <span>{aiError}</span>
                  {onRetryAi && (
                    <button
                      type="button"
                      onClick={onRetryAi}
                      className="px-3 py-1 rounded-none bg-[#123024] text-[#FAF8F3] border-2 border-[#102B20] text-xs font-semibold hover:bg-[#1E4A36] shrink-0"
                    >
                      Retry AI Advice
                    </button>
                  )}
                </div>
              ) : (
                <ul className="space-y-3">
                  {suggestions.map((s, i) => (
                    <li key={i} className="border-2 border-[#102B20] bg-[#F2EFE7] rounded-none p-3">
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className={`text-xs font-bold tracking-[0.08em] uppercase px-2 py-0.5 rounded-none ${impactColor(
                            s.impact
                          )}`}
                        >
                          {s.impact ?? "—"}
                        </span>
                        <span className="text-xs font-bold uppercase tracking-[0.08em] text-[#102B20]/70">
                          {translateAssetCategory(s.category).label}
                        </span>
                      </div>
                      <p className="font-semibold text-[#102B20]">{s.title ?? "—"}</p>
                      <p className="text-sm text-[#102B20]/80 mt-1">{s.description ?? ""}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <div id="analysis-overview" className="scroll-mt-24 space-y-3">
        {isEmptyCapture && (
          <div className="p-4 rounded-none bg-[#991B1B]/10 border-2 border-[#991B1B] text-[#991B1B] space-y-1">
            <p className="text-xs font-bold uppercase tracking-[0.12em]">
              Blocked / Empty Capture (0 B)
            </p>
            <p className="text-sm text-[#102B20]">
              Target site blocked automated capture or returned 0 bytes. Metrics below do not represent a valid efficiency score.
            </p>
          </div>
        )}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Stat label="Target host" value={host} />
          <Stat label="Status" value={status} />
          <Stat label="Record ID" value={recordId} />
          <Stat
            label="Total transferred"
            value={phase2.TOTAL_TRANSMITTED_WEIGHT}
          />
        </div>
      </div>

      <div id="environmental-metrics" className="scroll-mt-24">
        <Card title="Environmental">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="divide-y-2 divide-[#102B20]/15 text-sm">
              <div className="flex justify-between py-1.5">
                <span className="text-[#102B20]/70">Carbon efficiency</span>
                <span className="font-semibold font-metric tabular-nums text-right text-[#102B20]">
                  {reconstructed.CARBON_EFFICIENCY_SCORE ?? "—"}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[#102B20]/70">Sustainability grade</span>
                <span className="font-semibold font-metric tabular-nums text-right text-[#102B20]">
                  {reconstructed.SUSTAINABILITY_GRADE ?? "—"}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[#102B20]/70">Green hosting</span>
                <span className="font-semibold font-metric tabular-nums text-right text-[#102B20]">
                  {typeof hosting.IS_GREEN_PROVIDER === "boolean"
                    ? hosting.IS_GREEN_PROVIDER
                      ? "Yes"
                      : "No"
                    : "—"}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[#102B20]/70">Source</span>
                <span className="font-semibold font-metric tabular-nums text-right text-[#102B20]">
                  {hosting.PROVIDER_SOURCE_CREDIT ?? "—"}
                </span>
              </div>
            </div>
            <PerformanceScoreDonut
              scoreText={reconstructed.CARBON_EFFICIENCY_SCORE}
              grade={reconstructed.SUSTAINABILITY_GRADE}
            />
          </div>
          {!isGreenHost && !isEmptyCapture && recommendedGreenProviders.length > 0 && (
            <details className="mt-4 bg-[#F2EFE7] border-2 border-[#102B20] rounded-none p-3.5">
              <summary className="cursor-pointer list-none flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-[0.1em] text-[#1E4A36]">
                  Verified Green Hosting Recommendations (~29% Grid Reduction
                  {savedKgPerYear !== null ? ` · ~${savedKgPerYear} kg CO2/yr` : ""})
                </span>
                <span className="text-xs font-bold px-2 py-0.5 rounded-none bg-[#123024] text-[#6EE7B7] border border-[#102B20]">
                  {recommendedGreenProviders.length} Providers
                </span>
              </summary>
              <div className="mt-3 pt-2.5 border-t-2 border-[#102B20]/20 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {recommendedGreenProviders.map((provider) => (
                  <div
                    key={provider.name}
                    className="p-2.5 bg-[#FAF8F3] border border-[#102B20] rounded-none flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#102B20]">
                          {provider.name}
                        </p>
                        <p className="text-[11px] text-[#102B20]/65">
                          {provider.tier}
                        </p>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-none bg-[#123024] text-[#6EE7B7] shrink-0">
                        {provider.credential}
                      </span>
                    </div>
                    {provider.url && (
                      <a
                        href={provider.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] font-semibold text-[#1E4A36] underline self-start hover:text-[#102B20]"
                      >
                        Provider sustainability details ↗
                      </a>
                    )}
                  </div>
                ))}
              </div>
              <p className="mt-2.5 text-xs">
                <a
                  href={greenDirectoryUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[#123024] underline hover:text-[#1E4A36]"
                >
                  Open Green Web Foundation Directory ↗
                </a>
              </p>
            </details>
          )}
        </Card>
      </div>

      <div id="speed-metrics" className="scroll-mt-24">
        <Card title="Speed metrics">
          <div className="divide-y-2 divide-[#102B20]/15 text-sm mb-3">
            <div className="flex justify-between py-1.5">
              <span className="text-[#102B20]/70">TTFB</span>
              <span className="font-semibold font-metric tabular-nums text-right text-[#102B20]">
                {metrics.SERVER_RESPONSE_LAG_TTFB ?? "—"}
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-[#102B20]/70">DOM ready</span>
              <span className="font-semibold font-metric tabular-nums text-right text-[#102B20]">
                {metrics.DOM_STRUCTURAL_READINESS ?? "—"}
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-[#102B20]/70">Visual render</span>
              <span className="font-semibold font-metric tabular-nums text-right text-[#102B20]">
                {metrics.TOTAL_VISUAL_RENDER_TIME ?? "—"}
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-[#102B20]/70">4G download</span>
              <span className="font-semibold font-metric tabular-nums text-right text-[#102B20]">
                {metrics.ESTIMATED_4G_DOWNLOAD_DELAY ?? "—"}
              </span>
            </div>
          </div>
          <PerformanceWaterfallChart metrics={metrics} />
        </Card>
      </div>

      <div id="network-traffic" className="scroll-mt-24">
        <Card title="Network traffic">
          <div className="divide-y-2 divide-[#102B20]/15 text-sm">
            <div className="flex justify-between py-1.5">
              <span className="text-[#102B20]/70">Total requests</span>
              <span className="font-semibold font-metric tabular-nums text-right text-[#102B20]">
                {traffic.TOTAL_NETWORK_REQUESTS_LOGGED ?? "—"}
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-[#102B20]/70">Third-party</span>
              <span className="font-semibold font-metric tabular-nums text-right text-[#102B20]">
                {traffic.FOREIGN_THIRD_PARTY_INJECTIONS ?? "—"}
              </span>
            </div>
          </div>

          {payloads.length > 0 && (
            <>
              <div className="mt-4 overflow-x-auto border-2 border-[#102B20] rounded-none">
                <table className="min-w-full text-sm">
                  <thead className="bg-[#123024] text-[#FAF8F3] text-xs font-bold tracking-[0.12em] uppercase border-b-2 border-[#102B20]">
                    <tr>
                      <th className="py-2 px-3 text-left">Type</th>
                      <th className="py-2 px-3 text-right">Count</th>
                      <th className="py-2 px-3 text-right">Weight</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y-2 divide-[#102B20]">
                    {payloads.map((p, i) => (
                      <tr key={i} className="bg-[#FAF8F3]">
                        <td className="py-2 px-3 font-medium text-[#102B20]">
                          {p.CLASSIFICATION ?? "—"}
                        </td>
                        <td className="py-2 px-3 font-metric tabular-nums text-right text-[#102B20]">
                          {p.COUNT ?? "—"}
                        </td>
                        <td className="py-2 px-3 font-metric tabular-nums text-right text-[#102B20]">
                          {p.RAW_WEIGHT ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-4">
                <AssetBreakdownChart payloads={payloads} />
              </div>
            </>
          )}
        </Card>
      </div>

      {(suggestions.length > 0 || aiLoading || aiError) && (
        <div id="ai-sustainability-suggestions" className="scroll-mt-24">
          <Card
            title="AI sustainability suggestions"
            right={
              suggestions.length > 0 && !aiLoading && (
                <span className={`text-xs font-bold tracking-[0.08em] uppercase px-2 py-0.5 rounded-none ${provenanceBadgeClass}`}>
                  {provenanceLabel}
                </span>
              )
            }
          >
            {aiLoading ? (
              <p className="text-sm text-[#102B20]/70">Generating recommendations...</p>
            ) : aiError ? (
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-none bg-[#B45309]/10 border-2 border-[#B45309] text-sm text-[#92400E]">
                <span>{aiError}</span>
                {onRetryAi && (
                  <button
                    type="button"
                    onClick={onRetryAi}
                    className="px-3 py-1 rounded-none bg-[#123024] text-[#FAF8F3] border-2 border-[#102B20] text-xs font-semibold hover:bg-[#1E4A36] shrink-0"
                  >
                    Retry AI Advice
                  </button>
                )}
              </div>
            ) : (
              <ul className="space-y-3">
                {suggestions.map((s, i) => (
                  <li key={i} className="border-2 border-[#102B20] bg-[#F2EFE7] rounded-none p-3">
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className={`text-xs font-bold tracking-[0.08em] uppercase px-2 py-0.5 rounded-none ${impactColor(
                          s.impact
                        )}`}
                      >
                        {s.impact ?? "—"}
                      </span>
                      <span className="text-xs font-bold uppercase tracking-[0.08em] text-[#102B20]/70">
                        {s.category ?? ""}
                      </span>
                    </div>
                    <p className="font-semibold text-[#102B20]">{s.title ?? "—"}</p>
                    <p className="text-sm text-[#102B20]/80 mt-1">
                      {s.description ?? ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </section>
  );
}
