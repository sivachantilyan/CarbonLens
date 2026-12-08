import React, { useState } from "react";
import AuditChecklistGrid from "./charts/AuditChecklistGrid";

function Stat({ label, value }) {
  return (
    <div className="bg-[#FAF8F3] text-[#102B20] p-4 rounded-none border-2 border-[#102B20]">
      <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]/70">
        {label}
      </p>
      <p className="mt-1 text-base font-semibold font-metric tabular-nums text-[#102B20] break-words">
        {value ?? "—"}
      </p>
    </div>
  );
}

function Card({ title, children, right }) {
  return (
    <div className="bg-[#FAF8F3] text-[#102B20] p-4 rounded-none border-2 border-[#102B20]">
      <div className="flex items-center justify-between mb-3 pb-2 border-b-2 border-[#102B20]">
        <h3 className="text-xs font-bold tracking-[0.12em] uppercase text-[#102B20]">
          {title}
        </h3>
        {right}
      </div>
      {children}
    </div>
  );
}

function Section({ id, children }) {
  return (
    <div id={id} className="scroll-mt-24">
      {children}
    </div>
  );
}

function Yes({ v }) {
  if (typeof v !== "boolean") return <span>—</span>;
  return (
    <span
      className={`text-xs font-bold tracking-[0.08em] uppercase px-2 py-0.5 rounded-none border-2 ${
        v
          ? "bg-[#2F6F4E]/15 text-[#102B20] border-[#1E4A36]"
          : "bg-[#991B1B]/10 text-[#991B1B] border-[#991B1B]"
      }`}
    >
      {v ? "Yes" : "No"}
    </span>
  );
}

function renderTextWithBold(text) {
  const parts = String(text || "").split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderStructuredSuggestionText(text) {
  if (!text || typeof text !== "string") {
    return <p className="text-sm text-[#102B20]/75 mt-1">—</p>;
  }

  const normalized = text.replace(/\s+/g, " ").trim();
  const numberedPattern = /(\d+)\.\s+\*\*([^*]+)\*\*:\s*([\s\S]*?)(?=\s+\d+\.\s+\*\*|$)/g;
  const matches = [...normalized.matchAll(numberedPattern)];

  if (matches.length > 0) {
    const firstMatchIndex = matches[0].index ?? 0;
    const intro = normalized.slice(0, firstMatchIndex).trim();

    return (
      <div className="mt-1 space-y-2">
        {intro && (
          <p className="text-sm text-[#102B20]/80">{renderTextWithBold(intro)}</p>
        )}
        <ol className="list-decimal list-inside space-y-2 text-sm text-[#102B20]/85">
          {matches.map((m) => (
            <li key={`${m[1]}-${m[2]}`}>
              <span className="font-semibold text-[#102B20]">{m[2]}</span>
              {m[3] ? <span>: {renderTextWithBold(m[3].trim())}</span> : ""}
            </li>
          ))}
        </ol>
      </div>
    );
  }

  const sentenceChunks = normalized
    .split(/(?<=\.)\s+/)
    .filter(Boolean)
    .reduce((acc, sentence) => {
      const current = acc[acc.length - 1];
      if (!current || current.length + sentence.length > 220) {
        acc.push(sentence);
      } else {
        acc[acc.length - 1] = `${current} ${sentence}`;
      }
      return acc;
    }, []);

  return (
    <div className="mt-1 space-y-1.5">
      {sentenceChunks.map((chunk, idx) => (
        <p key={idx} className="text-sm text-[#102B20]/80">
          {renderTextWithBold(chunk)}
        </p>
      ))}
    </div>
  );
}

export default function SeoReport({ seo }) {
  const [showAllKeywords, setShowAllKeywords] = useState(false);
  if (!seo) return null;

  const report = seo.SEO_METRICS_REPORT || {};
  const suggestions = Array.isArray(seo.AI_STRUCTURAL_OPTIMIZATIONS)
    ? seo.AI_STRUCTURAL_OPTIMIZATIONS
    : [];
  const aiMetadata = seo.AI_STRUCTURAL_METADATA || null;
  const isFallbackAi = aiMetadata?.source === "fallback";

  const social = report.socialGraph || {};
  const legal = report.legalCompliance || {};
  const socialLinks = report.socialLinks || {};
  const semantics = report.semantics || {};
  const headings = semantics.headings || {};
  const images = semantics.images || {};
  const crawlers = report.crawlerConfigurations || {};
  const robots = crawlers.robotsTxt || {};
  const sitemap = crawlers.sitemapXml || {};
  const keywords = Array.isArray(report.keywords) ? report.keywords : [];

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

  const visibleKeywords = showAllKeywords ? keywords : keywords.slice(0, 20);
  const totalHeadings =
    (headings.h1Count ?? 0) + (headings.h2Count ?? 0) + (headings.h3Count ?? 0);

  return (
    <section className="space-y-5">
      <Section id="seo-overview">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <Stat label="Title length" value={report.titleLength ?? "—"} />
          <Stat
            label="Meta desc length"
            value={report.metaDescriptionLength ?? "—"}
          />
          <Stat label="Headings count" value={totalHeadings} />
        </div>
      </Section>

      <Section id="seo-meta">
        <Card title="Meta">
          <p className="text-xs font-bold tracking-[0.1em] uppercase text-[#102B20]/70">
            Title
          </p>
          <p className="text-sm text-[#102B20] mb-2">{report.title || "—"}</p>
          <p className="text-xs font-bold tracking-[0.1em] uppercase text-[#102B20]/70">
            Description
          </p>
          <p className="text-sm text-[#102B20]/85 mb-2">
            {report.metaDescription || "—"}
          </p>
          <p className="text-xs font-bold tracking-[0.1em] uppercase text-[#102B20]/70">
            Canonical
          </p>
          <p className="text-sm font-mono text-[#102B20]/85 break-all">
            {report.canonicalUrl || "—"}
          </p>
        </Card>
      </Section>

      <Section id="seo-content-structure">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Card title="Headings">
            <div className="grid grid-cols-3 gap-2 text-sm">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#102B20]/70">
                  H1
                </p>
                <p className="font-semibold font-metric tabular-nums text-[#102B20]">
                  {headings.h1Count ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#102B20]/70">
                  H2
                </p>
                <p className="font-semibold font-metric tabular-nums text-[#102B20]">
                  {headings.h2Count ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#102B20]/70">
                  H3
                </p>
                <p className="font-semibold font-metric tabular-nums text-[#102B20]">
                  {headings.h3Count ?? "—"}
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs text-[#102B20]/70">
              Status: <span className="font-semibold text-[#102B20]">{headings.status || "—"}</span>
            </p>
          </Card>

          <Card title="Images">
            <div className="grid grid-cols-3 gap-2 text-sm">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#102B20]/70">
                  Total
                </p>
                <p className="font-semibold font-metric tabular-nums text-[#102B20]">
                  {images.totalImages ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#102B20]/70">
                  Missing alt
                </p>
                <p className="font-semibold font-metric tabular-nums text-[#102B20]">
                  {images.missingAltCount ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#102B20]/70">
                  A11y score
                </p>
                <p className="font-semibold font-metric tabular-nums text-[#102B20]">
                  {images.accessibilityScorePercentage != null
                    ? `${images.accessibilityScorePercentage}%`
                    : "—"}
                </p>
              </div>
            </div>
          </Card>
        </div>
      </Section>

      <Section id="seo-crawl-legal">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Card title="Audit checklist">
            <AuditChecklistGrid
              robots={robots}
              sitemap={sitemap}
              isMobileOptimized={report.isMobileOptimized}
            />
          </Card>

          <Card title="Legal compliance">
            <div className="divide-y-2 divide-[#102B20]/15 text-sm">
              {["privacyPolicy", "termsAndConditions", "disclaimer"].map((k) => {
                const item = legal[k] || {};
                return (
                  <div key={k} className="flex justify-between items-center py-1.5">
                    <span className="text-[#102B20]/80 capitalize">
                      {k.replace(/([A-Z])/g, " $1")}
                    </span>
                    {item.link ? (
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-semibold text-[#102B20] underline"
                      >
                        View
                      </a>
                    ) : (
                      <Yes v={!!item.present} />
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      </Section>

      <Section id="seo-open-graph">
        <Card title="Open Graph">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
            <div className="md:col-span-2 space-y-2">
              <div>
                <p className="text-xs font-bold tracking-[0.1em] uppercase text-[#102B20]/70">
                  Title
                </p>
                <p className="text-[#102B20]">{social.ogTitle || "—"}</p>
              </div>
              <div>
                <p className="text-xs font-bold tracking-[0.1em] uppercase text-[#102B20]/70">
                  Description
                </p>
                <p className="text-[#102B20]/85">{social.ogDescription || "—"}</p>
              </div>
              <div>
                <p className="text-xs font-bold tracking-[0.1em] uppercase text-[#102B20]/70">
                  Type
                </p>
                <p className="text-[#102B20]">{social.ogType || "—"}</p>
              </div>
            </div>
            {social.ogImage ? (
              <img
                src={social.ogImage}
                alt="OG preview"
                className="w-full h-32 object-contain border-2 border-[#102B20] rounded-none bg-[#F2EFE7]"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            ) : (
              <div className="text-xs text-[#102B20]/70 border-2 border-[#102B20] bg-[#F2EFE7] p-3 flex items-center justify-center">
                No OG image
              </div>
            )}
          </div>
        </Card>
      </Section>

      <Section id="seo-social-links">
        <Card title="Social links">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-sm">
            {Object.entries(socialLinks).map(([name, url]) => (
              <div key={name} className="flex items-center justify-between border-b border-[#102B20]/15 py-1">
                <span className="capitalize text-[#102B20]/80">{name}</span>
                {url ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#102B20] font-semibold underline text-xs"
                  >
                    Visit
                  </a>
                ) : (
                  <span className="text-xs text-[#102B20]/50">—</span>
                )}
              </div>
            ))}
          </div>
        </Card>
      </Section>

      {keywords.length > 0 && (
        <Section id="seo-keywords">
          <Card
            title={`Keywords (${keywords.length})`}
            right={
              keywords.length > 20 && (
                <button
                  onClick={() => setShowAllKeywords((v) => !v)}
                  className="text-xs font-semibold text-[#102B20] underline"
                >
                  {showAllKeywords ? "Show less" : "Show all"}
                </button>
              )
            }
          >
            <div className="flex flex-wrap gap-1.5">
              {visibleKeywords.map((k, i) => (
                <span
                  key={i}
                  className="text-xs font-metric bg-[#F2EFE7] text-[#102B20] border border-[#102B20] px-2 py-0.5 rounded-none"
                >
                  {k}
                </span>
              ))}
            </div>
          </Card>
        </Section>
      )}

      {suggestions.length > 0 && (
        <Section id="seo-ai-suggestions">
          <Card
            title="AI structural suggestions"
            right={
              aiMetadata && (
                <span
                  className={`text-xs font-bold tracking-[0.08em] uppercase px-2 py-0.5 rounded-none border-2 ${
                    isFallbackAi
                      ? "bg-[#B45309]/10 text-[#92400E] border-[#B45309]"
                      : "bg-[#123024] text-[#6EE7B7] border-[#102B20]"
                  }`}
                >
                  {isFallbackAi ? "RULE-BASED / FALLBACK" : "AI-GENERATED · Gemini"}
                </span>
              )
            }
          >
            {isFallbackAi && aiMetadata?.fallbackReason && (
              <div className="mb-3 p-2.5 rounded-none bg-[#B45309]/10 border-2 border-[#B45309] text-xs text-[#92400E]">
                Gemini Layer B keyword advice fell back to deterministic rules:{" "}
                <span className="font-semibold">{aiMetadata.fallbackReason}</span>
              </div>
            )}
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
                  {renderStructuredSuggestionText(s.description)}
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      )}
    </section>
  );
}
