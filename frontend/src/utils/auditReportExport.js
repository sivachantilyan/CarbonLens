// frontend/src/utils/auditReportExport.js

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatBytesHuman(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return "0 B";
  const kb = num / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatAnnualBandwidth(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return "0 MB / yr";
  const mb = num / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB / yr`;
  return `${mb.toFixed(1)} MB / yr`;
}

/**
 * Generates and downloads a self-contained, print-ready plain-English HTML
 * Carbon & Speed Audit Report from either a raw scan (`analysis`) or a
 * simulation (`simulationResult`).
 */
export function downloadCarbonAuditReport({
  url = "",
  analysis = null,
  seo = null,
  mlPrediction = null,
  simulationResult = null,
  culprits = [],
  monthlyVisitors = 100000,
} = {}) {
  const targetUrl =
    url ||
    simulationResult?.targetUrl ||
    analysis?.TARGET_HOST ||
    "website";

  let hostSlug = "website";
  try {
    hostSlug = new URL(targetUrl.startsWith("http") ? targetUrl : `https://${targetUrl}`)
      .hostname.replace(/[^a-z0-9.-]/gi, "_");
  } catch (_) {}

  const phase1 = analysis?.PHASE_1_RAW_SOCKET_INTERCEPTION || {};
  const phase2 = analysis?.PHASE_2_ENVIRONMENTAL_RECONSTRUCTION || {};
  const reconstructed = phase2?.RECONSTRUCTED_METRICS || {};
  const hosting = phase2?.HOSTING_INFRASTRUCTURE || {};

  const baselineScore =
    simulationResult?.baseline?.carbonScore != null
      ? `${simulationResult.baseline.carbonScore}/100`
      : reconstructed.CARBON_EFFICIENCY_SCORE ||
        (mlPrediction?.prediction?.predictedCarbonScore != null
          ? `${mlPrediction.prediction.predictedCarbonScore}/100`
          : "—");
  const baselineGrade =
    simulationResult?.baseline?.grade ||
    reconstructed.SUSTAINABILITY_GRADE ||
    mlPrediction?.prediction?.sustainabilityGrade ||
    "—";
  const baselineWeight =
    simulationResult?.baseline?.pageWeightMB != null
      ? `${Number(simulationResult.baseline.pageWeightMB).toFixed(2)} MB`
      : phase2.TOTAL_TRANSMITTED_WEIGHT ||
        (mlPrediction?.features?.page_weight_mb != null
          ? `${Number(mlPrediction.features.page_weight_mb).toFixed(2)} MB`
          : "—");
  const baselineCo2 =
    simulationResult?.baseline?.co2EstimateGrams != null
      ? `${Number(simulationResult.baseline.co2EstimateGrams).toFixed(4)} g`
      : reconstructed.CO2_ESTIMATE_GRAMS != null
        ? `${Number(reconstructed.CO2_ESTIMATE_GRAMS).toFixed(4)} g`
        : mlPrediction?.prediction?.predictedCo2Grams != null
          ? `${Number(mlPrediction.prediction.predictedCo2Grams).toFixed(4)} g`
          : "—";
  const isGreenHost =
    simulationResult?.baseline?.isGreenHost ??
    (hosting.IS_GREEN_PROVIDER != null
      ? Boolean(hosting.IS_GREEN_PROVIDER)
      : Boolean(Number(mlPrediction?.features?.is_green_host)));

  // Asset breakdown rows
  const rawScraped = analysis?.AI_METRICS_INPUT?.rawScrapedData || null;
  let breakdownRows = [];
  if (simulationResult?.baseline) {
    const b = simulationResult.baseline;
    breakdownRows = [
      { label: "Images & Photos", bytes: Number(b.imageBytes ?? 0) },
      { label: "Interactive Scripts (JS)", bytes: Number(b.scriptBytes ?? 0) },
      { label: "Page Styling (CSS)", bytes: Number(b.styleBytes ?? 0) },
      { label: "Web Fonts", bytes: Number(b.fontBytes ?? 0) },
      { label: "Other Files", bytes: Number(b.otherBytes ?? 0) },
    ].filter((r) => r.bytes > 0);
  } else if (rawScraped && Number(rawScraped.totalBytes) > 0) {
    const imgB = Number(rawScraped.imageBytes ?? 0);
    const jsB = Number(rawScraped.scriptBytes ?? 0);
    const cssB = Number(rawScraped.styleBytes ?? 0);
    const fontB = Number(rawScraped.fontBytes ?? 0);
    const otherB =
      rawScraped.otherBytes != null
        ? Number(rawScraped.otherBytes)
        : Math.max(0, Number(rawScraped.totalBytes) - (imgB + jsB + cssB + fontB));
    breakdownRows = [
      { label: "Images & Photos", bytes: imgB },
      { label: "Interactive Scripts (JS)", bytes: jsB },
      { label: "Page Styling (CSS)", bytes: cssB },
      { label: "Web Fonts", bytes: fontB },
      { label: "Other Files", bytes: otherB },
    ].filter((r) => r.bytes > 0);
  } else if (Array.isArray(phase1.EXTRACTED_PAYLOAD_SIGNATURES)) {
    breakdownRows = phase1.EXTRACTED_PAYLOAD_SIGNATURES.map((p) => {
      const mb = parseFloat(String(p.RAW_WEIGHT || "0").replace(/ MB/i, "")) || 0;
      return {
        label: p.CLASSIFICATION || "Asset",
        bytes: Math.round(mb * 1024 * 1024),
      };
    }).filter((r) => r.bytes > 0);
    const sigSum = breakdownRows.reduce((acc, r) => acc + r.bytes, 0);
    const weightMb = parseFloat(String(phase2.TOTAL_TRANSMITTED_WEIGHT || "0").replace(/ MB/i, ""));
    const approxTotalBytes = Number.isFinite(weightMb) ? Math.round(weightMb * 1024 * 1024) : 0;
    if (approxTotalBytes - sigSum > 1024) {
      breakdownRows.push({ label: "Other Files", bytes: approxTotalBytes - sigSum });
    }
  } else if (mlPrediction?.features && Number(mlPrediction.features.total_bytes) > 0) {
    const f = mlPrediction.features;
    breakdownRows = [
      { label: "Images & Photos", bytes: Number(f.image_bytes ?? 0) },
      { label: "Interactive Scripts (JS)", bytes: Number(f.script_bytes ?? 0) },
      { label: "Page Styling (CSS)", bytes: Number(f.style_bytes ?? 0) },
      { label: "Web Fonts", bytes: Number(f.font_bytes ?? 0) },
      { label: "Other Files", bytes: Number(f.other_bytes ?? 0) },
    ].filter((r) => r.bytes > 0);
  }

  // Top culprits
  let culpritList = Array.isArray(culprits) ? culprits : [];
  if (culpritList.length === 0 && Array.isArray(phase1.TOP_HEAVY_ASSETS)) {
    culpritList = phase1.TOP_HEAVY_ASSETS.slice(0, 3).map((a) => ({
      filename: a.filename || a.url || "asset",
      sizeLabel: formatBytesHuman(a.bytes),
    }));
  }
  if (culpritList.length === 0 && breakdownRows.length > 0) {
    culpritList = breakdownRows
      .slice()
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 3)
      .map((r) => ({ filename: r.label, sizeLabel: formatBytesHuman(r.bytes) }));
  }

  // Annual impact projection (exact simulation deltas if present, else conservative 35% standard optimization estimate)
  const annualVisits = (Number(monthlyVisitors) || 100000) * 12;
  let perVisitBytesSaved = 0;
  let perVisitKwhSaved = 0;
  let perVisitCo2Saved = 0;
  let projectionMode = "Modeled from What-If Simulation";

  if (simulationResult?.baseline && simulationResult?.simulated) {
    const comp = simulationResult.comparison || {};
    perVisitBytesSaved = Math.max(
      0,
      comp.bytesSaved != null
        ? Number(comp.bytesSaved)
        : Number(simulationResult.baseline.totalBytes ?? 0) -
            Number(simulationResult.simulated.totalBytes ?? 0)
    );
    perVisitKwhSaved = Math.max(
      0,
      comp.energySavedKWh != null
        ? Number(comp.energySavedKWh)
        : Number(simulationResult.baseline.energyUsedKWh ?? 0) -
            Number(simulationResult.simulated.energyUsedKWh ?? 0)
    );
    perVisitCo2Saved = Math.max(
      0,
      comp.co2SavedGrams != null
        ? Number(comp.co2SavedGrams)
        : Number(simulationResult.baseline.co2EstimateGrams ?? 0) -
            Number(simulationResult.simulated.co2EstimateGrams ?? 0)
    );
  } else {
    projectionMode = "Conservative 35% Standard Optimization Estimate";
    const totalBytes =
      rawScraped?.totalBytes != null
        ? Number(rawScraped.totalBytes)
        : mlPrediction?.features?.total_bytes != null
        ? Number(mlPrediction.features.total_bytes)
        : breakdownRows.reduce((sum, r) => sum + r.bytes, 0);
    const kwhPerVisit =
      reconstructed.ESTIMATED_ENERGY_KWH != null &&
      Number.isFinite(Number(reconstructed.ESTIMATED_ENERGY_KWH))
        ? Number(reconstructed.ESTIMATED_ENERGY_KWH)
        : (totalBytes / 1024 ** 3) * 0.06;
    const co2PerVisit =
      reconstructed.CO2_ESTIMATE_GRAMS != null &&
      Number.isFinite(Number(reconstructed.CO2_ESTIMATE_GRAMS))
        ? Number(reconstructed.CO2_ESTIMATE_GRAMS)
        : mlPrediction?.prediction?.predictedCo2Grams != null &&
          Number.isFinite(Number(mlPrediction.prediction.predictedCo2Grams))
        ? Number(mlPrediction.prediction.predictedCo2Grams)
        : kwhPerVisit * (isGreenHost ? 312 : 442);
    perVisitBytesSaved = totalBytes * 0.35;
    perVisitKwhSaved = kwhPerVisit * 0.35;
    perVisitCo2Saved = co2PerVisit * 0.35;
  }

  const annualBandwidthLabel = formatAnnualBandwidth(perVisitBytesSaved * annualVisits);
  const annualKwhLabel = `${(perVisitKwhSaved * annualVisits).toFixed(1)} kWh / yr`;
  const annualCo2Kg = (perVisitCo2Saved * annualVisits) / 1000;
  const phoneCharges = Math.round(annualCo2Kg / 0.008);

  const simTarget = simulationResult?.simulated || null;
  const simTargetCardsHtml = simTarget
    ? `<h3 style="font-size:13px;margin:16px 0 6px;color:#0f766e;text-transform:uppercase;letter-spacing:0.05em;">Simulated Post-Optimization Target</h3>
  <div class="grid">
    <div class="card card-green"><div class="label">Target Eco-Health Score</div><div class="value">${
      simTarget.carbonScore != null ? escapeHtml(`${simTarget.carbonScore}/100`) : "—"
    } (Grade ${escapeHtml(simTarget.grade || "—")})</div></div>
    <div class="card card-green"><div class="label">Target Page Weight</div><div class="value">${
      simTarget.pageWeightMB != null ? escapeHtml(`${Number(simTarget.pageWeightMB).toFixed(2)} MB`) : "—"
    }</div></div>
    <div class="card card-green"><div class="label">Target CO₂ Per Visit</div><div class="value">${
      simTarget.co2EstimateGrams != null
        ? escapeHtml(`${Number(simTarget.co2EstimateGrams).toFixed(4)} g`)
        : "—"
    }</div></div>
    <div class="card card-green"><div class="label">Target Hosting</div><div class="value">${
      simTarget.isGreenHost ? "Verified Green" : "Standard Grid"
    }</div></div>
  </div>`
    : "";

  const seoReport = seo?.SEO_METRICS_REPORT || null;
  const seoHeadings = seoReport?.semantics?.headings || {};
  const seoImages = seoReport?.semantics?.images || {};
  const mlPred = mlPrediction?.prediction || null;
  const mlDrivers = Array.isArray(mlPrediction?.topFeatureDrivers)
    ? mlPrediction.topFeatureDrivers.slice(0, 3)
    : [];

  const diagnosticRows = [];
  if (seoReport) {
    diagnosticRows.push(
      ["SEO Title & Length", `${seoReport.title || "—"} (${seoReport.titleLength ?? "—"} chars)`],
      ["SEO Meta Description", `${seoReport.metaDescriptionLength ?? "—"} chars`],
      ["Canonical URL", seoReport.canonicalUrl || "Not declared"],
      [
        "Headings Structure",
        `H1: ${seoHeadings.h1Count ?? 0} · H2: ${seoHeadings.h2Count ?? 0} · H3: ${seoHeadings.h3Count ?? 0} (${seoHeadings.status || "Checked"})`,
      ],
      [
        "Images & Accessibility",
        `${seoImages.totalImages ?? 0} images · ${seoImages.missingAltCount ?? 0} missing alt · ${seoImages.accessibilityScorePercentage != null ? `${seoImages.accessibilityScorePercentage}% A11y` : "—"}`,
      ],
      ["Mobile Viewport", typeof seoReport.isMobileOptimized === "boolean" ? (seoReport.isMobileOptimized ? "Optimized" : "Not Optimized") : "—"]
    );
  } else {
    diagnosticRows.push(["SEO Audit Diagnostics", "SEO audit not yet run for this snapshot."]);
  }

  if (mlPred) {
    diagnosticRows.push(
      [
        "CatBoost ML CO₂ / Score",
        `${mlPred.predictedCo2Grams != null ? `${Number(mlPred.predictedCo2Grams).toFixed(4)} g` : "—"} · ${mlPred.predictedCarbonScore != null ? `${mlPred.predictedCarbonScore}/100` : "—"} (Grade ${mlPred.sustainabilityGrade || "—"})`,
      ],
      [
        "ML Model Consistency",
        `${mlPred.consistencyDeltaPct != null ? `${mlPred.consistencyDeltaPct >= 0 ? "+" : ""}${mlPred.consistencyDeltaPct}%` : "—"} · ${mlPred.consistencyAnalysis?.statusLabel || mlPred.consistencyAnalysis?.tier || "Evaluated"}`,
      ],
      [
        "Top ML Telemetry Drivers",
        mlDrivers.length > 0
          ? mlDrivers.map((d) => `${d.feature} (${d.co2Contribution >= 0 ? "+" : ""}${d.co2Contribution} g)`).join(", ")
          : "Unavailable",
      ]
    );
  } else {
    diagnosticRows.push(["CatBoost ML Predictor", "ML prediction not included in this snapshot."]);
  }

  const aiPerfRecommendations = Array.isArray(analysis?.AI_SUSTAINABILITY_OPTIMIZATIONS)
    ? analysis.AI_SUSTAINABILITY_OPTIMIZATIONS
    : [];
  const aiSeoRecommendations = Array.isArray(seo?.AI_STRUCTURAL_OPTIMIZATIONS)
    ? seo.AI_STRUCTURAL_OPTIMIZATIONS
    : [];
  const dynamicRecommendations = [...aiPerfRecommendations, ...aiSeoRecommendations].filter(
    (item) => item && (item.title || item.description)
  );
  const actionPlanHtml =
    dynamicRecommendations.length > 0
      ? `<ul>${dynamicRecommendations
          .map(
            (item) =>
              `<li><strong>[${escapeHtml((item.impact || "MEDIUM").toUpperCase())}] ${escapeHtml(
                item.category || "Optimization"
              )} — ${escapeHtml(item.title || "Recommendation")}:</strong> ${escapeHtml(
                item.description || ""
              )}</li>`
          )
          .join("")}</ul>`
      : `<ul>
    <li><strong>Images &amp; Photos:</strong> Compress large PNG/JPEG assets, convert to WebP, and add <code>loading="lazy"</code> to below-the-fold images.</li>
    <li><strong>Interactive Scripts (JS):</strong> Remove unused plugins/trackers and minify production JavaScript bundles.</li>
    <li><strong>Page Styling (CSS):</strong> Purge unused stylesheet rules and minify CSS delivery.</li>
    <li><strong>Green Hosting:</strong> Host on a verified renewable-energy provider to reduce grid intensity from 442 to 312 gCO₂/kWh.</li>
  </ul>`;

  const generatedDate = new Date().toLocaleString();

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>CarbonLens Audit Report — ${escapeHtml(hostSlug)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; max-width: 860px; margin: 32px auto; padding: 0 20px; line-height: 1.55; }
  h1 { font-size: 24px; margin: 0 0 4px; }
  h2 { font-size: 16px; margin: 28px 0 10px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
  .muted { color: #64748b; font-size: 13px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-top: 12px; }
  .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; background: #f8fafc; }
  .card-green { border-color: #a7f3d0; background: #ecfdf5; }
  .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b; }
  .value { font-size: 18px; font-weight: 700; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 8px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e2e8f0; }
  th { font-size: 11px; text-transform: uppercase; color: #64748b; }
  ul { padding-left: 20px; font-size: 14px; }
  li { margin-bottom: 6px; }
  @media print { body { margin: 12px; } }
</style>
</head>
<body>
  <p class="muted">CARBONLENS 2.0 · PLAIN-ENGLISH CARBON &amp; SPEED AUDIT REPORT</p>
  <h1>${escapeHtml(targetUrl)}</h1>
  <p class="muted">Generated: ${escapeHtml(generatedDate)} · Print this page (Ctrl+P) to save as PDF</p>

  <h2>1. Executive Summary</h2>
  <div class="grid">
    <div class="card"><div class="label">Eco-Health Score</div><div class="value">${escapeHtml(baselineScore)} (Grade ${escapeHtml(baselineGrade)})</div></div>
    <div class="card"><div class="label">Total Page Weight</div><div class="value">${escapeHtml(baselineWeight)}</div></div>
    <div class="card"><div class="label">CO₂ Per Visit</div><div class="value">${escapeHtml(baselineCo2)}</div></div>
    <div class="card"><div class="label">Green Web Hosting</div><div class="value">${isGreenHost ? "Verified Green" : "Standard Grid"}</div></div>
  </div>
  ${simTargetCardsHtml}

  <h2>2. Top Culprit Files &amp; Asset Breakdown</h2>
  ${
    culpritList.length > 0
      ? `<p style="font-size:14px;"><strong>Biggest Culprits on This Page:</strong> ${culpritList
          .map((c, i) => `${i + 1}. <code>${escapeHtml(c.filename)}</code> (${escapeHtml(c.sizeLabel)})`)
          .join(" · ")}</p>`
      : `<p class="muted">No per-asset breakdown available for this scan.</p>`
  }
  ${
    breakdownRows.length > 0
      ? `<table><thead><tr><th>Asset Category</th><th>Measured Size</th></tr></thead><tbody>${breakdownRows
          .map((r) => `<tr><td>${escapeHtml(r.label)}</td><td>${escapeHtml(formatBytesHuman(r.bytes))}</td></tr>`)
          .join("")}</tbody></table>`
      : ""
  }

  <h2>3. Projected Annual Impact (at ${(Number(monthlyVisitors) || 100000).toLocaleString()} Monthly Visitors)</h2>
  <p class="muted">${escapeHtml(projectionMode)}</p>
  <div class="grid">
    <div class="card"><div class="label">Annual Bandwidth Saved</div><div class="value">${escapeHtml(annualBandwidthLabel)}</div></div>
    <div class="card"><div class="label">Annual Electricity Saved</div><div class="value">${escapeHtml(annualKwhLabel)}</div></div>
    <div class="card card-green"><div class="label">Annual CO₂ Prevented</div><div class="value">${annualCo2Kg.toFixed(1)} kg CO₂ / yr</div><div class="muted">≈ ${phoneCharges.toLocaleString()} smartphone full charges</div></div>
  </div>

  <h2>4. Prioritized Action Plan</h2>
  ${actionPlanHtml}

  <h2>5. SEO &amp; ML Diagnostic Summary</h2>
  <table>
    <thead><tr><th>Diagnostic Metric</th><th>Observed Finding</th></tr></thead>
    <tbody>${diagnosticRows
      .map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`)
      .join("")}</tbody>
  </table>
  <p class="muted" style="margin-top:24px;">Methodology: Network bytes and timing captured via headless Chromium; energy estimated at 0.06 kWh/GB; carbon intensity at 312 gCO₂/kWh (verified green) or 442 gCO₂/kWh (standard grid).</p>
</body>
</html>`;

  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const blobUrl = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = `carbonlens-audit-report-${hostSlug}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(blobUrl);
}
