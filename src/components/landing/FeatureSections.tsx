"use client";

import { useParams } from "next/navigation";
import { GradText, SECTION_LEAD, SECTION_TITLE, SECTION_TITLE_STYLE } from "@/components/landing/shell";
import { showcaseUrl, useInViewOnce, useLoopInView, useReducedMotion } from "@/components/landing/videoShowcase";
import { AiEditorMockup, CLAUDE_WORDMARK, DuplicationMockup, FastEditMockup } from "@/components/landing/featureMockups";
import { AgencyBento, ModulesBento } from "@/components/landing/Bento";
import { useInView } from "@/components/landing/useInView";
import { AiDupMockup } from "@/components/landing/VariantStack";
import { RecreateHypeSection, RepostHypeSection } from "@/components/landing/StorySections";

/* ══════════════════════════════════════════════════════════════
 * FONCTIONNALITÉS — une section par feature principale, puis les modules.
 * Ordre volontaire : l'éditeur IA passe en premier (feature prioritaire).
 * Chaque section montre un screen record réel du produit, jamais un mockup.
 * Chargement paresseux + reduced-motion → @/components/landing/videoShowcase
 * ══════════════════════════════════════════════════════════════ */

type Media = {
  /** MP4 H.264 vertical 9:16, muet, en boucle — ex. showcaseUrl("feature-ai-editor.mp4") */
  src: string;
  /** Poster JPEG/WebP 1080x1920 — OBLIGATOIRE, affiché avant toute lecture */
  poster: string;
  /** Description de ce que montre la capture (accessibilité) */
  alt: { fr: string; en: string };
};

type FeatureSection = {
  key: string;
  icon: React.ReactNode;
  eyebrow: { fr: string; en: string };
  title: { fr: string; en: string };
  /** Mot ou groupe de mots du titre mis en dégradé de marque. */
  titleHi?: { fr: string; en: string };
  /** UNE phrase, pas plus */
  sub: { fr: string; en: string };
  media: Media;
  /** Mockup animé affiché tant qu'aucun screen record n'est fourni */
  mockup: (locale: "fr" | "en", reduced: boolean) => React.ReactNode;
  /** Lignes listées sous le texte : détails techniques ou étapes */
  lines?: { fr: [string, string]; en: [string, string] }[];
  /** true → les lignes sont numérotées 1·2·3 au lieu d'être à puces */
  steps?: boolean;
  /** true → bandeau « Connecté à Claude » sous le cadran */
  poweredByClaude?: boolean;
  /** true → mockup à DROITE (sinon à gauche) */
  flip?: boolean;
};

const ICON = "h-4 w-4";

/* Échelle typographique : définie une seule fois dans shell.tsx. */
const TITLE_CLASS = SECTION_TITLE;
const TITLE_STYLE = SECTION_TITLE_STYLE;
const LEAD_CLASS = SECTION_LEAD;

/* ─────────────────────────────────────────────────────────────
 * SOURCE DE VÉRITÉ DES DEUX FEATURES PRINCIPALES (copy + visuels).
 * Les `src`/`poster` sont vides : chaque section affiche un emplacement
 * explicite tant que le screen record n'est pas déposé dans le bucket.
 * Pour les brancher :  src: showcaseUrl("feature-ai-editor.mp4")
 * ───────────────────────────────────────────────────────────── */
export const FEATURE_SECTIONS: FeatureSection[] = [
  {
    key: "duplication",
    icon: <svg className={ICON} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h8" /></svg>,
    mockup: (l) => <DuplicationMockup locale={l} />,
    eyebrow: { fr: "Reposter", en: "Repost" },
    title: { fr: "Reposte la même vidéo, encore et encore.", en: "Repost the same video, again and again." },
    titleHi: { fr: "encore et encore", en: "again and again" },
    sub: {
      fr: "Identique à l'œil, chaque copie est un fichier neuf pour les plateformes.",
      en: "Identical to the eye, every copy is a brand-new file to the platforms.",
    },
    media: {
      src: "",
      poster: "",
      alt: {
        fr: "Démo de la duplication : une vidéo importée, le nombre de copies choisi, des copies générées une à une, certaines avec leur propre caption.",
        en: "Duplication demo: one video imported, a copy count set, copies generated one by one, some with their own caption.",
      },
    },
    lines: [
      {
        fr: ["Une vidéo, dix publications", "Chaque copie a sa propre empreinte et ses métadonnées."],
        en: ["One video, ten posts", "Each copy gets its own fingerprint and metadata."],
      },
      {
        fr: ["Qualité d'origine", "Une 4K reste une 4K, jamais plus lourde."],
        en: ["Original quality", "4K stays 4K, never heavier."],
      },
      {
        fr: ["Jusqu'à 40 vidéos d'un coup", "Un lot entier, récupéré en un .zip ou dans ton Google Drive."],
        en: ["Up to 40 videos at once", "A whole batch, back in one .zip or in your Google Drive."],
      },
    ],
  },
  {
    key: "repost-variants",
    flip: true,
    icon: <svg className={ICON} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7V5h16v2M9 19h6M12 5v14" /></svg>,
    mockup: (l) => <AiDupMockup locale={l} />,
    eyebrow: { fr: "Reposter · Variantes", en: "Repost · Variants" },
    title: { fr: "Reposte sans jamais lasser ton audience.", en: "Repost without ever boring your audience." },
    titleHi: { fr: "sans jamais lasser ton audience", en: "without ever boring your audience" },
    sub: {
      fr: "Chaque copie a sa caption, ses sous-titres et son cadrage.",
      en: "Every copy gets its own caption, subtitles and framing.",
    },
    media: {
      src: "",
      poster: "",
      alt: {
        fr: "La Duplication IA en 1 clic : une vidéo, 10 copies, l'IA choisit les réglages et réécrit la légende.",
        en: "1-click AI duplication: one video, 10 copies, the AI picks the settings and rewrites the caption.",
      },
    },
    lines: [
      {
        fr: ["Duplication IA en 1 clic", "L'IA règle tout et sort jusqu'à 50 copies, légende réécrite."],
        en: ["1-click AI duplication", "The AI sets everything and outputs up to 50 copies, caption rewritten."],
      },
      {
        fr: ["Des sous-titres qui changent", "Karaoké, mot à mot, bandeau ou classique."],
        en: ["Subtitles that change", "Karaoke, word by word, banner or classic."],
      },
      {
        fr: ["Tes réglages en templates", "Ton style enregistré une fois, réutilisé partout."],
        en: ["Your settings as templates", "Save your style once, reuse it everywhere."],
      },
    ],
  },
  {
    key: "ai-editor",
    flip: true,
    icon: <svg className={ICON} viewBox="0 0 24 24" fill="currentColor"><path d="m12 3 1.9 4.8L18 9.5l-4.1 1.7L12 16l-1.9-4.8L6 9.5l4.1-1.7Z" /></svg>,
    mockup: (l, r) => <AiEditorMockup locale={l} reduced={r} />,
    eyebrow: { fr: "Recréer", en: "Recreate" },
    title: { fr: "Recrée ton format gagnant à partir de tes rushes.", en: "Recreate your winning format from raw clips." },
    titleHi: { fr: "à partir de tes rushes", en: "from raw clips" },
    sub: {
      fr: "Une vidéo qui a marché + tes rushes = de nouvelles vidéos dans le même style.",
      en: "A video that worked + your raw clips = new videos in the same style.",
    },
    media: {
      src: "",
      poster: "",
      alt: {
        fr: "Capture de l'éditeur IA : des rushes uploadés, une consigne en langage naturel, le montage assemblé automatiquement.",
        en: "AI Editor screen record: uploaded footage, a plain-language prompt, the edit assembled automatically.",
      },
    },
    /* Numérotées : ce sont des étapes, pas une liste de caractéristiques. */
    steps: true,
    poweredByClaude: true,
    lines: [
      {
        fr: ["Ajoute ton style de montage", "Une vidéo de réf ou une consigne écrite."],
        en: ["Set your editing style", "A reference video or a written prompt."],
      },
      {
        fr: ["Rentre tes fichiers", "Tes rushes bruts, tous formats."],
        en: ["Drop in your files", "Your raw footage, any format."],
      },
      {
        fr: ["Laisse Claude faire le montage", "Coupes calées sur le son, vidéo prête à poster."],
        en: ["Let Claude do the edit", "Cuts locked to the beat, ready to post."],
      },
    ],
  },
  {
    key: "fast-edit",
    icon: <svg className={ICON} viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4 14h7l-1 8 9-12h-7Z" /></svg>,
    mockup: (l) => <FastEditMockup locale={l} />,
    eyebrow: { fr: "Recréer · Fast Edit", en: "Recreate · Fast Edit" },
    title: { fr: "Ton texte sur toutes tes vidéos, en 1 clic.", en: "Your text on all your videos, in 1 click." },
    titleHi: { fr: "en 1 clic", en: "in 1 click" },
    sub: {
      fr: "Fini de monter tes vidéos une par une sur CapCut.",
      en: "No more editing your videos one by one in CapCut.",
    },
    media: {
      src: "",
      poster: "",
      alt: {
        fr: "Fast Edit : tes vidéos + un style de texte = chaque vidéo montée en plusieurs versions.",
        en: "Fast Edit: your videos + a text style = each video edited in several versions.",
      },
    },
    lines: [
      {
        // Limites réelles : src/lib/fast-edit/templates.ts → FAST_EDIT_LIMITS.
        fr: ["Ajoute tes vidéos", "Jusqu'à 20 d'un coup."],
        en: ["Add your videos", "Up to 20 at once."],
      },
      {
        fr: ["Choisis un style de texte", "Hook, caption, sous-titres auto, logo."],
        en: ["Pick a text style", "Hook, caption, auto subtitles, logo."],
      },
      {
        fr: ["Clique, c'est monté", "Chaque vidéo sort en plusieurs versions : une par compte."],
        en: ["Click, it's edited", "Each video comes out in several versions: one per account."],
      },
    ],
  },
];

function useLocale(): "fr" | "en" {
  const params = useParams();
  const l = Array.isArray(params?.locale) ? params?.locale[0] : params?.locale;
  return l === "en" ? "en" : "fr";
}

/* ─── Le visuel : mockup animé du produit, ou screen record si fourni ─── */
function SectionMedia({ media, mockup, locale, reduced }: { media: Media; mockup: React.ReactNode; locale: "fr" | "en"; reduced: boolean }) {
  const { ref, playing } = useLoopInView(reduced, 0.25);
  const ready = Boolean(media.src && media.poster);

  /* Cadran large (16:10) : c'est lui qui donne la place au mockup animé.
     Un screen record 9:16 déposé plus tard se centre dedans, à pleine hauteur. */
  return (
    <div className="w-full" style={{ aspectRatio: "16 / 10" }}>
      {ready ? (
        <div className="flex h-full items-center justify-center">
          <div className="relative h-full overflow-hidden rounded-control bg-subtle shadow-2" style={{ aspectRatio: "9 / 16" }}>
            <video
              ref={ref}
              src={media.src}
              poster={media.poster}
              aria-label={media.alt[locale]}
              preload="none"
              muted
              loop
              playsInline
              disablePictureInPicture
              className="h-full w-full object-cover"
            />
            {/* Voile de repos : s'efface dès que la boucle tourne */}
            <span aria-hidden className="pointer-events-none absolute inset-0 bg-black/5 transition-opacity duration-300" style={{ opacity: playing ? 0 : 1 }} />
          </div>
        </div>
      ) : (
        mockup
      )}
    </div>
  );
}

/* ─── Une feature = sa propre section : texte d'un côté, visuel de l'autre ───
   Le 9:16 tient dans un panneau qui l'épouse (w-fit) plutôt qu'au centre d'un
   grand vide : c'est ce qui permet de garder la section compacte. */
/* Titre avec un groupe de mots en dégradé (la 1re occurrence de `hi`). */
function TitleWithHi({ text, hi }: { text: string; hi?: string }) {
  const i = hi ? text.indexOf(hi) : -1;
  if (!hi || i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<GradText>{hi}</GradText>{text.slice(i + hi.length)}</>;
}

function Section({ section, locale, reduced, index }: { section: FeatureSection; locale: "fr" | "en"; reduced: boolean; index: number }) {
  const flipped = Boolean(section.flip);   // mockup à droite
  const { ref, shown } = useInViewOnce<HTMLDivElement>();
  const on = shown || reduced;

  /* Chaque colonne entre par le bord dont elle est la plus proche.
     `overflow-hidden` sur la section : sans lui, la translation créerait un
     débordement horizontal le temps de l'animation. */
  const slideFrom = (dir: -1 | 1) => ({
    opacity: on ? 1 : 0,
    transform: on ? "none" : `translateX(${dir * 110}px)`,
    transition: "opacity .65s ease-out, transform .95s cubic-bezier(0.16,1,0.3,1)",
  });

  // Animation figée quand la section est hors écran.
  const { ref: viewRef, inView } = useInView<HTMLElement>();
  // Pas de fond alterné : la grille « blueprint » court sous les deux sections,
  // la rupture vient avec les modules (fond gris) puis les agences.
  // Entre Duplication et Éditeur IA, marges réduites des deux côtés.
  const first = index === 0;
  const last = false; // le récap « Recrée, sans retourner. » suit la dernière section
  return (
    <section ref={viewRef} className={`${inView ? "" : "anim-paused"} overflow-hidden px-6 ${first ? "pt-20 sm:pt-28" : "pt-16 sm:pt-24"} ${last ? "pb-20 sm:pb-28" : "pb-16 sm:pb-24"}`}>
      <div className="mx-auto max-w-6xl">
        {/* Pas de pastille en tête (décision Sten 22/12) : le titre suffit.
            La colonne large suit le visuel : sans ça, la section inversée
            afficherait un mockup plus étroit que l'autre. */}
        <div ref={ref} className={`grid items-center gap-12 lg:gap-16 ${flipped ? "min-[900px]:grid-cols-[1fr_1.12fr]" : "min-[900px]:grid-cols-[1.12fr_1fr]"}`}>
          {/* Visuel — sans cadre : le mockup porte lui-même son ombre.
              `min-w-0` : sans lui, le min-width:auto des éléments de grille
              empêche la colonne de rétrécir et le mockup déborde en mobile. */}
          <div className={`order-2 min-w-0 ${flipped ? "" : "min-[900px]:order-1"}`} style={slideFrom(flipped ? 1 : -1)}>
            <SectionMedia media={section.media} mockup={section.mockup(locale, reduced)} locale={locale} reduced={reduced} />

            {/* Signature : le montage est piloté depuis le Claude de l'utilisateur */}
            {section.poweredByClaude && (
              <div className="mt-6 flex justify-center">
                <span className="inline-flex items-center gap-2.5 rounded-full border border-white/70 bg-white/70 px-4 py-2 shadow-2 backdrop-blur-xl">
                  <span className="text-xs font-medium text-ink-muted">
                    {locale === "en" ? "Connected to" : "Connecté à"}
                  </span>
                  <img src={CLAUDE_WORDMARK} alt="Claude" className="h-[18px] w-auto object-contain" />
                </span>
              </div>
            )}
          </div>

          {/* Texte — aligné à gauche, structure identique dans les deux sections */}
          <div className={`order-1 min-w-0 ${flipped ? "" : "min-[900px]:order-2"}`} style={slideFrom(flipped ? -1 : 1)}>
            <h2 className={TITLE_CLASS} style={TITLE_STYLE}>
              <TitleWithHi text={section.title[locale]} hi={section.titleHi?.[locale]} />
            </h2>
            {/* Deux lignes maximum : la copy est calibrée pour ça. */}
            <p className={`mt-4 max-w-lg ${LEAD_CLASS}`}>
              {section.sub[locale]}
            </p>

            {section.lines && (
              <ul className="mt-8 space-y-6 border-t border-line pt-7">
                {section.lines.map((line, i) => {
                  const [title, desc] = line[locale];
                  return (
                    <li key={i} className="flex gap-4">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white shadow-1">
                        {i + 1}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-base font-semibold leading-snug text-ink">{title}</span>
                        <span className="mt-1 block text-sm leading-relaxed text-ink-muted">{desc}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function FeatureSections() {
  const locale = useLocale();
  const reduced = useReducedMotion();

  return (
    <div id="features" className="scroll-mt-24">
      {/* Reposter → Reposter · Variantes → « Ta vidéo qui marche, partout à la fois »
          → Recréer (rushes) → Recréer · Fast Edit → « 1 rush brut = des centaines de vidéos »
          → modules → agences */}
      {FEATURE_SECTIONS.map((s, i) => (
        <div key={s.key}>
          <Section section={s} locale={locale} reduced={reduced} index={i} />
          {s.key === "repost-variants" && <RepostHypeSection locale={locale} />}
          {s.key === "fast-edit" && <RecreateHypeSection locale={locale} />}
        </div>
      ))}
      <ModulesBento locale={locale} />
      <AgencyBento locale={locale} />
    </div>
  );
}
