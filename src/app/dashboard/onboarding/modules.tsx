import type { ReactNode } from "react";

/**
 * Config for the self-paced onboarding.
 *
 *   • ONBOARDING_MODULES drives BOTH the overview card (icon + name + tagline)
 *     and the per-module coach (spotlight steps).
 *   • Each `key` doubles as the progress key (see markOnboardingSeen) and must
 *     match the route. `i18n` is the namespace suffix under `onb.*`.
 *   • Coach steps point at `data-tour-id` anchors that already exist on each
 *     module page. Steps are intentionally short — essentials only.
 */

export type CoachStep = {
  /** One or more data-tour-id anchors. The spotlight is their union box. */
  target: string[];
  titleKey: string;
  bodyKey: string;
  /** Preferred tooltip side relative to the target. Falls back automatically. */
  placement?: "right" | "below";
};

export type OnboardingModule = {
  /** Progress key + identity. Matches the route's last segment. */
  key: string;
  /** Exact pathname that triggers this module's coach. */
  route: string;
  /** Namespace under `onb.modules.*` / `onb.coach.*`. */
  i18n: string;
  /** Couleur du module — TOUJOURS un token (var(--ds-…)), jamais un hex. */
  accent: string;
  accentBg: string;
  accentBorder: string;
  icon: ReactNode;
  /** Empty = no spotlight coach (overview-only module). */
  steps: CoachStep[];
};

const IconImages = (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5">
    <rect x="3" y="3" width="18" height="18" rx="3" />
    <circle cx="8.5" cy="8.5" r="1.5" />
    <polyline points="21 15 16 10 5 21" />
  </svg>
);

const IconVideos = (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5">
    <rect x="2" y="5" width="14" height="14" rx="2" />
    <path d="M16 9l5-3v12l-5-3V9z" />
  </svg>
);

const IconSimilarity = (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5">
    <circle cx="11" cy="11" r="7" />
    <path d="m21 21-4.35-4.35" />
  </svg>
);

const IconGenerate = (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5">
    <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6L12 2z" />
  </svg>
);

export const ONBOARDING_MODULES: OnboardingModule[] = [
  {
    key: "images",
    route: "/dashboard/images",
    i18n: "images",
    accent: "var(--ds-accent)",
    accentBg: "rgb(var(--ds-accent-rgb) / 0.10)",
    accentBorder: "rgb(var(--ds-accent-rgb) / 0.30)",
    icon: IconImages,
    steps: [
      { target: ["img-dropzone"],              titleKey: "onb.coach.images.s1t", bodyKey: "onb.coach.images.s1b", placement: "right" },
      { target: ["img-copies"],                titleKey: "onb.coach.images.s2t", bodyKey: "onb.coach.images.s2b", placement: "right" },
      { target: ["img-country", "img-options"], titleKey: "onb.coach.images.s3t", bodyKey: "onb.coach.images.s3b", placement: "right" },
      { target: ["img-submit"],                titleKey: "onb.coach.images.s4t", bodyKey: "onb.coach.images.s4b", placement: "right" },
    ],
  },
  {
    key: "videos",
    route: "/dashboard/videos",
    i18n: "videos",
    accent: "var(--ds-primary)",
    accentBg: "rgb(var(--ds-primary-rgb) / 0.10)",
    accentBorder: "rgb(var(--ds-primary-rgb) / 0.30)",
    icon: IconVideos,
    steps: [
      // Même ordre que la page : IA (carte de gauche), manuelle, puis le
      // bandeau fin « Duplication avancée » en dessous. Carte IA absente
      // (beta fermée) → l'étape saute.
      { target: ["video-mode-ai"],       titleKey: "onb.coach.videos.s1t", bodyKey: "onb.coach.videos.s1b", placement: "below" },
      { target: ["video-mode-simple"],   titleKey: "onb.coach.videos.s2t", bodyKey: "onb.coach.videos.s2b", placement: "below" },
      { target: ["video-mode-advanced"], titleKey: "onb.coach.videos.s3t", bodyKey: "onb.coach.videos.s3b", placement: "below" },
    ],
  },
  {
    key: "similarity",
    route: "/dashboard/similarity",
    i18n: "similarity",
    accent: "var(--ds-success)",
    accentBg: "rgb(var(--ds-success-rgb) / 0.10)",
    accentBorder: "rgb(var(--ds-success-rgb) / 0.30)",
    icon: IconSimilarity,
    steps: [
      { target: ["sim-file1-dropzone", "sim-file2-dropzone"], titleKey: "onb.coach.similarity.s1t", bodyKey: "onb.coach.similarity.s1b", placement: "below" },
      { target: ["sim-submit"],                               titleKey: "onb.coach.similarity.s2t", bodyKey: "onb.coach.similarity.s2b", placement: "right" },
    ],
  },
  {
    key: "generate",
    route: "/dashboard/generate",
    i18n: "generate",
    accent: "var(--ds-primary)",
    accentBg: "rgb(var(--ds-primary-rgb) / 0.10)",
    accentBorder: "rgb(var(--ds-primary-rgb) / 0.30)",
    icon: IconGenerate,
    steps: [
      { target: ["gen-dropzone"],    titleKey: "onb.coach.generate.s1t", bodyKey: "onb.coach.generate.s1b", placement: "below" },
      { target: ["gen-mode-toggle"], titleKey: "onb.coach.generate.s2t", bodyKey: "onb.coach.generate.s2b", placement: "below" },
      { target: ["gen-submit"],      titleKey: "onb.coach.generate.s3t", bodyKey: "onb.coach.generate.s3b", placement: "below" },
      { target: ["gen-balance"],     titleKey: "onb.coach.generate.s4t", bodyKey: "onb.coach.generate.s4b", placement: "below" },
    ],
  },
];

/**
 * Extra coaches for sub-pages that aren't top-level modules (so they don't
 * appear in the overview card / replay menu, but still get a first-open coach).
 */
const EXTRA_COACHES: OnboardingModule[] = [
  {
    // Créateurs (espaces) : courte explication au 1er passage. Les étapes dont
    // l'élément n'existe pas pour ce rôle (VA : pas d'ajout, pas d'équipe) sautent.
    key: "workspaces",
    route: "/dashboard/workspaces",
    i18n: "workspaces",
    accent: "var(--ds-primary)",
    accentBg: "rgb(var(--ds-primary-rgb) / 0.10)",
    accentBorder: "rgb(var(--ds-primary-rgb) / 0.30)",
    icon: IconVideos,
    steps: [
      { target: ["ws-add"],   titleKey: "onb.coach.workspaces.s1t", bodyKey: "onb.coach.workspaces.s1b", placement: "below" },
      { target: ["ws-card"],  titleKey: "onb.coach.workspaces.s2t", bodyKey: "onb.coach.workspaces.s2b", placement: "right" },
      { target: ["ws-brief"], titleKey: "onb.coach.workspaces.s3t", bodyKey: "onb.coach.workspaces.s3b", placement: "right" },
      { target: ["ws-roles"], titleKey: "onb.coach.workspaces.s4t", bodyKey: "onb.coach.workspaces.s4b", placement: "below" },
    ],
  },
  {
    // Scraper (« Importer depuis un compte ») : courte explication au 1er passage.
    key: "import",
    route: "/dashboard/import",
    i18n: "import",
    accent: "var(--ds-accent)",
    accentBg: "rgb(var(--ds-accent-rgb) / 0.10)",
    accentBorder: "rgb(var(--ds-accent-rgb) / 0.30)",
    icon: IconVideos,
    steps: [
      { target: ["scrape-url"],     titleKey: "onb.coach.import.s1t", bodyKey: "onb.coach.import.s1b", placement: "below" },
      { target: ["scrape-filters"], titleKey: "onb.coach.import.s2t", bodyKey: "onb.coach.import.s2b", placement: "below" },
      { target: ["scrape-price"],   titleKey: "onb.coach.import.s3t", bodyKey: "onb.coach.import.s3b", placement: "below" },
    ],
  },
  {
    key: "videos-simple",
    route: "/dashboard/videos/simple",
    i18n: "videosSimple",
    accent: "var(--ds-primary)",
    accentBg: "rgb(var(--ds-primary-rgb) / 0.10)",
    accentBorder: "rgb(var(--ds-primary-rgb) / 0.30)",
    icon: IconVideos,
    steps: [
      { target: ["video-dropzone"],              titleKey: "onb.coach.videosSimple.s1t", bodyKey: "onb.coach.videosSimple.s1b", placement: "right" },
      { target: ["video-copies"],                titleKey: "onb.coach.videosSimple.s2t", bodyKey: "onb.coach.videosSimple.s2b", placement: "right" },
      { target: ["video-packs", "video-options"], titleKey: "onb.coach.videosSimple.s3t", bodyKey: "onb.coach.videosSimple.s3b", placement: "right" },
      // Textes (beta) : captions et sous-titres, puis les templates.
      { target: ["simple-captions"],             titleKey: "onb.coach.videosSimple.s5t", bodyKey: "onb.coach.videosSimple.s5b", placement: "below" },
      { target: ["simple-subtitles"],            titleKey: "onb.coach.videosSimple.s6t", bodyKey: "onb.coach.videosSimple.s6b", placement: "below" },
      { target: ["simple-templates"],            titleKey: "onb.coach.videosSimple.s7t", bodyKey: "onb.coach.videosSimple.s7b", placement: "below" },
      { target: ["video-submit"],                titleKey: "onb.coach.videosSimple.s4t", bodyKey: "onb.coach.videosSimple.s4b", placement: "right" },
    ],
  },
  {
    // Duplication IA en 1 clic (beta). Les étapes absentes sautent : la case
    // « Réécrire » et les indications n'existent qu'en mode Variations,
    // l'historique qu'après un premier lancement.
    key: "videos-ai",
    route: "/dashboard/videos/ai",
    i18n: "videosAi",
    accent: "var(--ds-accent)",
    accentBg: "rgb(var(--ds-accent-rgb) / 0.10)",
    accentBorder: "rgb(var(--ds-accent-rgb) / 0.30)",
    icon: IconGenerate,
    steps: [
      { target: ["aidup-demo"],        titleKey: "onb.coach.videosAi.s1t", bodyKey: "onb.coach.videosAi.s1b", placement: "below" },
      { target: ["aidup-drop"],        titleKey: "onb.coach.videosAi.s2t", bodyKey: "onb.coach.videosAi.s2b", placement: "below" },
      { target: ["aidup-mode"],        titleKey: "onb.coach.videosAi.s3t", bodyKey: "onb.coach.videosAi.s3b", placement: "below" },
      { target: ["aidup-rewrite"],     titleKey: "onb.coach.videosAi.s4t", bodyKey: "onb.coach.videosAi.s4b", placement: "below" },
      { target: ["aidup-indications"], titleKey: "onb.coach.videosAi.s5t", bodyKey: "onb.coach.videosAi.s5b", placement: "below" },
      { target: ["aidup-submit"],      titleKey: "onb.coach.videosAi.s6t", bodyKey: "onb.coach.videosAi.s6b", placement: "right" },
      { target: ["aidup-history"],     titleKey: "onb.coach.videosAi.s7t", bodyKey: "onb.coach.videosAi.s7b", placement: "below" },
    ],
  },
  {
    key: "videos-advanced",
    route: "/dashboard/videos/advanced",
    i18n: "videosAdvanced",
    accent: "var(--ds-primary)",
    accentBg: "rgb(var(--ds-primary-rgb) / 0.10)",
    accentBorder: "rgb(var(--ds-primary-rgb) / 0.30)",
    icon: IconVideos,
    steps: [
      { target: ["vadv-dropzone"], titleKey: "onb.coach.videosAdvanced.s1t", bodyKey: "onb.coach.videosAdvanced.s1b", placement: "right" },
      { target: ["vadv-settings"], titleKey: "onb.coach.videosAdvanced.s2t", bodyKey: "onb.coach.videosAdvanced.s2b", placement: "right" },
      { target: ["vadv-submit"],   titleKey: "onb.coach.videosAdvanced.s3t", bodyKey: "onb.coach.videosAdvanced.s3b", placement: "right" },
    ],
  },
];

/** Every coachable page (top-level modules + sub-page coaches). */
const ALL_COACHES: OnboardingModule[] = [...ONBOARDING_MODULES, ...EXTRA_COACHES];

/** The coach that should run on a given pathname (exact match). */
export function moduleForPath(pathname: string): OnboardingModule | null {
  return ALL_COACHES.find((m) => m.route === pathname) ?? null;
}

/** Visite d'une page, par sa clé (modules principaux et sous-pages). */
export function coachByKey(key: string): OnboardingModule | null {
  return ALL_COACHES.find((m) => m.key === key) ?? null;
}

/**
 * Visites proposées dans « Revoir la visite » : les modules principaux, puis
 * le mode Simple (captions, sous-titres, templates) et la Duplication IA —
 * celle-ci seulement quand la beta est ouverte.
 */
export const REPLAYABLE_COACHES: OnboardingModule[] = [
  ...ONBOARDING_MODULES,
  ...EXTRA_COACHES.filter((m) => m.key === "videos-simple" || (m.key === "videos-ai" && process.env.NEXT_PUBLIC_AI_AUTO_BETA === "1")),
];
