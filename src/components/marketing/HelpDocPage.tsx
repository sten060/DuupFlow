"use client";

// Centre d'aide public — V1 « texte d'abord » (une page par fonctionnalité).
// Même mise en page que /docs/api (thème clair Lunera) : sommaire collant à
// gauche, sections en cartes, FAQ. Le contenu vit dans helpCenterContent.ts ;
// la V2 pourra refaire le design en gardant les mêmes URL.

import Link from "@/components/LocaleLink";
import { useEffect, useState } from "react";
import { Label, SECTION_LEAD } from "@/components/landing/shell";
import { Badge, Button, Card, Input, buttonClasses, cardClasses } from "@/components/ui";
import { BlockView, Rich } from "./ApiDocsPage";
import type { Lang } from "./apiDocsContent";
import { HELP_CATEGORIES, HELP_DOCS, HELP_UI, type HelpDoc } from "./helpCenterContent";

function BetaPill({ label }: { label: string }) {
  return <Badge variant="neutral" className="ml-2 translate-y-[-0.35em] align-middle">{label}</Badge>;
}

export function HelpDocPage({ doc, lang }: { doc: HelpDoc; lang: Lang }) {
  const ui = HELP_UI[lang];
  const sections = doc.sections[lang];
  const faq = doc.faq[lang];
  const toc = [...sections.map((s) => ({ id: s.id, title: s.title })), ...(faq.length ? [{ id: "faq", title: ui.faq }] : [])];
  const [active, setActive] = useState(toc[0]?.id);

  // Sommaire : surligne la section visible.
  useEffect(() => {
    const els = toc.map((s) => document.getElementById(s.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [doc.slug, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const cat = HELP_CATEGORIES.find((c) => c.id === doc.category);
  const related = (doc.related ?? []).map((sl) => HELP_DOCS.find((d) => d.slug === sl)).filter((d): d is HelpDoc => !!d);
  const others = HELP_DOCS.filter((d) => d.slug !== doc.slug && !related.includes(d));

  return (
    <main className="px-4 pb-24 sm:px-6">
      <header className="mx-auto max-w-[1120px] pb-10 pt-6 sm:pt-10">
        <nav className="mb-5 text-sm text-ink-muted" aria-label="Breadcrumb">
          <Link href="/docs" className="hover:text-ink">{ui.title}</Link>
          {cat && <><span className="mx-2">/</span><Link href={`/docs#${cat.id}`} className="hover:text-ink">{cat.title[lang]}</Link></>}
          <span className="mx-2">/</span>
          <span className="text-ink-muted">{doc.title[lang]}</span>
        </nav>
        <Label>{ui.label}</Label>
        <h1 className="mt-5 text-4xl font-semibold text-ink">
          {doc.title[lang]}
          {doc.badge === "beta" && <BetaPill label={ui.beta} />}
        </h1>
        <p className={`mt-4 max-w-[720px] ${SECTION_LEAD}`}>{doc.summary[lang]}</p>
      </header>

      <div className="mx-auto grid max-w-[1120px] gap-10 lg:grid-cols-[220px_1fr]">
        <nav className="hidden lg:block" aria-label={ui.toc}>
          <div className="sticky top-28">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">{ui.toc}</p>
            <ul className="space-y-0.5 border-l border-line">
              {toc.map((s) => (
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
          {sections.map((s) => (
            <Card as="section" key={s.id} id={s.id} className="scroll-mt-28">
              <h2 className="text-xl font-semibold text-ink">{s.title}</h2>
              <div className="mt-4 space-y-4">
                {s.blocks.map((b, i) => <BlockView key={i} b={b} lang={lang} />)}
              </div>
            </Card>
          ))}

          {faq.length > 0 && (
            <Card as="section" id="faq" className="scroll-mt-28">
              <h2 className="text-xl font-semibold text-ink">{ui.faq}</h2>
              <div className="mt-4 divide-y divide-line">
                {faq.map((f, i) => (
                  <div key={i} className="py-4 first:pt-0 last:pb-0">
                    <h3 className="text-base font-semibold text-ink">{f.q}</h3>
                    <p className="mt-1.5 text-base leading-relaxed text-ink-muted"><Rich text={f.a} /></p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* À propos : une phrase qui situe la page (utile aux lecteurs et aux IA
              qui arrivent directement ici). */}
          <p className="px-1 text-sm leading-relaxed text-ink-muted">{ui.aboutShort}</p>

          {/* À lire ensuite */}
          {related.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-semibold text-ink">{ui.related}</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {related.map((d) => <DocCard key={d.slug} d={d} lang={lang} />)}
              </div>
            </section>
          )}

          {/* Autres pages du centre d'aide */}
          <Card as="section" variant="subtle">
            <h2 className="text-lg font-semibold text-ink">{ui.more}</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {others.map((d) => (
                <Button key={d.slug} href={`/docs/${d.slug}`} variant="secondary">
                  {d.title[lang]}
                </Button>
              ))}
              <Button href="/docs/api" variant="secondary">API</Button>
            </div>
          </Card>
        </div>
      </div>
    </main>
  );
}

function DocCard({ d, lang }: { d: HelpDoc; lang: Lang }) {
  const ui = HELP_UI[lang];
  return (
    <Link href={`/docs/${d.slug}`} className={cardClasses({ interactive: true, className: "group flex flex-col" })}>
      <h3 className="text-lg font-semibold text-ink">
        {d.title[lang]}
        {d.badge === "beta" && <Badge variant="neutral" className="ml-2 align-middle">{ui.beta}</Badge>}
      </h3>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-muted">{d.summary[lang]}</p>
      <span className="mt-4 inline-block text-sm font-semibold text-primary">{ui.read}</span>
    </Link>
  );
}

/* Texte d'une page, pour la recherche (titre, résumé, titres de sections, FAQ). */
const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function haystack(d: HelpDoc, lang: Lang): string {
  return norm([d.title[lang], d.summary[lang], ...d.sections[lang].map((s) => s.title), ...d.faq[lang].map((f) => f.q)].join(" "));
}

/* Index du centre d'aide : recherche + pages rangées par rubrique. */
export function HelpIndexPage({ lang }: { lang: Lang }) {
  const ui = HELP_UI[lang];
  const [q, setQ] = useState("");
  const words = norm(q).split(/\s+/).filter(Boolean);
  const match = (d: HelpDoc) => !words.length || words.every((w) => haystack(d, lang).includes(w));
  const apiDoc = { title: "API", summary: ui.apiSummary };
  const apiHit = !words.length || words.every((w) => norm(`api ${apiDoc.summary}`).includes(w));
  const groups = HELP_CATEGORIES.map((c) => ({ c, docs: HELP_DOCS.filter((d) => d.category === c.id && match(d)) }))
    .filter((g) => g.docs.length > 0 || (g.c.id === "connect" && apiHit));
  return (
    <main className="px-4 pb-24 sm:px-6">
      <header className="mx-auto max-w-[1120px] pb-8 pt-6 sm:pt-10">
        <Label>{ui.label}</Label>
        <h1 className="mt-5 text-4xl font-semibold text-ink">
          {ui.title}
        </h1>
        <p className={`mt-4 max-w-[720px] ${SECTION_LEAD}`}>{ui.lead}</p>
        <div className="relative mt-7 max-w-[560px]">
          <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <Input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={ui.search}
            aria-label={ui.search}
            className="h-12 pl-11 pr-4 text-base"
          />
        </div>
        {!words.length && (
          <nav className="mt-5 flex flex-wrap gap-2" aria-label={ui.toc}>
            {HELP_CATEGORIES.map((c) => (
              <a key={c.id} href={`#${c.id}`} className={buttonClasses({ variant: "secondary" })}>
                {c.emoji} {c.title[lang]}
              </a>
            ))}
          </nav>
        )}
      </header>

      <div className="mx-auto max-w-[1120px] space-y-12">
        {!words.length && (
          <Card as="section" variant="subtle">
            <h2 className="text-xl font-semibold text-ink">{ui.aboutTitle}</h2>
            <p className="mt-2 max-w-[860px] text-base leading-relaxed text-ink-muted"><Rich text={ui.about} /></p>
          </Card>
        )}
        {groups.length === 0 && <p className="text-base text-ink-muted">{ui.noResult}</p>}
        {groups.map(({ c, docs }) => (
          <section key={c.id} id={c.id} className="scroll-mt-28">
            <h2 className="text-2xl font-semibold text-ink">{c.emoji} {c.title[lang]}</h2>
            <p className="mt-1 text-base text-ink-muted">{c.lead[lang]}</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {docs.map((d) => <DocCard key={d.slug} d={d} lang={lang} />)}
              {c.id === "connect" && apiHit && (
                <Link href="/docs/api" className={cardClasses({ interactive: true, className: "group flex flex-col" })}>
                  <h3 className="text-lg font-semibold text-ink">API</h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-muted">{ui.apiSummary}</p>
                  <span className="mt-4 inline-block text-sm font-semibold text-primary">{ui.read}</span>
                </Link>
              )}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
