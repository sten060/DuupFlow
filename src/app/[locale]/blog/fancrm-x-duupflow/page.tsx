// src/app/[locale]/blog/fancrm-x-duupflow/page.tsx
//
// Article partenaire « FanCRM x DuupFlow » — bilingue (FR + EN indexés, même slug).
// Les faits sur FanCRM viennent UNIQUEMENT de src/data/partners.ts (repris de
// getfancrm.com). Rien n'est inventé : les infos non
// confirmées (date de création, tarifs, citation, avantage DuupFlow) ont été
// retirées le 2026-12-10 à la demande de Sten — à rajouter seulement si le
// partenaire les fournit (syntaxe {{TODO:…}} toujours dispo pour un brouillon).
//
// Syntaxe des textes : **gras** et {{TODO:texte}} (placeholder visible).
// UI : design system uniquement (docs/design-system.md).

import type { Metadata } from "next";
import { ogImageFor } from "@/lib/i18n/seo";
import { publicPath } from "@/lib/i18n/routes";
import Link from "@/components/LocaleLink";
import { Badge, Button, Card } from "@/components/ui";
import { PARTNERS } from "@/data/partners";
import ArticleTOC, { type TocSection } from "../_components/ArticleTOC";

const SLUG = "fancrm-x-duupflow";
const PUBLISHED_AT = "2026-12-10";
const CANONICAL_FR = publicPath("fr", `/blog/${SLUG}`);
const CANONICAL_EN = publicPath("en", `/blog/${SLUG}`);
const PARTNER = PARTNERS.find((p) => p.key === "fancrm")!;

type Lang = "fr" | "en";

const META = {
  fr: {
    title: "FanCRM x DuupFlow : du contenu aux conversations, pour les agences",
    description:
      "DuupFlow produit des variantes uniques pour tous vos comptes, FanCRM répond aux DM avec un chatbot IA et gère l'agence. Comment les deux outils s'enchaînent.",
    h1: "FanCRM x DuupFlow : du contenu publié aux fans qui répondent",
    crumb: "FanCRM x DuupFlow",
    faqTitle: "Questions fréquentes",
    back: "← Tous les articles",
    reading: "5 min de lecture",
    partner: "Partenaire officiel",
  },
  en: {
    title: "FanCRM x DuupFlow: from content to conversations, for agencies",
    description:
      "DuupFlow makes unique variants for every account, FanCRM answers DMs with an AI chatbot and runs the agency. How the two tools fit together.",
    h1: "FanCRM x DuupFlow: from published content to fans who reply",
    crumb: "FanCRM x DuupFlow",
    faqTitle: "FAQ",
    back: "← All articles",
    reading: "5 min read",
    partner: "Official partner",
  },
};

const SECTIONS = {
  fr: [
    { id: "duupflow", label: "DuupFlow, c'est quoi ?" },
    { id: "relais", label: "Du trafic à la conversation" },
    { id: "fancrm", label: "FanCRM, c'est quoi ?" },
    { id: "fonctionnalites", label: "Ce que fait FanCRM" },
    { id: "systeme", label: "Le système en 3 étapes" },
    { id: "pourquoi", label: "Pourquoi ce partenariat" },
    { id: "faq", label: "Questions fréquentes" },
  ],
  en: [
    { id: "duupflow", label: "What is DuupFlow?" },
    { id: "relais", label: "From traffic to conversations" },
    { id: "fancrm", label: "What is FanCRM?" },
    { id: "fonctionnalites", label: "What FanCRM does" },
    { id: "systeme", label: "The 3-step system" },
    { id: "pourquoi", label: "Why this partnership" },
    { id: "faq", label: "FAQ" },
  ],
} satisfies Record<Lang, TocSection[]>;

type Block =
  | { t: "lead" | "p"; text: string }
  | { t: "h2"; id: string; text: string }
  | { t: "ul"; items: string[] }
  | { t: "steps"; items: { who: string; title: string; desc: string }[] }
  | { t: "cta" };

const BODY: Record<Lang, Block[]> = {
  fr: [
    { t: "lead", text: "Une agence de créateurs doit **publier en volume** sur ses comptes, puis **répondre à tous les fans** qui écrivent. DuupFlow s'occupe du premier. FanCRM, notre partenaire officiel, s'occupe du second." },
    { t: "p", text: "Dans cet article : ce que fait DuupFlow, comment FanCRM prend le relais, et le système complet en 3 étapes." },

    { t: "h2", id: "duupflow", text: "DuupFlow, c'est quoi ?" },
    { t: "p", text: "DuupFlow est l'outil qui fait le **trafic**. Tu importes une vidéo, DuupFlow en sort des dizaines de copies uniques : une par compte Instagram ou TikTok, que les plateformes voient comme des posts neufs." },
    {
      t: "ul",
      items: [
        "**Duplication** : des copies identiques à l'œil, mais chaque fichier est neuf pour les plateformes (métadonnées, réencodage, empreinte).",
        "**Duplication IA** : jusqu'à 50 versions visiblement différentes d'une même vidéo (légende, cadrage, couleurs, sous-titres).",
        "**Éditeur IA** : reproduit sur tes rushs les formats qui marchent déjà.",
        "**Espaces créateurs** : un espace par créateur ou créatrice, avec ses réglages, son brief et son équipe.",
      ],
    },

    { t: "h2", id: "relais", text: "Du trafic à la conversation" },
    { t: "p", text: "Plus de comptes et plus de posts, c'est plus de fans qui écrivent. Mais un DM sans réponse, c'est une vente perdue : ce trafic doit être **converti**, message après message." },
    { t: "p", text: "C'est là que FanCRM prend le relais : **DuupFlow amène le trafic, FanCRM gère la conversion** (planification des posts, réponses aux DM par chatbot IA, redirection des fans vers tes plateformes)." },

    { t: "h2", id: "fancrm", text: "FanCRM, c'est quoi ?" },
    { t: "p", text: `${PARTNER.pitch.fr}` },

    { t: "h2", id: "fonctionnalites", text: "Ce que fait FanCRM" },
    { t: "ul", items: PARTNER.highlights.map((h) => `**${h.title.fr}** : ${h.desc.fr}`) },

    { t: "h2", id: "systeme", text: "Le système en 3 étapes" },
    {
      t: "steps",
      items: [
        { who: "DuupFlow", title: "Du contenu en volume", desc: "1 vidéo → des dizaines de variantes uniques, une par compte Instagram ou TikTok." },
        { who: "FanCRM", title: "Planifie la diffusion", desc: "Les posts se programment sur Instagram, TikTok, Threads, Facebook et Telegram." },
        { who: "FanCRM", title: "Réponds à chaque fan", desc: "Le chatbot IA répond aux DM et redirige les fans vers tes plateformes." },
      ],
    },

    { t: "h2", id: "pourquoi", text: "Pourquoi ce partenariat" },
    { t: "p", text: "DuupFlow produit le contenu, FanCRM gère ce qui se passe après la publication : planification, conversations, recrutement. Aucun des deux ne fait le travail de l'autre." },

    { t: "cta" },
  ],
  en: [
    { t: "lead", text: "A creator agency has to **post at volume** across its accounts, then **answer every fan** who writes in. DuupFlow handles the first. FanCRM, our official partner, handles the second." },
    { t: "p", text: "In this article: what DuupFlow does, how FanCRM takes over, and the full 3-step system." },

    { t: "h2", id: "duupflow", text: "What is DuupFlow?" },
    { t: "p", text: "DuupFlow is the tool that brings the **traffic**. Upload one video and DuupFlow turns it into dozens of unique copies: one per Instagram or TikTok account, seen by the platforms as brand-new posts." },
    {
      t: "ul",
      items: [
        "**Duplication**: copies that look identical, but every file is new to the platforms (metadata, re-encoding, fingerprint).",
        "**AI Duplication**: up to 50 visibly different versions of the same video (caption, framing, colors, subtitles).",
        "**AI Editor**: recreates the formats that already work, on your own footage.",
        "**Creator workspaces**: one space per creator, with their settings, brief and team.",
      ],
    },

    { t: "h2", id: "relais", text: "From traffic to conversations" },
    { t: "p", text: "More accounts and more posts mean more fans writing in. But an unanswered DM is a lost sale: that traffic has to be **converted**, one message at a time." },
    { t: "p", text: "That's where FanCRM takes over: **DuupFlow brings the traffic, FanCRM handles the conversion** (post scheduling, AI chatbot replies to DMs, sending fans to your platforms)." },

    { t: "h2", id: "fancrm", text: "What is FanCRM?" },
    { t: "p", text: `${PARTNER.pitch.en}` },

    { t: "h2", id: "fonctionnalites", text: "What FanCRM does" },
    { t: "ul", items: PARTNER.highlights.map((h) => `**${h.title.en}**: ${h.desc.en}`) },

    { t: "h2", id: "systeme", text: "The 3-step system" },
    {
      t: "steps",
      items: [
        { who: "DuupFlow", title: "Content at volume", desc: "1 video → dozens of unique variants, one per Instagram or TikTok account." },
        { who: "FanCRM", title: "Schedule the posts", desc: "Posts are scheduled on Instagram, TikTok, Threads, Facebook and Telegram." },
        { who: "FanCRM", title: "Answer every fan", desc: "The AI chatbot replies to DMs and sends fans to your platforms." },
      ],
    },

    { t: "h2", id: "pourquoi", text: "Why this partnership" },
    { t: "p", text: "DuupFlow produces the content, FanCRM handles what happens after posting: scheduling, conversations, recruiting. Neither does the other's job." },

    { t: "cta" },
  ],
};

const FAQ: Record<Lang, { q: string; a: string }[]> = {
  fr: [
    { q: "Sur quelles messageries le chatbot de FanCRM répond-il ?", a: "D'après getfancrm.com : Instagram, Telegram, WhatsApp et Messenger." },
    { q: "FanCRM planifie-t-il les publications ?", a: "Oui, sur Instagram, TikTok, Threads, Facebook et Telegram, sur toutes ses offres d'après getfancrm.com." },
    { q: "Quel est le lien entre DuupFlow et FanCRM ?", a: "DuupFlow crée des variantes uniques d'une vidéo pour la publier sur plusieurs comptes. FanCRM planifie ces publications et répond aux fans qu'elles attirent. Les deux outils sont indépendants et s'utilisent séparément." },
  ],
  en: [
    { q: "Which messaging apps does FanCRM's chatbot answer on?", a: "According to getfancrm.com: Instagram, Telegram, WhatsApp and Messenger." },
    { q: "Does FanCRM schedule posts?", a: "Yes, on Instagram, TikTok, Threads, Facebook and Telegram, on every plan according to getfancrm.com." },
    { q: "How are DuupFlow and FanCRM connected?", a: "DuupFlow makes unique variants of a video so you can post it on several accounts. FanCRM schedules those posts and answers the fans they bring in. The two tools are independent and used separately." },
  ],
};

/* **gras** et {{TODO:…}} → placeholder visible, impossible à rater en relecture. */
function Rich({ text, lang }: { text: string; lang: Lang }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\{\{TODO:[^}]+\}\})/g);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith("**")) return <strong key={i} className="font-semibold text-ink">{p.slice(2, -2)}</strong>;
        if (p.startsWith("{{TODO:"))
          return (
            <mark key={i} className="rounded-field bg-warning/10 px-1.5 py-0.5 font-medium text-warning">
              [À COMPLÉTER : {p.slice(7, -2)}]
            </mark>
          );
        return <span key={i}>{p}</span>;
      })}
    </>
  );
}

function renderBlock(b: Block, i: number, lang: Lang) {
  switch (b.t) {
    case "lead":
      return <p key={i} className="text-lg leading-relaxed text-ink"><Rich text={b.text} lang={lang} /></p>;
    case "p":
      return <p key={i} className="text-base leading-relaxed text-ink-muted"><Rich text={b.text} lang={lang} /></p>;
    case "h2":
      return <h2 key={i} id={b.id} className="pt-6 text-2xl font-semibold tracking-tight text-ink">{b.text}</h2>;
    case "ul":
      return (
        <ul key={i} className="space-y-2.5">
          {b.items.map((it, j) => (
            <li key={j} className="flex gap-3 text-base leading-relaxed text-ink-muted">
              <span aria-hidden className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-pill bg-primary" />
              <span><Rich text={it} lang={lang} /></span>
            </li>
          ))}
        </ul>
      );
    case "steps":
      return (
        <div key={i} className="grid gap-4 md:grid-cols-3">
          {b.items.map((s, j) => (
            <Card key={s.who} variant={j === 2 ? "featured" : "default"} padding="md">
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-pill bg-primary text-xs font-semibold text-white">{j + 1}</span>
                <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{s.who}</span>
              </div>
              <h3 className="mt-4 text-lg font-semibold text-ink">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{s.desc}</p>
            </Card>
          ))}
        </div>
      );
    case "cta":
      return (
        <div key={i} className="flex flex-wrap gap-3 pt-6">
          <Button href="/register" variant="special">
            {lang === "fr" ? "Essayer DuupFlow" : "Try DuupFlow"}
          </Button>
          <Button href={PARTNER.url} external variant="secondary">
            {PARTNER.cta[lang]}
          </Button>
        </div>
      );
  }
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const isFr = locale === "fr";
  const m = isFr ? META.fr : META.en;
  return {
    title: m.title,
    description: m.description,
    alternates: {
      canonical: isFr ? CANONICAL_FR : CANONICAL_EN,
      languages: { "en-US": CANONICAL_EN, "fr-FR": CANONICAL_FR, "x-default": CANONICAL_EN },
    },
    openGraph: {
      title: m.title,
      description: m.description,
      url: `https://www.duupflow.com${isFr ? CANONICAL_FR : CANONICAL_EN}`,
      type: "article",
      images: [ogImageFor(isFr ? "fr" : "en")],
      locale: isFr ? "fr_FR" : "en_US",
      publishedTime: PUBLISHED_AT,
    },
  };
}

export default async function FancrmArticlePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const lang: Lang = locale === "fr" ? "fr" : "en";
  const m = META[lang];
  const url = `https://www.duupflow.com${lang === "fr" ? CANONICAL_FR : CANONICAL_EN}`;

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: m.h1,
    description: m.description,
    datePublished: PUBLISHED_AT,
    dateModified: PUBLISHED_AT,
    inLanguage: lang === "fr" ? "fr-FR" : "en-US",
    author: { "@type": "Organization", name: "DuupFlow" },
    publisher: { "@type": "Organization", name: "DuupFlow", logo: { "@type": "ImageObject", url: "https://www.duupflow.com/logo-mark.png" } },
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    about: [
      { "@type": "SoftwareApplication", name: "DuupFlow", url: "https://www.duupflow.com" },
      { "@type": "Organization", name: "FanCRM", url: "https://www.getfancrm.com" },
    ],
  };
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Blog", item: `https://www.duupflow.com${publicPath(lang, "/blog")}` },
      { "@type": "ListItem", position: 2, name: m.crumb, item: url },
    ],
  };
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ[lang].map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />

      <main className="px-6 py-12 md:py-16">
        <div className="mx-auto grid max-w-7xl grid-cols-12 gap-y-10 lg:gap-x-20 xl:gap-x-24">
          <article className="col-span-12 lg:col-span-8 [&_h2]:scroll-mt-28">
            <nav className="mb-6 text-xs text-ink-muted" aria-label="Breadcrumb">
              <Link href="/blog" className="transition hover:text-ink">Blog</Link>
              <span className="mx-2">/</span>
              <span>{m.crumb}</span>
            </nav>

            <header className="mb-10">
              <div className="flex items-center gap-4">
                <img src="/logo-mark.png" alt="DuupFlow" className="h-8 w-8 object-contain" />
                <span aria-hidden className="text-xl text-ink-muted">×</span>
                <img src={PARTNER.logo} alt="FanCRM" className="h-8 w-auto object-contain" />
                <Badge variant="primary">{m.partner}</Badge>
              </div>
              <h1 className="mt-6 text-3xl font-bold leading-tight tracking-tight text-ink md:text-4xl">{m.h1}</h1>
              <div className="mt-5 flex items-center gap-3 text-xs uppercase tracking-wide text-ink-muted">
                <time dateTime={PUBLISHED_AT}>
                  {new Date(PUBLISHED_AT).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-US", { day: "numeric", month: "long", year: "numeric" })}
                </time>
                <span>•</span>
                <span>{m.reading}</span>
              </div>
            </header>

            <div className="space-y-6">{BODY[lang].map((b, i) => renderBlock(b, i, lang))}</div>

            <section className="mt-16 border-t border-line pt-10">
              <h2 id="faq" className="mb-6 text-2xl font-semibold tracking-tight text-ink">{m.faqTitle}</h2>
              <div className="space-y-6">
                {FAQ[lang].map((f) => (
                  <div key={f.q}>
                    <h3 className="mb-2 text-base font-semibold text-ink">{f.q}</h3>
                    <p className="text-sm leading-relaxed text-ink-muted">{f.a}</p>
                  </div>
                ))}
              </div>
            </section>

            <div className="mt-12 border-t border-line pt-6">
              <Link href="/blog" className="text-sm text-ink-muted transition hover:text-ink">{m.back}</Link>
            </div>
          </article>

          <aside className="hidden lg:col-span-4 lg:flex lg:justify-end">
            <div className="sticky top-28 h-fit w-64 xl:w-72">
              <ArticleTOC sections={SECTIONS[lang]} />
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}
