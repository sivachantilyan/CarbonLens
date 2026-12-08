import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const PIPELINE_STEPS = [
  {
    code: "01 / MEASURE",
    title: "Live Network Audit",
    desc: "Headless Chromium intercepts every byte, third-party script, green hosting check, and navigation timing.",
    cta: "OPEN SCANNER",
    to: "/dashboard",
  },
  {
    code: "02 / SIMULATE",
    title: "What-If Scale Model",
    desc: "Project image, script, stylesheet, and green-hosting carbon reductions across 10K to 1M monthly visitors.",
    cta: "RUN SIMULATOR",
    to: "/simulator",
  },
  {
    code: "03 / OPTIMIZE",
    title: "Real ZIP Compressor",
    desc: "Upload a static site .zip to compress images, minify HTML/CSS/JS, preview live, and download the build.",
    cta: "OPTIMIZE ZIP",
    to: "/optimization",
  },
  {
    code: "04 / PROVE",
    title: "Statistical Proof",
    desc: "Run repeated A/B Playwright benchmarks and export CSV/JSON evidence of measured byte and CO2 savings.",
    cta: "VERIFY RUNS",
    to: "/validation",
  },
];

const SPECIMEN_ROWS = [
  { file: "player.bundle.js", type: "JS", before: "1.42 MB", after: "480 KB" },
  { file: "hero-banner.png", type: "IMG", before: "640 KB", after: "82 KB" },
  { file: "vendor-styles.css", type: "CSS", before: "218 KB", after: "64 KB" },
];

export default function LandingPage() {
  const [urlInput, setUrlInput] = useState("");
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const handleHeroSubmit = (e) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (isAuthenticated) {
      navigate(trimmed ? `/dashboard?url=${encodeURIComponent(trimmed)}` : "/dashboard");
    } else {
      navigate("/login", {
        state: {
          targetUrl: trimmed,
        },
      });
    }
  };

  return (
    <div className="bg-[#0B2118] text-[#FAF8F3]">
      {/* SUB-HEADER EDITORIAL ANCHOR STRIP */}
      <div className="border-b-2 border-[#1E4A36] bg-[#0B2118]">
        <div className="max-w-7xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-6 text-xs font-bold tracking-[0.14em] uppercase text-[#FAF8F3]/80">
            <a href="#methodology" className="hover:text-[#6EE7B7] transition-colors">
              METHODOLOGY
            </a>
            <a href="#pipeline" className="hover:text-[#6EE7B7] transition-colors">
              PIPELINE
            </a>
            <Link
              to={isAuthenticated ? "/dashboard" : "/login"}
              className="hover:text-[#6EE7B7] transition-colors"
            >
              WORKSPACE
            </Link>
          </div>
          <Link
            to={isAuthenticated ? "/dashboard" : "/register"}
            className="px-3.5 py-1.5 bg-[#FAF8F3] text-[#0B2118] border-2 border-[#FAF8F3] rounded-[2px] text-xs font-bold tracking-[0.12em] uppercase hover:bg-[#EAE4D7] transition-colors"
          >
            OPEN DASHBOARD
          </Link>
        </div>
      </div>

      {/* HERO BAND + SIGNATURE OVERSIZED "CHECK A WEBSITE" BAR */}
      <section className="max-w-7xl mx-auto px-4 py-14 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#6EE7B7]">
              WEBSITE CARBON ACCOUNTING &amp; ASSET OPTIMIZATION
            </p>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-normal tracking-tight leading-[1.06] text-[#FAF8F3]">
              How much carbon does your website emit?
            </h1>

            <p className="text-[15px] sm:text-base text-[#FAF8F3]/80 max-w-xl leading-relaxed">
              CarbonLens measures real Playwright network transfers, verifies green web hosting,
              and turns raw byte bloat into clear, testable reductions—without synthetic estimates
              or black-box scores.
            </p>

            {/* SIGNATURE OVERSIZED WARM CREAM URL CHECK BAR */}
            <form
              onSubmit={handleHeroSubmit}
              className="bg-[#FAF8F3] border-2 border-[#FAF8F3] rounded-[2px] p-2 flex flex-col sm:flex-row gap-2 max-w-2xl"
            >
              <label htmlFor="hero-url-input" className="sr-only">
                Website URL to check
              </label>
              <input
                id="hero-url-input"
                type="url"
                placeholder="https://yourwebsite.com"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                className="flex-1 bg-white border-2 border-[#102B20]/20 rounded-[2px] px-4 py-3.5 text-sm sm:text-base font-metric text-[#0B2118] placeholder-[#102B20]/45 focus:outline-none focus:border-[#102B20]"
              />
              <button
                type="submit"
                className="px-6 py-3.5 bg-[#0B2118] text-[#FAF8F3] border-2 border-[#0B2118] rounded-[2px] text-xs sm:text-sm font-bold tracking-[0.12em] uppercase hover:bg-[#123024] transition-colors shrink-0"
              >
                RUN CARBON CHECK &rarr;
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-xs font-metric text-[#FAF8F3]/65">
              <span>ENERGY: 0.06 KWH/GB</span>
              <span>GRID: 312 / 442 GCO2/KWH</span>
              <span>ENGINE: PLAYWRIGHT CHROMIUM</span>
            </div>
          </div>

          {/* RIGHT: SHARP-BORDERED LIVE TELEMETRY SPECIMEN CARD */}
          <div className="lg:col-span-5">
            <div className="bg-[#123024] border-2 border-[#1E4A36] rounded-[2px] p-5 space-y-4">
              <div className="flex items-center justify-between border-b-2 border-[#1E4A36] pb-3.5">
                <div>
                  <p className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#6EE7B7]">
                    TELEMETRY SPECIMEN
                  </p>
                  <p className="font-metric text-sm text-[#FAF8F3] mt-1">
                    storefront.example.com
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#FAF8F3]/60">
                    ECO-SCORE
                  </p>
                  <p className="font-metric text-lg font-semibold text-[#6EE7B7]">
                    58 &rarr; 84
                  </p>
                </div>
              </div>

              <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-[2px] divide-y-2 divide-[#102B20]/15">
                {SPECIMEN_ROWS.map((row) => (
                  <div
                    key={row.file}
                    className="px-3.5 py-2.5 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-metric text-[10px] font-bold px-1.5 py-0.5 bg-[#0B2118] text-[#FAF8F3] rounded-[2px]">
                        {row.type}
                      </span>
                      <span className="font-metric font-medium truncate">{row.file}</span>
                    </div>
                    <div className="font-metric shrink-0 ml-3">
                      <span className="text-[#D97706] font-semibold">{row.before}</span>
                      <span className="mx-1.5 text-[#102B20]/40">&rarr;</span>
                      <span className="text-[#2E7D5B] font-bold">{row.after}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-[2px] p-3">
                  <p className="text-[11px] font-bold tracking-[0.12em] uppercase text-[#102B20]/65">
                    GRID INTENSITY
                  </p>
                  <p className="font-metric text-sm font-bold mt-1">442 &rarr; 312 gCO2/kWh</p>
                </div>
                <div className="bg-[#FAF8F3] text-[#102B20] border-2 border-[#102B20] rounded-[2px] p-3">
                  <p className="text-[11px] font-bold tracking-[0.12em] uppercase text-[#102B20]/65">
                    CO2 / VISIT
                  </p>
                  <p className="font-metric text-sm font-bold text-[#2E7D5B] mt-1">
                    0.064 g &rarr; 0.019 g
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* WARM CREAM 4-COLUMN ARCHITECTURAL PIPELINE BAND */}
      <section
        id="pipeline"
        className="bg-[#FAF8F3] text-[#102B20] border-y-2 border-[#102B20]"
      >
        <div className="max-w-7xl mx-auto">
          <div className="px-4 py-6 border-b-2 border-[#102B20] flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#2E7D5B]">
                FOUR-STAGE ARCHITECTURE
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-normal tracking-tight text-[#102B20] mt-1">
                From live browser scan to statistical proof
              </h2>
            </div>
            <Link
              to={isAuthenticated ? "/dashboard" : "/register"}
              className="px-4 py-2 bg-[#0B2118] text-[#FAF8F3] border-2 border-[#0B2118] rounded-[2px] text-xs font-bold tracking-[0.12em] uppercase hover:bg-[#123024] self-start"
            >
              START WORKSPACE
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y-2 sm:divide-y-0 sm:divide-x-2 divide-[#102B20]">
            {PIPELINE_STEPS.map((item) => (
              <div key={item.code} className="p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-2.5">
                  <p className="font-metric text-xs font-bold tracking-[0.12em] text-[#2E7D5B]">
                    {item.code}
                  </p>
                  <h3 className="font-display text-xl font-normal text-[#102B20]">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#102B20]/80 leading-relaxed">{item.desc}</p>
                </div>
                <Link
                  to={isAuthenticated ? item.to : "/login"}
                  className="inline-block text-xs font-bold tracking-[0.12em] uppercase text-[#0B2118] border-b-2 border-[#0B2118] pb-0.5 self-start hover:text-[#2E7D5B] hover:border-[#2E7D5B]"
                >
                  {item.cta} &rarr;
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* DEEP FOREST IMPACT & OPEN METHODOLOGY BAND */}
      <section id="methodology" className="bg-[#123024] border-b-2 border-[#1E4A36] py-14">
        <div className="max-w-7xl mx-auto px-4 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-3">
            <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#6EE7B7]">
              OPEN METHODOLOGY
            </p>
            <h2 className="font-display text-3xl font-normal tracking-tight text-[#FAF8F3]">
              Built for both non-technical teams and engineers
            </h2>
            <p className="text-sm text-[#FAF8F3]/75 leading-relaxed">
              Every module supports a global <strong>Simple View | Detailed View</strong> switch.
              Share clear outcomes with stakeholders, then inspect raw byte tables and statistical
              benchmarks with one click.
            </p>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#0B2118] border-2 border-[#1E4A36] rounded-[2px] p-5 space-y-2">
              <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#6EE7B7]">
                DUAL VIEW MODE
              </p>
              <h3 className="font-display text-lg font-normal text-[#FAF8F3]">
                Simple &amp; Detailed
              </h3>
              <p className="text-xs text-[#FAF8F3]/75 leading-relaxed">
                Switch seamlessly between plain-English health summaries and raw network/ML telemetry.
              </p>
            </div>
            <div className="bg-[#0B2118] border-2 border-[#1E4A36] rounded-[2px] p-5 space-y-2">
              <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#6EE7B7]">
                REPORT EXPORT
              </p>
              <h3 className="font-display text-lg font-normal text-[#FAF8F3]">
                1-Click Audit Sheet
              </h3>
              <p className="text-xs text-[#FAF8F3]/75 leading-relaxed">
                Download a self-contained, print-ready HTML/PDF report with culprit files and annual CO2.
              </p>
            </div>
            <div className="bg-[#0B2118] border-2 border-[#1E4A36] rounded-[2px] p-5 space-y-2">
              <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#6EE7B7]">
                PLAYWRIGHT PROOF
              </p>
              <h3 className="font-display text-lg font-normal text-[#FAF8F3]">
                Repeated Validation
              </h3>
              <p className="text-xs text-[#FAF8F3]/75 leading-relaxed">
                Verify ZIP optimizations across repeated cache-disabled Chromium scans with CSV export.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-[#0B2118] py-10">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#FAF8F3]">
              CARBONLENS 2.0
            </p>
            <p className="text-xs text-[#FAF8F3]/65 mt-1">
              Empirical website carbon accounting, AI diagnostics, and automated asset compression.
            </p>
          </div>
          <Link
            to={isAuthenticated ? "/dashboard" : "/login"}
            className="px-5 py-2.5 bg-[#FAF8F3] text-[#0B2118] border-2 border-[#FAF8F3] rounded-[2px] text-xs font-bold tracking-[0.12em] uppercase hover:bg-[#EAE4D7] transition-colors"
          >
            OPEN DASHBOARD &rarr;
          </Link>
        </div>
      </footer>
    </div>
  );
}
