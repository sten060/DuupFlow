// src/app/[locale]/blog/dropp-x-duupflow/page.tsx
//
// Article partenaire « Dropp x DuupFlow » — bilingue (FR + EN indexés, même slug).
// Les faits sur Dropp viennent UNIQUEMENT de src/data/partners.ts (repris de
// dropp.fans). Rien n'est inventé : les infos non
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

const SLUG = "dropp-x-duupflow";
const PUBLISHED_AT = "2026-12-10";
const CANONICAL_FR = publicPath("fr", `/blog/${SLUG}`);
const CANONICAL_EN = publicPath("en", `/blog/${SLUG}`);
const DROPP = PARTNERS.find((p) => p.key === "dropp")!;

type Lang = "fr" | "en";

const META = {
  fr: {
    title: "Dropp x DuupFlow : du reel au paiement, pour les agences OFM",
    description:
      "DuupFlow produit des variantes uniques pour tous vos comptes, Dropp encaisse les ventes directement dans Telegram. Comment les deux outils s'enchaînent.",
    h1: "Dropp x DuupFlow : le système complet, du reel au paiement",
    crumb: "Dropp x DuupFlow",
    faqTitle: "Questions fréquentes",
    back: "← Tous les articles",
    reading: "6 min de lecture",
    partner: "Partenaire officiel",
  },
  en: {
    title: "Dropp x DuupFlow: from reel to payment, for OFM agencies",
    description:
      "DuupFlow makes unique variants for every account, Dropp collects sales right inside Telegram. How the two tools fit together.",
    h1: "Dropp x DuupFlow: the complete system, from reel to payment",
    crumb: "Dropp x DuupFlow",
    faqTitle: "FAQ",
    back: "← All articles",
    reading: "6 min read",
    partner: "Official partner",
  },
};

const SECTIONS = {
  fr: [
    { id: "duupflow", label: "DuupFlow, c'est quoi ?" },
    { id: "relais", label: "Du trafic à la vente" },
    { id: "dropp", label: "Dropp, c'est quoi ?" },
    { id: "fonctionnalites", label: "Ce que fait Dropp" },
    { id: "systeme", label: "Le système en 3 étapes" },
    { id: "pourquoi", label: "Pourquoi ce partenariat" },
    { id: "faq", label: "Questions fréquentes" },
  ],
  en: [
    { id: "duupflow", label: "What is DuupFlow?" },
    { id: "relais", label: "From traffic to sales" },
    { id: "dropp", label: "What is Dropp?" },
    { id: "fonctionnalites", label: "What Dropp does" },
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
    { t: "lead", text: "Une agence OFM a deux problèmes à régler : **attirer du trafic** sur ses comptes, puis **transformer ce trafic en ventes**. DuupFlow s'occupe du premier. Dropp, notre partenaire officiel, s'occupe du second." },
    { t: "p", text: "Dans cet article : ce que fait DuupFlow, comment Dropp prend le relais, et le système complet en 3 étapes." },

    { t: "h2", id: "duupflow", text: "DuupFlow, c'est quoi ?" },
    { t: "p", text: "DuupFlow est l'outil qui fait le **trafic**. Tu importes une vidéo de ta modèle, DuupFlow en sort des dizaines de copies uniques : une par compte Instagram ou TikTok, que les plateformes voient comme des posts neufs." },
    {
      t: "ul",
      items: [
        "**Duplication** : des copies identiques à l'œil, mais chaque fichier est neuf pour les plateformes (métadonnées, réencodage, empreinte).",
        "**Duplication IA** : jusqu'à 50 versions visiblement différentes d'une même vidéo (légende, cadrage, couleurs, sous-titres).",
        "**Éditeur IA** : reproduit sur tes rushs les formats qui marchent déjà.",
        "**Espaces créateurs** : un espace par créateur ou créatrice, avec ses réglages, son brief et son équipe.",
      ],
    },

    { t: "h2", id: "relais", text: "Du trafic à la vente" },
    { t: "p", text: "Plus de comptes et plus de posts, c'est plus de visites. Mais une visite ne rapporte rien tant qu'elle n'est pas **convertie** : le fan doit rejoindre ton canal, discuter, puis payer." },
    { t: "p", text: "C'est là que Dropp prend le relais : **DuupFlow amène le trafic, Dropp transforme ce trafic en ventes**, directement dans Telegram." },

    { t: "h2", id: "dropp", text: "Dropp, c'est quoi ?" },
    { t: "p", text: `${DROPP.pitch.fr}` },
    { t: "p", text: "Dropp s'adresse aux créatrices et aux agences qui vendent du contenu à leur audience Telegram." },

    { t: "h2", id: "fonctionnalites", text: "Ce que fait Dropp" },
    { t: "ul", items: DROPP.highlights.map((h) => `**${h.title.fr}** : ${h.desc.fr}`) },

    { t: "h2", id: "systeme", text: "Le système en 3 étapes" },
    {
      t: "steps",
      items: [
        { who: "DuupFlow", title: "Du trafic en volume", desc: "1 vidéo de ta modèle → des dizaines de variantes uniques, une par compte Instagram ou TikTok." },
        { who: "Telegram", title: "Une audience à toi", desc: "Chaque reel renvoie vers ton canal Telegram. Si un compte saute, tu ne perds pas ton audience." },
        { who: "Dropp", title: "Encaisse sans friction", desc: "Le fan paie directement dans Telegram, sans quitter la conversation." },
      ],
    },

    { t: "h2", id: "pourquoi", text: "Pourquoi ce partenariat" },
    { t: "p", text: "Les deux outils couvrent deux étapes qui se suivent : DuupFlow produit le contenu, Dropp encaisse les ventes. Aucun des deux ne fait le travail de l'autre." },

    { t: "cta" },
  ],
  en: [
    { t: "lead", text: "An OFM agency has two problems to solve: **getting traffic** to its accounts, then **turning that traffic into sales**. DuupFlow handles the first. Dropp, our official partner, handles the second." },
    { t: "p", text: "In this article: what DuupFlow does, how Dropp takes over, and the full 3-step system." },

    { t: "h2", id: "duupflow", text: "What is DuupFlow?" },
    { t: "p", text: "DuupFlow is the tool that brings the **traffic**. Upload one video of your model and DuupFlow turns it into dozens of unique copies: one per Instagram or TikTok account, seen by the platforms as brand-new posts." },
    {
      t: "ul",
      items: [
        "**Duplication**: copies that look identical, but every file is new to the platforms (metadata, re-encoding, fingerprint).",
        "**AI Duplication**: up to 50 visibly different versions of the same video (caption, framing, colors, subtitles).",
        "**AI Editor**: recreates the formats that already work, on your own footage.",
        "**Creator workspaces**: one space per creator, with their settings, brief and team.",
      ],
    },

    { t: "h2", id: "relais", text: "From traffic to sales" },
    { t: "p", text: "More accounts and more posts mean more visits. But a visit earns nothing until it is **converted**: the fan has to join your channel, chat, then pay." },
    { t: "p", text: "That's where Dropp takes over: **DuupFlow brings the traffic, Dropp turns that traffic into sales**, right inside Telegram." },

    { t: "h2", id: "dropp", text: "What is Dropp?" },
    { t: "p", text: `${DROPP.pitch.en}` },
    { t: "p", text: "Dropp is built for creators and agencies who sell content to their Telegram audience." },

    { t: "h2", id: "fonctionnalites", text: "What Dropp does" },
    { t: "ul", items: DROPP.highlights.map((h) => `**${h.title.en}**: ${h.desc.en}`) },

    { t: "h2", id: "systeme", text: "The 3-step system" },
    {
      t: "steps",
      items: [
        { who: "DuupFlow", title: "High-volume traffic", desc: "1 video of your model → dozens of unique variants, one per Instagram or TikTok account." },
        { who: "Telegram", title: "An audience you own", desc: "Every reel points to your Telegram channel. If an account gets banned, you keep your audience." },
        { who: "Dropp", title: "Get paid without friction", desc: "Fans pay right inside Telegram, without leaving the chat." },
      ],
    },

    { t: "h2", id: "pourquoi", text: "Why this partnership" },
    { t: "p", text: "The two tools cover two consecutive steps: DuupFlow produces the content, Dropp collects the sales. Neither does the other's job." },

    { t: "cta" },
  ],
};

const FAQ: Record<Lang, { q: string; a: string }[]> = {
  fr: [
    { q: "Faut-il un abonnement pour utiliser Dropp ?", a: "Non. D'après dropp.fans, il n'y a ni abonnement ni frais d'installation : Dropp prend une commission sur les ventes réussies uniquement." },
    { q: "Dropp fonctionne-t-il seulement sur Telegram ?", a: "Les liens de paiement Dropp se partagent sur Telegram ou n'importe quelle messagerie." },
    { q: "Quel est le lien entre DuupFlow et Dropp ?", a: "DuupFlow crée des variantes uniques d'une vidéo pour la publier sur plusieurs comptes. Dropp encaisse ensuite les ventes faites à l'audience que ces comptes attirent. Les deux outils sont indépendants et s'utilisent séparément." },
  ],
  en: [
    { q: "Do I need a subscription to use Dropp?", a: "No. According to dropp.fans, there is no subscription and no setup fee: Dropp takes a commission on successful sales only." },
    { q: "Does Dropp only work on Telegram?", a: "Dropp payment links can be shared on Telegram or any messaging app." },
    { q: "How are DuupFlow and Dropp connected?", a: "DuupFlow makes unique variants of a video so you can post it on several accounts. Dropp then collects the sales made to the audience those accounts bring in. The two tools are independent and used separately." },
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
          <Button href={DROPP.url} external variant="secondary">
            {DROPP.cta[lang]}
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

export default async function DroppArticlePage({ params }: { params: Promise<{ locale: string }> }) {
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
      { "@type": "Organization", name: "Dropp", url: DROPP.url },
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
                <img src={DROPP.logo} alt="Dropp" className="h-8 w-auto object-contain" />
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
