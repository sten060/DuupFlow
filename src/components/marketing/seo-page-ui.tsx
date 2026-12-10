// Shared building blocks for the English-only SEO / LLM pages
// (/best-video-spoofer, /onlyfans-agency-tools). Same look as the
// "alternative" pages (MetaghostAlternativePage / ReeepAlternativePage):
// light "lunera" theme, chrome (NavPill + Footer) from each route's layout.
//
// Everything renders on the server: the FAQ uses <details>, so answers are in
// the raw HTML even when collapsed (AI crawlers often skip JavaScript).

import Link from "@/components/LocaleLink";
import { Badge } from "@/components/ui/Badge";
import { PLAN_PRICES as P } from "@/lib/pricing-display";

export const SITE = "https://www.duupflow.com";

export function Kicker({ children }: { children: React.ReactNode }) {
  return <Badge variant="primary">{children}</Badge>;
}

export function SectionHead({ title, lead, id }: { title: string; lead?: string; id?: string }) {
  return (
    <div className="mb-8">
      <h2 id={id} className="text-3xl font-semibold text-ink">{title}</h2>
      {lead && <p className="mt-4 max-w-3xl text-lg leading-relaxed text-ink-muted">{lead}</p>}
    </div>
  );
}

/** Trusted, hard-coded copy only (bold / links inside a sentence). */
export function Html({ html, className }: { html: string; className?: string }) {
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Section({ children, narrow = false }: { children: React.ReactNode; narrow?: boolean }) {
  return (
    <section className="px-6 py-14 md:py-20">
      <div className={`mx-auto ${narrow ? "max-w-3xl" : "max-w-5xl"}`}>{children}</div>
    </section>
  );
}

export function Bullets({ items, dot = "bg-primary" }: { items: string[]; dot?: string }) {
  return (
    <ul className="space-y-2.5">
      {items.map((it, i) => (
        <li key={i} className="flex gap-3 text-base leading-relaxed text-ink-muted md:text-base">
          <span aria-hidden className={`mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
          <Html html={it} />
        </li>
      ))}
    </ul>
  );
}

/** Comparison table. First column = tool name; the DuupFlow row is highlighted. */
export function CompareTable({ head, rows, highlight = "DuupFlow", note }: {
  head: string[];
  rows: string[][];
  highlight?: string;
  note?: string;
}) {
  return (
    <>
      <div className="overflow-x-auto rounded-card border border-line">
        <table className="w-full min-w-[880px] border-collapse text-left text-sm">
          <thead>
            <tr className="bg-subtle">
              {head.map((h, j) => (
                <th key={j} scope="col" className="px-4 py-3 font-semibold text-ink">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, ri) => {
              const hl = row[0] === highlight;
              return (
                <tr key={ri} className={`border-t border-line align-top ${hl ? "bg-primary/[0.06]" : ""}`}>
                  {row.map((cell, ci) =>
                    ci === 0 ? (
                      <th key={ci} scope="row" className={`px-4 py-3 font-bold ${hl ? "text-primary" : "text-ink"}`}>{cell}</th>
                    ) : (
                      <td key={ci} className={`px-4 py-3 ${hl ? "font-medium text-ink" : "text-ink-muted"}`}>{cell}</td>
                    ),
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {note && <p className="mt-4 text-xs italic text-ink-muted">{note}</p>}
    </>
  );
}

export function ToolCard({ name, tagline, strengths, limits, forWho, highlight = false }: {
  name: string;
  tagline: string;
  strengths: string[];
  limits: string[];
  forWho: string;
  highlight?: boolean;
}) {
  return (
    <div className={`rounded-card p-6 md:p-7 ${highlight ? "border-2 border-primary bg-surface shadow-2" : "border border-line bg-surface shadow-1"}`}>
      <h3 className={`text-xl font-semibold ${highlight ? "text-primary" : "text-ink"}`}>{name}</h3>
      <p className="mt-1.5 text-base leading-relaxed text-ink-muted">{tagline}</p>
      <div className="mt-5 grid gap-6 md:grid-cols-2">
        <div>
          <p className="mb-2.5 text-sm font-bold uppercase tracking-wide text-ink">Strengths</p>
          <Bullets items={strengths} />
        </div>
        <div>
          <p className="mb-2.5 text-sm font-bold uppercase tracking-wide text-ink">Limits</p>
          <Bullets items={limits} dot="bg-ink-muted" />
        </div>
      </div>
      <p className="mt-5 rounded-field border border-line bg-subtle px-4 py-3 text-base leading-relaxed text-ink">
        <strong>Best for:</strong> {forWho}
      </p>
    </div>
  );
}

export function NumberedSteps({ steps }: { steps: { h: string; p: string }[] }) {
  return (
    <ol className="space-y-5">
      {steps.map((s, i) => (
        <li key={i} className="flex items-start gap-4">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white">
            {i + 1}
          </span>
          <div className="pt-0.5">
            <h3 className="text-lg font-semibold text-ink">{s.h}</h3>
            <p className="mt-1 text-base leading-relaxed text-ink-muted md:text-base">
              <Html html={s.p} />
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function Faq({ title = "FAQ", items }: { title?: string; items: { q: string; a: string }[] }) {
  return (
    <Section narrow>
      <SectionHead title={title} />
      <div className="divide-y divide-line border-y border-line">
        {items.map((item, i) => (
          <details key={i} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left">
              <h3 className="text-base font-semibold text-ink md:text-lg">{item.q}</h3>
              <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-subtle text-ink-muted transition group-open:rotate-45">
                <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M10 4v12M4 10h12" strokeLinecap="round" />
                </svg>
              </span>
            </summary>
            <p className="mt-3 text-base leading-relaxed text-ink-muted">{item.a}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}

export function SeeAlso({ links }: { links: { href: string; text: string }[] }) {
  return (
    <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm">
      <span className="text-ink-muted">See also:</span>
      {links.map((l, i) => (
        <Link key={i} href={l.href} className="font-medium text-primary hover:underline">
          {l.text}
        </Link>
      ))}
    </div>
  );
}

/** JSON-LD for DuupFlow, shared by both pages. Prices = src/lib/pricing-display.ts. */
export function duupflowSoftwareJsonLd(url: string, description: string) {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "DuupFlow",
    applicationCategory: "MultimediaApplication",
    applicationSubCategory: "Video duplication and variation",
    operatingSystem: "Web",
    url: SITE,
    mainEntityOfPage: url,
    description,
    offers: [
      { "@type": "Offer", name: "Solo", price: String(P.solo.monthly), priceCurrency: "EUR", url: `${SITE}/pricing` },
      { "@type": "Offer", name: "Pro", price: String(P.pro.monthly), priceCurrency: "EUR", url: `${SITE}/pricing` },
      { "@type": "Offer", name: "Agency", price: String(P.agency.monthly), priceCurrency: "EUR", url: `${SITE}/pricing` },
    ],
    publisher: { "@type": "Organization", name: "DuupFlow", logo: { "@type": "ImageObject", url: `${SITE}/logo-mark.png` } },
  };
}

export function faqJsonLd(items: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}

export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
