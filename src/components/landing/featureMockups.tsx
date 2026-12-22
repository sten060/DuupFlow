"use client";

import { useEffect, useRef } from "react";

/* ══════════════════════════════════════════════════════════════
 * MOCKUPS ANIMÉS — ce que fait le produit, montré plutôt que décrit.
 * 100% CSS (keyframes duup-* dans globals.css), aucun média chargé,
 * et tout se fige proprement sous prefers-reduced-motion.
 * ══════════════════════════════════════════════════════════════ */

const CHROME_DOT = "h-2 w-2 rounded-full";

/* Barre de fenêtre commune aux deux grands mockups. */
function Chrome({ title, badge }: { title: string; badge?: string }) {
  return (
    <div className="flex items-center gap-2 border-b border-line px-3.5 py-2.5">
      <span className={`${CHROME_DOT} bg-line`} />
      <span className={`${CHROME_DOT} bg-line`} />
      <span className={`${CHROME_DOT} bg-line`} />
      <span className="ml-1.5 text-[11px] font-semibold text-ink">{title}</span>
      {badge && (
        <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[9px] font-semibold" style={{ color: "var(--ds-primary)" }}>
          <span className="duup-breathe h-1.5 w-1.5 rounded-full" style={{ background: "var(--ds-primary)" }} />
          {badge}
        </span>
      )}
    </div>
  );
}

/* ─── ÉDITEUR IA ───
   Une seule conversation continue avec Claude, cycle de 14 s : le fil à gauche
   défile comme un vrai chat (chaque message s'ouvre et pousse les précédents vers
   le haut), l'aperçu à droite évolue en parallèle — vide → montage → vidéo finie.
     1) le user dépose sa réf + ses rushes ; 2) il écrit sa consigne et l'envoie ;
     3) Claude monte (barre + aperçu qui se construit) ; 4) « Ta vidéo est prête » ;
     5) le user demande 3 variantes ; 6) Claude les livre.
   Une « caméra » (duup-ae-cam) zoome sur le fil dès la saisie de la consigne et
   ne dézoome qu'une fois la vidéo sortie : l'aperçu se révèle dans le dézoom.
   Fenêtres écrites en dur dans globals.css (duup-ae-*), une seule horloge : tout
   reste aligné. La saisie se révèle au clip-path (jamais de retour à la ligne). */
const CLAUDE_MARK = "/claude-ai-logo-rounded-hd-free-png-1.webp";
export const CLAUDE_WORDMARK = "/Claude_AI_logo.svg.webp";
/* Dérivées optimisées des fichiers de /public (5,4 Mo → 76 Ko ; 55 Mo → 366 Ko). */
/* Éditeur IA : la réf, le rush brut (vidéo générée, sans montage) et le résultat
   « monté » = le même rush avec ses captions incrustées (360p, muet, ~180 Ko). */
/* Visuels neutres (bureau, écran) : la home s'adresse à tous les créateurs. */
const REF_VIDEO = "/mock-reference.jpg";
const FILE_RUSH = "/mock-rush.jpg";
const OUTPUT_POSTER = "/mock-output-poster.jpg";

/* Bulle de conversation. `mine` = message du user, aligné à droite. */
function Bubble({ mine, children, className }: { mine?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <div className={`${className ?? ""} flex ${mine ? "justify-end" : "justify-start"}`}>
      <span
        className={`max-w-[86%] rounded-control px-2.5 py-1.5 text-[11px] leading-snug ${mine ? "text-white" : "bg-subtle text-ink"}`}
        style={mine ? { background: "var(--ds-primary)" } : undefined}
      >
        {children}
      </span>
    </div>
  );
}

/* Un message du fil : il s'ouvre (hauteur 0 → contenu) et pousse le fil vers le haut. */
function Msg({ beat, children }: { beat: string; children: React.ReactNode }) {
  return (
    <div className={`${beat} duup-ae shrink-0 overflow-hidden`}>
      <div className="pt-1.5">{children}</div>
    </div>
  );
}

/* Réponse de Claude : petit avatar + bulle grise. */
function ClaudeSays({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-end gap-1.5">
      <img src={CLAUDE_MARK} alt="" className="h-4 w-4 shrink-0 rounded-[4px] object-contain" />
      <span className="max-w-[88%] rounded-control rounded-bl-[4px] bg-subtle px-2.5 py-1.5 text-[11px] leading-snug text-ink">{children}</span>
    </div>
  );
}

export function AiEditorMockup({ locale, reduced }: { locale: "fr" | "en"; reduced: boolean }) {
  const fr = locale === "fr";
  const ask1 = fr ? "Reproduis ma réf avec mes rushes" : "Recreate my ref with my footage";
  const ask2 = fr ? "Fais-en 3 variantes" : "Make 3 variants";
  const attachments = [
    { src: REF_VIDEO, tag: fr ? "réf" : "ref" },
    { src: FILE_RUSH },
    { audio: true }, // un son, en plus de la vidéo brute
  ];
  const variants = ["duup-ae-v1", "duup-ae-v2", "duup-ae-v3"];
  const hues = ["none", "hue-rotate(28deg) saturate(1.1)", "hue-rotate(-30deg) brightness(1.05)"];

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-card bg-surface shadow-2">
      <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <span className="text-[11.5px] font-semibold text-ink">{fr ? "Éditeur IA" : "AI Editor"}</span>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2 py-0.5 text-[9.5px] font-semibold" style={{ color: "var(--ds-primary)" }}>
          <img src={CLAUDE_MARK} alt="" className="h-3 w-3 rounded-[3px] object-contain" />
          Claude
        </span>
      </div>

      <div className="duup-ae-stage duup-ae flex min-h-0 flex-1">
      {/* Caméra : zoom sur la conversation pendant la consigne et le montage,
          dézoom quand la vidéo sort (cadré sur le bas du fil, là où ça s'écrit). */}
      <div className="duup-ae-cam duup-ae flex min-h-0 w-full flex-1 gap-3 p-3.5" style={{ transformOrigin: "0% 100%" }}>
        {/* ── La conversation ── */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div
            className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden"
            style={{ maskImage: "linear-gradient(to bottom, transparent 0, #000 22px)", WebkitMaskImage: "linear-gradient(to bottom, transparent 0, #000 22px)" }}
          >
            <Msg beat="duup-ae-m1">
              <div className="flex justify-end">
                <div className="flex gap-1.5 rounded-control bg-primary/10 p-1.5">
                  {attachments.map((a, i) => (
                    <span key={i} className="relative h-9 w-9 overflow-hidden rounded-[7px] bg-line">
                      {a.audio ? (
                        /* Fichier son : note de musique + mini forme d'onde */
                        <span className="flex h-full w-full flex-col items-center justify-center gap-0.5 text-white" style={{ background: "var(--ds-primary)" }}>
                          <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M9 18V6l11-2v12" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="16" r="2.5" /></svg>
                          <span className="flex items-end gap-[1.5px]">
                            {[4, 7, 5, 8, 3].map((h, j) => <span key={j} className="w-[2px] rounded-full bg-white/85" style={{ height: h }} />)}
                          </span>
                        </span>
                      ) : (
                        <img src={a.src} alt="" className="h-full w-full object-cover" />
                      )}
                      {a.tag && (
                        <span className="absolute inset-x-0 bottom-0 bg-black/55 text-center text-[7.5px] font-semibold leading-[11px] text-white">{a.tag}</span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            </Msg>
            <Msg beat="duup-ae-m2"><Bubble mine>{ask1}</Bubble></Msg>
            <Msg beat="duup-ae-m3">
              <ClaudeSays>
                {fr ? "Je monte ta vidéo…" : "Editing your video…"}
                <span className="mt-1 block h-1 w-24 overflow-hidden rounded-full bg-line">
                  <span className="duup-ae-bar duup-ae block h-1 rounded-full" style={{ background: "var(--ds-primary)" }} />
                </span>
              </ClaudeSays>
            </Msg>
            <Msg beat="duup-ae-m4"><ClaudeSays>{fr ? "Ta vidéo est prête ✨" : "Your video is ready ✨"}</ClaudeSays></Msg>
            <Msg beat="duup-ae-m5"><Bubble mine>{ask2}</Bubble></Msg>
            <Msg beat="duup-ae-m6">
              <ClaudeSays>
                {fr ? "Voilà tes 3 variantes 👇" : "Here are your 3 variants 👇"}
                <span className="mt-1.5 flex gap-1">
                  {variants.map((v, i) => (
                    <span key={v} className={`${v} duup-ae block h-[38px] w-[22px] overflow-hidden rounded-[5px] bg-line`}>
                      <img src={OUTPUT_POSTER} alt="" className="h-full w-full object-cover" style={{ filter: hues[i] }} />
                    </span>
                  ))}
                </span>
              </ClaudeSays>
            </Msg>
          </div>

          {/* Le champ de saisie : la consigne s'y écrit, puis part dans le fil */}
          <div className="mt-2 flex h-8 shrink-0 items-center gap-2 rounded-full bg-subtle pl-3 pr-1.5">
            <span className="relative h-4 min-w-0 flex-1 overflow-hidden text-[10.5px] leading-4">
              <span className="duup-ae-ph duup-ae absolute inset-0 truncate text-ink-muted">{fr ? "Écris à Claude…" : "Message Claude…"}</span>
              <span className="duup-ae-t1 duup-ae absolute inset-0 truncate whitespace-nowrap text-ink">{ask1}</span>
              <span className="duup-ae-t2 duup-ae absolute inset-0 truncate whitespace-nowrap text-ink">{ask2}</span>
            </span>
            <span className="duup-ae-send duup-ae flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white" style={{ background: "var(--ds-primary)" }}>
              <svg className="h-2.5 w-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </span>
          </div>
        </div>

        {/* ── L'aperçu : vide → montage → vidéo finie ── */}
        <div className="relative aspect-[9/16] h-full shrink-0 overflow-hidden rounded-control bg-subtle ring-1 ring-line">
          <div className="duup-ae-pv0 duup-ae absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-ink-muted">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M10 9.5v5l4-2.5z" /></svg>
            <span className="text-[9.5px] font-medium">{fr ? "Aperçu" : "Preview"}</span>
          </div>
          <div className="duup-ae-pv1 duup-ae absolute inset-0 overflow-hidden" style={{ background: "linear-gradient(165deg, rgb(var(--ds-primary-rgb) / 0.16) 0%, rgb(var(--ds-accent-rgb) / 0.16) 100%), var(--ds-surface)" }}>
            <span className="duup-ae-shimmer absolute inset-y-0 -left-1/2 w-1/2" style={{ background: "linear-gradient(90deg,transparent,rgba(255,255,255,0.65),transparent)" }} />
            <div className="absolute inset-x-2.5 bottom-3 space-y-1.5">
              <span className="block h-1.5 w-3/4 rounded-full bg-white/70" />
              <span className="block h-1.5 w-1/2 rounded-full bg-white/60" />
            </div>
            <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-[9.5px] font-semibold text-ink-muted">{fr ? "Montage…" : "Editing…"}</span>
          </div>
          <div className="duup-ae-pv2 duup-ae absolute inset-0">
            <img
              src={OUTPUT_POSTER}
              alt={fr ? "Vidéo montée par l'éditeur IA" : "Video edited by the AI editor"}
              className="h-full w-full object-cover"
            />
            <span className="duup-ae-x3 duup-ae absolute right-1.5 top-1.5 rounded-full bg-white/90 px-1.5 py-0.5 text-[9px] font-bold shadow-sm" style={{ color: "var(--ds-primary)" }}>×3</span>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}

/* ─── DUPLICATION ───
   Une histoire en 3 plans, cycle de 14 s, une seule horloge (duup-dp-* dans
   globals.css) :
     A) le curseur dépose reel.mp4, règle 10 copies, clique « Générer » : les
        copies sortent de la source une à une, le compteur monte ;
     B) zoom sur l'original et une copie : même image, mais une fiche montre ce
        qui change dans le fichier (appareil, date, empreinte, poids) ;
     C) dézoom vers les comptes : chaque copie part, prête à reposter.
   Les plans s'enchaînent en zoom avant (A → B) puis en dézoom (B → C). */
const PLATFORM_ICONS = {
  tt: "/tik-tok%20copie.png",
  ig: "/instagram%20(1)%20copie.png",
  yt: "/youtube%20copie.png",
  x: "/twitter%20copie.png",
};
/* Micro-variations visibles des vignettes : même image, rendu à peine différent. */
const copyFilter = (i: number) => `saturate(${100 + (i % 4) * 3}%) brightness(${99 + (i % 3)}%) hue-rotate(${(i % 5) - 2}deg)`;

/* Vidéo de démo de la section Duplication (allégée : 360p, muette, ~260 Ko).
   Les grandes vignettes la jouent ; les petites (copies, comptes) affichent
   son image d'aperçu, pour ne pas décoder une dizaine de vidéos à la fois. */
const DUP_POSTER = "/mock-rush.jpg";
function DupVideo({ style }: { style?: React.CSSProperties }) {
  return <img src={DUP_POSTER} alt="" aria-hidden className="h-full w-full object-cover" style={style} />;
}

/* Captions de la grille des copies : de vraies phrases en anglais (le format
   des reels), styles sobres noir / blanc / gris, en haut ou en bas de l'image,
   jamais sur le visage. `null` = copie sans caption (duplication pure). */
const CAP_WHITE: React.CSSProperties = { background: "#fff", color: "#111", borderRadius: 1.5 };
const CAP_BLACK: React.CSSProperties = { background: "#111", color: "#fff", borderRadius: 1.5 };
const CAP_GREY: React.CSSProperties = { background: "rgba(40,40,40,.72)", color: "#fff", borderRadius: 999 };
const CAP_TEXT: React.CSSProperties = { color: "#fff", textShadow: "0 0 2px #000, 0 0 2px #000" };
const GRID_CAPS: ({ t: string; top: string; style: React.CSSProperties } | null)[] = [
  null,
  { t: "POV: you finally found it", top: "7%", style: CAP_WHITE },
  null,
  { t: "nobody talks about this", top: "8%", style: CAP_BLACK },
  { t: "wait for the end", top: "84%", style: CAP_TEXT },
  { t: "this changed everything", top: "6%", style: CAP_GREY },
  null,
  { t: "day 1 vs day 30", top: "7%", style: CAP_BLACK },
  { t: "I wish I knew this sooner", top: "83%", style: CAP_WHITE },
  null,
];

export function DuplicationMockup({ locale }: { locale: "fr" | "en" }) {
  const fr = locale === "fr";
  // Le curseur vise les VRAIES positions de la zone de dépôt et du bouton
  // (mesurées, puis passées en variables CSS aux keyframes) : à n'importe
  // quelle largeur, il dépose et clique pile au centre.
  const planA = useRef<HTMLDivElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const genRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const box = planA.current, drop = dropRef.current, gen = genRef.current;
    if (!box || !drop || !gen) return;
    const place = () => {
      const b = box.getBoundingClientRect();
      // getBoundingClientRect inclut le transform du plan (zoom) : on ramène à l'échelle 1.
      const k = box.offsetWidth ? b.width / box.offsetWidth : 1;
      const center = (el: HTMLElement) => {
        const r = el.getBoundingClientRect();
        return [(r.left + r.width / 2 - b.left) / k, (r.top + r.height / 2 - b.top) / k];
      };
      const [sx, sy] = center(drop);
      const [gx, gy] = center(gen);
      box.style.setProperty("--sx", `${sx}px`);
      box.style.setProperty("--sy", `${sy}px`);
      box.style.setProperty("--gx", `${gx}px`);
      box.style.setProperty("--gy", `${gy}px`);
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);
  const rows = fr
    ? [
        ["Appareil", "iPhone 13", "iPhone 15"],
        ["Date", "12 oct.", "14 oct."],
        ["Empreinte", "#a3f9e1", "#7c21b4"],
        ["Poids", "8,4 Mo", "8,1 Mo"],
      ]
    : [
        ["Device", "iPhone 13", "iPhone 15"],
        ["Date", "Oct 12", "Oct 14"],
        ["Fingerprint", "#a3f9e1", "#7c21b4"],
        ["Size", "8.4 MB", "8.1 MB"],
      ];
  const accounts: { h: string; icon: keyof typeof PLATFORM_ICONS }[] = [
    { h: "@ma.marque", icon: "tt" },
    { h: "@ma.marque.fr", icon: "ig" },
    { h: "@ma.marque.shorts", icon: "yt" },
    { h: "@mamarque_x", icon: "x" },
  ];

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-card bg-surface shadow-2">
      <Chrome title="Duplication" />

      <div className="duup-dp-stage duup-dp relative min-h-0 flex-1 overflow-hidden">
        {/* ── Plan A : dépôt, réglage, génération ── */}
        <div ref={planA} className="duup-dp-sA duup-dp absolute inset-0 flex gap-3 p-3.5" style={{ transformOrigin: "42% 38%" }}>
          {/* Source */}
          <div className="flex w-[22%] shrink-0 flex-col justify-center">
            <div ref={dropRef} className="relative aspect-[9/16] w-full overflow-hidden rounded-control">
              <div className="duup-dp-drop duup-dp absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-control border border-dashed border-line bg-subtle px-1 text-center text-[8.5px] font-medium leading-tight text-ink-muted">
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></svg>
                {fr ? "Dépose ta vidéo" : "Drop your video"}
              </div>
              <div className="duup-dp-src duup-dp absolute inset-0 overflow-hidden rounded-control ring-1 ring-line">
                <DupVideo />
                <span className="absolute bottom-1 left-1 rounded bg-black/50 px-1 py-px text-[7px] font-semibold text-white">1080p</span>
              </div>
            </div>
            <p className="mt-1.5 truncate text-center text-[9px] font-medium text-ink-muted">reel.mp4</p>
          </div>

          {/* Réglage + grille des copies */}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex shrink-0 items-center gap-2">
              <span className="flex items-center gap-1.5 rounded-full bg-subtle px-2 py-1 text-[9.5px] font-medium text-ink-muted ring-1 ring-line">
                {fr ? "Copies" : "Copies"}
                <span className="relative block h-3 w-3.5 overflow-hidden text-center font-bold text-ink">
                  <span className="duup-dp-count duup-dp absolute inset-x-0 top-0 flex flex-col leading-3">
                    {Array.from({ length: 10 }, (_, i) => <span key={i}>{i + 1}</span>)}
                  </span>
                </span>
              </span>
              <span ref={genRef} className="duup-dp-gen duup-dp rounded-full px-2.5 py-1 text-[9.5px] font-semibold text-white shadow-1" style={{ background: "var(--ds-primary)" }}>
                {fr ? "Générer" : "Generate"}
              </span>
              <span className="ml-auto flex items-center text-[9.5px] font-semibold tabular-nums" style={{ color: "var(--ds-primary)" }}>
                <span className="relative block h-3 w-3.5 overflow-hidden text-right">
                  <span className="duup-dp-done duup-dp absolute inset-x-0 top-0 flex flex-col leading-3">
                    {Array.from({ length: 11 }, (_, i) => <span key={i}>{i}</span>)}
                  </span>
                </span>
                /10
              </span>
            </div>
            <div className="mt-2.5 grid min-h-0 flex-1 grid-cols-5 grid-rows-2 justify-items-center gap-1.5">
              {Array.from({ length: 10 }, (_, i) => (
                <div
                  key={i}
                  className={`duup-dp-c${i} duup-dp relative aspect-[9/16] h-full max-w-full overflow-hidden rounded-[6px] bg-subtle ring-1 ring-line`}
                  style={{ ["--dx" as string]: `${-(i % 5 + 1.6) * 110}%`, ["--dy" as string]: `${i < 5 ? 25 : -80}%` } as React.CSSProperties}
                >
                  <img src={DUP_POSTER} alt="" className="h-full w-full object-cover" style={{ filter: copyFilter(i) }} />
                  {/* Certaines copies portent leur propre caption (vraies phrases, styles
                      sobres) : la duplication, plus des variantes visibles. */}
                  {GRID_CAPS[i] && (
                    <span aria-hidden className="absolute left-1/2 w-max max-w-[88%] -translate-x-1/2 px-[3px] py-[1px] text-center text-[4.5px] font-semibold leading-[1.15] sm:text-[5px]" style={{ top: GRID_CAPS[i]!.top, ...GRID_CAPS[i]!.style }}>{GRID_CAPS[i]!.t}</span>
                  )}
                  <span className="absolute right-0.5 top-0.5 flex h-2.5 w-2.5 items-center justify-center rounded-full text-white shadow" style={{ background: "var(--ds-primary)" }}>
                    <svg className="h-1.5 w-1.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="5"><path d="M20 6 9 17l-5-5" /></svg>
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Le curseur : dépose la vidéo, puis clique sur Générer */}
          <span aria-hidden className="duup-dp-cursor duup-dp pointer-events-none absolute left-0 top-0 z-10">
            {/* La pointe de la flèche (5,3 dans le viewBox) tombe sur le point visé. */}
            <svg className="-ml-[5px] -mt-[3px] h-6 w-6 drop-shadow-md" viewBox="0 0 24 24" fill="#1a1a1a" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round"><path d="M5 3l14 8-6.2 1.6L9.6 19z" /></svg>
          </span>
        </div>

        {/* ── Plan B : même image, fichier différent ── */}
        <div className="duup-dp-sB duup-dp absolute inset-0 flex items-center gap-3 p-3.5">
          <div className="flex h-full shrink-0 gap-2 py-5">
            {[fr ? "Original" : "Original", fr ? "Copie n°4" : "Copy #4"].map((label, i) => (
              <div key={label} className="flex h-full flex-col">
                <div className="relative aspect-[9/16] h-[calc(100%-16px)] overflow-hidden rounded-[9px] ring-1 ring-line">
                  <DupVideo style={i ? { filter: copyFilter(3) } : undefined} />
                </div>
                <p className={`mt-1 text-center text-[8.5px] font-semibold ${i ? "" : "text-ink-muted"}`} style={i ? { color: "var(--ds-primary)" } : undefined}>{label}</p>
              </div>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold leading-snug text-ink">{fr ? "Même image à l'œil…" : "Same image to the eye…"}</p>
            <p className="text-[10px] font-semibold leading-snug" style={{ color: "var(--ds-primary)" }}>{fr ? "…fichier neuf pour la plateforme" : "…brand-new file to the platform"}</p>
            <div className="mt-2 overflow-hidden rounded-[9px] ring-1 ring-line">
              {rows.map(([k, a, b], i) => (
                <div key={k} className={`grid grid-cols-[0.9fr_1fr_1fr] items-center gap-1 px-2 py-[5px] text-[8.5px] ${i ? "border-t border-line" : ""}`}>
                  <span className="truncate font-medium text-ink-muted">{k}</span>
                  <span className="truncate text-ink-muted">{a}</span>
                  <span className={`duup-dp-r${i} duup-dp truncate rounded-[4px] px-1 font-semibold`} style={{ color: "var(--ds-primary)", background: "rgb(var(--ds-primary-rgb) / 0.10)" }}>{b}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Plan C : les copies partent sur les comptes ── */}
        <div className="duup-dp-sC duup-dp absolute inset-0 flex flex-col justify-center gap-1 px-4 py-2.5 sm:gap-1.5 sm:py-3">
          <p className="mb-0.5 text-[10px] font-semibold text-ink">{fr ? "Prêtes à reposter" : "Ready to repost"}</p>
          {accounts.map((a, i) => (
            <div key={a.h} className={`duup-dp-a${i} duup-dp ${i === 3 ? "hidden sm:flex" : "flex"} items-center gap-2 rounded-control bg-subtle px-2 py-1 ring-1 ring-line sm:py-1.5`}>
              <span className="h-[26px] w-[15px] shrink-0 overflow-hidden rounded-[4px]">
                <img src={DUP_POSTER} alt="" className="h-full w-full object-cover" style={{ filter: copyFilter(i + 1) }} />
              </span>
              <img src={PLATFORM_ICONS[a.icon]} alt="" className="h-4 w-4 shrink-0 object-contain" />
              <span className="min-w-0 flex-1 truncate text-[10px] font-semibold text-ink">{a.h}</span>
              <span className={`duup-dp-k${i} duup-dp flex items-center gap-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-[8.5px] font-semibold`} style={{ color: "var(--ds-primary)" }}>
                <svg className="h-2 w-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4"><path d="M20 6 9 17l-5-5" /></svg>
                {fr ? "prête" : "ready"}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}


/* ─── FAST EDIT ───
   Ce que fait vraiment Fast Edit : TES VIDÉOS + UN STYLE DE TEXTE (hook,
   caption, sous-titres auto, logo) → CHAQUE vidéo montée, en plusieurs
   versions (une par compte). Le visuel se lit en 3 temps, comme l'app :
     ① les vidéos arrivent (brutes, sans texte)
     ② le style est choisi (un clic sur « Tout monter »)
     ③ les vidéos sortent montées : 1 colonne = 1 vidéo, 1 ligne = 1 version.
   Boucle de 10 s, étape active surlignée en haut. Image neutre (bureau) avec
   des recadrages pour figurer des vidéos différentes. transform / opacity
   uniquement ; figé (état final) en prefers-reduced-motion ; en pause hors
   écran via la classe anim-paused de la section. */
const FE_LOOP = 7;
const FE_CLIPS: React.CSSProperties[] = [
  { transform: "scale(1.15)", transformOrigin: "50% 50%" },
  { transform: "scale(1.8)", transformOrigin: "45% 22%" },
  { transform: "scale(1.6) scaleX(-1)", transformOrigin: "55% 65%" },
  { transform: "scale(2)", transformOrigin: "14% 45%" },
];
/* 2 versions = même texte, autre habillage (comme les variantes réelles). */
const FE_VERSIONS = [
  { hook: { background: "#fff", color: "#111" }, sub: "#FFD60A" },
  { hook: { background: "#111", color: "#fff" }, sub: "#FF4FA3" },
];
const feIn = (k: number) => 2 + k * 3;                       // vidéo k arrive
const feOut = (v: number, k: number) => 40 + (v * 4 + k) * 3.2; // version v de la vidéo k sort
const FE_PICK = 21;   // clic sur le style
const FE_PRESS = 33;  // clic sur « Tout monter »
/* Curseur posé SUR l'élément cliqué : il arrive en glissant, clique, repart. */
const cursorKf = (name: string, at: number) =>
  `@keyframes ${name} { 0%, ${at - 8}% { opacity: 0; transform: translate(38px, 34px) } ${at - 6}% { opacity: 1 } ${at}% { transform: translate(0, 0) scale(1) } ${at + 1.2}% { transform: translate(0, 0) scale(.78) } ${at + 2.6}% { opacity: 1; transform: translate(0, 0) scale(1) } ${at + 6}%, 100% { opacity: 0; transform: translate(10px, 8px) } }`;
const FE_CSS = `
${FE_CLIPS.map((_, k) => { const p = feIn(k); return `@keyframes fe-clip${k} { 0%, ${p}% { opacity: 0; transform: translateY(-18px) scale(.9) } ${p + 3}% { opacity: 1; transform: translateY(2px) scale(1.03) } ${p + 4.5}%, 94% { opacity: 1; transform: none } 98%, 100% { opacity: 0 } }`; }).join("\n")}
${[0, 1].map((v) => FE_CLIPS.map((_, k) => {
  const p = feOut(v, k);
  return `@keyframes fe-o${v}${k} { 0%, ${p}% { opacity: 0; transform: scale(.55) rotate(-4deg) } ${p + 2.4}% { opacity: 1; transform: scale(1.08) rotate(1deg) } ${p + 4}%, 94% { opacity: 1; transform: none } 98%, 100% { opacity: 0; transform: scale(.96) } }
@keyframes fe-f${v}${k} { 0%, ${p + 1}% { opacity: 0 } ${p + 2}% { opacity: .75 } ${p + 6}%, 100% { opacity: 0 } }`;
}).join("\n")).join("\n")}
@keyframes fe-s1 { 0%, 1% { opacity: .4 } 3%, 18% { opacity: 1 } 20%, 100% { opacity: .4 } }
@keyframes fe-s2 { 0%, 18% { opacity: .4 } 20%, 37% { opacity: 1 } 39%, 100% { opacity: .4 } }
@keyframes fe-s3 { 0%, 37% { opacity: .4 } 39%, 95% { opacity: 1 } 98%, 100% { opacity: .4 } }
@keyframes fe-pick { 0%, ${FE_PICK}% { transform: none; box-shadow: 0 0 0 0 rgb(var(--ds-primary-rgb) / 0) } ${FE_PICK + 1.5}% { transform: scale(1.08) } ${FE_PICK + 3.5}%, 94% { transform: none; box-shadow: 0 0 0 2px var(--ds-primary) } 98%, 100% { box-shadow: 0 0 0 0 rgb(var(--ds-primary-rgb) / 0) } }
@keyframes fe-press { 0%, ${FE_PRESS}% { transform: none; box-shadow: 0 0 0 0 rgb(var(--ds-primary-rgb) / 0) } ${FE_PRESS + 1.2}% { transform: scale(.88) } ${FE_PRESS + 3}% { transform: scale(1.04); box-shadow: 0 0 0 6px rgb(var(--ds-primary-rgb) / .25) } ${FE_PRESS + 7}%, 100% { transform: none; box-shadow: 0 0 0 0 rgb(var(--ds-primary-rgb) / 0) } }
${cursorKf("fe-curA", FE_PICK)}
${cursorKf("fe-curB", FE_PRESS)}
@keyframes fe-flow { 0%, ${FE_PRESS + 2}% { opacity: 0; transform: scaleX(0) } ${FE_PRESS + 6}%, 92% { opacity: 1; transform: none } 96%, 100% { opacity: 0 } }
@keyframes fe-dash { to { stroke-dashoffset: -16 } }
@keyframes fe-done { 0%, 70% { opacity: 0; transform: translateY(8px) scale(.8) } 73% { opacity: 1; transform: scale(1.08) } 75%, 94% { opacity: 1; transform: none } 98%, 100% { opacity: 0 } }
.fe-a { animation-duration: ${FE_LOOP}s; animation-iteration-count: infinite; animation-fill-mode: both; animation-timing-function: cubic-bezier(.3,.7,.2,1) }
.fe-dash { animation: fe-dash .5s linear infinite }
@media (prefers-reduced-motion: reduce) {
  .fe-a, .fe-dash { animation: none !important }
  .fe-cur, .fe-flash { display: none }
}
`;

/* Le curseur, posé sur ce qu'il clique. */
const FeCursor = ({ name }: { name: string }) => (
  <svg viewBox="0 0 24 24" className="fe-a fe-cur pointer-events-none absolute left-1/2 top-1/2 z-10 h-6 w-6 drop-shadow-md sm:h-7 sm:w-7" style={{ animationName: name }} aria-hidden>
    <path d="M4 2.5 19.5 11 13 13l-3 7z" fill="var(--ds-ink)" stroke="white" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>
);

/* Une vidéo 9:16 (image recadrée), avec ou sans le texte posé par-dessus. */
function FeClip({ k, version, fr }: { k: number; version?: number; fr: boolean }) {
  const v = version === undefined ? null : FE_VERSIONS[version];
  return (
    <div className="relative h-full w-full overflow-hidden rounded-[6px] bg-ink shadow-1 ring-1 ring-line">
      <img src={DUP_POSTER} alt="" className="h-full w-full object-cover" style={FE_CLIPS[k]} />
      {v && (
        <>
          <span className="absolute left-1/2 top-[13%] w-max max-w-[92%] -translate-x-1/2 rounded-[2px] px-[2px] py-[1px] text-center text-[4.5px] font-bold leading-[1.15] sm:text-[6.5px]" style={v.hook}>
            <span className="sm:hidden">{fr ? "Personne ne le dit" : "Nobody says it"}</span>
            <span className="hidden sm:inline">{fr ? "Personne ne m'avait dit ça 😳" : "Nobody ever told me this 😳"}</span>
          </span>
          <span className="absolute bottom-[16%] left-1/2 hidden -translate-x-1/2 whitespace-nowrap text-[6px] font-black uppercase text-white sm:block sm:text-[7px]" style={{ WebkitTextStroke: "1.4px black", paintOrder: "stroke fill" }}>
            {fr ? "regarde " : "watch "}<span style={{ color: v.sub }}>{fr ? "ça" : "this"}</span>
          </span>
        </>
      )}
    </div>
  );
}

export function FastEditMockup({ locale }: { locale: "fr" | "en" }) {
  const fr = locale === "fr";
  const a = (name: string): React.CSSProperties => ({ animationName: name });
  const steps = fr ? ["Tes vidéos", "Ton style de texte", "Monté, en 2 versions"] : ["Your videos", "Your text style", "Edited, in 2 versions"];
  const short = fr ? ["Vidéos", "Style", "Monté"] : ["Videos", "Style", "Edited"];
  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-card bg-surface shadow-2">
      <style>{FE_CSS}</style>
      <Chrome title="Fast Edit" />

      {/* Les 3 étapes, surlignées tour à tour */}
      <div className="flex shrink-0 items-center justify-center gap-1.5 border-b border-line px-3 py-2 sm:gap-3">
        {steps.map((s, i) => (
          <span key={s} className="fe-a flex items-center gap-1.5 text-[9px] font-semibold text-ink sm:text-[10px]" style={a(`fe-s${i + 1}`)}>
            <span className="grid h-4 w-4 place-items-center rounded-full bg-primary text-[8px] font-bold text-white">{i + 1}</span>
            <span className="whitespace-nowrap sm:hidden">{short[i]}</span>
            <span className="hidden whitespace-nowrap sm:inline">{s}</span>
            {i < 2 && <span className="ml-1 text-ink-muted sm:ml-2">→</span>}
          </span>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[40px_56px_minmax(0,1fr)] items-stretch gap-2.5 p-3 sm:grid-cols-[64px_84px_minmax(0,1fr)] sm:gap-4 sm:p-4">
        {/* ① Les vidéos, brutes */}
        <div className="flex min-h-0 flex-col justify-center gap-1.5">
          {FE_CLIPS.map((_, k) => (
            <div key={k} className={`fe-a min-h-0 flex-1 justify-center ${k >= 2 ? "hidden sm:flex" : "flex"}`} style={{ ...a(`fe-clip${k}`), maxHeight: 72 }}>
              <div className="aspect-[9/16] h-full"><FeClip k={k} fr={fr} /></div>
            </div>
          ))}
          <p className="shrink-0 text-center text-[8px] font-medium text-ink-muted">{fr ? "sans texte" : "no text"}</p>
        </div>

        {/* ② Le style de texte, choisi d'un clic */}
        <div className="relative flex flex-col items-center justify-center">
          <div className="fe-a relative w-full rounded-control bg-subtle p-1.5 ring-1 ring-line" style={a("fe-pick")}>
            <FeCursor name="fe-curA" />
            <div className="relative mx-auto aspect-[9/16] w-full max-w-[64px] overflow-hidden rounded-[6px] bg-ink/90">
              <span className="absolute left-1/2 top-[13%] w-[80%] -translate-x-1/2 rounded-[2px] bg-white py-[2px] text-center text-[5.5px] font-bold leading-tight text-ink sm:text-[6.5px]">{fr ? "Ton hook" : "Your hook"}</span>
              <span className="absolute bottom-[16%] left-1/2 -translate-x-1/2 whitespace-nowrap text-[6px] font-black uppercase text-white sm:text-[7px]">{fr ? "sous-titres" : "subtitles"}</span>
              <span className="absolute bottom-1 right-1 grid h-3 w-3 place-items-center rounded-full bg-brand-gradient text-[5px] font-bold text-white">L</span>
            </div>
            <p className="mt-1 truncate text-center text-[8px] font-semibold text-ink">{fr ? "Mon style" : "My style"}</p>
          </div>
          <span className="fe-a relative mt-2 w-full rounded-pill bg-primary py-1 text-center text-[8px] font-semibold text-white shadow-1 sm:text-[9px]" style={a("fe-press")}>
            {fr ? "Tout monter" : "Edit all"}
            <FeCursor name="fe-curB" />
          </span>
          {/* Flux vers les vidéos montées */}
          <svg viewBox="0 0 40 8" className="fe-a absolute -right-5 top-1/2 hidden w-7 origin-left sm:block" style={{ ...a("fe-flow"), marginTop: -4 }} aria-hidden>
            <path d="M0 4h34" stroke="var(--ds-primary)" strokeWidth="2" strokeDasharray="4 4" className="fe-dash" fill="none" />
            <path d="M32 0l7 4-7 4z" fill="var(--ds-primary)" />
          </svg>
        </div>

        {/* ③ Chaque vidéo, montée, en 2 versions (colonne = vidéo, ligne = version) */}
        <div className="flex min-h-0 min-w-0 flex-col">
          <div className="grid min-h-0 flex-1 grid-cols-[repeat(2,auto)] grid-rows-2 justify-center gap-1.5 sm:grid-cols-[repeat(4,auto)] sm:gap-2">
            {[0, 1].map((v) => FE_CLIPS.map((_, k) => (
              <div key={`${v}${k}`} className={`fe-a relative aspect-[9/16] h-full min-h-0 ${k >= 2 ? "hidden sm:block" : ""}`} style={a(`fe-o${v}${k}`)}>
                <FeClip k={k} version={v} fr={fr} />
                <span className="fe-a fe-flash pointer-events-none absolute inset-0 rounded-[6px] bg-white" style={a(`fe-f${v}${k}`)} />
              </div>
            )))}
          </div>
          <span className="fe-a mt-2 shrink-0 self-center whitespace-nowrap rounded-full bg-success/10 px-2.5 py-1 text-[9px] font-semibold text-success ring-1 ring-success/20" style={a("fe-done")}>
            <span className="sm:hidden">{fr ? "✓ 2 × 2 = 4 prêtes" : "✓ 2 × 2 = 4 ready"}</span>
            <span className="hidden sm:inline">{fr ? "✓ 4 vidéos × 2 versions = 8 prêtes à poster" : "✓ 4 videos × 2 versions = 8 ready to post"}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
