"use client";

/* ══════════════════════════════════════════════════════════════
 * « DUPLICATION ET VARIANTES » — cartes empilées (sous la section Éditeur IA).
 *
 * Message : DuupFlow DUPLIQUE (fichiers neufs, en masse) ET crée des
 * VARIANTES visibles (captions, sous-titres, Duplication IA, Éditeur IA).
 *
 * Mécanique : toutes les cartes sont posées dans une même pile. La carte
 * active occupe la place du premier plan (en bas), les autres se rangent
 * derrière, de plus en plus étroites. Changer de carte = chaque carte glisse
 * vers sa nouvelle place (top, marges) et se replie / se déplie (max-height)
 * en même temps : un roulement fluide, jamais un remplacement sec.
 * Rotation automatique quand la pile est à l'écran ; pause au survol ;
 * arrêt définitif au premier clic ; figée en prefers-reduced-motion.
 *
 * Démos : reproductions en HTML/CSS des vrais écrans du dashboard
 * (Duplication Simple, bloc Captions, résultats de la Duplication IA,
 * espace de l'Éditeur IA avec Claude intégré). Captions des vidéos : vraies
 * phrases en anglais, styles sobres (noir, blanc, gris). Préfixe CSS `vs-`.
 * ══════════════════════════════════════════════════════════════ */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { GradText, Label, SECTION_LEAD, SECTION_TITLE, SECTION_TITLE_STYLE } from "@/components/landing/shell";
import { useReducedMotion } from "@/components/landing/videoShowcase";
import { useInView } from "@/components/landing/useInView";

type L = "fr" | "en";
type Tx = Record<L, string>;

const INDIGO = "var(--ds-primary)";
const ROTATE_MS = 8000;
const SLOT = 58; // hauteur visible d'une carte rangée derrière (px)

const CSS = `
@keyframes vs-in { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
@keyframes vs-pop { 0% { opacity: 0; transform: scale(.85) } 100% { opacity: 1; transform: none } }
@keyframes vs-type { from { width: 0 } to { width: 100% } }
@keyframes vs-caret { 50% { opacity: 0 } }
@keyframes vs-bar { from { transform: scaleX(0) } to { transform: scaleX(1) } }
@keyframes vs-drag { 0%, 30% { top: 60% } 55%, 100% { top: 13% } }
@keyframes vs-cursor { 0%, 20% { opacity: 0; top: 66%; left: 64% } 28% { opacity: 1; top: 63%; left: 57% } 55% { opacity: 1; top: 16%; left: 57% } 68% { opacity: 1; top: 16%; left: 57% } 78%, 100% { opacity: 0; top: 19%; left: 70% } }
@keyframes vs-snap { 0%, 51% { opacity: 0 } 55%, 68% { opacity: 1 } 76%, 100% { opacity: 0 } }
@keyframes vs-kara { 0%, 30% { color: #ffd84d } 34%, 100% { color: #fff } }
@keyframes vs-toggle { 0%, 55% { left: 2px } 62%, 100% { left: 14px } }
@keyframes vs-toggle-bg { 0%, 55% { background: var(--ds-line-strong) } 62%, 100% { background: ${INDIGO} } }
@keyframes vs-slide { from { opacity: 0; transform: translateX(16px) } to { opacity: 1; transform: none } }
@keyframes vs-status { 0%, 99% { opacity: 1 } 100% { opacity: 0 } }
@keyframes vs-progress { from { transform: scaleX(0) } to { transform: scaleX(1) } }
.vs-freeze * { animation: none !important; transition: none !important }
`;

/* Animation d'entrée avec délai (s). */
const at = (s: number, name = "vs-in", dur = 0.45): React.CSSProperties => ({ animation: `${name} ${dur}s ${s}s cubic-bezier(.2,.8,.2,1) both` });

const SCENES = [
  "linear-gradient(165deg,#e9d5c8 0%,#c79c86 48%,#5d4337 100%)",
  "linear-gradient(165deg,#d9dde6 0%,#9aa6bb 48%,#454f63 100%)",
  "linear-gradient(165deg,#e6e1d6 0%,#b3a78f 48%,#5b5040 100%)",
  "linear-gradient(165deg,#dcd7e3 0%,#a49bb3 48%,#4d455c 100%)",
];

/* Vidéo verticale factice : une silhouette sur un fond de scène. */
function Clip({ w, scene = 0, className = "", children, style, bare = false }: { w: number | string; scene?: number; className?: string; children?: React.ReactNode; style?: React.CSSProperties; bare?: boolean }) {
  return (
    <div className={`relative shrink-0 overflow-hidden ${className}`} style={{ width: w, aspectRatio: "9 / 16", background: SCENES[scene % SCENES.length], ...style }}>
      {!bare && <div className="absolute left-1/2 top-[33%] h-[15%] w-[26%] -translate-x-1/2 rounded-full bg-white/35" />}
      {!bare && <div className="absolute bottom-0 left-1/2 h-[37%] w-[66%] -translate-x-1/2 rounded-t-[999px] bg-white/25" />}
      {children}
    </div>
  );
}

/* Styles de caption sobres : blanc, noir, gris, texte seul. */
const CAPS = {
  white: { background: "#fff", color: "#111", borderRadius: 3, padding: "2px 5px" },
  black: { background: "#111", color: "#fff", borderRadius: 3, padding: "2px 5px" },
  grey: { background: "rgba(38,38,38,.72)", color: "#fff", borderRadius: 999, padding: "2px 6px" },
  text: { color: "#fff", textShadow: "0 0 3px rgba(0,0,0,.9), 0 0 2px #000" },
} satisfies Record<string, React.CSSProperties>;
function Caption({ text, kind, top, size = 7 }: { text: string; kind: keyof typeof CAPS; top: string; size?: number }) {
  return (
    <div className="absolute left-1/2 w-max max-w-[86%] -translate-x-1/2 text-center font-semibold leading-tight" style={{ top, fontSize: size, ...CAPS[kind] }}>{text}</div>
  );
}

/* Cadre « écran d'app » : barre de titre façon dashboard. */
function AppFrame({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl bg-subtle ring-1 ring-line">
      <div className="flex shrink-0 items-center gap-2 border-b border-line bg-white px-3 py-2">
        <span className="flex gap-1" aria-hidden>{[0, 1, 2].map((d) => <span key={d} className="h-1.5 w-1.5 rounded-full bg-black/[0.12]" />)}</span>
        <span className="ml-1 truncate text-[11px] font-semibold text-ink">{title}</span>
        <span className="ml-auto">{right}</span>
      </div>
      <div className="relative min-h-0 flex-1 p-3">{children}</div>
    </div>
  );
}

const Check = ({ className = "h-2.5 w-2.5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 6 9 17l-5-5" /></svg>
);

/* ── 1. Duplication (mode Simple) : 10 copies, 10 fichiers neufs ── */
function DemoDuplication({ l }: { l: L }) {
  const fr = l === "fr";
  const rows = fr
    ? [["Appareil", "iPhone 13", "iPhone 15 Pro"], ["Empreinte", "#a3f9e1", "#7c21b4"], ["Date", "12 oct.", "14 oct."]]
    : [["Device", "iPhone 13", "iPhone 15 Pro"], ["Fingerprint", "#a3f9e1", "#7c21b4"], ["Date", "Oct 12", "Oct 14"]];
  return (
    <AppFrame title={fr ? "Duplication Vidéos, Simple" : "Video Duplication, Simple"}>
      <div className="flex gap-3">
        <div className="w-[64px] shrink-0">
          <Clip w="100%" scene={0} className="rounded-lg ring-1 ring-black/10"><span className="absolute bottom-1 left-1 rounded bg-black/55 px-1 text-[6.5px] font-semibold text-white">1080p</span></Clip>
          <p className="mt-1 truncate text-center text-[8.5px] text-ink-muted">reel.mp4</p>
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[9.5px] font-medium text-ink-muted">{fr ? "Nombre de copies" : "Number of copies"}</span>
            <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-ink ring-1 ring-line">10</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(fr ? ["Léger", "Équilibré", "Fort"] : ["Light", "Balanced", "Strong"]).map((p, i) => (
              <span key={p} className="rounded-md px-1.5 py-1 text-[9px] font-semibold" style={i === 1 ? { background: "rgb(var(--ds-primary-rgb) / 0.08)", color: "var(--ds-primary)", boxShadow: "inset 0 0 0 1px rgb(var(--ds-primary-rgb) / 0.33)" } : { background: "var(--ds-surface)", color: "var(--ds-ink-muted)", boxShadow: "inset 0 0 0 1px var(--ds-line)" }}>
                {p}
              </span>
            ))}
          </div>
          <div className="relative overflow-hidden rounded-md text-center text-[9.5px] font-semibold text-white" style={{ background: "linear-gradient(180deg,var(--ds-primary),var(--ds-primary))" }}>
            <span className="absolute inset-y-0 left-0 w-full origin-left bg-white/20" style={{ animation: "vs-bar 2.2s .4s ease-out both" }} />
            <span className="relative block py-1">{fr ? "Dupliquer les vidéos" : "Duplicate videos"}</span>
          </div>
        </div>
      </div>

      <p className="mt-3 text-[9.5px] font-semibold text-ink" style={at(1.2)}>{fr ? "Vidéos générées" : "Generated videos"} <span className="font-normal text-ink-muted">· 10</span></p>
      <div className="mt-1.5 grid grid-cols-10 gap-1">
        {Array.from({ length: 10 }, (_, i) => (
          <div key={i} className="relative" style={at(1.3 + i * 0.12, "vs-pop", 0.35)}>
            <Clip w="100%" scene={0} className="rounded-[5px] ring-1 ring-black/10" style={{ filter: `saturate(${100 + (i % 4) * 4}%) brightness(${98 + (i % 3) * 2}%)` }} />
            <span className="absolute right-0.5 top-0.5 grid h-2.5 w-2.5 place-items-center rounded-full text-white" style={{ background: INDIGO }}><Check className="h-1.5 w-1.5" /></span>
          </div>
        ))}
      </div>

      {/* Comparaison d'une copie : l'identité du fichier change */}
      <div className="absolute right-3 top-3 w-[62%] rounded-lg bg-white p-2 shadow-2 ring-1 ring-line" style={at(3, "vs-slide", 0.5)}>
        <p className="mb-1 flex items-center justify-between text-[8.5px] font-semibold text-ink">{fr ? "Copie 4 vs original" : "Copy 4 vs original"}<span className="rounded-full bg-success/12 px-1.5 text-[7.5px] font-semibold text-success">{fr ? "Fichiers distincts" : "Distinct files"}</span></p>
        {rows.map(([k, a, b]) => (
          <div key={k} className="grid grid-cols-[0.9fr_1fr_1.1fr] gap-1 border-t border-line py-[3px] text-[8px]">
            <span className="text-ink-muted">{k}</span><span className="text-ink-muted">{a}</span>
            <span className="rounded px-1 font-semibold" style={{ color: "var(--ds-primary)", background: "rgb(var(--ds-primary-rgb) / 0.1)" }}>{b}</span>
          </div>
        ))}
      </div>
    </AppFrame>
  );
}

/* ── 2. Captions et sous-titres (bloc du mode Simple) ── */
function Chip({ on, children }: { on?: boolean; children: React.ReactNode }) {
  return (
    <span className="rounded-md px-1.5 py-[3px] text-[8.5px] font-semibold" style={on ? { background: "rgb(var(--ds-primary-rgb) / 0.08)", color: "var(--ds-primary)", boxShadow: "inset 0 0 0 1px rgb(var(--ds-primary-rgb) / 0.4)" } : { background: "var(--ds-surface)", color: "var(--ds-ink-muted)", boxShadow: "inset 0 0 0 1px var(--ds-line)" }}>{children}</span>
  );
}
function DemoCaptions({ l }: { l: L }) {
  const fr = l === "fr";
  const words = ["it's", "so", "easy"];
  return (
    <AppFrame title="Captions · Beta">
      <div className="flex h-full gap-3">
        <div className="min-w-0 flex-1 space-y-2.5">
          <div>
            <p className="mb-1 text-[8.5px] font-semibold text-ink">{fr ? "Texte de la caption" : "Caption text"}</p>
            <div className="flex h-6 items-center rounded-md bg-white px-2 ring-1 ring-line">
              <span className="inline-block overflow-hidden whitespace-nowrap text-[9.5px] text-ink" style={{ animation: "vs-type 1.4s .3s steps(25) both" }}>POV: you finally found it</span>
              <span className="ml-px h-3 w-px bg-ink" style={{ animation: "vs-caret 1s steps(1) infinite" }} />
            </div>
          </div>
          <div>
            <p className="mb-1 text-[8.5px] font-semibold text-ink">{fr ? "Affichage" : "Display"}</p>
            <div className="flex gap-1"><Chip on>{fr ? "Toute la vidéo" : "Whole video"}</Chip><Chip>{fr ? "Personnalisé" : "Custom"}</Chip></div>
          </div>
          <div>
            <p className="mb-1 text-[8.5px] font-semibold text-ink">{fr ? "Police" : "Font"}</p>
            <div className="flex flex-wrap gap-1"><Chip on>{fr ? "Classique" : "Classic"}</Chip><Chip>Montserrat</Chip><Chip>Poppins</Chip></div>
          </div>
          <div>
            <p className="mb-1 text-[8.5px] font-semibold text-ink">{fr ? "Fond" : "Background"}</p>
            <div className="flex flex-wrap gap-1"><Chip>{fr ? "Aucun" : "None"}</Chip><Chip on>{fr ? "Bandeau" : "Band"}</Chip><Chip>{fr ? "Bloc arrondi" : "Rounded"}</Chip></div>
          </div>
          <div className="flex items-center gap-2 rounded-md bg-white px-2 py-1.5 ring-1 ring-line">
            <span className="relative h-3.5 w-6 shrink-0 rounded-full" style={{ animation: "vs-toggle-bg 5s 1s both" }}>
              <span className="absolute top-[2px] h-2.5 w-2.5 rounded-full bg-white shadow" style={{ animation: "vs-toggle 5s 1s both" }} />
            </span>
            <span className="text-[8.5px] font-semibold text-ink">{fr ? "Varier sur chaque copie" : "Vary on every copy"}</span>
          </div>
        </div>

        {/* Aperçu : la caption glissée à la souris, les sous-titres karaoké */}
        <div className="flex h-full shrink-0 flex-col">
          <p className="mb-1 text-[8.5px] font-semibold text-ink">{fr ? "Aperçu" : "Preview"}</p>
          <Clip w="auto" scene={1} className="rounded-lg ring-1 ring-black/10" style={{ height: "calc(100% - 18px)" }}>
            <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-accent/90" style={{ animation: "vs-snap 6s 1.6s linear infinite both" }} />
            <div className="absolute left-0 right-0" style={{ animation: "vs-drag 6s 1.6s cubic-bezier(.65,0,.35,1) infinite both" }}>
              <div className="absolute left-1/2 w-max max-w-[86%] -translate-x-1/2 rounded-[3px] bg-white px-1.5 py-0.5 text-center text-[7.5px] font-semibold leading-tight text-ink ring-1 ring-accent/80">POV: you finally found it</div>
            </div>
            <svg viewBox="0 0 24 24" className="absolute h-4 w-4 drop-shadow" style={{ animation: "vs-cursor 6s 1.6s cubic-bezier(.65,0,.35,1) infinite both" }} aria-hidden>
              <path d="M5 3l14 7-6 2-2 6L5 3z" fill="#fff" stroke="#111" strokeWidth="1.6" strokeLinejoin="round" />
            </svg>
            <div className="absolute bottom-[18%] left-1/2 flex -translate-x-1/2 gap-[3px] whitespace-nowrap text-[9px] font-bold uppercase text-white" style={{ WebkitTextStroke: "1.8px #000", paintOrder: "stroke fill" }}>
              {words.map((w, i) => <span key={i} style={{ animation: `vs-kara 2.4s steps(1) ${(i * 2.4) / words.length}s infinite` }}>{w}</span>)}
            </div>
          </Clip>
        </div>
      </div>
    </AppFrame>
  );
}

/* ── 3. Duplication IA (écran de résultats) ── */
function DemoAiDup({ l }: { l: L }) {
  const fr = l === "fr";
  const copies = [
    { cap: "Why does nobody talk about this?", kind: "white" as const, top: "17%", d: fr ? "Recadrage 3,2 %, couleurs plus chaudes, caption réécrite, typo classique" : "Crop 3.2%, warmer colours, rewritten caption, classic font" },
    { cap: "I wish I knew this sooner", kind: "black" as const, top: "14%", d: fr ? "Recadrage 5,1 %, vitesse ×0,98, bloc noir, sous-titres karaoké" : "Crop 5.1%, speed ×0.98, black block, karaoke subtitles" },
    { cap: "wait for the end", kind: "grey" as const, top: "19%", d: fr ? "Recadrage 4 %, couleurs plus froides, pilule grise, typo arrondie" : "Crop 4%, cooler colours, grey pill, rounded font" },
  ];
  return (
    <AppFrame
      title={fr ? "Duplication IA en 1 clic" : "1-click AI duplication"}
      right={<span className="rounded-md px-2 py-0.5 text-[8.5px] font-semibold text-white" style={{ background: "linear-gradient(180deg,var(--ds-primary),var(--ds-primary))" }}>{fr ? "Tout télécharger (.zip)" : "Download all (.zip)"}</span>}
    >
      <p className="text-[12px] font-bold tracking-tight text-ink">{fr ? "C'est prêt" : "Ready"} <span className="ml-1 rounded-full bg-accent/10 px-1.5 py-0.5 align-middle text-[7px] font-bold uppercase tracking-wider text-accent">Beta</span></p>
      <p className="mt-0.5 text-[8.5px] text-ink-muted">{fr ? "3/3 copies prêtes · Variations" : "3/3 copies ready · Variations"}</p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {copies.map((c, i) => (
          <div key={i} className="overflow-hidden rounded-lg bg-white ring-1 ring-line" style={at(0.3 + i * 0.35, "vs-in", 0.5)}>
            <Clip w="100%" scene={i + 1} style={{ aspectRatio: "1 / 1" }}>
              <Caption text={c.cap} kind={c.kind} top={c.top} size={7} />
              {i === 1 && (
                <div className="absolute bottom-[14%] left-1/2 flex -translate-x-1/2 gap-[2px] whitespace-nowrap text-[7.5px] font-bold uppercase text-white" style={{ WebkitTextStroke: "1.5px #000", paintOrder: "stroke fill" }}>
                  <span>so</span><span style={{ color: "#ffd84d" }}>much</span><span>time</span>
                </div>
              )}
              {/* statut : « Montage… » puis la coche */}
              <span className="absolute left-1 top-1 rounded-full bg-black/55 px-1.5 py-[1px] text-[6.5px] font-semibold text-white" style={{ animation: `vs-status ${1.4 + i * 0.4}s both` }}>{fr ? "Montage…" : "Editing…"}</span>
              <span className="absolute right-1 top-1 grid h-3.5 w-3.5 place-items-center rounded-full bg-success text-white" style={at(1.4 + i * 0.4, "vs-pop", 0.3)}><Check /></span>
            </Clip>
            <div className="p-1.5">
              <p className="flex items-center justify-between text-[8.5px] font-semibold text-ink">{fr ? "Copie" : "Copy"} {i + 1}
                <svg viewBox="0 0 24 24" className="h-2.5 w-2.5 text-ink-muted" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
              </p>
              <p className="mt-0.5 line-clamp-2 text-[7px] leading-snug text-ink-muted">{c.d}</p>
            </div>
          </div>
        ))}
      </div>
    </AppFrame>
  );
}

/* Mockup de la home, section « Reposter · Variantes » : l'écran de la
   Duplication IA en 1 clic. On dépose une vidéo, on choisit le nombre de copies,
   l'IA règle tout et sort des copies visiblement différentes (légende réécrite,
   style de caption, recadrage, couleurs). Visuels neutres : aucune personne. */
/* ─── Duplication IA en 1 clic : la scène ───
   Boucle de 8 s, au centre de la carte :
     ① la souris attrape ta vidéo (déjà montée) et la glisse au centre
     ② l'IA l'absorbe : anneau lumineux qui tourne, orbe qui pulse
     ③ l'orbe éclate et 6 vidéos en jaillissent : MÊME vidéo, caption
        réécrite, style de montage légèrement changé
     ④ « 6 copies prêtes · caption réécrite ».
   Positions en % de la scène (left/top) ; le reste en transform / opacity.
   Figé (état final) en prefers-reduced-motion ; en pause hors écran. */
const AD_LOOP = 8;
const AD_IMG = "/mock-rush.jpg";
const AD_X = [9, 25.4, 41.8, 58.2, 74.6, 91]; // centres des 6 vidéos (%)
const adOut = (i: number) => 46 + i * 2.6;
const AD_CSS = `
@keyframes ad-src { 0%, 5% { left: 13%; transform: translate(-50%, -50%) rotate(-6deg) scale(1) } 8% { left: 13%; transform: translate(-50%, -50%) rotate(-3deg) scale(1.06) } 20% { left: 50%; transform: translate(-50%, -50%) rotate(0) scale(1.06) } 23% { left: 50%; transform: translate(-50%, -50%) scale(1) } 29% { left: 50%; transform: translate(-50%, -50%) scale(1); opacity: 1; filter: none } 38% { left: 50%; transform: translate(-50%, -50%) scale(.25) rotate(18deg); opacity: 0; filter: blur(2px) brightness(1.6) } 95% { left: 50%; transform: translate(-50%, -50%) scale(.25); opacity: 0 } 96% { left: 13%; transform: translate(-50%, -50%) rotate(-6deg) scale(.9); opacity: 0 } 100% { left: 13%; transform: translate(-50%, -50%) rotate(-6deg) scale(1); opacity: 1; filter: none } }
@keyframes ad-cur { 0% { opacity: 0; transform: translate(46px, 40px) } 4% { opacity: 1; transform: translate(0, 0) scale(1) } 7% { transform: scale(.8) } 20% { opacity: 1; transform: scale(.8) } 22% { transform: scale(1) } 26%, 100% { opacity: 0; transform: translate(14px, 12px) } }
@keyframes ad-zone { 0%, 14% { opacity: 1; transform: translate(-50%, -50%) scale(1) } 19% { opacity: 1; transform: translate(-50%, -50%) scale(1.08); border-color: var(--ds-primary) } 23%, 94% { opacity: 0; transform: translate(-50%, -50%) scale(1.1) } 98%, 100% { opacity: 1; transform: translate(-50%, -50%) scale(1) } }
@keyframes ad-orb { 0%, 25% { opacity: 0; transform: translate(-50%, -50%) scale(.2) } 31% { opacity: 1; transform: translate(-50%, -50%) scale(1.1) } 34%, 42% { opacity: 1; transform: translate(-50%, -50%) scale(1) } 45% { opacity: 1; transform: translate(-50%, -50%) scale(1.45) } 50%, 100% { opacity: 0; transform: translate(-50%, -50%) scale(.3) } }
@keyframes ad-wave { 0%, 44% { opacity: 0; transform: translate(-50%, -50%) scale(.3) } 45% { opacity: .9 } 56%, 100% { opacity: 0; transform: translate(-50%, -50%) scale(4) } }
@keyframes ad-spin { to { transform: rotate(360deg) } }
@keyframes ad-hint { 0%, 2% { opacity: 0 } 5%, 17% { opacity: 1 } 21%, 100% { opacity: 0 } }
@keyframes ad-think { 0%, 26% { opacity: 0 } 30%, 43% { opacity: 1 } 47%, 100% { opacity: 0 } }
${AD_X.map((x, i) => { const p = adOut(i); return `@keyframes ad-o${i} { 0%, ${p}% { left: 50%; top: 50%; opacity: 0; transform: translate(-50%, -50%) scale(.2) rotate(${i % 2 ? 14 : -14}deg) } ${p + 6}% { left: ${x}%; top: 46%; opacity: 1; transform: translate(-50%, -50%) scale(1.07) rotate(${i % 2 ? -2 : 2}deg) } ${p + 9}%, 93% { left: ${x}%; top: 46%; opacity: 1; transform: translate(-50%, -50%) scale(1) rotate(0) } 97%, 100% { left: ${x}%; top: 46%; opacity: 0; transform: translate(-50%, -50%) scale(.9) } }`; }).join("\n")}
@keyframes ad-done { 0%, 66% { opacity: 0; transform: translate(-50%, 8px) scale(.85) } 69% { opacity: 1; transform: translate(-50%, 0) scale(1.06) } 71%, 93% { opacity: 1; transform: translate(-50%, 0) } 97%, 100% { opacity: 0; transform: translate(-50%, 0) } }
.ad-a { animation-duration: ${AD_LOOP}s; animation-iteration-count: infinite; animation-fill-mode: both; animation-timing-function: cubic-bezier(.3,.7,.2,1) }
.ad-spin { animation: ad-spin 1.6s linear infinite }
@media (prefers-reduced-motion: reduce) {
  .ad-a, .ad-spin { animation: none !important }
  .ad-hide-rm { display: none }
}
`;
const adA = (name: string): React.CSSProperties => ({ animationName: name });

/* La vidéo 9:16 : image recadrée + caption (en haut) + sous-titres (en bas). */
function AdVideo({ look, cap, capStyle, hi, sub }: { look: React.CSSProperties; cap: string; capStyle: React.CSSProperties; hi: string; sub: [string, string] }) {
  return (
    <div className="relative aspect-[9/16] w-full overflow-hidden rounded-field bg-ink shadow-2 ring-1 ring-black/10 sm:rounded-control">
      <img src={AD_IMG} alt="" className="h-full w-full object-cover" style={look} />
      <span className="absolute left-1/2 top-[11%] w-max max-w-[88%] -translate-x-1/2 rounded-[2px] px-1 py-[1px] text-center text-[4.5px] font-bold leading-tight sm:px-1.5 sm:text-[7.5px]" style={capStyle}>
        {cap}
      </span>
      <span className="absolute bottom-[13%] left-1/2 -translate-x-1/2 whitespace-nowrap text-[5px] font-black uppercase text-white sm:text-[8.5px]" style={{ WebkitTextStroke: "1.2px black", paintOrder: "stroke fill" }}>
        {sub[0]} <span style={{ color: hi }}>{sub[1]}</span>
      </span>
    </div>
  );
}

export function AiDupMockup({ locale }: { locale: L }) {
  const fr = locale === "fr";
  const sub: [string, string] = fr ? ["regarde", "ça"] : ["watch", "this"];
  const W = "#fff", K = "#111";
  const outs = [
    { cap: fr ? "Personne n'en parle 🤫" : "Nobody talks about this 🤫", st: { background: K, color: W }, hi: "#FF4FA3", look: { transform: "scale(1.15)", transformOrigin: "40% 40%", filter: "saturate(1.25) sepia(.12)" } },
    { cap: fr ? "Attends la fin…" : "Wait for the end…", st: { background: "rgba(30,30,30,.75)", color: W, borderRadius: 999 }, hi: "#22D3EE", look: { transform: "scale(1.08) scaleX(-1)", transformOrigin: "50% 50%", filter: "contrast(1.08) hue-rotate(-6deg)" } },
    { cap: fr ? "J'aurais dû le savoir avant" : "I wish I knew this sooner", st: { background: "var(--ds-primary)", color: W }, hi: "#FFD60A", look: { transform: "scale(1.2)", transformOrigin: "60% 65%", filter: "brightness(1.05)" } },
    { cap: fr ? "Le secret de ce format" : "The secret of this format", st: { background: W, color: K }, hi: "#22C55E", look: { transform: "scale(1.3) scaleX(-1)", transformOrigin: "30% 30%", filter: "saturate(1.4)" } },
    { cap: fr ? "Tu fais encore ça ?" : "Still doing this?", st: { background: "#FFD60A", color: K }, hi: "#FF8A00", look: { transform: "scale(1.12)", transformOrigin: "70% 20%", filter: "contrast(1.12) brightness(.96)" } },
    { cap: fr ? "Regarde jusqu'au bout" : "Watch till the end", st: { background: "var(--ds-accent)", color: W }, hi: "#FFF4D6", look: { transform: "scale(1.25)", transformOrigin: "20% 70%", filter: "sepia(.2) saturate(1.2)" } },
  ];
  return (
    <div className="h-full w-full overflow-hidden rounded-card bg-surface shadow-2">
      <style>{AD_CSS}</style>
      <AppFrame
        title={fr ? "Duplication IA en 1 clic" : "1-click AI duplication"}
        right={<span className="rounded-full bg-accent/10 px-1.5 py-0.5 text-[7px] font-bold uppercase tracking-wider text-accent">Beta</span>}
      >
        {/* La scène */}
        <div className="absolute inset-0 overflow-hidden" style={{ background: "radial-gradient(60% 70% at 50% 48%, rgb(var(--ds-primary-rgb) / .10), transparent 70%), radial-gradient(40% 50% at 50% 50%, rgb(var(--ds-accent-rgb) / .08), transparent 70%)" }}>
          {/* Zone de dépôt */}
          <div className="ad-a ad-hide-rm absolute left-1/2 top-1/2 grid aspect-[9/16] w-[16%] place-items-center rounded-control border-2 border-dashed border-line bg-surface/60" style={adA("ad-zone")}>
            <span className="px-1 text-center text-[6px] font-semibold text-ink-muted sm:text-[8px]">{fr ? "Dépose ta vidéo" : "Drop your video"}</span>
          </div>

          {/* L'IA : orbe + anneau qui tourne + onde de choc */}
          <div className="ad-a ad-hide-rm absolute left-1/2 top-1/2 h-16 w-16 sm:h-24 sm:w-24" style={adA("ad-orb")}>
            <span className="absolute -inset-4 rounded-full blur-xl" style={{ background: "radial-gradient(closest-side, rgb(var(--ds-accent-rgb) / .55), transparent)" }} />
            <span className="absolute inset-0 overflow-hidden rounded-full">
              <span className="ad-spin absolute -inset-1/2" style={{ background: "conic-gradient(from 0deg, var(--ds-primary), var(--ds-accent), transparent 45%, var(--ds-primary))" }} />
            </span>
            <span className="absolute inset-[3px] grid place-items-center rounded-full bg-ink">
              <span className="text-lg font-bold text-white sm:text-2xl">✦</span>
            </span>
          </div>
          <span className="ad-a ad-hide-rm absolute left-1/2 top-1/2 h-16 w-16 rounded-full border-2 border-accent sm:h-24 sm:w-24" style={adA("ad-wave")} />

          {/* Ta vidéo, glissée au centre par la souris, puis absorbée */}
          <div className="ad-a ad-hide-rm absolute top-1/2 z-10 w-[16%]" style={adA("ad-src")}>
            <AdVideo look={{}} cap={fr ? "Le hack que personne ne connaît" : "The hack nobody knows"} capStyle={{ background: W, color: K }} hi="#FFD60A" sub={sub} />
            <svg viewBox="0 0 24 24" className="ad-a absolute left-1/2 top-[58%] h-6 w-6 drop-shadow-md sm:h-8 sm:w-8" style={adA("ad-cur")} aria-hidden>
              <path d="M4 2.5 19.5 11 13 13l-3 7z" fill="var(--ds-ink)" stroke="white" strokeWidth="1.6" strokeLinejoin="round" />
            </svg>
          </div>

          {/* Légendes de la scène */}
          <p className="ad-a ad-hide-rm absolute inset-x-0 bottom-[7%] text-center text-[8px] font-semibold text-ink-muted sm:text-[10px]" style={adA("ad-hint")}>{fr ? "Glisse ta vidéo déjà montée" : "Drag in your finished video"}</p>
          <p className="ad-a ad-hide-rm absolute inset-x-0 bottom-[7%] text-center text-[8px] font-semibold text-accent sm:text-[10px]" style={adA("ad-think")}>{fr ? "✦ L'IA réécrit la caption et varie le montage…" : "✦ AI rewrites the caption and varies the edit…"}</p>

          {/* Les 6 vidéos qui jaillissent */}
          {outs.map((o, i) => (
            <div key={i} className="ad-a absolute w-[14.5%]" style={{ ...adA(`ad-o${i}`), left: `${AD_X[i]}%`, top: "46%", transform: "translate(-50%, -50%)" }}>
              <AdVideo look={o.look} cap={o.cap} capStyle={o.st} hi={o.hi} sub={sub} />
            </div>
          ))}

          <span className="ad-a absolute bottom-[6%] left-1/2 whitespace-nowrap rounded-full bg-success/10 px-3 py-1 text-[8px] font-semibold text-success ring-1 ring-success/20 sm:text-[10px]" style={{ ...adA("ad-done"), transform: "translateX(-50%)" }}>
            {fr ? "✓ 6 vidéos différentes · caption réécrite sur chacune" : "✓ 6 different videos · caption rewritten on each"}
          </span>
        </div>
      </AppFrame>
    </div>
  );
}

/* ── 4. Éditeur IA (espace de travail + Claude intégré) ── */
function DemoEditor({ l }: { l: L }) {
  const fr = l === "fr";
  const tools = fr ? ["Regarde la référence", "Parcourt la matière", "Crée une variante"] : ["Looks at the reference", "Browses the footage", "Creates a variant"];
  return (
    <AppFrame title={fr ? "Éditeur IA" : "AI Editor"}>
      <div className="flex h-full gap-2.5">
        {/* Référence + matière */}
        <div className="w-[23%] shrink-0 space-y-2">
          <p className="text-[8px] font-semibold uppercase tracking-wider text-ink-muted">{fr ? "Référence" : "Reference"}</p>
          <Clip w="100%" scene={3} className="rounded-md ring-1 ring-black/10" style={{ aspectRatio: "9 / 11" }}>
            <Caption text="the hook that went viral" kind="text" top="14%" size={6} />
          </Clip>
          <p className="text-[8px] font-semibold uppercase tracking-wider text-ink-muted">{fr ? "Matière" : "Footage"}</p>
          {["rush_01.mov", "rush_02.mov", "broll.mp4"].map((f) => (
            <div key={f} className="flex items-center gap-1 rounded bg-white px-1 py-[3px] text-[7.5px] text-ink-muted ring-1 ring-line">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-success" /><span className="truncate">{f}</span>
            </div>
          ))}
        </div>

        {/* Variantes qui arrivent */}
        <div className="min-w-0 flex-1">
          <p className="mb-1.5 text-[8px] font-semibold uppercase tracking-wider text-ink-muted">{fr ? "Variantes" : "Variants"}</p>
          <div className="grid grid-cols-2 gap-1.5">
            {[{ t: "3 things I stopped doing", k: "white" as const }, { t: "this is your sign", k: "black" as const }].map((v, i) => (
              <div key={i} style={at(2.6 + i * 0.6, "vs-pop", 0.4)}>
                <Clip w="100%" scene={i} className="rounded-md ring-1 ring-black/10">
                  <Caption text={v.t} kind={v.k} top="15%" size={6.5} />
                  <span className="absolute bottom-1 left-1 rounded-full bg-white/90 px-1.5 py-[1px] text-[6.5px] font-semibold text-success">✓ {fr ? "prête" : "ready"}</span>
                </Clip>
              </div>
            ))}
          </div>
        </div>

        {/* Chat Claude intégré */}
        <div className="flex w-[40%] shrink-0 flex-col rounded-lg bg-white p-2 ring-1 ring-line">
          <p className="flex items-center gap-1 text-[8.5px] font-semibold text-ink"><span className="grid h-3.5 w-3.5 place-items-center rounded-full text-[7px] font-bold text-white" style={{ background: "#D97757" }}>✳</span>{fr ? "Claude intégré" : "Built-in Claude"}</p>
          <div className="ml-auto mt-1.5 max-w-[92%] rounded-lg rounded-br-sm bg-subtle px-1.5 py-1 text-[7.5px] leading-snug text-ink" style={at(0.3)}>
            {fr ? "Monte mes rushes comme ma référence, 2 variantes avec des hooks différents." : "Edit my footage like my reference, 2 variants with different hooks."}
          </div>
          <div className="mt-1.5 space-y-1">
            {tools.map((t, i) => (
              <div key={t} className="flex items-center gap-1 text-[7.5px] text-ink-muted" style={at(0.9 + i * 0.5)}>
                <span className="grid h-2.5 w-2.5 place-items-center rounded-full bg-success/15 text-success"><Check className="h-1.5 w-1.5" /></span>{t}
              </div>
            ))}
          </div>
          <p className="mt-1.5 text-[7.5px] leading-snug text-ink-muted" style={at(3.4)}>{fr ? "C'est prêt : 2 variantes, chacune avec son hook." : "Done: 2 variants, each with its own hook."}</p>
          <div className="mt-auto rounded-md bg-subtle px-1.5 py-1 text-[7.5px] text-ink-muted ring-1 ring-line">{fr ? "Écris à Claude…" : "Message Claude…"}</div>
        </div>
      </div>
    </AppFrame>
  );
}

type Tab = {
  key: string;
  icon: React.ReactNode;
  color: string;
  label: Tx;
  title: Tx;
  body: Tx;
  points: Record<L, string[]>;
  why: Tx;
  Demo: (p: { l: L }) => React.ReactElement;
};

const ic = (d: React.ReactNode) => <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;

/* Ordre = ordre de la pile, du fond vers l'avant. La carte au premier plan
   au chargement est la Duplication (le cœur du produit). */
const TABS: Tab[] = [
  {
    key: "editor", color: "#D97757",
    icon: ic(<path d="m12 3 1.9 4.8L18 9.5l-4.1 1.7L12 16l-1.9-4.8L6 9.5l4.1-1.7Z" />),
    label: { fr: "Éditeur IA", en: "AI Editor" },
    title: { fr: "Tes rushes deviennent des vidéos montées", en: "Your raw footage becomes finished videos" },
    body: { fr: "Donne une référence qui a marché et tes rushes : Claude monte la vidéo, puis la décline en variantes avec d'autres hooks.", en: "Give a reference that performed and your footage: Claude edits the video, then spins it into variants with other hooks." },
    points: { fr: ["Claude intégré, ou ton propre Claude", "Retouche à la main quand tu veux"], en: ["Built-in Claude, or your own Claude", "Retouch by hand whenever you want"] },
    why: { fr: "Du contenu neuf à partir de ce qui marche déjà, sans passer tes soirées à monter.", en: "New content from what already works, without spending your evenings editing." },
    Demo: DemoEditor,
  },
  {
    key: "aidup", color: "var(--ds-accent)",
    icon: ic(<path d="M12 3l1.8 4.9L19 9.7l-5.2 1.8L12 16.5l-1.8-5L5 9.7l5.2-1.8L12 3zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z" />),
    label: { fr: "Duplication IA en 1 clic", en: "1-click AI duplication" },
    title: { fr: "L'IA fabrique des variantes toutes différentes", en: "The AI builds variants that all look different" },
    body: { fr: "Dépose une vidéo, choisis le nombre de copies : l'IA réécrit la caption, change les sous-titres, le cadrage et les couleurs sur chacune.", en: "Drop a video, pick a number of copies: the AI rewrites the caption and changes subtitles, framing and colours on each one." },
    points: { fr: ["Caption réécrite, typo et forme différentes", "Jusqu'à 50 variantes par lancement"], en: ["Rewritten caption, different font and shape", "Up to 50 variants per run"] },
    why: { fr: "Les plateformes repèrent les copies identiques. Des variantes passent comme des posts différents.", en: "Platforms spot identical copies. Variants go through as different posts." },
    Demo: DemoAiDup,
  },
  {
    key: "captions", color: "var(--ds-primary)",
    icon: ic(<><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M7 15h4M13 15h4M7 11h10" /></>),
    label: { fr: "Captions et sous-titres", en: "Captions and subtitles" },
    title: { fr: "Un texte et des sous-titres sur chaque copie", en: "Text and subtitles on every copy" },
    body: { fr: "Écris ta caption, place-la à la souris, ajoute les sous-titres de la voix dans un style viral, et fais-les varier d'une copie à l'autre.", en: "Write your caption, place it with the mouse, add voice subtitles in a viral style, and make them vary from copy to copy." },
    points: { fr: ["Karaoké, mot par mot, bandeau, classique", "Réglages par vidéo, enregistrés en templates"], en: ["Karaoke, word by word, band, classic", "Per-video settings, saved as templates"] },
    why: { fr: "Le texte à l'écran est ce qu'on voit en premier : le varier rend chaque post unique.", en: "On-screen text is what people see first: varying it makes each post unique." },
    Demo: DemoCaptions,
  },
  {
    key: "duplication", color: INDIGO,
    icon: ic(<><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h8" /></>),
    label: { fr: "Duplication", en: "Duplication" },
    title: { fr: "Une vidéo, autant de fichiers neufs que tu veux", en: "One video, as many brand-new files as you want" },
    body: { fr: "Chaque copie a sa propre identité d'appareil, son empreinte et ses métadonnées, avec des retouches invisibles à l'œil.", en: "Every copy gets its own device identity, fingerprint and metadata, with retouches the eye can't see." },
    points: { fr: ["Jusqu'à 40 vidéos par lot", "4K reste 4K, jamais plus lourd que l'original"], en: ["Up to 40 videos per batch", "4K stays 4K, never heavier than the original"] },
    why: { fr: "La base de tout : reposter ton meilleur contenu sans qu'il soit reconnu comme un doublon.", en: "The foundation: repost your best content without it being recognised as a duplicate." },
    Demo: DemoDuplication,
  },
];

function useLocale(): L {
  const params = useParams();
  const l = Array.isArray(params?.locale) ? params?.locale[0] : params?.locale;
  return l === "en" ? "en" : "fr";
}

export default function VariantStack() {
  const l = useLocale();
  const reduced = useReducedMotion();
  const { ref, inView } = useInView<HTMLElement>("0px");
  const N = TABS.length;
  const [active, setActive] = useState(N - 1);
  const [hold, setHold] = useState(false);
  const [touched, setTouched] = useState(false);
  // Nombre d'activations : relance les démos à chaque passage au premier plan.
  const [runs, setRuns] = useState(0);
  const frontRef = useRef<HTMLDivElement>(null);
  const [frontH, setFrontH] = useState(520);

  useEffect(() => {
    if (reduced || !inView || hold || touched) return;
    const id = window.setTimeout(() => { setActive((a) => (a + N - 1) % N); setRuns((r) => r + 1); }, ROTATE_MS);
    return () => window.clearTimeout(id);
  }, [active, reduced, inView, hold, touched, N]);

  // Hauteur (naturelle) de la carte au premier plan → hauteur de la pile.
  useLayoutEffect(() => {
    const el = frontRef.current;
    if (!el) return;
    const measure = () => setFrontH(el.scrollHeight);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [active]);

  const pick = (i: number) => { setTouched(true); if (i !== active) { setActive(i); setRuns((r) => r + 1); } };

  // Place de chaque carte : les inactives gardent leur ordre, l'active passe devant.
  const order = TABS.map((_, i) => i).filter((i) => i !== active).concat(active);
  const ease = "cubic-bezier(.22,.8,.24,1)";
  const dur = reduced ? "0s" : ".7s";

  return (
    <section ref={ref} className={`px-6 pb-20 pt-6 sm:pb-28 ${reduced ? "vs-freeze" : ""}`}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="mx-auto max-w-6xl">
        <div className="text-center">
          <Label icon={<svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M4 12h16M4 17h10" /></svg>}>
            {l === "fr" ? "Duplication et variantes" : "Duplication and variants"}
          </Label>
          {/* Même gabarit que « Tous les modules, inclus » : titre sur une
              ligne, sous-titre sur deux (une longue, une courte). */}
          <h2 className={`mt-7 ${SECTION_TITLE}`} style={SECTION_TITLE_STYLE}>
            {l === "fr" ? <>Duplique, <GradText>puis varie.</GradText></> : <>Duplicate, <GradText>then vary.</GradText></>}
          </h2>
          <p className={`mx-auto mt-4 max-w-xl ${SECTION_LEAD}`}>
            {l === "fr"
              ? "Des fichiers neufs pour tous tes comptes, et des variantes visibles quand tu en as besoin."
              : "Brand-new files for every account, and visible variants whenever you need them."}
          </p>
        </div>

        <div
          className="relative mx-auto mt-12 max-w-[940px]"
          style={{ height: (N - 1) * SLOT + frontH, transition: `height ${dur} ${ease}` }}
          onMouseEnter={() => setHold(true)}
          onMouseLeave={() => setHold(false)}
          role="tablist"
          aria-label={l === "fr" ? "Fonctionnalités" : "Features"}
        >
          {TABS.map((t, i) => {
            const slot = order.indexOf(i);
            const isFront = i === active;
            const depth = N - 1 - slot; // 0 = premier plan
            const inset = `calc(${depth} * clamp(10px, 4.2%, 44px))`;
            const D = t.Demo;
            return (
              <div
                key={t.key}
                ref={isFront ? frontRef : undefined}
                className="absolute overflow-hidden rounded-card bg-surface ring-1 ring-line"
                style={{
                  top: slot * SLOT,
                  left: inset,
                  right: inset,
                  zIndex: slot + 1,
                  maxHeight: isFront ? 1400 : SLOT + 30,
                  boxShadow: isFront ? "var(--ds-shadow-2)" : "var(--ds-shadow-1)",
                  transition: `top ${dur} ${ease}, left ${dur} ${ease}, right ${dur} ${ease}, max-height ${dur} ${ease}, box-shadow ${dur} ${ease}`,
                }}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={isFront}
                  onClick={() => pick(i)}
                  className={`flex w-full items-center gap-3 px-5 text-left transition-colors ${isFront ? "border-b border-line bg-subtle" : "bg-subtle hover:bg-surface"}`}
                  style={{ height: SLOT }}
                >
                  <span style={{ color: t.color }}>{t.icon}</span>
                  <span className="min-w-0 truncate text-sm font-medium text-ink sm:text-base">{t.label[l]}</span>
                  {isFront && !reduced && !touched && (
                    <span className="ml-auto hidden h-1 w-20 overflow-hidden rounded-full bg-line sm:block" aria-hidden>
                      <span key={`${runs}-${hold}-${inView}`} className="block h-full origin-left rounded-full" style={{ background: INDIGO, animation: hold || !inView ? "none" : `vs-progress ${ROTATE_MS}ms linear both` }} />
                    </span>
                  )}
                  {!isFront && <span className="ml-auto hidden shrink-0 text-xs font-medium text-ink-muted sm:inline">{l === "fr" ? "Voir" : "View"}</span>}
                </button>

                <div
                  role="tabpanel"
                  aria-hidden={!isFront}
                  className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[0.9fr_1.1fr] lg:gap-8"
                  style={{ opacity: isFront ? 1 : 0, transition: `opacity ${reduced ? "0s" : ".45s"} ease ${isFront ? ".15s" : "0s"}` }}
                >
                  <div className="min-w-0">
                    <h3 className="text-2xl font-semibold leading-tight text-ink">{t.title[l]}</h3>
                    <p className="mt-2.5 text-base leading-relaxed text-ink-muted">{t.body[l]}</p>
                    <ul className="mt-5 space-y-2">
                      {t.points[l].map((p) => (
                        <li key={p} className="flex gap-2.5 text-sm leading-snug text-ink-muted">
                          <svg viewBox="0 0 24 24" className="mt-[2px] h-4 w-4 shrink-0" fill="none" stroke={t.color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 6 9 17l-5-5" /></svg>
                          {p}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-5 rounded-card border border-line bg-subtle px-3.5 py-3 text-sm leading-relaxed text-ink-muted">
                      <span className="mr-1 font-semibold text-ink">{l === "fr" ? "Pourquoi c'est important :" : "Why it matters:"}</span>
                      {t.why[l]}
                    </div>
                  </div>
                  {/* Démo : remontée à chaque passage au premier plan (animations relancées). */}
                  <div className="h-[300px] min-w-0 overflow-hidden sm:h-[310px]">
                    <div className="h-[125%] w-[125%] origin-top-left scale-[0.8] sm:h-full sm:w-full sm:scale-100">
                      {isFront && <D key={runs} l={l} />}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
