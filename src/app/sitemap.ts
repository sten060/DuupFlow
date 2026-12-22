import { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/i18n/routes";
const LOCALES = ["fr", "en"] as const;

// Localised public pages. The middleware also handles legacy URLs
// (/fonctionnalites, /tarifs, etc.) via 301s — those are kept out of the
// sitemap so crawlers only see the canonical addresses (English at the root,
// French under /fr — see src/lib/i18n/routes.ts).
// lastModified = date de la DERNIÈRE MODIFICATION DU CONTENU de la page (texte,
// prix, sections) — pas du design. Obligatoire : une date « maintenant » à
// chaque lecture apprend à Google à ignorer nos dates. À changer à la main
// quand on modifie vraiment une page.
const LOCALIZED_PATHS: Array<{ path: string; changeFrequency: "weekly" | "monthly" | "yearly"; priority: number; lastModified: string }> = [
  { path: "",               changeFrequency: "weekly",  priority: 1.0, lastModified: "2026-12-10" }, // home
  { path: "/pricing",       changeFrequency: "monthly", priority: 0.8, lastModified: "2026-12-10" },
  { path: "/partners",      changeFrequency: "monthly", priority: 0.5, lastModified: "2026-12-10" },
  { path: "/partners/dropp", changeFrequency: "monthly", priority: 0.6, lastModified: "2026-12-10" },
  { path: "/demo-request",  changeFrequency: "yearly",  priority: 0.4, lastModified: "2026-11-10" },
  { path: "/legal",         changeFrequency: "yearly",  priority: 0.2, lastModified: "2026-11-10" },
  { path: "/blog",          changeFrequency: "weekly",  priority: 0.7, lastModified: "2026-12-10" },
  { path: "/capcut-alternative", changeFrequency: "monthly", priority: 0.8, lastModified: "2026-12-08" },
  { path: "/metaghost-alternative", changeFrequency: "monthly", priority: 0.8, lastModified: "2026-12-08" },
  { path: "/reeep-alternative", changeFrequency: "monthly", priority: 0.8, lastModified: "2026-12-08" },
  { path: "/submagic-alternative", changeFrequency: "monthly", priority: 0.8, lastModified: "2026-11-24" },
  { path: "/docs/api",      changeFrequency: "monthly", priority: 0.6, lastModified: "2026-12-10" },
  { path: "/docs",          changeFrequency: "monthly", priority: 0.7, lastModified: "2026-11-26" },
  { path: "/docs/duplication-video", changeFrequency: "monthly", priority: 0.6, lastModified: "2026-11-18" },
  { path: "/docs/duplication-image", changeFrequency: "monthly", priority: 0.6, lastModified: "2026-11-18" },
  { path: "/docs/editeur-ia", changeFrequency: "monthly", priority: 0.6, lastModified: "2026-11-18" },
  { path: "/docs/scraper", changeFrequency: "monthly", priority: 0.6, lastModified: "2026-11-02" },
  { path: "/docs/comparateur", changeFrequency: "monthly", priority: 0.6, lastModified: "2026-11-18" },
  { path: "/docs/compresseur", changeFrequency: "monthly", priority: 0.6, lastModified: "2026-11-02" },
  { path: "/docs/variation-ia", changeFrequency: "monthly", priority: 0.6, lastModified: "2026-11-02" },
  { path: "/docs/retirer-detection-ia", changeFrequency: "monthly", priority: 0.6, lastModified: "2026-11-18" },
  { path: "/docs/createurs-et-roles", changeFrequency: "monthly", priority: 0.6, lastModified: "2026-11-18" },
  { path: "/docs/google-drive", changeFrequency: "monthly", priority: 0.6, lastModified: "2026-11-18" },
  { path: "/docs/premiers-pas", changeFrequency: "monthly", priority: 0.6, lastModified: "2026-11-18" },
  { path: "/docs/duplication-ia", changeFrequency: "monthly", priority: 0.6, lastModified: "2026-11-18" },
  { path: "/docs/textes-video", changeFrequency: "monthly", priority: 0.6, lastModified: "2026-12-10" },
  { path: "/docs/claude-integre", changeFrequency: "monthly", priority: 0.6, lastModified: "2026-11-18" },
  { path: "/docs/abonnement-et-tokens", changeFrequency: "monthly", priority: 0.6, lastModified: "2026-12-10" },
  { path: "/docs/depannage", changeFrequency: "monthly", priority: 0.6, lastModified: "2026-11-18" },
  { path: "/login",         changeFrequency: "yearly",  priority: 0.4, lastModified: "2026-11-10" },
  { path: "/register",      changeFrequency: "yearly",  priority: 0.5, lastModified: "2026-12-10" },
  { path: "/legal/terms",   changeFrequency: "yearly",  priority: 0.3, lastModified: "2026-11-10" },
  { path: "/legal/privacy", changeFrequency: "yearly",  priority: 0.3, lastModified: "2026-11-10" },
];

// EN-only top-level pages (no FR version, no hreflang). The /fr route 301s to
// the root English URL, so only that one is listed here. (Vide : Submagic a
// maintenant sa version française.)
const EN_ONLY_PATHS: Array<{ path: string; changeFrequency: "weekly" | "monthly" | "yearly"; priority: number; lastModified: string }> = [
  { path: "/best-video-spoofer", changeFrequency: "monthly", priority: 0.8, lastModified: "2026-12-22" },
  { path: "/instagram-spoofer", changeFrequency: "monthly", priority: 0.8, lastModified: "2026-12-22" },
  { path: "/tiktok-spoofer", changeFrequency: "monthly", priority: 0.8, lastModified: "2026-12-22" },
  // Articles de blog EN uniquement (pas de version FR, pas de hreflang).
  { path: "/blog/instagram-duplicate-content", changeFrequency: "monthly", priority: 0.7, lastModified: "2026-12-22" },
  { path: "/blog/repost-tiktok-without-zero-views", changeFrequency: "monthly", priority: 0.7, lastModified: "2026-12-22" },
  { path: "/onlyfans-agency-tools", changeFrequency: "monthly", priority: 0.8, lastModified: "2026-12-08" },
];

// FR-only articles. EN URL serves a stub linking to FR, so we only list FR
// in the sitemap to keep the canonical signal clean.
const FR_ARTICLES: Array<{ slug: string; lastModified: string }> = [];

// Fully bilingual articles — both FR and EN indexed (each self-canonical, linked
// via hreflang). Slugs are the folder names; absoluteUrl() swaps in the
// translated English address (routes.ts).
// enLastModified : quand seule la version anglaise a changé.
const BILINGUAL_ARTICLES: Array<{ frSlug: string; enSlug: string; lastModified: string; enLastModified?: string }> = [
  {
    frSlug: "desirely-x-duupflow",
    enSlug: "desirely-x-duupflow",
    lastModified: "2026-12-10",
  },
  {
    frSlug: "fancrm-x-duupflow",
    enSlug: "fancrm-x-duupflow",
    lastModified: "2026-12-10",
  },
  {
    frSlug: "dropp-x-duupflow",
    enSlug: "dropp-x-duupflow",
    lastModified: "2026-12-10",
  },
  {
    frSlug: "meilleur-outil-uniquifier-videos-en-masse",
    enSlug: "meilleur-outil-uniquifier-videos-en-masse",
    lastModified: "2026-11-30",
  },
  {
    frSlug: "reels-d-essai-variantes-en-masse",
    enSlug: "reels-d-essai-variantes-en-masse",
    lastModified: "2026-11-30",
  },
  {
    frSlug: "agence-onlyfans-reels-instagram-plusieurs-comptes",
    enSlug: "agence-onlyfans-reels-instagram-plusieurs-comptes",
    lastModified: "2026-11-11",
  },
  {
    frSlug: "reposter-meme-video-plusieurs-comptes-tiktok-instagram",
    enSlug: "reposter-meme-video-plusieurs-comptes-tiktok-instagram",
    lastModified: "2026-08-01",
  },
  {
    frSlug: "creer-un-mois-de-reels-automatique-ia",
    enSlug: "creer-un-mois-de-reels-automatique-ia",
    lastModified: "2026-11-02",
  },
  {
    frSlug: "duupflow-pas-qu-un-simple-spoofer",
    enSlug: "duupflow-pas-qu-un-simple-spoofer",
    lastModified: "2026-11-02",
  },
  {
    frSlug: "editeur-video-ia",
    enSlug: "ai-video-editor",
    lastModified: "2026-08-06",
  },
  {
    frSlug: "tiktok-ineligible-recommandations",
    enSlug: "tiktok-ineligible-for-recommendation",
    lastModified: "2026-11-24",
    enLastModified: "2026-12-22",
  },
  {
    frSlug: "instagram-contenus-non-originaux",
    enSlug: "instagram-contenus-non-originaux",
    lastModified: "2026-12-22",
  },
  {
    frSlug: "automatiser-production-contenu-api-duupflow",
    enSlug: "automatiser-production-contenu-api-duupflow",
    lastModified: "2026-07-04",
  },
];

export default function sitemap(): MetadataRoute.Sitemap {

  // Adresses publiques uniquement : anglais à la racine, français sous /fr,
  // slugs traduits via routes.ts. Aucune adresse /en/… (redirigées en 301).
  const localizedEntries: MetadataRoute.Sitemap = LOCALES.flatMap((locale) =>
    LOCALIZED_PATHS.map(({ path, changeFrequency, priority, lastModified }) => ({
      url: absoluteUrl(locale, path || "/"),
      lastModified: new Date(lastModified),
      changeFrequency,
      priority,
    })),
  );

  const enOnlyEntries: MetadataRoute.Sitemap = EN_ONLY_PATHS.map(({ path, changeFrequency, priority, lastModified }) => ({
    url: absoluteUrl("en", path),
    lastModified: new Date(lastModified),
    changeFrequency,
    priority,
  }));

  const articleEntries: MetadataRoute.Sitemap = FR_ARTICLES.map((a) => ({
    url: absoluteUrl("fr", `/blog/${a.slug}`),
    lastModified: new Date(a.lastModified),
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const bilingualEntries: MetadataRoute.Sitemap = BILINGUAL_ARTICLES.flatMap((a) => [
    {
      url: absoluteUrl("fr", `/blog/${a.frSlug}`),
      lastModified: new Date(a.lastModified),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    },
    {
      url: absoluteUrl("en", `/blog/${a.enSlug}`),
      lastModified: new Date(a.enLastModified ?? a.lastModified),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    },
  ]);

  return [...localizedEntries, ...enOnlyEntries, ...articleEntries, ...bilingualEntries];
}
