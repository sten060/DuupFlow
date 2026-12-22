// src/app/[locale]/blog/page.tsx
//
// Index of the DuupFlow blog. Each article lives in its own folder under
// /app/[locale]/blog/<slug>/page.tsx. To add a new article: create the
// folder, write page.tsx, then add an entry to ARTICLES below.
//
// This intentionally uses plain TSX (no MDX / CMS) so we don't pull in
// any new dependency. The data layer is a typed array — if we ever
// migrate to MDX or a CMS, this stays as the seed list during cutover.

import type { Metadata } from "next";
import { asLocale, pageMetadata } from "@/lib/i18n/seo";
import Link from "@/components/LocaleLink";
import { notFound } from "next/navigation";
import { Label } from "@/components/landing/shell";
import { Badge, cardClasses } from "@/components/ui";

type Article = {
  slug: string;          // FR / default slug
  slugEn?: string;       // EN slug when it differs from the FR one
  /** Locale in which the article is authored. Bilingual articles set both
   *  the *En fields; FR-only ones fall back to the FR copy under /en. */
  locale: "fr" | "en";
  title: string;
  titleEn?: string;
  excerpt: string;
  excerptEn?: string;
  publishedAt: string;   // ISO date
  readingMinutes: number;
  /** Article anglais uniquement : absent de l'index français. */
  enOnly?: boolean;
};

const ARTICLES: Article[] = [
  {
    slug: "repost-tiktok-without-zero-views",
    locale: "en",
    enOnly: true,
    title: "How to repost a TikTok without getting 0 views",
    excerpt:
      "Why reposted TikToks drop to 0 views, the mistakes to avoid, and a clean method to repost a video or post it on several accounts.",
    publishedAt: "2026-12-22",
    readingMinutes: 7,
  },
  {
    slug: "instagram-duplicate-content",
    locale: "en",
    enOnly: true,
    title: "Instagram duplicate content: how detection works and how to repost",
    excerpt:
      "How Instagram spots a duplicate video (file, metadata, what's on screen), what happens to it, and how to repost on several accounts.",
    publishedAt: "2026-12-22",
    readingMinutes: 7,
  },
  {
    slug: "desirely-x-duupflow",
    locale: "fr",
    title: "Desirely x DuupFlow : du reel publié à la vente en conversation",
    titleEn: "Desirely x DuupFlow: from a posted reel to a sale in the chat",
    excerpt:
      "DuupFlow produit des variantes uniques pour tous vos comptes, Desirely fait chatter une IA avec chaque fan sur OnlyFans, MYM, Reveal et Uncove. Comment les deux outils s'enchaînent.",
    excerptEn:
      "DuupFlow makes unique variants for every account, Desirely has an AI chat with every fan on OnlyFans, MYM, Reveal and Uncove. How the two tools fit together.",
    publishedAt: "2026-12-10",
    readingMinutes: 5,
  },
  {
    slug: "fancrm-x-duupflow",
    locale: "fr",
    title: "FanCRM x DuupFlow : du contenu publié aux fans qui répondent",
    titleEn: "FanCRM x DuupFlow: from published content to fans who reply",
    excerpt:
      "DuupFlow produit des variantes uniques pour tous vos comptes, FanCRM répond aux DM avec un chatbot IA et gère l'agence. Comment les deux outils s'enchaînent.",
    excerptEn:
      "DuupFlow makes unique variants for every account, FanCRM answers DMs with an AI chatbot and runs the agency. How the two tools fit together.",
    publishedAt: "2026-12-10",
    readingMinutes: 5,
  },
  {
    slug: "dropp-x-duupflow",
    locale: "fr",
    title: "Dropp x DuupFlow : le système complet, du reel au paiement",
    titleEn: "Dropp x DuupFlow: the complete system, from reel to payment",
    excerpt:
      "DuupFlow produit des variantes uniques pour tous vos comptes, Dropp encaisse les ventes directement dans Telegram. Comment les deux outils s'enchaînent.",
    excerptEn:
      "DuupFlow makes unique variants for every account, Dropp collects sales right inside Telegram. How the two tools fit together.",
    publishedAt: "2026-12-10",
    readingMinutes: 6,
  },
  {
    slug: "meilleur-outil-uniquifier-videos-en-masse",
    slugEn: "best-bulk-video-uniquifier",
    locale: "fr",
    title: "Les meilleurs outils pour rendre des vidéos uniques en masse en 2026",
    titleEn: "The best bulk video uniquifiers in 2026, compared",
    excerpt:
      "DuupFlow, MetaGhost, Reeep, Duplyfi, UniqVid et Video Unique Booster comparés : traitement en masse, fichier, variations visuelles, prix et pour qui.",
    excerptEn:
      "DuupFlow, MetaGhost, Reeep, Duplyfi, UniqVid and Video Unique Booster compared: bulk processing, file changes, visual variation, price and who each is for.",
    publishedAt: "2026-11-30",
    readingMinutes: 8,
  },
  {
    slug: "reels-d-essai-variantes-en-masse",
    slugEn: "trial-reels-variations-at-scale",
    locale: "fr",
    title: "Comment créer des variantes de reels d'essai en masse",
    titleEn: "How to create trial reels variations at scale",
    excerpt:
      "Une vidéo gagnante, 10 à 50 variantes uniques, quelques reels d'essai par jour à heures fixes : la méthode pas à pas, et les erreurs à éviter.",
    excerptEn:
      "One winning video, 10 to 50 unique variants, a few trial reels a day at fixed times: the step-by-step method, and the mistakes to avoid.",
    publishedAt: "2026-11-30",
    readingMinutes: 7,
  },
  {
    slug: "agence-onlyfans-reels-instagram-plusieurs-comptes",
    slugEn: "onlyfans-agency-instagram-reels-multiple-accounts",
    locale: "fr",
    title: "Comment les agences OnlyFans font grandir leurs reels Instagram sur plusieurs comptes",
    titleEn: "How OnlyFans Agencies Scale Instagram Reels Across Multiple Accounts",
    excerpt:
      "Le système de contenu des agences OFM pour publier des reels sur de nombreux comptes Instagram : recyclage des reels gagnants, copies uniques, variantes de hooks et un workflow hebdo qui prend moins d'une heure.",
    excerptEn:
      "The content system OFM agencies use to post reels on many Instagram accounts: winning-reel recycling, unique copies, hook variants and a weekly workflow that takes under an hour.",
    publishedAt: "2026-11-11",
    readingMinutes: 6,
  },
  {
    slug: "creer-un-mois-de-reels-automatique-ia",
    locale: "fr",
    title: "Créer un mois de reels en automatique avec l'IA : le workflow complet",
    titleEn: "Create a month of reels automatically with AI: the complete workflow",
    excerpt:
      "Des centaines de reels par mois sans monteur : l'éditeur IA monte les vidéos à partir des rushes, le duplicateur en fait des copies uniques pour chaque compte.",
    excerptEn:
      "Hundreds of reels a month without an editor: the AI editor cuts the videos from raw footage, the duplicator turns them into unique copies for every account.",
    publishedAt: "2026-11-02",
    readingMinutes: 9,
  },
  {
    slug: "duupflow-pas-qu-un-simple-spoofer",
    locale: "fr",
    title: "DuupFlow : pas qu'un simple spoofer",
    titleEn: "DuupFlow: more than just a spoofer",
    excerpt:
      "DuupFlow est un spoofer vidéo et photo couplé à un éditeur vidéo IA, pensé pour les agences : il monte tes vidéos avec Claude, puis les duplique en copies uniques prêtes à reposter.",
    excerptEn:
      "DuupFlow is a video and photo spoofer paired with an AI video editor, built for agencies: it edits your videos with Claude, then duplicates them into unique copies ready to repost.",
    publishedAt: "2026-11-02",
    readingMinutes: 7,
  },
  {
    slug: "editeur-video-ia",
    slugEn: "ai-video-editor",
    locale: "fr",
    title: "L'éditeur vidéo IA de DuupFlow, propulsé par Claude",
    titleEn: "The DuupFlow AI Video Editor, powered by Claude",
    excerpt:
      "DuupFlow donne les outils, tu apportes tes rushes, et Claude fait le montage. Tu décris ce que tu veux, Claude assemble la vidéo et en sort autant de variantes différentes que tu veux.",
    excerptEn:
      "DuupFlow gives the tools, you bring your footage, and Claude does the editing. You describe what you want, Claude assembles the video and outputs as many different variations as you want.",
    publishedAt: "2026-08-06",
    readingMinutes: 6,
  },
  {
    slug: "reposter-meme-video-plusieurs-comptes-tiktok-instagram",
    locale: "fr",
    title: "Reposter la même vidéo sur plusieurs comptes TikTok et Instagram : la méthode qui fonctionne en 2026",
    titleEn: "Reposting the same video across multiple TikTok and Instagram accounts: the method that works in 2026",
    excerpt:
      "Reposter le même fichier sur plusieurs comptes ne marche pas : les plateformes reconnaissent le doublon et coupent la portée. La solution est de générer des copies uniques.",
    excerptEn:
      "Reposting the same file across multiple accounts doesn't work: platforms recognize the duplicate and cut reach. The fix is to generate unique copies.",
    publishedAt: "2026-08-01",
    readingMinutes: 8,
  },
  {
    slug: "automatiser-production-contenu-api-duupflow",
    locale: "fr",
    title: "Automatiser toute sa production de contenu avec l'API DuupFlow",
    titleEn: "Automate your entire content production with the DuupFlow API",
    excerpt:
      "Un pipeline qui tourne seul : Google Drive → tri IA → duplication DuupFlow → dispatch par compte → planning. Le guide complet, avec un prompt Claude Code à copier-coller pour tout reproduire.",
    excerptEn:
      "A pipeline that runs itself: Google Drive → AI sort → DuupFlow duplication → per-account dispatch → schedule. The full guide, with a copy-paste Claude Code prompt to reproduce it all.",
    publishedAt: "2026-07-04",
    readingMinutes: 9,
  },
  {
    slug: "tiktok-ineligible-recommandations",
    slugEn: "tiktok-ineligible-for-recommendation",
    locale: "fr",
    title: "TikTok « inéligible aux recommandations » : ce que ça veut dire et comment régler le problème",
    titleEn: "TikTok “Ineligible for Recommendation”: What It Means and How to Fix It",
    excerpt:
      "Ce que veut dire « inéligible aux recommandations » sur TikTok, les 3 raisons, combien de temps ça dure, et la solution étape par étape, y compris pour reposter sans te refaire flag.",
    excerptEn:
      "What “ineligible for recommendation” means on TikTok, the 3 reasons it happens, how long it lasts, and a step-by-step fix, including how to repost without getting flagged again.",
    publishedAt: "2026-06-21",
    readingMinutes: 7,
  },
  {
    slug: "instagram-contenus-non-originaux",
    locale: "fr",
    title: "Instagram et les contenus non originaux : ce qui change pour vos comptes en 2026",
    titleEn: "Instagram unoriginal content rule: why reposts get 0 views",
    excerpt:
      "Instagram limite la portée des comptes qui republient du contenu sans transformation. Décryptage de la mise à jour, des comptes impactés, et de la stratégie multi-comptes à adopter.",
    excerptEn:
      "Instagram limits the reach of accounts that repost content without transformation. A breakdown of the update, who's affected, and the multi-account strategy to adopt.",
    publishedAt: "2026-05-23",
    readingMinutes: 7,
  },
];

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata(asLocale(locale), "/blog", {
    en: {
      title: "DuupFlow Blog",
      description: "Insights on content distribution across Instagram, TikTok and other social platforms.",
    },
    fr: {
      title: "Blog DuupFlow",
      description: "Analyses et conseils sur la diffusion de contenu sur Instagram, TikTok et les plateformes sociales.",
    },
  });
}

export default async function BlogIndex({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (locale !== "fr" && locale !== "en") notFound();
  const isFr = locale === "fr";

  const THUMBS = [
    "from-primary/10 to-accent/15",
    "from-accent/15 to-primary/10",
    "from-primary/15 to-primary/5",
    "from-accent/10 to-primary/10",
    "from-primary/10 to-accent/20",
  ];
  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString(isFr ? "fr-FR" : "en-US", { day: "numeric", month: "long", year: "numeric" });
  const pick = (a: Article) => ({
    slug: isFr ? a.slug : a.slugEn ?? a.slug,
    title: isFr ? a.title : a.titleEn ?? a.title,
    excerpt: isFr ? a.excerpt : a.excerptEn ?? a.excerpt,
  });

  const [featured, ...rest] = ARTICLES.filter((a) => !(isFr && a.enOnly));
  const f = pick(featured);

  return (
    <div>
      {/* En-tête */}
      <section className="relative overflow-hidden px-6 pb-14 pt-12 sm:pt-16">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[520px]"
          style={{ background: "radial-gradient(60% 100% at 50% 0%, rgb(var(--ds-primary-rgb) / 0.10), transparent 70%)" }} />
        <div className="relative mx-auto max-w-3xl text-center">
          <Label>{isFr ? "Blog" : "Blog"}</Label>
          <h1 className="mx-auto mt-6 max-w-2xl text-4xl font-semibold text-ink">
            {isFr ? "Reposter plus intelligemment." : "Repost smarter."}
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-ink-muted sm:text-lg">
            {isFr
              ? "Analyses, mises à jour algo et stratégies de diffusion pour les créateurs et agences multi-comptes."
              : "Algorithm updates and distribution strategies for multi-account creators and agencies."}
          </p>
        </div>
      </section>

      {/* Articles */}
      <section className="px-6 pb-24">
        <div className="mx-auto max-w-6xl">
          {/* À la une */}
          <Link href={`/blog/${f.slug}`}
            className={cardClasses({ variant: "featured", padding: "none", interactive: true, className: "group grid overflow-hidden md:grid-cols-2" })}>
            <div className={`relative min-h-[240px] bg-gradient-to-br ${THUMBS[0]} md:min-h-[360px]`}>
              <Badge variant="primary" className="absolute left-5 top-5">
                {isFr ? "À la une" : "Featured"}
              </Badge>
            </div>
            <div className="flex flex-col justify-center p-8 sm:p-10">
              <div className="flex items-center gap-2.5 text-xs text-ink-muted">
                <span>{fmt(featured.publishedAt)}</span><span className="text-line-strong">•</span>
                <span>{featured.readingMinutes} min</span>
              </div>
              <h2 className="mt-3 text-2xl font-semibold leading-snug tracking-tight text-ink sm:text-3xl">{f.title}</h2>
              <p className="mt-3 text-base leading-relaxed text-ink-muted">{f.excerpt}</p>
              <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                {isFr ? "Lire l'article" : "Read article"}
                <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
              </span>
            </div>
          </Link>

          {/* Grille */}
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {rest.map((a, i) => {
              const p = pick(a);
              return (
                <Link key={a.slug} href={`/blog/${p.slug}`}
                  className={cardClasses({ padding: "none", interactive: true, className: "group flex flex-col overflow-hidden" })}>
                  <div className={`aspect-[16/10] bg-gradient-to-br ${THUMBS[(i + 1) % THUMBS.length]}`} />
                  <div className="flex flex-1 flex-col p-6">
                    <div className="flex items-center gap-2.5 text-xs text-ink-muted">
                      <span>{fmt(a.publishedAt)}</span><span className="text-line-strong">•</span>
                      <span>{a.readingMinutes} min</span>
                    </div>
                    <h3 className="mt-2.5 text-lg font-semibold leading-snug tracking-tight text-ink">{p.title}</h3>
                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-muted">{p.excerpt}</p>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                      {isFr ? "Lire l'article" : "Read article"}
                      <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
