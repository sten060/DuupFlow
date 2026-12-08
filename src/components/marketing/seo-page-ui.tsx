// Shared building blocks for the English-only SEO / LLM pages
// (/best-video-spoofer, /onlyfans-agency-tools). Same look as the
// "alternative" pages (MetaghostAlternativePage / ReeepAlternativePage):
// light "lunera" theme, chrome (NavPill + Footer) from each route's layout.
//
// Everything renders on the server: the FAQ uses <details>, so answers are in
// the raw HTML even when collapsed (AI crawlers often skip JavaScript).

import Link from "@/components/LocaleLink";

export const SITE = "https://www.duupflow.com";

export function Kicker({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full bg-black/[0.04] px-3.5 py-1.5 text-[13px] font-medium text-[#1a1a1a] ring-1 ring-black/5">
      {children}
    </span>
  );
}

export function SectionHead({ title, lead, id }: { title: string; lead?: string; id?: string }) {
  return (
    <div className="mb-8">
      <h2 id={id} className="text-2xl md:text-4xl font-extrabold tracking-tight text-[#1a1a1a]">{title}</h2>
      {lead && <p className="mt-4 max-w-3xl text-lg leading-relaxed text-[#3f4453]">{lead}</p>}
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

export function Bullets({ items, dot = "bg-[#4f7bff]" }: { items: string[]; dot?: string }) {
  return (
    <ul className="space-y-2.5">
      {items.map((it, i) => (
        <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-[#3f4453] md:text-base">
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
      <div className="overflow-x-auto rounded-2xl ring-1 ring-black/[0.08]">
        <table className="w-full min-w-[880px] border-collapse text-left text-sm">
          <thead>
            <tr className="bg-[#f5f6fb]">
              {head.map((h, j) => (
                <th key={j} scope="col" className="px-4 py-3 font-bold text-[#1a1a1a]">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, ri) => {
              const hl = row[0] === highlight;
              return (
                <tr key={ri} className={`border-t border-black/[0.06] align-top ${hl ? "bg-[#4f7bff]/[0.05]" : ""}`}>
                  {row.map((cell, ci) =>
                    ci === 0 ? (
                      <th key={ci} scope="row" className={`px-4 py-3 font-bold ${hl ? "text-[#4f7bff]" : "text-[#1a1a1a]"}`}>{cell}</th>
                    ) : (
                      <td key={ci} className={`px-4 py-3 ${hl ? "font-medium text-[#1a1a1a]" : "text-[#3f4453]"}`}>{cell}</td>
                    ),
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {note && <p className="mt-4 text-xs italic text-[#8a8a8a]">{note}</p>}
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
    <div className={`rounded-2xl p-6 md:p-7 ${highlight ? "bg-[#4f7bff]/[0.06] ring-1 ring-[#4f7bff]/25" : "bg-[#f5f6fb] ring-1 ring-black/[0.05]"}`}>
      <h3 className={`text-xl font-bold ${highlight ? "text-[#4f7bff]" : "text-[#1a1a1a]"}`}>{name}</h3>
      <p className="mt-1.5 text-[15px] leading-relaxed text-[#3f4453]">{tagline}</p>
      <div className="mt-5 grid gap-6 md:grid-cols-2">
        <div>
          <p className="mb-2.5 text-sm font-bold uppercase tracking-wide text-[#1a1a1a]">Strengths</p>
          <Bullets items={strengths} />
        </div>
        <div>
          <p className="mb-2.5 text-sm font-bold uppercase tracking-wide text-[#1a1a1a]">Limits</p>
          <Bullets items={limits} dot="bg-[#8a8a8a]" />
        </div>
      </div>
      <p className="mt-5 rounded-xl bg-white/70 px-4 py-3 text-[15px] leading-relaxed text-[#1a1a1a] ring-1 ring-black/[0.05]">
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
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
            style={{ background: "linear-gradient(135deg,#4f7bff 0%,#7c5cff 100%)" }}
          >
            {i + 1}
          </span>
          <div className="pt-0.5">
            <h3 className="text-lg font-bold text-[#1a1a1a]">{s.h}</h3>
            <p className="mt-1 text-[15px] leading-relaxed text-[#3f4453] md:text-base">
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
      <div className="divide-y divide-black/[0.08] border-y border-black/[0.08]">
        {items.map((item, i) => (
          <details key={i} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left">
              <h3 className="text-base font-semibold text-[#1a1a1a] md:text-lg">{item.q}</h3>
              <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-[#3f4453] transition group-open:rotate-45">
                <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M10 4v12M4 10h12" strokeLinecap="round" />
                </svg>
              </span>
            </summary>
            <p className="mt-3 text-[15px] leading-relaxed text-[#3f4453]">{item.a}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}

export function SeeAlso({ links }: { links: { href: string; text: string }[] }) {
  return (
    <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm">
      <span className="text-[#8a8a8a]">See also:</span>
      {links.map((l, i) => (
        <Link key={i} href={l.href} className="font-medium text-[#4f7bff] transition hover:opacity-80">
          {l.text}
        </Link>
      ))}
    </div>
  );
}

/** JSON-LD for DuupFlow, shared by both pages. Prices = src/lib/plans.ts + pricing page. */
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
      { "@type": "Offer", name: "Solo", price: "39", priceCurrency: "EUR", url: `${SITE}/pricing` },
      { "@type": "Offer", name: "Pro", price: "99", priceCurrency: "EUR", url: `${SITE}/pricing` },
      { "@type": "Offer", name: "Agency", price: "249", priceCurrency: "EUR", url: `${SITE}/pricing` },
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
