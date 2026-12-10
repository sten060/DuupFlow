/* ══════════════════════════════════════════════════════════════
 * « DUPLICATE, THEN VARY » — juste après la section Duplication.
 *
 * Présente les deux niveaux de la duplication dans le même outil :
 *   1. Invisible : copies identiques à l'œil, fichiers neufs pour les plateformes ;
 *   2. Variations : la Duplication IA crée jusqu'à 50 versions visiblement
 *      différentes (src/lib/ai-dup/config.ts → MAX_COPIES).
 * + textes et sous-titres variés par copie (src/lib/text-overlay-config.ts).
 *
 * Volontairement SANS animation d'entrée ni contenu caché : tout le texte est
 * dans le HTML rendu par le serveur, lisible par Google et par les IA.
 * ══════════════════════════════════════════════════════════════ */

import { Badge, Button, Card } from "@/components/ui";
import { GradText, Label, SECTION_LEAD, SECTION_TITLE, SECTION_TITLE_STYLE } from "@/components/landing/shell";

type L = "fr" | "en";

const COPY = {
  en: {
    eyebrow: "Invisible copies + AI variations",
    titleA: "Duplicate, ",
    titleHi: "then vary.",
    lead: "Two levels in one tool: identical copies that are brand-new files for the platforms, and AI variations that look like other posts.",
    levels: [
      {
        tag: "Level 1",
        name: "Invisible",
        text: "Copies identical to the eye, but every file is brand-new for the platforms, with its own fingerprint.",
        points: ["Same look, same quality", "New metadata and re-encoding", "Unique fingerprint per copy"],
      },
      {
        tag: "Level 2",
        name: "Variations",
        text: "The AI creates up to 50 visibly different versions of the same video, guided by your own instructions.",
        points: ["Rewritten caption and new style", "New framing, subtitles and speed", "Different colours on every version"],
      },
    ],
    extraTitle: "Captions and subtitles that change on every copy",
    extraText: "Each copy gets its own mix of fonts, colours and subtitle styles.",
    cta: "Create your account",
  },
  fr: {
    eyebrow: "Copies invisibles + variations IA",
    titleA: "Duplique, ",
    titleHi: "puis varie.",
    lead: "Deux niveaux dans un seul outil : des copies identiques mais neuves pour les plateformes, et des variations IA qui ressemblent à d'autres posts.",
    levels: [
      {
        tag: "Niveau 1",
        name: "Invisible",
        text: "Des copies identiques à l'œil, mais chaque fichier est neuf pour les plateformes, avec sa propre empreinte.",
        points: ["Même rendu, même qualité", "Nouvelles métadonnées et réencodage", "Une empreinte unique par copie"],
      },
      {
        tag: "Niveau 2",
        name: "Variations",
        text: "L'IA crée jusqu'à 50 versions visuellement différentes d'une même vidéo, guidées par tes propres consignes.",
        points: ["Légende réécrite et nouveau style", "Nouveau cadrage, sous-titres et vitesse", "Des couleurs différentes à chaque version"],
      },
    ],
    extraTitle: "Des textes et sous-titres qui changent à chaque copie",
    extraText: "Chaque copie prend son propre mélange de polices, de couleurs et de sous-titres.",
    cta: "Créer mon compte",
  },
} as const;

const ICON = (
  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor"><path d="m12 3 1.9 4.8L18 9.5l-4.1 1.7L12 16l-1.9-4.8L6 9.5l4.1-1.7Z" /></svg>
);

/* ── Maquettes en haut à droite des deux cartes (illustrations, exception DS
   « illustrations produit » : petites tailles, couleurs de marque via tokens). ── */
const FAN = ["-rotate-6 translate-y-2", "z-10 -ml-2", "rotate-6 translate-y-2 -ml-2"];

function MiniPhone({ screen, children }: { screen: string; children?: React.ReactNode }) {
  return (
    <div className="h-28 w-16 rounded-control bg-ink p-1 shadow-2">
      <div className={`relative h-full w-full overflow-hidden rounded-field ${screen}`}>{children}</div>
    </div>
  );
}

/* Niveau 1 : trois copies IDENTIQUES, chacune avec une empreinte différente. */
function InvisibleMockup() {
  return (
    <div aria-hidden className="flex items-start">
      {["a3f9", "7c21", "e04b"].map((h, i) => (
        <div key={h} className={`flex flex-col items-center ${FAN[i]}`}>
          <MiniPhone screen="bg-brand-gradient">
            <span className="absolute left-1/2 top-8 h-7 w-7 -translate-x-1/2 rounded-full bg-white/90" />
            <span className="absolute bottom-4 left-1/2 h-2 w-9 -translate-x-1/2 rounded-pill bg-white/80" />
          </MiniPhone>
          <span className="mt-3 rounded-field bg-surface px-1.5 font-mono text-xs text-ink-muted shadow-1 ring-1 ring-line">#{h}</span>
        </div>
      ))}
    </div>
  );
}

/* Niveau 2 : trois versions VISIBLEMENT différentes (couleur, cadrage, texte). */
function VariationsMockup() {
  const v = [
    { screen: "bg-primary", head: "top-9 h-7 w-7", cap: "top-3", text: "POV" },
    { screen: "bg-accent", head: "top-5 h-11 w-11", cap: "bottom-3", text: "secret" },
    { screen: "bg-success", head: "top-10 h-5 w-5", cap: "top-4", text: "top 5" },
  ];
  return (
    <div aria-hidden className="flex items-start">
      {v.map((x, i) => (
        <div key={x.text} className={`flex flex-col items-center ${FAN[i]}`}>
          <MiniPhone screen={x.screen}>
            <span className={`absolute left-1/2 -translate-x-1/2 rounded-full bg-white/90 ${x.head}`} />
            <span className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-field bg-white px-1.5 text-xs font-semibold leading-tight text-ink ${x.cap}`}>
              {x.text}
            </span>
          </MiniPhone>
          <span className="mt-3 rounded-field bg-surface px-1.5 text-xs font-medium text-accent shadow-1 ring-1 ring-line">V{i + 1}</span>
        </div>
      ))}
    </div>
  );
}

export default function VariationsSection({ locale }: { locale: L }) {
  const c = COPY[locale];
  return (
    <section id="variations" className="px-6 py-10 sm:py-14">
      <div className="mx-auto max-w-6xl">
        <div className="text-center">
          <Label icon={ICON}>{c.eyebrow}</Label>
          <h2 className={`mx-auto mt-6 max-w-3xl ${SECTION_TITLE}`} style={SECTION_TITLE_STYLE}>
            {c.titleA}<GradText>{c.titleHi}</GradText>
          </h2>
          <p className={`mx-auto mt-4 max-w-2xl ${SECTION_LEAD}`}>{c.lead}</p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-2">
          {c.levels.map((lv, i) => (
            <Card
              key={lv.name}
              variant={i === 1 ? "featured" : "subtle"}
              padding="none"
              className="flex flex-col p-7"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white shadow-1">
                      {i + 1}
                    </span>
                    <Badge variant={i === 1 ? "accent" : "neutral"}>{lv.tag}</Badge>
                  </div>
                  <h3 className="mt-4 text-2xl font-semibold tracking-tight text-ink">{lv.name}</h3>
                </div>
                {/* Maquette : ce que le niveau produit, en un coup d'œil. */}
                <div className="hidden shrink-0 pr-2 sm:block">{i === 0 ? <InvisibleMockup /> : <VariationsMockup />}</div>
              </div>
              {/* Texte calé en bas de la carte : l'espace libre va entre la
                  maquette et le texte, pas sous les puces. */}
              <div className="mt-auto pt-10">
              <p className="text-base leading-relaxed text-ink-muted">{lv.text}</p>
              <ul className="mt-5 space-y-2 border-t border-line pt-5">
                {lv.points.map((p) => (
                  <li key={p} className="flex gap-3 text-sm text-ink-muted">
                    <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    {p}
                  </li>
                ))}
              </ul>
              </div>
            </Card>
          ))}
        </div>

        <Card padding="none" className="mt-5 flex flex-col gap-5 p-7 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-ink">{c.extraTitle}</h3>
            <p className="mt-1 text-base leading-relaxed text-ink-muted">{c.extraText}</p>
          </div>
          <Button
            href="/register"
            className="shrink-0 self-start sm:self-center"
          >
            {c.cta}
          </Button>
        </Card>
      </div>
    </section>
  );
}
