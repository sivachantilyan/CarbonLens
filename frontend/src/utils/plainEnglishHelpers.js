// frontend/src/utils/plainEnglishHelpers.js

export function describePageWeight({ bytes = null, mb = null } = {}) {
  const resolvedMb =
    bytes != null && Number.isFinite(Number(bytes))
      ? Number(bytes) / (1024 * 1024)
      : mb != null && Number.isFinite(Number(mb))
        ? Number(mb)
        : null;

  if (resolvedMb === null) {
    return {
      verdict: "Page weight unavailable",
      mobileLoadNote: "Run a fresh scan to measure mobile load weight.",
      formatted: "—",
    };
  }

  const formatted =
    resolvedMb >= 1
      ? `${resolvedMb.toFixed(2)} MB`
      : `${Math.round(resolvedMb * 1024)} KB`;

  // Approximate 4G transfer time at 10 Mbps (~1.25 MB/s)
  const seconds4G = resolvedMb / 1.25;
  const mobileLoadNote =
    seconds4G >= 0.2
      ? `Takes ~${seconds4G.toFixed(1)}s just to download on a standard 4G phone.`
      : "Downloads almost instantaneously on a standard 4G phone.";

  let verdict = "Lean and fast";
  if (resolvedMb > 3) verdict = "Very heavy page — major weight reduction recommended";
  else if (resolvedMb > 1.5) verdict = "Moderately heavy — trimming bloat will speed up mobile loads";
  else if (resolvedMb > 0.75) verdict = "Average page weight — room for quick image/script wins";

  return { verdict, mobileLoadNote, formatted };
}

export function describeCarbonImpact(co2Grams, monthlyVisitors = 100000) {
  const g = co2Grams != null && co2Grams !== "" ? Number(co2Grams) : NaN;
  if (!Number.isFinite(g) || g < 0) {
    return {
      perVisitText: "Unavailable",
      annualKgText: "—",
      phoneCharges: 0,
      ledHours: 0,
      kmDriven: "0.0",
    };
  }
  const annualVisits = (Number(monthlyVisitors) || 100000) * 12;
  const annualKg = (g * annualVisits) / 1000;
  return {
    perVisitText: `${g.toFixed(3)} g CO2 per visit`,
    annualKgText: `${annualKg.toFixed(1)} kg CO2 / year`,
    phoneCharges: Math.round(annualKg / 0.008),
    ledHours: Math.round(annualKg / 0.004),
    kmDriven: (annualKg / 0.12).toFixed(1),
  };
}

export function describeEcoScore(scoreRaw, grade = "") {
  const score =
    typeof scoreRaw === "string"
      ? parseFloat(scoreRaw.split("/")[0])
      : Number(scoreRaw);

  if (!Number.isFinite(score)) {
    return {
      summary: "Eco-Score unavailable for this scan.",
      tone: "neutral",
    };
  }
  const gradeLabel = grade ? ` (Grade ${grade})` : "";
  if (score >= 85) {
    return {
      summary: `Excellent efficiency${gradeLabel} — this page is already lightweight and low-carbon.`,
      tone: "good",
    };
  }
  if (score >= 65) {
    return {
      summary: `Moderate efficiency${gradeLabel} — compressing heavy assets will yield clear speed and CO2 gains.`,
      tone: "moderate",
    };
  }
  return {
    summary: `Heavy footprint${gradeLabel} — large images or scripts are inflating energy use per visit.`,
    tone: "heavy",
  };
}

const ASSET_TRANSLATIONS = {
  image: {
    label: "Photos & Images",
    whyItMatters: "Uncompressed PNG/JPEG photos are often the fastest way to cut page weight.",
  },
  binary_images: {
    label: "Photos & Images",
    whyItMatters: "Uncompressed PNG/JPEG photos are often the fastest way to cut page weight.",
  },
  images: {
    label: "Photos & Images",
    whyItMatters: "Uncompressed PNG/JPEG photos are often the fastest way to cut page weight.",
  },
  script: {
    label: "Interactive Scripts",
    whyItMatters: "Heavy JavaScript slows down phone CPUs and delays page responsiveness.",
  },
  client_js_scripts: {
    label: "Interactive Scripts",
    whyItMatters: "Heavy JavaScript slows down phone CPUs and delays page responsiveness.",
  },
  javascript: {
    label: "Interactive Scripts",
    whyItMatters: "Heavy JavaScript slows down phone CPUs and delays page responsiveness.",
  },
  stylesheet: {
    label: "Page Styling",
    whyItMatters: "Unused CSS rules force browsers to download styling your page never renders.",
  },
  compressed_styles: {
    label: "Page Styling",
    whyItMatters: "Unused CSS rules force browsers to download styling your page never renders.",
  },
  css: {
    label: "Page Styling",
    whyItMatters: "Unused CSS rules force browsers to download styling your page never renders.",
  },
  font: {
    label: "Custom Fonts",
    whyItMatters: "Multiple custom font weights add extra network round-trips before text appears.",
  },
  embedded_fonts: {
    label: "Custom Fonts",
    whyItMatters: "Multiple custom font weights add extra network round-trips before text appears.",
  },
  other: {
    label: "Other Files",
    whyItMatters: "Includes HTML documents, API payloads, and third-party tracking requests.",
  },
};

export function translateAssetCategory(rawType) {
  const key = String(rawType || "other").trim().toLowerCase();
  return (
    ASSET_TRANSLATIONS[key] || {
      label: "Other Files",
      whyItMatters: "Additional network payloads loaded by the page.",
    }
  );
}

export function describeValidationProof(experiment) {
  if (!experiment) return null;
  const reps = experiment.repetitions || 3;
  const bytesPct = experiment.comparison?.resources?.totalBytes?.percentageReduction;
  const co2Pct =
    experiment.comparison?.sustainability?.co2EstimateGrams?.percentageReduction ??
    experiment.comparison?.calculatedEstimates?.co2EstimateGrams?.percentageReduction;

  if (bytesPct == null) {
    return `Tested ${reps} times before and after optimization to verify real browser transfer differences.`;
  }
  return `Tested ${reps} times before and after — the optimized site is consistently ${bytesPct}% lighter${
    co2Pct != null ? ` and produces ${co2Pct}% less CO2 per visit` : ""
  }.`;
}

export function describeMlDrivers(features) {
  if (!features || typeof features !== "object") return [];
  const drivers = [];
  const mb = Number(features.page_weight_mb ?? (Number(features.total_bytes || 0) / (1024 * 1024)));
  const imgRatio = Number(features.image_share_ratio ?? features.image_ratio ?? 0);
  const jsRatio = Number(features.script_share_ratio ?? features.script_ratio ?? 0);
  const thirdPartyRatio = Number(features.third_party_ratio || 0);
  const isGreen = Number(features.is_green_host) === 1;

  drivers.push({
    label: "Total Page Weight",
    plainValue: `${mb.toFixed(2)} MB downloaded per visit`,
    note: mb > 1.5 ? "Main driver of energy use" : "Compact transfer size",
  });

  if (imgRatio >= jsRatio) {
    drivers.push({
      label: "Photos & Images Share",
      plainValue: `${Math.round(imgRatio * 100)}% of total page bytes`,
      note: "Compressing images and converting to WebP will have the biggest impact",
    });
  } else {
    drivers.push({
      label: "Interactive Scripts Share",
      plainValue: `${Math.round(jsRatio * 100)}% of total page bytes`,
      note: "Trimming unused JavaScript bundles will improve both speed and score",
    });
  }

  drivers.push({
    label: "Hosting & External Requests",
    plainValue: `${isGreen ? "Verified green host" : "Standard grid host"} · ${Math.round(
      thirdPartyRatio * 100
    )}% external requests`,
    note: isGreen
      ? "Renewable hosting lowers per-gigabyte carbon intensity"
      : "Switching to verified green hosting cuts carbon intensity by ~29%",
  });

  return drivers;
}
