"use client";

// Éditeur — TIMELINE PARTAGÉE (Éditeur IA · éditeur manuel ET Fast Edit ·
// éditeur de template), refaite d'après le guide « éditeur manuel ».
//
// Ce qu'elle fait, à l'identique dans les deux éditeurs :
//   · géométrie en px/seconde (zoom 1 → 64), règle graduée lisible à tout zoom,
//     tête de lecture qui SUIT la lecture quand on est zoomé ;
//   · pincement trackpad / ⌘+molette = zoom AUTOUR du pointeur ; slider
//     logarithmique ; « Ajuster » ;
//   · UN seul gestionnaire de clic : bloc (sélection, Maj/⌘ = multi), bords =
//     rognage, corps = déplacement, règle = scrub, vide = tête de lecture /
//     rectangle de sélection ;
//   · pendant un glisser : état LOCAL (aimant + ligne jaune + bulle) — la
//     modification n'est appliquée qu'au RELÂCHEMENT (un geste = 1 annulation) ;
//   · seuil de 4 px : un clic ne devient jamais un micro-déplacement.
//
// Les données métier restent chez l'éditeur : il fournit des RANGÉES de BLOCS
// et reçoit des ACTIONS (voir timeline-model.ts).

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { Button } from "@/components/ui";
import {
  EDGE_PX, MIN_CLIP_PX, SNAP_PX, ZOOM_MAX, toFrame, snapTargets, dragResult, reorderIndex,
  rulerStep, fmtRuler, fmtDelta, wheelZoomFactor,
  type Clip, type ClipTone, type Row, type TimelineAction,
} from "./timeline-model";
import { useWheel } from "./wheel";
import { fmt } from "./core";

export type { Clip, Row, TimelineAction } from "./timeline-model";

const RULER_H = 22;
const ROW_H: Record<Row["kind"], number> = { main: 56, lane: 30, audio: 28, static: 28 };
const HEAD_W = 34;

const TONE: Record<ClipTone, string> = {
  main: "border-line-strong bg-subtle text-ink",
  media: "border-success/50 bg-success/20 text-ink",
  text: "border-primary/40 bg-primary/15 text-ink",
  variable: "border-warning/60 bg-warning/20 text-ink",
  subs: "border-accent/50 bg-accent/20 text-ink",
  audio: "border-primary/35 bg-primary/10 text-ink-muted",
  hook: "border-warning/50 bg-warning/20 text-ink",
};

type Drag = {
  ids: string[];               // blocs déplacés (le 1er = celui qu'on tient)
  mode: "move" | "start" | "end";
  rowId: string;
  start: number; end: number;  // position d'origine du bloc tenu
  nStart: number; nEnd: number; // position courante (aperçu)
  snapped: number | null;
  moved: boolean;
  lane: number | "new" | null; // changement de piste (bloc seul)
  dy: number;
};

export function TimelineEditor({
  rows, total, tNow, playing, selection, onSelect, onSeek, onAction, toolbar, rowName, maxHeight = 260,
}: {
  rows: Row[];
  total: number;
  tNow: number;
  playing: boolean;
  selection: string[];
  onSelect: (ids: string[]) => void;
  onSeek: (t: number) => void;
  /** Applique l'action ; renvoie un message d'erreur lisible si c'est refusé. */
  onAction: (a: TimelineAction) => string | null | void;
  toolbar?: React.ReactNode;
  rowName?: (row: Row) => React.ReactNode;
  maxHeight?: number;
}) {
  const { t } = useTranslation();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [viewW, setViewW] = useState(800);
  const [zoom, setZoom] = useState(1);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [marquee, setMarquee] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewW(el.clientWidth || 800));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { if (!toast) return; const id = window.setTimeout(() => setToast(null), 3500); return () => window.clearTimeout(id); }, [toast]);

  /* ── Géométrie ── */
  const span = Math.max(1, total) * 1.04 + 1;          // marge à droite (rallonger le dernier bloc)
  const contentW = Math.max(viewW, viewW * zoom);
  const pps = contentW / span;                          // pixels par seconde
  const X = (s: number) => s * pps;
  const step = rulerStep(pps);

  const allClips = useMemo(() => rows.flatMap((r) => r.clips.map((c) => ({ c, r }))), [rows]);
  const find = (id: string) => allClips.find((x) => x.c.id === id);
  const laneRows = rows.filter((r) => r.kind === "lane");

  /* ── Zoom ancré sous le pointeur ── */
  const zoomNow = useRef(zoom);
  const anchor = useRef<{ s: number; x: number } | null>(null);
  const anchored = useRef(false);
  useWheel(scrollRef, (e) => {
    if (!(e.ctrlKey || e.metaKey)) {
      // Pas de défilement vertical ici : la molette fait défiler dans le temps.
      const el = scrollRef.current!;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) { el.scrollLeft += e.deltaY; e.preventDefault(); }
      return;
    }
    e.preventDefault();
    const el = scrollRef.current!;
    const from = zoomNow.current;
    const next = Math.min(ZOOM_MAX, Math.max(1, from * wheelZoomFactor(e)));
    if (next === from) return;
    zoomNow.current = next;
    const x = e.clientX - el.getBoundingClientRect().left;
    anchor.current ??= { s: (el.scrollLeft + x) / pps, x };
    setZoom(next);
  });
  useLayoutEffect(() => {
    const el = scrollRef.current, a = anchor.current;
    anchor.current = null; zoomNow.current = zoom;
    if (!el || !a) return;
    el.scrollLeft = Math.max(0, a.s * pps - a.x);
    anchored.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom]);
  const setZoomCentered = (z: number) => {
    const el = scrollRef.current;
    const nz = Math.min(ZOOM_MAX, Math.max(1, z));
    if (el) anchor.current = { s: tNow, x: Math.min(el.clientWidth, Math.max(0, X(tNow) - el.scrollLeft)) };
    zoomNow.current = nz;
    setZoom(nz);
  };

  /* ── La tête de lecture suit la lecture (zoomé) ── */
  useEffect(() => {
    const el = scrollRef.current;
    if (anchored.current) { anchored.current = false; return; }
    if (!el || zoom === 1 || drag || !playing) return;
    const x = X(tNow);
    const w = el.clientWidth;
    if (x < el.scrollLeft || x > el.scrollLeft + w - 20) el.scrollLeft = Math.max(0, x - w / 3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tNow]);

  /* ── Conversion pointeur → temps ── */
  const timeAt = (clientX: number) => {
    const el = scrollRef.current!;
    const x = clientX - el.getBoundingClientRect().left + el.scrollLeft;
    return Math.max(0, Math.min(total, toFrame(x / pps)));
  };

  const fail = (msg: string | null | void) => { if (msg) setToast(msg); };

  /* ── UN seul gestionnaire de clic ── */
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = scrollRef.current!;
    const target = e.target as HTMLElement;
    const multi = e.shiftKey || e.metaKey || e.ctrlKey;

    // ① La règle → scrub.
    if (target.closest("[data-ruler]")) {
      el.setPointerCapture(e.pointerId);
      onSeek(timeAt(e.clientX));
      const mv = (ev: PointerEvent) => onSeek(timeAt(ev.clientX));
      const up = () => { el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
      el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
      return;
    }

    // ② Un bloc.
    const clipEl = target.closest<HTMLElement>("[data-clip]");
    if (clipEl) {
      const hit = find(clipEl.dataset.clip!);
      if (!hit) return;
      const { c, r } = hit;
      if (multi) { onSelect(selection.includes(c.id) ? selection.filter((x) => x !== c.id) : [...selection, c.id]); return; }
      const inGroup = selection.includes(c.id) && selection.length > 1;
      if (inGroup) onSelect([...selection.filter((x) => x !== c.id), c.id]);
      else onSelect([c.id]);

      const rect = clipEl.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      // Bord « poignée » réduit sur un clip étroit : il garde toujours une zone
      // centrale pour le DÉPLACER (sinon un clip de 1 frame ne bougeait plus).
      const edge = Math.min(EDGE_PX, rect.width / 4);
      const mode: Drag["mode"] = c.trimStart && lx <= edge ? "start" : c.trimEnd && lx >= rect.width - edge ? "end" : "move";
      if (mode === "move" && !c.move) { onSeek(Math.min(total, c.start + 0.01)); return; }

      // Groupe : seulement les blocs « libres » de la sélection.
      const group = inGroup && mode === "move" && c.move === "free"
        ? selection.filter((id) => id !== c.id && find(id)?.c.move === "free") : [];
      const groupClips = group.map((id) => find(id)!.c);
      const targets = snapTargets(rows, tNow, total, [c.id, ...group]);
      const threshold = SNAP_PX / pps;
      const groupMinStart = Math.min(c.start, ...groupClips.map((g) => g.start));
      const ownRowEl = clipEl.closest<HTMLElement>("[data-row]");
      const x0 = e.clientX, y0 = e.clientY;
      let st: Drag = { ids: [c.id, ...group], mode, rowId: r.id, start: c.start, end: c.end, nStart: c.start, nEnd: c.end, snapped: null, moved: false, lane: null, dy: 0 };
      el.setPointerCapture(e.pointerId);
      const mv = (ev: PointerEvent) => {
        if (!st.moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
        const df = (ev.clientX - x0) / pps;
        const res = dragResult({ mode, start: c.start, end: c.end, df, targets, threshold, groupMinStart, total, minStart: c.minStart, maxEnd: c.maxEnd });
        let lane: Drag["lane"] = null, dy = 0;
        if (mode === "move" && c.move === "free" && r.kind === "lane" && !group.length && ownRowEl) {
          const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-row]");
          const own = ownRowEl.getBoundingClientRect();
          if (under?.dataset.newlane) { lane = "new"; dy = under.getBoundingClientRect().top - own.top; }
          else if (under && under !== ownRowEl && under.dataset.lane != null) { lane = Number(under.dataset.lane); dy = under.getBoundingClientRect().top - own.top; }
        }
        st = { ...st, nStart: res.start, nEnd: res.end, snapped: res.snapped, moved: true, lane, dy };
        setDrag(st);
      };
      const up = () => {
        el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
        setDrag(null);
        if (!st.moved) { if (inGroup) onSelect([c.id]); else onSeek(Math.min(total, Math.max(tNow, 0))); return; }
        if (mode === "move" && c.move === "reorder") {
          const idx = reorderIndex(r.clips, c.id, st.nStart);
          const cur = r.clips.findIndex((x) => x.id === c.id);
          if (idx !== cur) fail(onAction({ kind: "reorder", id: c.id, toIndex: idx }));
        } else if (mode === "move") {
          const delta = toFrame(st.nStart - c.start);
          if (delta !== 0 || st.lane != null) fail(onAction({ kind: "move", ids: st.ids, delta, toLane: st.lane ?? undefined }));
        } else if (mode === "start") { if (st.nStart !== c.start) fail(onAction({ kind: "trim", id: c.id, edge: "start", value: st.nStart })); }
        else if (st.nEnd !== c.end) fail(onAction({ kind: "trim", id: c.id, edge: "end", value: st.nEnd }));
      };
      el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
      return;
    }

    // ③ Le vide : clic = tête de lecture (+ désélection) ; glisser = rectangle.
    const content = contentRef.current!;
    const cr = content.getBoundingClientRect();
    const x0 = e.clientX, y0 = e.clientY;
    const base = multi ? selection : [];
    let moved = false;
    el.setPointerCapture(e.pointerId);
    const mv = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
      moved = true;
      const r = { x0: Math.min(x0, ev.clientX), x1: Math.max(x0, ev.clientX), y0: Math.min(y0, ev.clientY), y1: Math.max(y0, ev.clientY) };
      setMarquee({ x0: r.x0 - cr.left, x1: r.x1 - cr.left, y0: r.y0 - cr.top, y1: r.y1 - cr.top });
      const hits: string[] = [];
      content.querySelectorAll<HTMLElement>("[data-clip]").forEach((n) => {
        const c = find(n.dataset.clip!)?.c;
        if (!c || c.noMarquee) return;
        const b = n.getBoundingClientRect();
        if (b.right >= r.x0 && b.left <= r.x1 && b.bottom >= r.y0 && b.top <= r.y1) hits.push(c.id);
      });
      onSelect([...new Set([...base, ...hits])]);
    };
    const up = (ev: PointerEvent) => {
      el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
      setMarquee(null);
      if (!moved) { onSeek(timeAt(ev.clientX)); if (!multi) onSelect([]); }
    };
    el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  };

  /* Curseur au survol (sans re-render). */
  const onHover = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drag || e.buttons) return;
    const el = scrollRef.current!;
    const clipEl = (e.target as HTMLElement).closest<HTMLElement>("[data-clip]");
    const c = clipEl ? find(clipEl.dataset.clip!)?.c : null;
    if (!clipEl || !c) { el.style.cursor = (e.target as HTMLElement).closest("[data-ruler]") ? "col-resize" : "default"; return; }
    const r = clipEl.getBoundingClientRect();
    const lx = e.clientX - r.left;
    const edge = Math.min(EDGE_PX, r.width / 4);
    el.style.cursor = (c.trimStart && lx <= edge) || (c.trimEnd && lx >= r.width - edge) ? "ew-resize" : c.move ? "grab" : "pointer";
  };

  /* ── Rendu ── */
  const dragging = drag?.moved ? drag : null;
  const shift = dragging && dragging.mode === "move" ? dragging.nStart - dragging.start : 0;
  const ticks: number[] = [];
  for (let s = 0; s <= span; s += step) ticks.push(Math.round(s * 100) / 100);
  const lastLane = laneRows.length ? Math.max(...laneRows.map((r) => r.laneIndex ?? 0)) : -1;

  const clipBox = (c: Clip) => {
    let s = c.start, e = c.end, dy = 0, lifted = false;
    if (dragging) {
      if (dragging.ids[0] === c.id) { s = dragging.nStart; e = dragging.nEnd; dy = dragging.dy; lifted = true; }
      else if (dragging.ids.includes(c.id)) { s += shift; e += shift; lifted = true; }
    }
    return { left: X(s), width: Math.max(MIN_CLIP_PX, X(e) - X(s)), dy, lifted };
  };

  const tip = dragging ? {
    x: X(dragging.mode === "end" ? dragging.nEnd : dragging.nStart),
    text: dragging.mode === "move" ? fmt(dragging.nStart) : fmtDelta(dragging.mode === "start" ? dragging.nStart - dragging.start : dragging.nEnd - dragging.end),
  } : null;

  return (
    <div className="relative">
      {/* Barre d'outils : actions de l'éditeur à gauche, zoom à droite */}
      <div className="mb-2 flex items-center gap-1">
        {toolbar}
        <div className="ml-auto flex items-center gap-1.5">
          <Button variant="secondary" iconOnly onClick={() => setZoomCentered(zoom / 1.5)} aria-label={t("editorKit.zoomOut")} title={t("editorKit.zoomOut")}>−</Button>
          <input
            type="range" min={0} max={6} step={0.05} value={Math.log2(zoom)}
            onChange={(e) => setZoomCentered(2 ** Number(e.target.value))}
            className="h-1 w-28 cursor-pointer accent-primary" aria-label={t("editorKit.zoom")} title={t("editorKit.zoomHint")}
          />
          <Button variant="secondary" iconOnly onClick={() => setZoomCentered(zoom * 1.5)} aria-label={t("editorKit.zoomIn")} title={t("editorKit.zoomIn")}>+</Button>
          <Button variant="secondary" onClick={() => setZoomCentered(1)} disabled={zoom === 1}>{t("editorKit.fit")}</Button>
        </div>
      </div>

      <div className="flex overflow-y-auto rounded-control border border-line bg-canvas" style={{ maxHeight }}>
        {/* Têtes de pistes */}
        <div className="sticky left-0 z-30 shrink-0 border-r border-line bg-surface" style={{ width: HEAD_W }}>
          <div style={{ height: RULER_H }} />
          {rows.map((r) => (
            <div key={r.id} className="grid place-items-center border-b border-line/50 text-xs text-ink-muted" style={{ height: r.height ?? ROW_H[r.kind] }}>
              {rowName?.(r)}
            </div>
          ))}
        </div>

        <div
          ref={scrollRef}
          className="relative min-w-0 flex-1 select-none overflow-x-auto overflow-y-hidden"
          style={{ touchAction: "none" }}
          onPointerDown={onPointerDown}
          onPointerMove={onHover}
        >
          <div ref={contentRef} className="relative" style={{ width: contentW }}>
            {/* Règle */}
            <div data-ruler className="relative border-b border-line" style={{ height: RULER_H }}>
              {ticks.map((s) => (
                <div key={s} className="absolute bottom-0" style={{ left: X(s) }}>
                  <div className="h-2 w-px bg-line-strong" />
                  <span className="pointer-events-none absolute bottom-2 left-1 whitespace-nowrap font-mono text-xs tabular-nums text-ink-muted">{fmtRuler(s)}</span>
                  {[1, 2, 3, 4].map((k) => <div key={k} className="absolute bottom-0 h-1 w-px bg-line" style={{ left: (step * pps * k) / 5 }} />)}
                </div>
              ))}
            </div>

            {/* Pistes */}
            {rows.map((r) => {
              const h = r.height ?? ROW_H[r.kind];
              return (
                <div key={r.id} data-row={r.id} data-lane={r.kind === "lane" ? r.laneIndex ?? 0 : undefined}
                  className={`relative border-b border-line/50 ${dragging?.lane != null && dragging.lane === r.laneIndex && r.kind === "lane" ? "bg-primary/5" : ""}`} style={{ height: h }}>
                  {r.clips.map((c, ci) => {
                    const b = clipBox(c);
                    const isSel = selection.includes(c.id);
                    return (
                      <div
                        key={c.id}
                        data-clip={c.id}
                        title={c.title ?? c.label}
                        className={`absolute overflow-hidden rounded-field border ${TONE[c.tone]} ${isSel ? "!border-primary ring-2 ring-primary" : ""}`}
                        style={{
                          top: 3, bottom: 3, left: b.left, width: b.width,
                          transform: b.dy ? `translateY(${b.dy}px)` : undefined,
                          opacity: b.lifted ? 0.85 : 1, zIndex: b.lifted ? 20 : isSel ? 2 : 1,
                        }}
                      >
                        {c.thumb && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={c.thumb} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80" />
                        )}
                        {r.kind === "main" && ci > 0 && <span className="pointer-events-none absolute inset-y-0 left-0 w-0.5 bg-accent" />}
                        <span className={`pointer-events-none relative flex h-full items-center gap-1 truncate px-2 text-xs font-semibold ${c.thumb ? "items-end pb-0.5" : ""}`}>
                          <span className={`truncate ${c.thumb ? "rounded-field bg-black/55 px-1 font-mono text-white" : ""}`}>{c.label}</span>
                          {c.badges?.map((bd) => <span key={bd} className="shrink-0 rounded-field bg-black/55 px-1 text-white">{bd}</span>)}
                        </span>
                        {isSel && c.trimStart && <Handle side="left" />}
                        {isSel && c.trimEnd && <Handle side="right" />}
                      </div>
                    );
                  })}
                </div>
              );
            })}
            {/* Bande « nouvelle piste » pendant le glisser d'un texte */}
            {dragging && dragging.mode === "move" && laneRows.length > 0 && find(dragging.ids[0])?.r.kind === "lane" && dragging.ids.length === 1 && (
              <div data-row="__new" data-newlane="1" className={`grid h-7 place-items-center border-b border-dashed border-line text-xs ${dragging.lane === "new" ? "bg-primary/10 text-ink" : "text-ink-muted"}`}>
                ＋ {t("editorKit.newLane", { n: lastLane + 2 })}
              </div>
            )}

            {/* Rectangle de sélection */}
            {marquee && (
              <div className="pointer-events-none absolute z-40 rounded-field border border-warning bg-warning/10"
                style={{ left: marquee.x0, top: marquee.y0, width: marquee.x1 - marquee.x0, height: marquee.y1 - marquee.y0 }} />
            )}
            {/* Ligne d'aimant */}
            {dragging?.snapped != null && <div className="pointer-events-none absolute inset-y-0 z-40 w-px bg-warning" style={{ left: X(dragging.snapped) }} />}
            {/* Bulle du glisser */}
            {tip && (
              <div className="pointer-events-none absolute z-50 -translate-x-1/2 rounded-field bg-ink px-1.5 py-0.5 font-mono text-xs text-surface shadow-1" style={{ left: tip.x, top: RULER_H + 2 }}>{tip.text}</div>
            )}
            {/* Tête de lecture */}
            <div className="pointer-events-none absolute inset-y-0 left-0 z-50 w-0.5 bg-danger" style={{ transform: `translateX(${X(Math.min(tNow, total))}px)` }}>
              <div className="absolute -left-1 top-0 h-2.5 w-2.5 rounded-pill bg-danger" />
            </div>
          </div>
        </div>
      </div>

      {toast && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 z-50 -translate-x-1/2 rounded-control bg-ink px-3 py-1.5 text-xs font-medium text-surface shadow-2">{toast}</div>
      )}
    </div>
  );
}

function Handle({ side }: { side: "left" | "right" }) {
  return (
    <span aria-hidden className={`pointer-events-none absolute inset-y-0 ${side === "left" ? "left-0 rounded-l-field" : "right-0 rounded-r-field"} z-10 flex w-1.5 items-center justify-center bg-primary`}>
      <span className="h-2/5 w-px rounded-field bg-white/90" />
    </span>
  );
}
