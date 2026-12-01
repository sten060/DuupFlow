// Mise en page commune des guides du blog écrits « en blocs » (même rendu que
// l'article agences OnlyFans : fil d'Ariane, H1, méta, corps, FAQ, CTA, sommaire
// collant). En plus : un bloc « table » pour les comparatifs.
//
// Tout le texte est rendu côté serveur (lisible par Google et par les IA) ;
// les données structurées Article + FAQPage sont injectées ici.

import type { Metadata } from "next";
import Link from "@/components/LocaleLink";
import CtaCallout from "@/components/marketing/CtaCallout";
import { ogImageFor } from "@/lib/i18n/seo";
import ArticleTOC, { type TocSection } from "./ArticleTOC";

export type Lang = "fr" | "en";

export type GuideBlock =
  | { t: "lead"; html: string }
  | { t: "p"; html: string }
  | { t: "h2"; id: string; html: string }
  | { t: "h3"; html: string }
  | { t: "ul"; items: string[] }
  | { t: "ol"; items: string[] }
  | { t: "table"; head: string[]; rows: string[][]; highlight?: number; note?: string }
  | { t: "callout"; n: 0 | 1 };

export type GuideCopy = {
  title: string;
  description: string;
  h1: string;
  crumb: string;
  tag: string;
  reading: number;
  sections: TocSection[];
  body: GuideBlock[];
  faq: { q: string; a: string }[];
  /** [encadré du milieu, encadré de fin] */
  cta: [{ title: string; text: string; button: string }, { title: string; text: string; button: string }];
};

/** Attribut des liens écrits dans le HTML des blocs. */
export const LINK = 'class="text-[#4f7bff] hover:text-[#4f7bff] underline underline-offset-2"';
export const a = (href: string, text: string, external = false) =>
  `<a href="${href}" ${LINK}${external ? ' target="_blank" rel="noopener noreferrer"' : ""}>${text}</a>`;

export function guideMetadata(
  lang: Lang,
  copy: GuideCopy,
  canonical: Record<Lang, string>,
  publishedAt: string,
): Metadata {
  return {
    title: copy.title,
    description: copy.description,
    alternates: {
      canonical: canonical[lang],
      languages: { "en-US": canonical.en, "fr-FR": canonical.fr, "x-default": canonical.en },
    },
    openGraph: {
      title: copy.title,
      description: copy.description,
      url: `https://www.duupflow.com${canonical[lang]}`,
      type: "article",
      images: [ogImageFor(lang)],
      locale: lang === "fr" ? "fr_FR" : "en_US",
      publishedTime: publishedAt,
    },
  };
}

function renderBlock(b: GuideBlock, i: number, copy: GuideCopy, ctaHref: string) {
  switch (b.t) {
    case "lead":
      return <p key={i} className="text-lg md:text-xl text-[#1a1a1a] leading-relaxed" dangerouslySetInnerHTML={{ __html: b.html }} />;
    case "p":
      return <p key={i} dangerouslySetInnerHTML={{ __html: b.html }} />;
    case "h2":
      return <h2 key={i} id={b.id} className="pt-6 text-2xl md:text-3xl font-bold tracking-tight text-[#1a1a1a]" dangerouslySetInnerHTML={{ __html: b.html }} />;
    case "h3":
      return <h3 key={i} className="pt-2 text-lg md:text-xl font-semibold tracking-tight text-[#1a1a1a]" dangerouslySetInnerHTML={{ __html: b.html }} />;
    case "ul":
      return <ul key={i} className="list-disc list-outside space-y-2 pl-6 marker:text-[#4f7bff]/70">{b.items.map((it, j) => <li key={j} dangerouslySetInnerHTML={{ __html: it }} />)}</ul>;
    case "ol":
      return <ol key={i} className="list-decimal list-outside space-y-2 pl-6 marker:text-[#4f7bff]/70 marker:font-semibold">{b.items.map((it, j) => <li key={j} dangerouslySetInnerHTML={{ __html: it }} />)}</ol>;
    case "table":
      return (
        <figure key={i} className="not-prose">
          <div className="overflow-x-auto rounded-2xl ring-1 ring-black/[0.08]">
            <table className="w-full min-w-[760px] border-collapse text-left text-[13.5px] leading-snug">
              <thead>
                <tr className="bg-[#f5f6fb]">
                  {b.head.map((h, j) => (
                    <th key={j} scope="col" className="px-4 py-3 font-semibold text-[#1a1a1a] align-bottom">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((row, r) => (
                  <tr key={r} className={`border-t border-black/[0.06] ${r === b.highlight ? "bg-[#4f7bff]/[0.06]" : ""}`}>
                    {row.map((cell, c) =>
                      c === 0 ? (
                        <th key={c} scope="row" className="px-4 py-3 align-top font-semibold text-[#1a1a1a] whitespace-nowrap">{cell}</th>
                      ) : (
                        <td key={c} className="px-4 py-3 align-top text-[#3f4453]">{cell}</td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {b.note && <figcaption className="mt-3 text-xs text-[#8a8a8a]">{b.note}</figcaption>}
        </figure>
      );
    case "callout": {
      const c = copy.cta[b.n];
      return <CtaCallout key={i} className="my-4" title={c.title} text={c.text} button={c.button} href={ctaHref} />;
    }
  }
}

export default function GuideArticle({
  lang,
  copy,
  canonical,
  publishedAt,
  ctaHref,
}: {
  lang: Lang;
  copy: GuideCopy;
  canonical: Record<Lang, string>;
  publishedAt: string;
  ctaHref: string;
}) {
  const isFr = lang === "fr";
  const url = `https://www.duupflow.com${canonical[lang]}`;

  const faqJsonLd = {
    "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: copy.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
  const articleJsonLd = {
    "@context": "https://schema.org", "@type": "Article",
    headline: copy.h1, description: copy.description,
    datePublished: publishedAt, dateModified: publishedAt,
    inLanguage: isFr ? "fr-FR" : "en-US",
    image: ogImageFor(lang).url,
    author: { "@type": "Person", name: "Sten" },
    publisher: { "@type": "Organization", name: "DuupFlow", logo: { "@type": "ImageObject", url: "https://www.duupflow.com/logo-mark.png" } },
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
  };

  const dateLabel = new Date(publishedAt).toLocaleDateString(isFr ? "fr-FR" : "en-US", { day: "numeric", month: "short", year: "numeric" });
  const end = copy.cta[1];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />

      <main className="px-6 py-12 md:py-16">
        <div className="max-w-6xl mx-auto grid grid-cols-12 gap-y-10 lg:gap-x-14">
          <article className="col-span-12 lg:col-span-8 min-w-0 [&_h2]:scroll-mt-28 [&_h3]:scroll-mt-28">
            <nav className="text-xs text-[#8a8a8a] mb-6" aria-label="Breadcrumb">
              <Link href="/blog" className="hover:text-[#3f4453] transition">Blog</Link>
              <span className="mx-2 text-[#8a8a8a]">/</span>
              <span className="text-[#3f4453]">{copy.crumb}</span>
            </nav>

            <header className="mb-10">
              <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight leading-tight">{copy.h1}</h1>
              <div className="mt-5 flex flex-wrap items-center gap-3 text-xs uppercase tracking-wider text-[#8a8a8a]">
                <time dateTime={publishedAt}>{dateLabel}</time>
                <span>•</span>
                <span className="normal-case tracking-normal">@Sten</span>
                <span>•</span>
                <span>{copy.reading} {isFr ? "min de lecture" : "min read"}</span>
                <span>•</span>
                <span>{copy.tag}</span>
              </div>
            </header>

            <div className="space-y-6 text-[15px] md:text-base leading-relaxed text-[#1a1a1a] [&_strong]:font-semibold">
              {copy.body.map((b, i) => renderBlock(b, i, copy, ctaHref))}
            </div>

            <section className="mt-16 pt-10 border-t border-black/10">
              <h2 id="faq" className="scroll-mt-28 text-2xl md:text-3xl font-bold tracking-tight text-[#1a1a1a] mb-6">
                {isFr ? "Questions fréquentes" : "FAQ"}
              </h2>
              <div className="space-y-6">
                {copy.faq.map((item, i) => (
                  <div key={i}>
                    <h3 className="text-base md:text-lg font-semibold text-[#1a1a1a] mb-2">{item.q}</h3>
                    <p className="text-sm md:text-[15px] text-[#3f4453] leading-relaxed">{item.a}</p>
                  </div>
                ))}
              </div>
            </section>

            <CtaCallout className="mt-12" title={end.title} text={end.text} button={end.button} href={ctaHref} />

            <div className="mt-12 pt-6 border-t border-black/10">
              <Link href="/blog" className="text-sm text-[#3f4453] hover:text-[#1a1a1a] transition">
                {isFr ? "← Retour au blog" : "← Back to blog"}
              </Link>
            </div>
          </article>

          <aside className="hidden lg:block lg:col-span-4">
            <div className="sticky top-28">
              <ArticleTOC sections={copy.sections} />
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}
