"use client";

// Éditeur — APERÇU PARTAGÉ (Éditeur IA · éditeur manuel ET Fast Edit ·
// éditeur de template), refait d'après le guide « éditeur manuel ».
//
//   · l'écran (9:16, 1:1, 16:9) tient dans sa zone, le plus grand possible ;
//   · par-dessus, un CALQUE D'ÉDITION qui connaît la boîte de chaque élément
//     visible (textes : contour MESURÉ sur le rendu du moteur) ;
//   · clic = sélection de l'élément le plus haut sous la souris, clic dans le
//     vide = désélection ; la vidéo principale n'est jamais attrapée d'un
//     simple clic (seulement une fois sélectionnée depuis la timeline) ;
//   · glisser = déplacer (aimant sur les axes centraux, guides) ; 4 poignées
//     d'angle = agrandir/réduire depuis le centre ; seuil anti-tremblement 3 px ;
//     un calcul par image d'écran (requestAnimationFrame) ;
//   · pincement / ⌘+molette : élément sélectionné → il grandit/rétrécit ;
//     rien de sélectionné → zoom de la VUE autour du pointeur (l'export ne
//     change pas), défilement à deux doigts = déplacer la vue.
//
// L'éditeur reçoit des GESTES relatifs au début du geste (onBegin → onMove /
// onResize → onEnd) : il repart toujours de l'état du début du geste, donc
// pas d'erreur cumulée, et un geste = une seule annulation.

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import type { EditCaption } from "@/lib/ai-editor/plan-types";
import { clampN, capX, capY, capSize, type CapPng, type StageBox } from "./core";
import { wheelZoomFactor } from "./timeline-model";
import { useWheel, useNoPageZoom } from "./wheel";

/** `widthHandle` : poignées latérales (textes) = largeur de la zone, donc où le
    texte passe à la ligne — comme CapCut. */
export type StageItem = StageBox & { id: string; kind: "text" | "media" | "main"; resizable?: boolean; widthHandle?: boolean };

const SNAP = 0.012; // aimant des axes centraux (1,2 % du cadre)
const HANDLES = ["nw", "ne", "sw", "se"] as const;

export function PreviewStage({
  ratio, items, selected, playing, onSelect, onBegin, onMove, onResize, onWidth, onEnd, background, children, screenRef, screenStyle,
}: {
  /** largeur / hauteur du cadre (9:16 → 0.5625). */
  ratio: number;
  /** Éléments visibles, du PLUS HAUT au plus bas. */
  items: StageItem[];
  selected: string | null;
  playing: boolean;
  onSelect: (id: string | null) => void;
  onBegin: (id: string, kind: "move" | "resize" | "width") => void;
  /** Décalage du centre depuis le début du geste (fractions du cadre). */
  onMove: (id: string, dx: number, dy: number) => void;
  /** Facteur de taille depuis le début du geste. */
  onResize: (id: string, f: number) => void;
  /** Facteur de LARGEUR de la zone (poignées latérales), depuis le début du geste. */
  onWidth?: (id: string, f: number) => void;
  onEnd: () => void;
  background?: string;
  children: React.ReactNode;
  screenRef?: React.MutableRefObject<HTMLDivElement | null>;
  screenStyle?: React.CSSProperties;
}) {
  const { t } = useTranslation();
  useNoPageZoom();
  const areaRef = useRef<HTMLDivElement | null>(null);
  const screen = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const [area, setArea] = useState({ w: 300, h: 500 });
  const [view, setView] = useState({ z: 1, x: 0, y: 0 });
  const [live, setLive] = useState<{ box: StageItem; gx: boolean; gy: boolean } | null>(null);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setArea({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const sw = Math.max(40, Math.min(area.w, area.h * ratio));
  const sh = sw / ratio;

  const toCanvas = (cx: number, cy: number) => {
    const r = overlayRef.current!.getBoundingClientRect();
    return { x: (cx - r.left) / r.width, y: (cy - r.top) / r.height };
  };
  const inside = (b: StageBox, p: { x: number; y: number }) => Math.abs(p.x - b.cx) <= b.w / 2 && Math.abs(p.y - b.cy) <= b.h / 2;
  const selBox = items.find((b) => b.id === selected) ?? null;

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const p = toCanvas(e.clientX, e.clientY);
    const handle = (e.target as HTMLElement).dataset.handle;
    const top = items.find((b) => b.kind !== "main" && inside(b, p)) ?? null;
    const hit =
      (selBox && handle ? selBox : null) ??
      (selBox && selBox.kind !== "main" && inside(selBox, p) ? selBox : null) ??
      top ??
      (selBox && inside(selBox, p) ? selBox : null);
    if (!hit) { onSelect(null); return; }
    if (hit.id !== selected) onSelect(hit.id);

    const el = overlayRef.current!;
    el.setPointerCapture(e.pointerId);
    const sideHandle = handle === "e" || handle === "w";
    const resize = !!handle && !sideHandle;
    const x0 = Math.abs(p.x - hit.cx) || hit.w / 2 || 0.01;
    const r0 = Math.hypot((p.x - hit.cx) * ratio, p.y - hit.cy) || 1;
    let moved = false, raf = 0, last: PointerEvent | null = null;

    const step = () => {
      raf = 0;
      if (!last) return;
      const q = toCanvas(last.clientX, last.clientY);
      if (sideHandle) {
        const f = Math.max(0.05, Math.abs(q.x - hit.cx) / x0);
        setLive({ box: { ...hit, w: hit.w * f }, gx: false, gy: false });
        onWidth?.(hit.id, f);
        return;
      }
      if (resize) {
        const f = Math.max(0.05, Math.hypot((q.x - hit.cx) * ratio, q.y - hit.cy) / r0);
        setLive({ box: { ...hit, w: hit.w * f, h: hit.h * f }, gx: false, gy: false });
        onResize(hit.id, f);
        return;
      }
      let cx = hit.cx + (q.x - p.x), cy = hit.cy + (q.y - p.y);
      const gx = Math.abs(cx - 0.5) < SNAP, gy = Math.abs(cy - 0.5) < SNAP;
      if (gx) cx = 0.5;
      if (gy) cy = 0.5;
      setLive({ box: { ...hit, cx, cy }, gx, gy });
      onMove(hit.id, cx - hit.cx, cy - hit.cy);
    };
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 3) return;
      if (!moved) { moved = true; onBegin(hit.id, sideHandle ? "width" : resize ? "resize" : "move"); }
      last = ev;
      raf ||= requestAnimationFrame(step);
    };
    const up = () => {
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
      if (raf) cancelAnimationFrame(raf);
      if (moved && last) { step(); onEnd(); }
      setLive(null);
    };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  };

  /* Pincement / molette. Les pincements rapides arrivent en rafale avant un
     rendu : on cumule le facteur dans une ref, et on clôt le geste 250 ms
     après le dernier événement. */
  const pinch = useRef<{ id: string; f: number; timer: number } | null>(null);
  useWheel(areaRef, (e) => {
    const zooming = e.ctrlKey || e.metaKey;
    if (!zooming && view.z === 1) return;
    e.preventDefault();
    const f = wheelZoomFactor(e);
    if (zooming && selBox && selBox.resizable !== false) {
      let s = pinch.current;
      if (!s || s.id !== selBox.id) { onBegin(selBox.id, "resize"); s = { id: selBox.id, f: 1, timer: 0 }; }
      window.clearTimeout(s.timer);
      s.f = clampN(s.f * f, 0.05, 20);
      s.timer = window.setTimeout(() => { pinch.current = null; onEnd(); }, 250);
      pinch.current = s;
      onResize(s.id, s.f);
      return;
    }
    if (!zooming) { setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY })); return; }
    const r = areaRef.current!.getBoundingClientRect();
    const px = e.clientX - r.left - r.width / 2, py = e.clientY - r.top - r.height / 2;
    setView((v) => {
      const z = clampN(v.z * f, 0.25, 8);
      if (Math.abs(z - 1) < 0.02) return { z: 1, x: 0, y: 0 };
      const k = z / v.z;
      return { z, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  });

  const shown = live?.box ?? (playing ? null : selBox);
  return (
    <div ref={areaRef} className="relative grid min-h-0 w-full flex-1 place-items-center overflow-hidden">
      <div
        ref={(n) => { screen.current = n; if (screenRef) screenRef.current = n; }}
        className={`relative overflow-hidden rounded-control shadow-2 ${background ? "" : "bg-black"}`}
        style={{
          width: sw, height: sh, background,
          transform: view.z !== 1 || view.x || view.y ? `translate(${view.x}px, ${view.y}px) scale(${view.z})` : undefined,
          ...screenStyle,
        }}
      >
        {children}
        {/* Calque d'édition */}
        <div ref={overlayRef} className="absolute inset-0 z-[80]" style={{ touchAction: "none" }} onPointerDown={onPointerDown}>
          {live?.gx && <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-accent" />}
          {live?.gy && <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-accent" />}
          {shown && (
            <div className="pointer-events-none absolute border border-white shadow-1" style={{
              left: `${(shown.cx - shown.w / 2) * 100}%`, top: `${(shown.cy - shown.h / 2) * 100}%`,
              width: `${shown.w * 100}%`, height: `${shown.h * 100}%`,
            }}>
              {shown.resizable !== false && HANDLES.map((h) => (
                <span key={h} data-handle={h}
                  className={`pointer-events-auto absolute h-3 w-3 rounded-pill border border-ink/40 bg-white ${h[0] === "n" ? "-top-1.5" : "-bottom-1.5"} ${h[1] === "w" ? "-left-1.5" : "-right-1.5"}`}
                  style={{ cursor: h === "nw" || h === "se" ? "nwse-resize" : "nesw-resize" }} />
              ))}
              {/* Poignées latérales (barres) : élargir / resserrer la zone de texte. */}
              {shown.widthHandle && onWidth && (["w", "e"] as const).map((h) => (
                <span key={h} data-handle={h}
                  className={`pointer-events-auto absolute top-1/2 h-4 w-1.5 -translate-y-1/2 rounded-pill border border-ink/40 bg-white ${h === "w" ? "-left-1" : "-right-1"}`}
                  style={{ cursor: "ew-resize" }} />
              ))}
            </div>
          )}
        </div>
      </div>
      {view.z !== 1 && (
        <button type="button" onClick={() => setView({ z: 1, x: 0, y: 0 })} title={t("editorKit.viewZoomNote")}
          className="absolute right-3 top-3 z-[90] rounded-pill border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink shadow-1">
          {Math.round(view.z * 100)} % · {t("editorKit.fit")}
        </button>
      )}
    </div>
  );
}

/* ── Calque des TEXTES : PNG plein cadre rendus par le moteur (pixel-perfect).
   En attendant le PNG frais après un déplacement / agrandissement, le dernier
   est décalé et mis à l'échelle en CSS : le texte suit la souris sans clignoter. */
export function CaptionLayer({ captions, pngs, visible, zBase = 30 }: {
  captions: EditCaption[]; pngs: CapPng[]; visible: (i: number) => boolean; zBase?: number;
}) {
  return (
    <>
      {captions.map((c, i) => {
        if (!visible(i)) return null;
        const p = pngs[i];
        if (!p?.url) return null;
        const dx = capX(c) - p.ex, dy = capY(c) - p.ey;
        const k = capSize(c) / p.es;
        return (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={p.url} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full"
            style={{
              zIndex: zBase,
              transform: dx || dy || k !== 1 ? `translate(${dx}%, ${dy}%)${k !== 1 ? ` scale(${k})` : ""}` : undefined,
              transformOrigin: `${p.ex}% ${p.ey}%`,
            }} />
        );
      })}
    </>
  );
}
