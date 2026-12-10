"use client";

// Page publique « Documentation API » (thème clair Lunera, cf. landing/README.md).
// Le contenu vit dans apiDocsContent.ts ; ce fichier ne fait que la mise en page :
// sommaire collant à gauche, sections numérotées point par point, blocs de code
// copiables, tableaux.

import { useEffect, useState } from "react";
import { Label, SECTION_LEAD } from "@/components/landing/shell";
import { Button, cardClasses } from "@/components/ui";
import { SECTIONS, SUMMARY, UI, type Block, type Lang } from "./apiDocsContent";
import { HelpVisual } from "./HelpVisuals";

const TELEGRAM = "https://t.me/DuupFlow_Support";

/** `code` et **gras** dans les textes du contenu. */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("`") && p.endsWith("`") ? (
          <code key={i} className="rounded-field bg-subtle px-1.5 py-0.5 font-mono text-[0.86em] text-ink">
            {p.slice(1, -1)}
          </code>
        ) : p.startsWith("**") && p.endsWith("**") ? (
          <strong key={i} className="font-semibold text-ink">{p.slice(2, -2)}</strong>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

function CodeBlock({ code, label, copyLabel, copiedLabel }: { code: string; label?: string; copyLabel: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="overflow-hidden rounded-card bg-ink ring-1 ring-black/10">
      <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-2">
        <span className="text-xs font-medium uppercase tracking-[0.12em] text-white/45">{label ?? "JSON"}</span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(code).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1400);
            });
          }}
          className="rounded-field px-2 py-1 text-xs font-medium text-white/60 transition hover:bg-white/10 hover:text-white"
        >
          {copied ? copiedLabel : copyLabel}
        </button>
      </div>
      <pre className="overflow-x-auto px-4 py-3.5 text-xs leading-relaxed text-white/85">
        <code className="font-mono">{code}</code>
      </pre>
    </div>
  );
}

export function BlockView({ b, lang }: { b: Block; lang: Lang }) {
  const ui = UI[lang];
  switch (b.type) {
    case "p":
      return <p className="text-base leading-relaxed text-ink-muted"><Rich text={b.text} /></p>;
    case "list":
      return (
        <ul className="space-y-2">
          {b.items.map((it, i) => (
            <li key={i} className="flex gap-3 text-base leading-relaxed text-ink-muted">
              <span className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
              <span><Rich text={it} /></span>
            </li>
          ))}
        </ul>
      );
    case "steps":
      return (
        <ol className="space-y-2.5">
          {b.items.map((it, i) => (
            <li key={i} className="flex gap-3 text-base leading-relaxed text-ink-muted">
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white"
              >
                {i + 1}
              </span>
              <span className="pt-0.5"><Rich text={it} /></span>
            </li>
          ))}
        </ol>
      );
    case "code":
      return <CodeBlock code={b.code} label={b.label} copyLabel={ui.copy} copiedLabel={ui.copied} />;
    case "table":
      return (
        <div className="overflow-x-auto rounded-card ring-1 ring-line">
          <table className="w-full min-w-[520px] border-collapse text-left text-sm">
            <thead>
              <tr className="bg-subtle">
                {b.head.map((h) => (
                  <th key={h} className="px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r, i) => (
                <tr key={i} className="border-t border-line align-top">
                  {r.map((c, j) => (
                    <td key={j} className={`px-4 py-2.5 leading-relaxed ${j === 0 ? "font-medium text-ink" : "text-ink-muted"}`}>
                      {j === 0 && /^[a-z_]+$/.test(c) ? <code className="font-mono text-sm text-ink">{c}</code> : <Rich text={c} />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "callout":
      return (
        <div
          className={`rounded-card px-4 py-3.5 text-sm leading-relaxed ring-1 ${
            b.tone === "warn" ? "bg-warning/10 text-ink ring-warning/30" : "bg-primary/10 text-ink ring-primary/20"
          }`}
        >
          <Rich text={b.text} />
        </div>
      );
    case "visual":
      return <HelpVisual id={b.id} caption={b.caption} lang={lang} />;
    case "endpoint":
      return (
        <div className="flex flex-wrap items-center gap-3 rounded-card bg-subtle px-4 py-3 ring-1 ring-line">
          <span
            className={`rounded-field px-2 py-0.5 font-mono text-xs font-bold ${
              b.method === "GET" ? "bg-success/15 text-success" : "bg-primary/15 text-primary"
            }`}
          >
            {b.method}
          </span>
          <code className="font-mono text-sm font-semibold text-ink">/api/v1{b.path}</code>
          <span className="text-sm text-ink-muted">{b.summary}</span>
        </div>
      );
  }
}

export default function ApiDocsPage({ lang }: { lang: Lang }) {
  const ui = UI[lang];
  const sections = SECTIONS[lang];
  const [active, setActive] = useState(sections[0]?.id);

  // Sommaire : surligne la section visible.
  useEffect(() => {
    const els = sections.map((s) => document.getElementById(s.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [sections]);

  return (
    <main className="px-4 pb-24 sm:px-6">
      {/* En-tête */}
      <header className="mx-auto max-w-[1120px] pb-10 pt-6 sm:pt-10">
        <Label>{ui.label}</Label>
        <h1 className="mt-5 text-4xl font-semibold leading-tight tracking-tight text-ink">
          {ui.h1}
        </h1>
        <p className={`mt-4 max-w-[720px] ${SECTION_LEAD}`}>{ui.lead}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button href="/pricing" variant="primary">
            {ui.cta}
          </Button>
          <Button href={TELEGRAM} external variant="secondary">
            {ui.ctaSecondary}
          </Button>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1120px] gap-10 lg:grid-cols-[220px_1fr]">
        {/* Sommaire */}
        <nav className="hidden lg:block" aria-label={ui.toc}>
          <div className="sticky top-28">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">{ui.toc}</p>
            <ul className="space-y-0.5 border-l border-black/[0.08]">
              {sections.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    className={`-ml-px block border-l-2 py-1.5 pl-3 text-sm transition ${
                      active === s.id ? "border-primary font-medium text-ink" : "border-transparent text-ink-muted hover:text-ink"
                    }`}
                  >
                    {s.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>

        <div className="min-w-0 space-y-6">
          {/* Résumé */}
          <section
            className={cardClasses({ variant: "subtle", padding: "lg" })}
          >
            <h2 className="text-lg font-semibold tracking-[-0.01em] text-ink">{ui.summaryTitle}</h2>
            <ul className="mt-4 space-y-2.5">
              {SUMMARY[lang].map((it, i) => (
                <li key={i} className="flex gap-3 text-sm leading-relaxed text-ink-muted">
                  <span className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <span><Rich text={it} /></span>
                </li>
              ))}
            </ul>
          </section>

          {/* Sections */}
          {sections.map((s) => (
            <section
              key={s.id}
              id={s.id}
              className={`scroll-mt-28 ${cardClasses({ padding: "lg" })}`}
            >
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-ink">{s.title}</h2>
              <div className="mt-4 space-y-4">
                {s.blocks.map((b, i) => (
                  <BlockView key={i} b={b} lang={lang} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
