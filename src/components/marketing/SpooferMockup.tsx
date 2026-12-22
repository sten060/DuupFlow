// Visuel animé d'une duplication DuupFlow (pages SEO spoofer + guides).
// Rendu serveur, zéro JS : l'animation est en CSS (classes sp-* dans
// globals.css), boucle de 10 s, figée proprement sous prefers-reduced-motion.
//
// Ce qu'il raconte : UNE vidéo source → des copies à l'image identique, mais
// chaque fichier a sa propre identité (appareil, lieu, date) et, si on veut,
// sa propre légende. Les valeurs sont des EXEMPLES (la légende le dit) :
// un modèle d'iPhone différent par copie (option « Priorité algorithme »),
// ville + GPS (option « Pays »), légende par copie (Captions, Pro et Agence).

import { Badge } from "@/components/ui";

export type Platform = "instagram" | "tiktok" | "generic";

const FRAME = "/variation-1.jpg";
const ICON: Record<Platform, string | null> = {
  instagram: "/instagram%20(1)%20copie.png",
  tiktok: "/tik-tok%20copie.png",
  generic: null,
};

const COPIES = [
  { device: "iPhone 15 Pro", place: "Austin", date: "Dec 18", caption: "wait for the end 😳", bar: "top-[70%] left-[14%] w-[72%] bg-surface" },
  { device: "iPhone 14", place: "Denver", date: "Dec 19", caption: "nobody talks about this", bar: "top-[58%] left-[10%] w-[80%] bg-primary" },
  { device: "iPhone 13 Pro Max", place: "Miami", date: "Dec 20", caption: "save this for later", bar: "top-[80%] left-[20%] w-[60%] bg-accent" },
];

/** Petite vignette 9:16 : même image pour toutes les copies, seule la légende bouge. */
function Thumb({ bar, className = "" }: { bar: string; className?: string }) {
  return (
    <div className={`relative aspect-[9/16] shrink-0 overflow-hidden rounded-field border border-line ${className}`}>
      <img src={FRAME} alt="" loading="lazy" className="h-full w-full object-cover" />
      <span aria-hidden className={`absolute h-2 rounded-pill shadow-1 ${bar}`} />
    </div>
  );
}

export default function SpooferMockup({ platform = "generic", className = "" }: { platform?: Platform; className?: string }) {
  const icon = ICON[platform];
  return (
    <figure className={`not-prose ${className}`}>
      <div className="relative overflow-hidden rounded-card border border-line bg-surface shadow-2">
        {/* Halo de marque très léger */}
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/10" />

        {/* Barre de fenêtre */}
        <div className="relative flex items-center gap-2 border-b border-line px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="ml-2 text-xs font-semibold text-ink"><span className="hidden sm:inline">DuupFlow · </span>Duplication</span>
          <Badge variant="success" dot className="ml-auto">3 unique copies</Badge>
        </div>

        <div className="relative flex items-center gap-0 p-4 sm:p-7">
          {/* ── Source ── */}
          <div className="relative w-[34%] max-w-[220px] shrink-0">
            <div className="relative aspect-[9/16] overflow-hidden rounded-card border border-line shadow-2">
              <img src={FRAME} alt="Source video frame" loading="lazy" className="h-full w-full object-cover" />
              {/* Balayage d'analyse */}
              <span aria-hidden className="sp-scan sp-loop absolute inset-x-0 top-0 h-[10%] bg-gradient-to-b from-transparent via-primary/50 to-transparent" />
              <span className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1 rounded-field bg-surface/90 px-2 py-1 text-xs font-semibold text-ink shadow-1">
                Original <span className="hidden font-medium text-ink-muted sm:inline">1080p</span>
              </span>
            </div>
            {icon && (
              <img src={icon} alt="" className="absolute -left-3 -top-3 h-9 w-9 rounded-control bg-surface p-1.5 shadow-2" />
            )}
          </div>

          {/* ── Liens animés ──
              Étiré sur toute la hauteur de la rangée (= la colonne des copies) :
              les 3 courbes partent du centre de la source et arrivent au centre
              de chaque copie (1/6, 1/2, 5/6 de la hauteur), là où est la vignette. */}
          <div className="relative min-h-[220px] w-[13%] shrink-0 self-stretch">
            <svg aria-hidden viewBox="0 0 100 300" preserveAspectRatio="none" className="absolute inset-0 h-full w-full text-primary">
              {[50, 150, 250].map((y, i) => (
                <path
                  key={y}
                  d={`M0 150 C 55 150, 45 ${y}, 100 ${y}`}
                  pathLength={1}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  className={`sp-path sp-path-${i} sp-loop opacity-60`}
                />
              ))}
            </svg>
            {/* Points d'arrivée, collés au bord des copies */}
            {["top-[16.67%]", "top-1/2", "top-[83.33%]"].map((t) => (
              <span key={t} aria-hidden className={`absolute -right-1 ${t} h-2 w-2 -translate-y-1/2 rounded-pill bg-primary shadow-1`} />
            ))}
            <span aria-hidden className="absolute -left-1 top-1/2 h-2 w-2 -translate-y-1/2 rounded-pill bg-primary shadow-1" />
            <span className="sp-pulse absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-pill border border-line bg-surface shadow-2 sm:h-11 sm:w-11">
              <img src="/logo-mark.png" alt="" className="h-5 w-5 object-contain sm:h-6 sm:w-6" />
            </span>
          </div>

          {/* ── Copies ── */}
          <div className="flex min-w-0 flex-1 flex-col">
            {COPIES.map((c, i) => (
              // Emplacement en pointillés : la copie vient s'y poser.
              <div key={c.device} className="relative my-1.5 flex flex-1 flex-col rounded-control border border-dashed border-line-strong bg-surface/60">
              {/* Squelette visible tant que la copie n'est pas arrivée */}
              <div aria-hidden className="absolute inset-0 flex items-center gap-3 p-2.5">
                <span className="aspect-[9/16] w-10 shrink-0 rounded-field bg-subtle sm:w-14" />
                <span className="flex flex-1 flex-col gap-2">
                  <span className="h-2 w-1/2 rounded-pill bg-subtle" />
                  <span className="h-2 w-3/4 rounded-pill bg-subtle" />
                </span>
              </div>
              <div className={`sp-copy-${i} sp-loop relative -m-px flex min-w-0 flex-1 items-center gap-3 rounded-control border border-line bg-surface p-2.5 shadow-1`}>
                <Thumb bar={c.bar} className="w-10 sm:w-14" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-ink sm:text-sm">Copy {i + 1}</span>
                    <span className="shrink-0 text-xs font-semibold text-success">✓ unique</span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-ink-muted">“{c.caption}”</p>
                  <div className={`sp-chip-${i} sp-loop mt-1.5 hidden flex-wrap gap-1 sm:flex`}>
                    {[c.device, c.place, c.date].map((v) => (
                      <span key={v} className="rounded-pill bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{v}</span>
                    ))}
                  </div>
                </div>
              </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-ink-muted">
        Illustration: same picture on every copy, a new identity for each file. Devices, places and dates are examples.
      </figcaption>
    </figure>
  );
}
