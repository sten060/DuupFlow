"use client";

// ── ÉDITEUR MANUEL (v1 « chemin du milieu ») ─────────────────────────────────
// Retouche d'une VARIANTE générée par l'IA : lecteur d'aperçu navigateur +
// timeline + panneaux (textes / plans / musique) → export par le moteur serveur.
//
// Le contrat d'aperçu, assumé et affiché au user :
//   · FIDÈLE : coupes, ordre, vitesses, textes (rasterisés par le MOTEUR via
//     /api/ai-editor/edit/caption → pixel-perfect), musique, volumes, recadrage.
//   · APPROXIMÉ : transitions (affichées en coupe + étiquette), animations de
//     captions (affichées statiques), effets (zoomPunch/secousses/flous → badge),
//     grade (approché en filtres CSS). L'EXPORT, lui, est toujours exact : c'est
//     le même moteur ffmpeg que les variantes IA.
//
// Ce composant ne modifie JAMAIS la variante d'origine : l'export crée une
// NOUVELLE variante (derivedFrom) via /api/ai-editor/edit — gratuite (décision
// produit, voir la route). Le brouillon vit en localStorage par variante.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import type { EditPlan, EditSegment, EditCaption, SegOverlay } from "@/lib/ai-editor/plan-types";
import { usePlanGate } from "../components/PlanGate";
import { wsParam } from "../components/WorkspaceSwitcher";
import { Badge, Button, fieldClasses } from "@/components/ui";
import {
  clampN, fmt, captionDisplayText, captionForPreview, capLanes, useCaptionPngs, captionBox, wrapFromBox, clampWrap,
} from "../components/editor-kit/core";
import { TimelineEditor, type Row, type TimelineAction } from "../components/editor-kit/Timeline";
import { PreviewStage, CaptionLayer, type StageItem } from "../components/editor-kit/Stage";
import { useEditorKeys } from "../components/editor-kit/keys";
import { toFrame, MIN_LEN } from "../components/editor-kit/timeline-model";
/** Plan VIDÉO : le moteur ne descend pas sous 0,1 s (3 frames) — on aligne
 *  la timeline dessus pour qu'un plan ne « ressaute » pas à l'export. Textes
 *  et images, eux, descendent à 1 frame (MIN_LEN). */
const MIN_SEG = 0.1;
/** clamp tolérant : si la borne basse dépasse la haute (élément collé à la
 *  fin), on se pose sur la haute au lieu de sortir de la vidéo. */
const clampSafe = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(Math.min(lo, hi), v));
import { INSTA_TEXT_STYLE } from "@/lib/fast-edit/template-doc";
import { TextStyleFields } from "../components/editor-kit/TextStyleFields";
import { Field, NumField, inputCls, IconBtn, SplitIcon } from "../components/editor-kit/controls";

const CANVAS: Record<string, [number, number]> = { "9:16": [1080, 1920], "1:1": [1080, 1080], "16:9": [1920, 1080] };

/* ── Types minimaux côté client ── */
type Mat = {
  id: string; name: string; kind: "video" | "image" | "audio";
  analysis?: { durationSec?: number; thumb?: string | null } | null;
};
type ProjectLite = {
  id: string;
  materials: Mat[];
  variants: { id: string; label?: string; plan?: EditPlan }[];
};

/* ── Modèle temporel d'un plan ────────────────────────────────────────────────
   L'aperçu doit savoir, pour un instant t de la TIMELINE, quel plan est actif
   et quelle image SOURCE afficher. Vitesse : t avance `speed` fois plus vite
   dans la source. Freeze : plateau (la source ne bouge plus, la timeline si).
   Rampe : approchée par la vitesse MOYENNE (l'export, lui, fait la vraie rampe). */
type SegTiming = { dur: number; speed: number; toSrc: (local: number) => { src: number; frozen: boolean } };

function segTiming(seg: EditSegment, mat: Mat | undefined): SegTiming {
  const isImage = mat?.kind === "image";
  const srcStart = Math.max(0, seg.startSec ?? 0);
  const matDur = mat?.analysis?.durationSec;
  const srcEnd = Math.max(srcStart + 0.1, seg.endSec ?? (isImage ? srcStart + 3 : matDur ?? srcStart + 3));
  if (isImage) {
    const dur = srcEnd - srcStart;
    return { dur, speed: 1, toSrc: () => ({ src: 0, frozen: false }) };
  }
  const speed = clampN(seg.speedRamp ? ((seg.speedRamp.from ?? 1) + (seg.speedRamp.to ?? 1)) / 2 : (seg.speed ?? 1), 0.25, 4);
  const base = (srcEnd - srcStart) / speed;
  const hasFreeze = seg.freezeAt != null && (seg.freezeDuration ?? 0) > 0 && seg.freezeAt >= srcStart && seg.freezeAt <= srcEnd;
  const fDur = hasFreeze ? (seg.freezeDuration ?? 0) : 0;
  const fLocal = hasFreeze ? (seg.freezeAt! - srcStart) / speed : Infinity; // début du plateau (temps timeline)
  return {
    dur: base + fDur,
    speed,
    toSrc: (local) => {
      if (local < fLocal) return { src: srcStart + local * speed, frozen: false };
      if (local < fLocal + fDur) return { src: seg.freezeAt!, frozen: true };
      return { src: srcStart + (local - fDur) * speed, frozen: false };
    },
  };
}

/* Approximation CSS du grade (l'export applique le vrai). */
function gradeFilter(plan: EditPlan, seg?: EditSegment): string {
  const g = { ...(plan.grade ?? {}), ...(seg?.grade ?? {}) };
  const parts: string[] = [];
  if (g.saturation != null && g.saturation !== 1) parts.push(`saturate(${clampN(g.saturation, 0, 3)})`);
  if (g.contrast != null && g.contrast !== 1) parts.push(`contrast(${clampN(g.contrast, 0, 3)})`);
  if (g.brightness != null && g.brightness !== 0) parts.push(`brightness(${clampN(1 + g.brightness, 0, 2)})`);
  return parts.join(" ");
}


/* ── SCISSION à la tête de lecture ────────────────────────────────────────────
   Un texte se coupe en deux fenêtres ; les mots horodatés (karaoké) suivent
   chacun leur moitié. Un plan se coupe au timecode SOURCE correspondant, et
   chaque effet à timecode relatif part du bon côté (rebasé pour la 2e moitié). */
function splitCaption(c: EditCaption, t: number): [EditCaption, EditCaption] | null {
  if (c.counter || t < c.startSec + 0.15 || t > c.endSec - 0.15) return null;
  const a = structuredClone(c), b = structuredClone(c);
  a.endSec = Math.round(t * 20) / 20;
  b.startSec = a.endSec;
  if (Array.isArray(c.words)) { // timings absolus → chaque mot suit sa moitié
    a.words = c.words.filter((w) => w.start < t);
    b.words = c.words.filter((w) => w.end > t);
  }
  a.exitAnimation = undefined; // la coupe est invisible : pas de sortie au milieu…
  b.animation = c.animation === "wordByWord" || c.animation === "karaoke" ? c.animation : "none"; // …ni d'entrée rejouée
  return [a, b];
}
function splitSegment(seg: EditSegment, srcSplit: number, mat: Mat | undefined): [EditSegment, EditSegment] | null {
  const s0 = seg.startSec ?? 0;
  const s1 = seg.endSec ?? mat?.analysis?.durationSec ?? s0 + 3;
  if (srcSplit < s0 + 0.15 || srcSplit > s1 - 0.15) return null;
  const off = srcSplit - s0; // s SOURCE depuis le début du plan
  const a = structuredClone(seg), b = structuredClone(seg);
  a.endSec = Math.round(srcSplit * 20) / 20;
  b.startSec = a.endSec;
  b.transition = undefined; b.transitionDuration = undefined; // la coupe interne reste un cut
  a.fadeOut = undefined; b.fadeIn = undefined;                // les fondus restent aux extrémités d'origine
  if (seg.zoomPunch) { const zp = seg.zoomPunch; if (zp.at < off) b.zoomPunch = undefined; else { a.zoomPunch = undefined; b.zoomPunch = { ...zp, at: zp.at - off }; } }
  if (seg.shakeAt) {
    a.shakeAt = seg.shakeAt.filter((k) => (k.t ?? 0) < off);
    b.shakeAt = seg.shakeAt.filter((k) => (k.t ?? 0) >= off).map((k) => ({ ...k, t: (k.t ?? 0) - off }));
    if (!a.shakeAt.length) a.shakeAt = undefined;
    if (!b.shakeAt.length) b.shakeAt = undefined;
  }
  if (seg.blurRegions) { // fenêtres relatives au plan → clippées de chaque côté
    const clip = (rs: NonNullable<EditSegment["blurRegions"]>, from: number, to: number, rebase: number) =>
      rs.map((r) => {
        const rs0 = r.startSec ?? 0, rs1 = r.endSec ?? Number.POSITIVE_INFINITY;
        if (rs1 <= from || rs0 >= to) return null;
        const ns = Math.max(rs0, from) - rebase;
        const n = { ...r, startSec: ns === 0 ? undefined : ns, endSec: rs1 === Number.POSITIVE_INFINITY ? undefined : Math.min(rs1, to) - rebase };
        return n;
      }).filter((x): x is NonNullable<typeof x> => !!x);
    a.blurRegions = clip(seg.blurRegions, 0, off, 0);
    b.blurRegions = clip(seg.blurRegions, off, Number.POSITIVE_INFINITY, off);
    if (!a.blurRegions.length) a.blurRegions = undefined;
    if (!b.blurRegions.length) b.blurRegions = undefined;
  }
  if (seg.freezeAt != null) { // timecode DANS LE FICHIER → il part avec sa moitié
    if (seg.freezeAt < srcSplit) { b.freezeAt = undefined; b.freezeDuration = undefined; }
    else { a.freezeAt = undefined; a.freezeDuration = undefined; }
  }
  if (seg.speedRamp) { // la rampe se poursuit : a va de from au point de coupe, b reprend là
    const frac = clampN(off / Math.max(0.1, s1 - s0), 0, 1);
    const mid = (seg.speedRamp.from ?? 1) + ((seg.speedRamp.to ?? 1) - (seg.speedRamp.from ?? 1)) * frac;
    a.speedRamp = { from: seg.speedRamp.from, to: mid };
    b.speedRamp = { from: mid, to: seg.speedRamp.to };
  }
  return [a, b];
}

/* Une caption a-t-elle des effets que l'aperçu n'anime pas ? (info user) */
function segEffectCount(seg: EditSegment): number {
  return (seg.blurRegions?.length ?? 0) + (seg.shakeAt?.length ?? 0) + (seg.zoomPunch ? 1 : 0)
    + (seg.speedRamp ? 1 : 0) + (seg.reverse ? 1 : 0) + (seg.freezeAt != null ? 1 : 0);
}

/* ════════════════════════════ COMPOSANT ════════════════════════════ */
export default function ManualEditor({ projectId, variantId, onClose, onExported }: {
  projectId: string;
  variantId: string;
  onClose: () => void;
  onExported: (newVariantId: string) => void;
}) {
  const { t } = useTranslation();
  const [project, setProject] = useState<ProjectLite | null>(null);
  const [basePlan, setBasePlan] = useState<EditPlan | null>(null); // le plan de la variante (référence du reset)
  const [plan, setPlan] = useState<EditPlan | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [draftRestored, setDraftRestored] = useState(false);
  const draftKey = `duup_ai_edit_${variantId}`;

  /* ── Chargement : projet + plan de la variante + brouillon éventuel ── */
  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const res = await fetch(`/api/ai-editor/project?id=${encodeURIComponent(projectId)}`);
        const { project: p } = await res.json();
        if (dead) return;
        const v = p?.variants?.find((x: { id: string }) => x.id === variantId);
        if (!p || !v?.plan) { setLoadErr(t("dashboard.aiEditor.editor.noPlan")); return; }
        setProject(p);
        setBasePlan(v.plan);
        let restored: EditPlan | null = null;
        try {
          const raw = localStorage.getItem(draftKey);
          if (raw) { restored = JSON.parse(raw); if (JSON.stringify(restored) === JSON.stringify(v.plan)) restored = null; }
        } catch { /* brouillon illisible → on repart du plan */ }
        setPlan(restored ?? structuredClone(v.plan));
        setDraftRestored(!!restored);
      } catch {
        if (!dead) setLoadErr(t("dashboard.aiEditor.editor.loadErr"));
      }
    })();
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, variantId]);

  /* ── Historique (annuler / refaire) + brouillon ── */
  const history = useRef<{ stack: EditPlan[]; idx: number; lastKey: string; lastAt: number }>({ stack: [], idx: -1, lastKey: "", lastAt: 0 });
  useEffect(() => { // amorce l'historique au chargement
    if (plan && history.current.idx < 0) { history.current = { stack: [structuredClone(plan)], idx: 0, lastKey: "", lastAt: 0 }; }
  }, [plan]);
  useEffect(() => { // brouillon persistant (le user peut fermer et revenir)
    if (!plan || !basePlan) return;
    const id = window.setTimeout(() => {
      try {
        if (JSON.stringify(plan) === JSON.stringify(basePlan)) localStorage.removeItem(draftKey);
        else localStorage.setItem(draftKey, JSON.stringify(plan));
      } catch { /* stockage plein/indispo — le brouillon est un confort */ }
    }, 700);
    return () => window.clearTimeout(id);
  }, [plan, basePlan, draftKey]);

  /** Toute modification passe ici : clone → mutation → historique (les frappes
   *  successives d'un même champ fusionnent en UNE entrée via coalesceKey). */
  const mutate = useCallback((fn: (draft: EditPlan) => void, coalesceKey = "") => {
    setPlan((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev);
      fn(next);
      const h = history.current;
      const now = Date.now();
      const coalesce = coalesceKey && coalesceKey === h.lastKey && now - h.lastAt < 1500;
      h.stack = h.stack.slice(0, h.idx + 1);
      if (coalesce) h.stack[h.idx] = structuredClone(next);
      else { h.stack.push(structuredClone(next)); h.idx++; if (h.stack.length > 150) { h.stack.shift(); h.idx--; } }
      h.lastKey = coalesceKey; h.lastAt = now;
      return next;
    });
  }, []);
  const undo = useCallback(() => {
    const h = history.current;
    if (h.idx <= 0) return;
    h.idx--; h.lastKey = "";
    setPlan(structuredClone(h.stack[h.idx]));
  }, []);
  const redo = useCallback(() => {
    const h = history.current;
    if (h.idx >= h.stack.length - 1) return;
    h.idx++; h.lastKey = "";
    setPlan(structuredClone(h.stack[h.idx]));
  }, []);

  /* ── Sélection + export + zoom timeline ── */
  /* Sélection MULTIPLE (timeline : Maj/⌘-clic, rectangle ; ⌘A). Ids :
     "seg:i" · "cap:i" · "audio" · "ov:<plan>:<i>" (incrustation). Le DERNIER
     sélectionné est celui du panneau de droite. */
  const [selIds, setSelIds] = useState<string[]>([]);
  type Sel = { kind: "segment" | "caption" | "audio" | "overlay"; idx: number; seg?: number };
  const parseSel = (id: string | undefined): Sel | null => {
    if (!id) return null;
    if (id === "audio") return { kind: "audio", idx: 0 };
    const [k, a, b] = id.split(":");
    if (k === "seg") return { kind: "segment", idx: Number(a) };
    if (k === "cap") return { kind: "caption", idx: Number(a) };
    if (k === "ov") return { kind: "overlay", seg: Number(a), idx: Number(b) };
    return null;
  };
  const idOf = (x: Sel) => (x.kind === "audio" ? "audio" : x.kind === "segment" ? `seg:${x.idx}` : x.kind === "caption" ? `cap:${x.idx}` : `ov:${x.seg}:${x.idx}`);
  const sel = parseSel(selIds[selIds.length - 1]);
  const setSel = useCallback((x: Sel | null) => setSelIds(x ? [idOf(x)] : []), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [exportTick, setExportTick] = useState(0); // horloge 1 s de la modale d'export (chrono)
  const [exportState, setExportState] = useState<{ jobId: string; queued: boolean; startedAt: number } | { done: string } | { error: string } | null>(null);
  const [exportLabel, setExportLabel] = useState("");

  const mats = useMemo(() => new Map((project?.materials ?? []).map((m) => [m.id, m])), [project]);
  const aspect = plan?.aspect ?? "9:16";
  const [W, H] = CANVAS[aspect] ?? CANVAS["9:16"];

  /* Modèle temporel : bornes cumulées des plans sur la timeline. */
  const timings = useMemo(() => (plan?.segments ?? []).map((s) => segTiming(s, mats.get(s.materialId))), [plan, mats]);
  const starts = useMemo(() => { let a = 0; return timings.map((tg) => { const s = a; a += tg.dur; return s; }); }, [timings]);
  const total = useMemo(() => timings.reduce((a, tg) => a + tg.dur, 0), [timings]);

  const segAt = useCallback((tt: number): number => {
    for (let i = starts.length - 1; i >= 0; i--) if (tt >= starts[i]) return i;
    return 0;
  }, [starts]);

  /* Pistes de textes (empilement sans chevauchement, façon CapCut). */
  const capLaneInfo = useMemo(() => capLanes(plan?.captions ?? []), [plan]);

  /* ── LECTEUR ──────────────────────────────────────────────────────────────
     Horloge maîtresse (rAF) → elle pilote tout : le plan actif, la frame des
     <video> (une par matière, empilées : bascule instantanée), la musique, les
     captions. Les <video> SUIVENT l'horloge, jamais l'inverse. */
  const [tNow, setTNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const clock = useRef({ t: 0, playing: false, last: 0, raf: 0 });
  const videoEls = useRef(new Map<string, HTMLVideoElement>());
  const musicEl = useRef<HTMLAudioElement | null>(null);
  const activeIdxRef = useRef(-1);

  const mediaUrl = useCallback((materialId: string) =>
    `/api/ai-editor/edit/media?projectId=${encodeURIComponent(projectId)}&materialId=${encodeURIComponent(materialId)}${wsParam()}`, [projectId]);

  const videoMatIds = useMemo(() => {
    const ids = new Set<string>();
    for (const s of plan?.segments ?? []) { const m = mats.get(s.materialId); if (m?.kind === "video") ids.add(s.materialId); }
    return [...ids];
  }, [plan, mats]);

  /** Applique l'état (plan actif, frame, volumes) pour l'instant t. */
  const apply = useCallback((tt: number, isPlaying: boolean) => {
    if (!plan || !plan.segments.length) return;
    const idx = segAt(tt);
    const seg = plan.segments[idx];
    const tg = timings[idx];
    const local = tt - starts[idx];
    const { src, frozen } = tg.toSrc(local);
    const switched = idx !== activeIdxRef.current;
    activeIdxRef.current = idx;

    const musicReplace = plan.audio?.mode === "replace";
    for (const [matId, v] of videoEls.current) {
      const isActive = matId === seg.materialId && mats.get(seg.materialId)?.kind === "video";
      if (!isActive) { if (!v.paused) v.pause(); continue; }
      v.playbackRate = tg.speed;
      const vol = clampN(seg.volume ?? 1, 0, 1); // le moteur monte à 2 ; le navigateur plafonne à 1
      v.muted = !!seg.mute || vol === 0 || musicReplace;
      v.volume = vol;
      // Resynchronisation : à la bascule de plan, à un seek, ou si ça dérive.
      if (switched || !isPlaying || Math.abs(v.currentTime - src) > 0.2) {
        try { v.currentTime = src; } catch { /* pas encore prêt */ }
      }
      if (isPlaying && !frozen) { if (v.paused) void v.play().catch(() => {}); }
      else if (!v.paused) v.pause();
    }
    const music = musicEl.current;
    if (music && plan.audio) {
      const target = (plan.audio.startSec ?? 0) + tt;
      const musicOn = isPlaying && tt < (plan.audio.endSec ?? Infinity); // endSec = la musique s'arrête là
      music.volume = clampN(plan.audio.volume ?? 1, 0, 1);
      if (!musicOn || Math.abs(music.currentTime - target) > 0.25) { try { music.currentTime = target; } catch { /* idem */ } }
      if (musicOn) { if (music.paused) void music.play().catch(() => {}); }
      else if (!music.paused) music.pause();
    }
  }, [plan, timings, starts, segAt, mats]);

  useEffect(() => { // boucle d'horloge
    const step = (now: number) => {
      const c = clock.current;
      if (c.playing) {
        c.t += (now - c.last) / 1000;
        if (c.t >= total) { c.t = total; c.playing = false; setPlaying(false); }
        apply(c.t, c.playing);
        setTNow(c.t);
      }
      c.last = now;
      c.raf = requestAnimationFrame(step);
    };
    clock.current.raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(clock.current.raf);
  }, [apply, total]);

  const seek = useCallback((tt: number) => {
    const c = clock.current;
    c.t = clampN(tt, 0, Math.max(0, total));
    apply(c.t, c.playing);
    setTNow(c.t);
  }, [apply, total]);

  const playPause = useCallback(() => {
    const c = clock.current;
    if (!c.playing && c.t >= total - 0.05) c.t = 0; // relire depuis le début
    c.playing = !c.playing;
    setPlaying(c.playing);
    apply(c.t, c.playing);
  }, [apply, total]);

  // (le clavier — espace/⌘Z/suppr — est branché plus bas, après les actions.)

  // Le plan change (montage retouché) → l'instant courant peut dépasser la fin.
  useEffect(() => { if (clock.current.t > total) seek(total); else apply(clock.current.t, clock.current.playing); }, [total, apply, seek]);

  // Après une annulation / suppression, des ids sélectionnés peuvent ne plus exister.
  useEffect(() => {
    if (!plan) return;
    setSelIds((ids) => {
      const ok = ids.filter((id) => {
        const x = parseSel(id);
        if (!x) return false;
        if (x.kind === "segment") return x.idx < plan.segments.length;
        if (x.kind === "caption") return x.idx < (plan.captions?.length ?? 0);
        if (x.kind === "audio") return !!plan.audio;
        return !!plan.segments[x.seg!]?.overlays?.[x.idx];
      });
      return ok.length === ids.length ? ids : ok;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan]);

  /* Captions rasterisées par le moteur (pixel-perfect). */
  const captionPngs = useCaptionPngs(plan?.captions ?? [], aspect);

  /* ── TIMELINE : les gestes arrivent en ACTIONS (appliquées au relâchement →
     un geste = une seule annulation). La piste des plans est SÉQUENTIELLE
     (pas de trous) : glisser un plan change son ORDRE, tirer un bord rogne
     l'entrée/la sortie DANS LA SOURCE (1 s de timeline = speed s de rush). */
  const onTimelineAction = useCallback((a: TimelineAction): string | null => {
    if (!plan) return null;
    if (a.kind === "reorder") {
      const from = Number(a.id.split(":")[1]);
      mutate((d) => { const [x] = d.segments.splice(from, 1); d.segments.splice(a.toIndex, 0, x); });
      setSelIds([`seg:${a.toIndex}`]);
      return null;
    }
    if (a.kind === "trim") {
      if (a.id === "audio") {
        mutate((d) => { if (d.audio) d.audio.endSec = a.value >= total - 0.05 ? undefined : toFrame(a.value); });
        return null;
      }
      const [k, n] = a.id.split(":"); const i = Number(n);
      if (k === "cap") {
        mutate((d) => { const c = d.captions?.[i]; if (!c) return; if (a.edge === "start") c.startSec = toFrame(clampSafe(a.value, 0, c.endSec - MIN_LEN)); else c.endSec = toFrame(clampSafe(a.value, c.startSec + MIN_LEN, total)); });
        return null;
      }
      const seg = plan.segments[i];
      const mat = seg && mats.get(seg.materialId);
      if (!seg) return null;
      const isImage = mat?.kind === "image";
      const sp = isImage ? 1 : timings[i].speed;
      const s0 = seg.startSec ?? 0;
      const s1 = seg.endSec ?? (isImage ? s0 + 3 : mat?.analysis?.durationSec ?? s0 + 3);
      mutate((d) => {
        const sg = d.segments[i];
        if (a.edge === "start") sg.startSec = toFrame(clampN(s0 + (a.value - starts[i]) * sp, 0, s1 - MIN_SEG * sp));
        else {
          const maxEnd = !isImage && mat?.analysis?.durationSec != null ? mat.analysis.durationSec : Number.POSITIVE_INFINITY;
          sg.endSec = toFrame(clampN(s1 + (a.value - (starts[i] + timings[i].dur)) * sp, s0 + MIN_SEG * sp, maxEnd));
        }
      });
      return null;
    }
    // Déplacement de textes (seuls les textes sont libres dans le temps).
    const caps = a.ids.map((id) => Number(id.split(":")[1]));
    const list = plan.captions ?? [];
    if (caps.some((i) => (list[i]?.endSec ?? 0) + a.delta > total + 0.01)) return t("editorKit.errPastEnd");
    const lanes = capLanes(list);
    mutate((d) => {
      // Les numéros de piste AFFICHÉS sont compactés : on les réécrit d'abord
      // sur tous les textes pour que « piste n » veuille dire la même chose
      // pour le texte déplacé et pour les autres.
      if (a.toLane != null) (d.captions ?? []).forEach((c, n) => { c.lane = lanes.lanes[n]; });
      for (const i of caps) {
        const c = d.captions?.[i];
        if (!c) continue;
        c.startSec = toFrame(Math.max(0, c.startSec + a.delta));
        c.endSec = toFrame(c.endSec + a.delta);
        if (a.toLane != null) c.lane = a.toLane === "new" ? lanes.count : a.toLane;
      }
    });
    return null;
  }, [plan, mats, timings, starts, total, mutate, t]);

  /* ── SCINDER / ROGNER à la tête de lecture (barre d'outils de la timeline).
     keep: "both" = scinder · "left"/"right" = la partie qu'on GARDE. */
  const cutSelection = useCallback((keep: "both" | "left" | "right") => {
    if (!plan || !sel) return;
    if (sel.kind === "caption") {
      const c = plan.captions?.[sel.idx];
      const parts = c && splitCaption(c, tNow);
      if (!parts) return;
      mutate((d) => { d.captions?.splice(sel.idx, 1, ...(keep === "both" ? parts : [keep === "left" ? parts[0] : parts[1]])); });
    } else if (sel.kind === "segment") {
      if (sel.idx !== segAt(tNow)) return; // la tête doit être DANS le plan sélectionné
      const seg = plan.segments[sel.idx];
      const src = timings[sel.idx].toSrc(tNow - starts[sel.idx]).src;
      const parts = seg && splitSegment(seg, src, mats.get(seg.materialId));
      if (!parts) return;
      mutate((d) => { d.segments.splice(sel.idx, 1, ...(keep === "both" ? parts : [keep === "left" ? parts[0] : parts[1]])); });
    } else if (sel.kind === "audio") {
      // Une seule piste musique : « scinder » n'a pas de sens ; « garder la
      // gauche » = borner la musique à la tête de lecture.
      if (keep !== "left" || tNow < 0.5) return;
      mutate((d) => { if (d.audio) d.audio.endSec = tNow >= total - 0.1 ? undefined : Math.round(tNow * 20) / 20; });
    }
  }, [plan, sel, tNow, starts, timings, mats, segAt, mutate, total]);

  /** La tête de lecture permet-elle de couper la sélection ? (état des boutons) */
  const cuttable = useMemo(() => {
    if (!plan || !sel) return { split: false, left: false, right: false };
    if (sel.kind === "caption") {
      const c = plan.captions?.[sel.idx];
      const ok = !!c && !c.counter && tNow > c.startSec + 0.15 && tNow < c.endSec - 0.15;
      return { split: ok, left: ok, right: ok };
    }
    if (sel.kind === "segment") {
      const ok = sel.idx === segAt(tNow) && (() => { const l = tNow - starts[sel.idx]; return l > 0.15 && l < timings[sel.idx].dur - 0.15; })();
      return { split: ok, left: ok, right: ok };
    }
    return { split: false, left: tNow > 0.5, right: false }; // musique : borner seulement
  }, [plan, sel, tNow, starts, timings, segAt]);

  /** Supprime la sélection (bouton corbeille + touche Suppr) — plusieurs
   *  éléments d'un coup. Le montage garde toujours au moins un plan. */
  const deleteSelection = useCallback(() => {
    if (!plan || !selIds.length) return;
    const all = selIds.map(parseSel).filter((x): x is Sel => !!x);
    const caps = all.filter((x) => x.kind === "caption").map((x) => x.idx).sort((a, b) => b - a);
    let segs = all.filter((x) => x.kind === "segment").map((x) => x.idx).sort((a, b) => b - a);
    if (segs.length >= plan.segments.length) segs = segs.slice(0, plan.segments.length - 1);
    const ovs = all.filter((x) => x.kind === "overlay").sort((a, b) => b.idx - a.idx);
    mutate((d) => {
      for (const o of ovs) d.segments[o.seg!]?.overlays?.splice(o.idx, 1);
      for (const i of caps) d.captions?.splice(i, 1);
      for (const i of segs) d.segments.splice(i, 1);
      if (all.some((x) => x.kind === "audio")) d.audio = undefined;
    });
    setSelIds([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, selIds, mutate]);

  /** Ajoute un texte à la tête de lecture (bouton « + Texte » du header). */
  const addCaption = useCallback(() => {
    if (!plan) return;
    const start = Math.round(Math.min(tNow, Math.max(0, total - 1)) * 10) / 10;
    mutate((d) => {
      if (!d.captions) d.captions = [];
      d.captions.push({ text: t("dashboard.aiEditor.editor.newText"), startSec: start, endSec: Math.min(total, start + 2.5), ...INSTA_TEXT_STYLE, x: 50, y: 50 });
    });
    setSel({ kind: "caption", idx: plan.captions?.length ?? 0 });
  }, [plan, tNow, total, mutate, t]);

  /* Clavier (guide §4.8) : espace · S / ⌘B = couper · Suppr · ⌘Z / ⇧⌘Z · ⌘A ·
     ← → (1 frame, ⇧ = 1 s) sur les textes sélectionnés, sinon la tête · Échap. */
  useEditorKeys({
    playPause, undo, redo,
    remove: deleteSelection,
    split: () => {
      if (!plan) return;
      if (sel?.kind === "caption" && cuttable.split) { cutSelection("both"); return; }
      const i = segAt(tNow);
      const seg = plan.segments[i];
      const parts = seg && splitSegment(seg, timings[i].toSrc(tNow - starts[i]).src, mats.get(seg.materialId));
      if (!parts) return;
      mutate((d) => { d.segments.splice(i, 1, ...parts); });
      setSelIds([`seg:${i + 1}`]);
    },
    selectAll: () => { if (plan) setSelIds([...plan.segments.map((_, i) => `seg:${i}`), ...(plan.captions ?? []).map((_, i) => `cap:${i}`)]); },
    clear: () => setSelIds([]),
    nudge: (sec) => {
      const caps = selIds.map(parseSel).filter((x): x is Sel => x?.kind === "caption").map((x) => x.idx);
      if (!caps.length || !plan) return false;
      const list = plan.captions ?? [];
      if (caps.some((i) => (list[i]?.startSec ?? 0) + sec < 0 || (list[i]?.endSec ?? 0) + sec > total + 0.01)) return true;
      mutate((d) => { for (const i of caps) { const c = d.captions?.[i]; if (c) { c.startSec = toFrame(c.startSec + sec); c.endSec = toFrame(c.endSec + sec); } } }, "nudge");
      return true;
    },
    seekBy: (sec) => seek(clock.current.t + sec),
  });

  /* Échelle d'affichage du cadre (px rendus @1080 → px écran, pour les overlays). */
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageScale, setStageScale] = useState(0.3);
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setStageScale(el.clientWidth / W));
    ro.observe(el);
    return () => ro.disconnect();
  }, [W, plan]);

  /* ── Gestes sur l'APERÇU : toujours relatifs à l'état du DÉBUT du geste
     (aucune erreur cumulée) ; une clé de fusion par geste = 1 annulation. ── */
  const gesture = useRef<{ key: string; plan: EditPlan; wrap0?: number } | null>(null);
  const gestureN = useRef(0);
  const onStageBegin = useCallback((id: string, kind: "move" | "resize" | "width") => {
    if (!plan) return;
    gestureN.current++;
    // Largeur de zone de départ = la boîte VISIBLE (sinon la poignée sauterait).
    const x = parseSel(id);
    const c = x?.kind === "caption" ? plan.captions?.[x.idx] : undefined;
    const wrap0 = kind === "width" && c && x ? wrapFromBox(c, captionBox(c, captionPngs[x.idx], W / H).w) : undefined;
    gesture.current = { key: `stage${gestureN.current}`, plan: structuredClone(plan), wrap0 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, captionPngs, W, H]);
  const onStageWidth = useCallback((id: string, f: number) => {
    const g = gesture.current; const x = parseSel(id);
    if (!g || !x || x.kind !== "caption" || g.wrap0 == null) return;
    mutate((d) => { const c = d.captions?.[x.idx]; if (c) c.wrapWidth = clampWrap(g.wrap0! * f); }, g.key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mutate]);
  const onStageMove = useCallback((id: string, dx: number, dy: number) => {
    const g = gesture.current; const x = parseSel(id);
    if (!g || !x) return;
    mutate((d) => {
      if (x.kind === "caption") {
        const c0 = g.plan.captions?.[x.idx], c = d.captions?.[x.idx];
        if (!c0 || !c) return;
        const x0 = c0.x ?? 50, y0 = c0.y ?? (c0.position === "top" ? 14 : c0.position === "center" ? 50 : 82);
        c.x = Math.round(clampN(x0 + dx * 100, 0, 100) * 10) / 10;
        c.y = Math.round(clampN(y0 + dy * 100, 0, 100) * 10) / 10;
      } else if (x.kind === "overlay") {
        const o0 = g.plan.segments[x.seg!]?.overlays?.[x.idx], o = d.segments[x.seg!]?.overlays?.[x.idx];
        if (!o0 || !o) return;
        o.x = Math.round(((o0.x ?? 0) + dx * 100) * 10) / 10;
        o.y = Math.round(((o0.y ?? 0) + dy * 100) * 10) / 10;
      } else if (x.kind === "segment") {
        // Recadrage du plan (actif seulement s'il est zoomé, comme le moteur).
        const s0 = g.plan.segments[x.idx], sg = d.segments[x.idx];
        const k = (s0?.scale ?? 1) - 1;
        if (!s0 || !sg || k < 0.001) return;
        sg.offsetX = Math.round(clampN((s0.offsetX ?? 0) - (dx * 100) / k, -50, 50) * 10) / 10;
        sg.offsetY = Math.round(clampN((s0.offsetY ?? 0) - (dy * 100) / k, -50, 50) * 10) / 10;
      }
    }, g.key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mutate]);
  const onStageResize = useCallback((id: string, f: number) => {
    const g = gesture.current; const x = parseSel(id);
    if (!g || !x) return;
    mutate((d) => {
      if (x.kind === "caption") {
        const c0 = g.plan.captions?.[x.idx], c = d.captions?.[x.idx];
        if (!c0 || !c) return;
        const s0 = c0.fontSize ?? (c0.size === "s" ? 52 : c0.size === "l" ? 92 : 70);
        c.fontSize = Math.round(clampN(s0 * f, 20, 400));
      } else if (x.kind === "overlay") {
        const o0 = g.plan.segments[x.seg!]?.overlays?.[x.idx], o = d.segments[x.seg!]?.overlays?.[x.idx];
        if (!o0 || !o) return;
        const w0 = o0.width ?? 40, h0 = o0.height ?? (o0.shape === "circle" || o0.shape === "square" ? w0 * (W / H) : w0);
        const w = clampN(w0 * f, 3, 200), h = clampN(h0 * f, 3, 200);
        o.x = Math.round(((o0.x ?? 0) + (w0 - w) / 2) * 10) / 10;
        o.y = Math.round(((o0.y ?? 0) + (h0 - h) / 2) * 10) / 10;
        o.width = Math.round(w * 10) / 10;
        if (o0.height != null) o.height = Math.round(h * 10) / 10;
      } else if (x.kind === "segment") {
        const s0 = g.plan.segments[x.idx], sg = d.segments[x.idx];
        if (!s0 || !sg) return;
        sg.scale = Math.round(clampN((s0.scale ?? 1) * f, 1, 3) * 100) / 100;
      }
    }, g.key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mutate, W, H]);
  const onStageEnd = useCallback(() => { gesture.current = null; }, []);

  /* ── Export ── */
  const { guard: planGuard } = usePlanGate();
  const doExport = useCallback(async () => {
    if (!plan) return;
    // Plan gratuit : fenêtre « ce module nécessite un plan » (src/lib/free-plan.ts).
    if (!planGuard("manual_editor")) return;
    setExportState(null);
    try {
      const res = await fetch("/api/ai-editor/edit", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, variantId, plan, label: exportLabel || undefined }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Export impossible.");
      setExportState({ jobId: json.jobId, queued: true, startedAt: Date.now() });
    } catch (e) {
      setExportState({ error: (e as Error).message });
    }
  }, [plan, projectId, variantId, exportLabel, planGuard]);

  useEffect(() => { // suivi du ticket de rendu
    if (!exportState || !("jobId" in exportState)) return;
    const id = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/ai-editor/edit?jobId=${encodeURIComponent(exportState.jobId)}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Ticket perdu.");
        if (json.status === "done" && json.variantId) {
          window.clearInterval(id);
          try { localStorage.removeItem(draftKey); } catch { /* sans effet */ }
          setExportState({ done: json.variantId });
          onExported(json.variantId);
        } else if (json.status === "failed") {
          window.clearInterval(id);
          setExportState({ error: json.error || "Rendu échoué." });
        } else if (json.queued !== exportState.queued) {
          setExportState({ jobId: exportState.jobId, queued: json.queued, startedAt: exportState.startedAt });
        }
      } catch (e) {
        window.clearInterval(id);
        setExportState({ error: (e as Error).message });
      }
    }, 2500);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exportState && "jobId" in exportState ? exportState.jobId + String(exportState.queued) : ""]);

  useEffect(() => { // tick 1 s pendant l'export (chrono de la modale)
    if (!exportState || !("jobId" in exportState)) return;
    const id = window.setInterval(() => setExportTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [exportState]);

  const reset = useCallback(() => {
    if (!basePlan) return;
    if (!window.confirm(t("dashboard.aiEditor.editor.resetConfirm"))) return;
    setPlan(structuredClone(basePlan));
    try { localStorage.removeItem(draftKey); } catch { /* sans effet */ }
    setDraftRestored(false);
    history.current = { stack: [structuredClone(basePlan)], idx: 0, lastKey: "", lastAt: 0 };
    setSelIds([]);
  }, [basePlan, draftKey, t]);

  /* ══════════ RENDU ══════════ */
  if (loadErr) {
    return (
      <Overlay onClose={onClose}>
        <div className="grid h-full place-items-center p-10 text-center">
          <div>
            <div className="text-base font-bold text-ink">{loadErr}</div>
            <Button variant="secondary" onClick={onClose} className="mt-4">{t("dashboard.aiEditor.drawer.close")}</Button>
          </div>
        </div>
      </Overlay>
    );
  }
  if (!plan || !project) {
    return (
      <Overlay onClose={onClose}>
        <div className="grid h-full place-items-center text-sm text-ink-muted">{t("dashboard.aiEditor.editor.loading")}</div>
      </Overlay>
    );
  }

  const activeIdx = segAt(tNow);
  const activeSeg = plan.segments[activeIdx];
  const activeMat = activeSeg ? mats.get(activeSeg.materialId) : undefined;
  const filter = gradeFilter(plan, activeSeg);
  const objectFit = (activeSeg?.fit ?? "cover") === "contain" || activeSeg?.fit === "blurFill" ? "contain" : "cover";
  // Ordre CSS = inverse de l'application : miroir et rotation d'abord, puis
  // zoom, puis décalage — comme le moteur (hflip/rotate → crop).
  const transform = activeSeg ? [
    // Même recadrage que le moteur : fenêtre 1/scale décalée de offset % de la marge.
    (activeSeg.scale ?? 1) > 1 && (activeSeg.offsetX || activeSeg.offsetY)
      ? `translate(${-((clampN(activeSeg.scale ?? 1, 1, 3) - 1) * clampN(activeSeg.offsetX ?? 0, -50, 50))}%, ${-((clampN(activeSeg.scale ?? 1, 1, 3) - 1) * clampN(activeSeg.offsetY ?? 0, -50, 50))}%)` : "",
    (activeSeg.scale ?? 1) !== 1 ? `scale(${clampN(activeSeg.scale ?? 1, 1, 3)})` : "",
    activeSeg.rotate ? `rotate(${activeSeg.rotate}deg)` : "",
    activeSeg.flipH ? "scaleX(-1)" : "", activeSeg.flipV ? "scaleY(-1)" : "",
  ].filter(Boolean).join(" ") : "";

  /* Éléments attrapables sur l'aperçu, du PLUS HAUT au plus bas. */
  const ratio = W / H;
  const stageItems: StageItem[] = [];
  (plan.captions ?? []).forEach((c, i) => {
    if (tNow < c.startSec || tNow > c.endSec) return;
    stageItems.unshift({ id: `cap:${i}`, kind: "text", widthHandle: true, ...captionBox(c, captionPngs[i], ratio) });
  });
  const localT = tNow - (starts[activeIdx] ?? 0);
  [...(activeSeg?.overlays ?? [])].map((o, i) => ({ o, i })).sort((a, b) => (b.o.zIndex ?? 0) - (a.o.zIndex ?? 0)).forEach(({ o, i }) => {
    if ((o.startSec != null && localT < o.startSec) || (o.endSec != null && localT > o.endSec)) return;
    const w = (o.width ?? 40) / 100;
    const h = (o.height ?? (o.shape === "circle" || o.shape === "square" ? (o.width ?? 40) * (W / H) : o.width ?? 40)) / 100;
    stageItems.push({ id: `ov:${activeIdx}:${i}`, kind: "media", cx: (o.x ?? 0) / 100 + w / 2, cy: (o.y ?? 0) / 100 + h / 2, w, h });
  });
  if (activeSeg) {
    const sc = clampN(activeSeg.scale ?? 1, 1, 3);
    stageItems.push({
      id: `seg:${activeIdx}`, kind: "main", w: sc, h: sc,
      cx: 0.5 - ((sc - 1) * clampN(activeSeg.offsetX ?? 0, -50, 50)) / 100,
      cy: 0.5 - ((sc - 1) * clampN(activeSeg.offsetY ?? 0, -50, 50)) / 100,
    });
  }
  const stageSelected = sel?.kind === "segment" ? (sel.idx === activeIdx ? `seg:${activeIdx}` : null) : selIds[selIds.length - 1] ?? null;

  /* Pistes de la timeline : plans (séquentiels) · textes (une rangée par piste) · musique. */
  const capInfo = capLaneInfo;
  const tlRows: Row[] = [
    {
      id: "main", kind: "main",
      clips: plan.segments.map((sg, i) => {
        const m = mats.get(sg.materialId);
        const isImage = m?.kind === "image";
        const sp = isImage ? 1 : timings[i].speed;
        const s0 = sg.startSec ?? 0;
        const s1 = sg.endSec ?? (isImage ? s0 + 3 : m?.analysis?.durationSec ?? s0 + 3);
        const fx = segEffectCount(sg);
        const end = starts[i] + timings[i].dur;
        return {
          id: `seg:${i}`, start: starts[i], end, label: `${timings[i].dur.toFixed(1)}s`, tone: "main" as const,
          move: plan.segments.length > 1 ? "reorder" as const : false as const, trimStart: true, trimEnd: true,
          minStart: isImage ? starts[i] - 60 : starts[i] - s0 / sp,
          maxEnd: isImage || m?.analysis?.durationSec == null ? undefined : end + (m.analysis.durationSec - s1) / sp,
          thumb: m?.analysis?.thumb ?? null, title: m?.name,
          badges: [...(sg.transition && sg.transition !== "cut" ? [sg.transition] : []), ...(fx ? [`✨${fx}`] : [])],
        };
      }),
    },
    ...Array.from({ length: (plan.captions ?? []).length ? capInfo.count : 0 }, (_, lane): Row => ({
      id: `lane${lane}`, kind: "lane", laneIndex: lane,
      clips: (plan.captions ?? []).map((c, i) => ({ c, i })).filter(({ i }) => capInfo.lanes[i] === lane).map(({ c, i }) => ({
        id: `cap:${i}`, start: clampN(c.startSec, 0, total), end: clampN(c.endSec, 0, total), label: `💬 ${captionDisplayText(c)}`,
        tone: "text" as const, move: "free" as const, trimStart: true, trimEnd: true, maxEnd: total,
      })),
    })),
    ...(plan.audio ? [{
      id: "audio", kind: "audio" as const,
      clips: [{
        id: "audio", start: 0, end: clampN(plan.audio.endSec ?? total, 0.5, Math.max(0.5, total)), tone: "audio" as const, move: false as const, trimEnd: true, maxEnd: total,
        label: `🎵 ${mats.get(plan.audio.materialId)?.name ?? t("dashboard.aiEditor.editor.music")} · ${plan.audio.mode === "replace" ? t("dashboard.aiEditor.editor.modeReplace") : t("dashboard.aiEditor.editor.modeMix")}`,
      }],
    }] : []),
  ];

  return (
    <Overlay onClose={onClose}>
      {/* ── Barre haute ── */}
      <div className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-3">
        {/* Pas de titre : l'espace respire, l'aperçu parle de lui-même. La note
            « transitions/effets en étiquettes » vit dans le ⓘ au survol. */}
        <span title={t("dashboard.aiEditor.editor.approxNote")} className="cursor-help text-sm text-ink-muted">ⓘ</span>
        <Button variant="secondary" onClick={addCaption}>+ {t("dashboard.aiEditor.editor.addText")}</Button>
        <Button variant="secondary" onClick={() => setSel({ kind: "audio", idx: 0 })} className={sel?.kind === "audio" ? "!border-primary !text-primary" : undefined}>
          🎵 {t("dashboard.aiEditor.editor.music")}
        </Button>
        <div className="flex-1" />
        {draftRestored && (
          <Badge variant="warning">{t("dashboard.aiEditor.editor.draftRestored")}</Badge>
        )}
        <Button variant="secondary" onClick={reset}>{t("dashboard.aiEditor.editor.reset")}</Button>
        <input
          value={exportLabel}
          onChange={(e) => setExportLabel(e.target.value)}
          placeholder={t("dashboard.aiEditor.editor.labelPlaceholder")}
          className={fieldClasses({ className: "hidden h-8 !w-44 !text-xs md:block" })}
        />
        <Button
          onClick={doExport}
          disabled={!!exportState && "jobId" in exportState}
       >
          {exportState && "jobId" in exportState ? t("dashboard.aiEditor.editor.exporting") : t("dashboard.aiEditor.editor.exportBtn")}
        </Button>
        <Button variant="secondary" iconOnly onClick={onClose} aria-label={t("dashboard.aiEditor.drawer.close")} className="ml-1">✕</Button>
      </div>

      {/* ── Corps : lecteur | panneau ── */}
      <div className="grid min-h-0 flex-1" style={{ gridTemplateColumns: "1fr 320px" }}>
        {/* Scène */}
        <div className="flex min-h-0 flex-col items-center gap-3 overflow-hidden bg-canvas p-4">
          <PreviewStage
            ratio={ratio} items={stageItems} selected={stageSelected} playing={playing}
            onSelect={(id) => setSelIds(id ? [id] : [])}
            onBegin={onStageBegin} onMove={onStageMove} onResize={onStageResize} onWidth={onStageWidth} onEnd={onStageEnd}
            background={plan.background} screenRef={stageRef}
          >
            <div className="absolute inset-0" style={{ filter: filter || undefined }}>
              {/* blurFill : fond flouté derrière un plan « contain » */}
              {activeSeg?.fit === "blurFill" && activeMat?.analysis?.thumb && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={activeMat.analysis.thumb} alt="" className="absolute inset-0 h-full w-full object-cover" style={{ filter: "blur(28px)", transform: "scale(1.15)" }} />
              )}
              {/* Une <video> par matière vidéo — empilées, seule l'active est visible. */}
              {videoMatIds.map((matId) => (
                <video
                  key={matId}
                  ref={(el) => { if (el) videoEls.current.set(matId, el); else videoEls.current.delete(matId); }}
                  src={mediaUrl(matId)}
                  preload="auto"
                  playsInline
                  className="absolute inset-0 h-full w-full"
                  style={{
                    objectFit,
                    visibility: activeSeg?.materialId === matId && activeMat?.kind === "video" ? "visible" : "hidden",
                    transform: activeSeg?.materialId === matId ? transform || undefined : undefined,
                    zIndex: 1,
                  }}
                />
              ))}
              {/* Plan image */}
              {activeMat?.kind === "image" && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaUrl(activeMat.id)} alt="" className="absolute inset-0 h-full w-full" style={{ objectFit, transform: transform || undefined, zIndex: 1 }} />
              )}
            </div>
            {/* Incrustations du plan actif (statiques : cartes couleur + vignettes) */}
            {(activeSeg?.overlays ?? []).map((o, i) => {
              if ((o.startSec != null && localT < o.startSec) || (o.endSec != null && localT > o.endSec)) return null;
              const om = o.materialId ? mats.get(o.materialId) : undefined;
              const wPct = o.width ?? 40;
              const hPct = o.height ?? (o.shape === "circle" || o.shape === "square" ? wPct * (W / H) : wPct);
              return (
                <div
                  key={i}
                  className={`absolute overflow-hidden ${om ? "" : "bg-white"}`}
                  style={{
                    left: `${o.x ?? 0}%`, top: `${o.y ?? 0}%`, width: `${wPct}%`, height: `${hPct}%`,
                    background: !om && o.color ? o.color : undefined,
                    borderRadius: o.shape === "circle" ? "50%" : `${Math.round((o.borderRadius ?? 0) * stageScale)}px`,
                    opacity: o.opacity ?? 1,
                    zIndex: 2 + (o.zIndex ?? 0),
                  }}
                >
                  {om?.analysis?.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={om.analysis.thumb} alt="" draggable={false} className="h-full w-full object-cover" />
                  ) : om ? (
                    <div className="grid h-full w-full place-items-center bg-black/40 text-xs text-white/80">{om.kind === "audio" ? "🎵" : "🎬"}</div>
                  ) : null}
                </div>
              );
            })}
            {/* Textes : PNG rendus par le moteur */}
            <CaptionLayer
              captions={plan.captions ?? []}
              pngs={captionPngs}
              visible={(i) => { const c = plan.captions?.[i]; return !!c && tNow >= c.startSec && tNow <= c.endSec; }}
            />
          </PreviewStage>

          {/* Transport */}
          <div className="flex w-full max-w-[560px] items-center gap-3">
            <Button iconOnly onClick={playPause} className="shrink-0 !rounded-full" title={playing ? t("dashboard.aiEditor.editor.pause") : t("dashboard.aiEditor.editor.play")} aria-label={playing ? t("dashboard.aiEditor.editor.pause") : t("dashboard.aiEditor.editor.play")}>
              {playing ? "❚❚" : "▶"}
            </Button>
            <span className="w-[52px] shrink-0 text-right font-mono text-xs tabular-nums text-ink-muted">{fmt(tNow)}</span>
            <input
              type="range" min={0} max={Math.max(0.1, total)} step={0.05} value={Math.min(tNow, total)}
              onChange={(e) => seek(Number(e.target.value))}
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-line-strong accent-primary"
            />
            <span className="w-[52px] shrink-0 font-mono text-xs tabular-nums text-ink-muted">{fmt(total)}</span>
          </div>
        </div>

        {/* Panneau contextuel */}
        <aside className="min-h-0 overflow-y-auto border-l border-line bg-surface p-4">
          {selIds.length > 1 ? (
            <div className="space-y-3">
              <div className="text-sm font-bold text-ink">{t("editorKit.nSelected", { n: selIds.length })}</div>
              <p className="text-xs leading-relaxed text-ink-muted">{t("editorKit.multiHint")}</p>
              <Button variant="danger" onClick={deleteSelection}>{t("editorKit.deleteN", { n: selIds.length })}</Button>
            </div>
          ) : sel?.kind === "caption" && plan.captions?.[sel.idx] ? (
            <CaptionPanel
              c={plan.captions[sel.idx]} idx={sel.idx} total={total} mutate={mutate}
              onDelete={() => { mutate((d) => { d.captions?.splice(sel.idx, 1); }); setSel(null); }}
            />
          ) : sel?.kind === "segment" && plan.segments[sel.idx] ? (
            <SegmentPanel
              seg={plan.segments[sel.idx]} idx={sel.idx} count={plan.segments.length}
              mat={mats.get(plan.segments[sel.idx].materialId)} mutate={mutate}
              onMove={(dir) => {
                const j = sel.idx + dir;
                if (j < 0 || j >= plan.segments.length) return;
                mutate((d) => { const [x] = d.segments.splice(sel.idx, 1); d.segments.splice(j, 0, x); });
                setSel({ kind: "segment", idx: j });
              }}
              onDelete={() => {
                if (plan.segments.length <= 1) return;
                mutate((d) => { d.segments.splice(sel.idx, 1); });
                setSel(null);
              }}
            />
          ) : sel?.kind === "overlay" && plan.segments[sel.seg!]?.overlays?.[sel.idx] ? (
            <OverlayPanel
              o={plan.segments[sel.seg!].overlays![sel.idx]}
              set={(fn, key) => mutate((d) => { const o = d.segments[sel.seg!]?.overlays?.[sel.idx]; if (o) fn(o); }, key)}
              onDelete={deleteSelection}
            />
          ) : sel?.kind === "audio" ? (
            <AudioPanel plan={plan} materials={project.materials} total={total} mutate={mutate} onRemoved={() => setSel(null)} />
          ) : (
            <div className="text-xs leading-relaxed text-ink-muted">
              <div className="mb-2 text-sm font-bold text-ink">{t("dashboard.aiEditor.editor.hintTitle")}</div>
              {t("dashboard.aiEditor.editor.hintBody")}
              <div className="mt-4 rounded-card border border-line bg-subtle px-3 py-2.5 text-xs text-ink-muted">{t("dashboard.aiEditor.editor.freeNote")}</div>
            </div>
          )}
        </aside>
      </div>

      {/* ── Timeline ── */}
      <div className="shrink-0 border-t border-line bg-surface px-4 pb-3 pt-2">
        <TimelineEditor
          rows={tlRows} total={total} tNow={tNow} playing={playing}
          selection={selIds} onSelect={setSelIds} onSeek={seek} onAction={onTimelineAction}
          maxHeight={230}
          rowName={(r) => (r.kind === "main" ? "🎬" : r.kind === "audio" ? "🎵" : "💬")}
          toolbar={(
            <>
              <IconBtn onClick={undo} title={`${t("dashboard.aiEditor.editor.undo")} (⌘Z)`}>↩︎</IconBtn>
              <IconBtn onClick={redo} title={`${t("dashboard.aiEditor.editor.redo")} (⇧⌘Z)`}>↪︎</IconBtn>
              <span className="mx-1.5 h-4 w-px bg-line-strong" />
              <IconBtn onClick={() => cutSelection("both")} disabled={!cuttable.split} title={`${t("dashboard.aiEditor.editor.splitLbl")} (S)`}><SplitIcon /></IconBtn>
              <IconBtn onClick={() => cutSelection("right")} disabled={!cuttable.right} title={t("dashboard.aiEditor.editor.trimLeftLbl")}><SplitIcon side="left" /></IconBtn>
              <IconBtn onClick={() => cutSelection("left")} disabled={!cuttable.left} title={t("dashboard.aiEditor.editor.trimRightLbl")}><SplitIcon side="right" /></IconBtn>
              <IconBtn onClick={deleteSelection} disabled={!selIds.length} title={`${t("dashboard.aiEditor.editor.deleteSelLbl")} (⌫)`}>🗑</IconBtn>
            </>
          )}
        />
      </div>

      {/* Musique (élément audio hors écran) */}
      {plan.audio && <audio ref={musicEl} src={mediaUrl(plan.audio.materialId)} preload="auto" />}

      {/* ── Modale d'export ── */}
      {exportState && (
        <div role="dialog" aria-modal="true" className="absolute inset-0 z-[60] grid place-items-center bg-black/50 backdrop-blur-sm" onClick={() => { if (!("jobId" in exportState)) setExportState(null); }}>
          <div className="w-[440px] max-w-[92%] rounded-card border border-line bg-surface p-7 text-center shadow-2" onClick={(e) => e.stopPropagation()}>
            {"jobId" in exportState ? (
              <>
                <div className="mx-auto mb-4 h-9 w-9 animate-spin rounded-full border-[3px] border-primary border-t-transparent" />
                <div className="text-base font-bold text-ink">{exportState.queued ? t("dashboard.aiEditor.editor.queued") : t("dashboard.aiEditor.editor.rendering")}</div>
                {/* Chrono : le user voit que ça avance (le moteur coupe de
                    lui-même à 8 min avec un message clair). exportTick = tick 1 s. */}
                <div className="mt-1.5 font-mono text-sm tabular-nums text-ink-muted" data-tick={exportTick}>
                  {(() => { const s = Math.max(0, Math.floor((Date.now() - exportState.startedAt) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; })()}
                </div>
                <p className="mt-2 text-xs text-ink-muted">{t("dashboard.aiEditor.editor.renderNote")}</p>
                <Button
                  variant="secondary"
                  onClick={() => {
                    void fetch(`/api/ai-editor/edit?jobId=${encodeURIComponent(exportState.jobId)}`, { method: "DELETE" }).catch(() => {});
                    setExportState(null);
                  }}
                  className="mt-5"
               >
                  {t("dashboard.aiEditor.editor.cancelRender")}
                </Button>
              </>
            ) : "done" in exportState ? (
              <>
                <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-success/15 text-xl">✅</div>
                <div className="text-base font-bold text-ink">{t("dashboard.aiEditor.editor.done")}</div>
                <p className="mt-2 text-xs text-ink-muted">{t("dashboard.aiEditor.editor.doneNote")}</p>
                <div className="mt-5 flex justify-center gap-2.5">
                  <Button variant="secondary" onClick={() => setExportState(null)}>{t("dashboard.aiEditor.editor.keepEditing")}</Button>
                  <Button onClick={onClose}>{t("dashboard.aiEditor.editor.seeVariant")}</Button>
                </div>
              </>
            ) : (
              <>
                <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-danger/15 text-xl">⚠️</div>
                <div className="text-base font-bold text-ink">{t("dashboard.aiEditor.editor.exportError")}</div>
                <p className="mt-2 break-words text-xs text-ink-muted">{exportState.error}</p>
                <div className="mt-5 flex justify-center gap-2.5">
                  <Button variant="secondary" onClick={() => setExportState(null)}>{t("dashboard.aiEditor.drawer.close")}</Button>
                  <Button onClick={doExport}>{t("dashboard.aiEditor.editor.retry")}</Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </Overlay>
  );
}

/* ── Habillage plein écran ── */
// Échap ne ferme plus l'éditeur : il vide la sélection (guide §4.8) — la
// croix reste là pour fermer.
function Overlay({ children }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-subtle">
      {children}
    </div>
  );
}

/* ── Panneau CAPTION ── */
function CaptionPanel({ c, idx, total, mutate, onDelete }: {
  c: EditCaption; idx: number; total: number;
  mutate: (fn: (d: EditPlan) => void, key?: string) => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const set = (fn: (cc: EditCaption) => void, key?: string) => mutate((d) => { const cc = d.captions?.[idx]; if (cc) fn(cc); }, key);
  const hasSpans = Array.isArray(c.spans) && c.spans.length > 0;
  const hasWords = Array.isArray(c.words) && c.words.length > 0;

  return (
    <div className="space-y-2.5">
      <div className="text-sm font-bold text-ink">💬 {t("dashboard.aiEditor.editor.panelCaption")}</div>

      {c.counter ? (
        <p className="rounded-card border border-line bg-subtle px-2.5 py-2 text-xs text-ink-muted">{t("dashboard.aiEditor.editor.counterNote")}</p>
      ) : hasSpans ? (
        <Field label={t("dashboard.aiEditor.editor.text")}>
          <div className="space-y-1.5">
            {c.spans!.map((sp, si) => (
              <input
                key={si}
                value={sp.text}
                onChange={(e) => set((cc) => { if (cc.spans?.[si]) cc.spans[si].text = e.target.value; }, `span${idx}-${si}`)}
                className={inputCls}
                style={sp.color ? { color: sp.color } : undefined}
              />
            ))}
          </div>
          <p className="mt-1 text-xs text-ink-muted">{t("dashboard.aiEditor.editor.spanNote")}</p>
        </Field>
      ) : (
        <Field label={t("dashboard.aiEditor.editor.text")}>
          <textarea
            value={c.text}
            rows={Math.min(10, Math.max(2, (c.text ?? "").split("\n").length))}
            onChange={(e) => set((cc) => {
              cc.text = e.target.value;
              // Les timings mot-à-mot ne correspondent plus au nouveau texte :
              // on repasse en fondu simple plutôt que d'exporter un karaoké faux.
              if (Array.isArray(cc.words) && cc.words.length) { cc.words = undefined; if (cc.animation === "wordByWord" || cc.animation === "karaoke") cc.animation = "fade"; }
            }, `cap${idx}-text`)}
            className={`${inputCls} !h-auto resize-none py-1.5`}
          />
          {hasWords && <p className="mt-1 text-xs text-warning/90">{t("dashboard.aiEditor.editor.wordAnimNote")}</p>}
        </Field>
      )}

      {/* Apparence (police, fond, contour, ombre, néon, animations) : panneau
          PARTAGÉ avec l'éditeur de template Fast Edit. */}
      <TextStyleFields c={c} set={set} k={`cap${idx}`} />

      <div className="grid grid-cols-2 gap-2.5">
        <NumField label={t("dashboard.aiEditor.editor.from")} value={c.startSec} min={0} max={total} onChange={(v) => set((cc) => { cc.startSec = toFrame(clampSafe(v, 0, Math.min(cc.endSec - MIN_LEN, total))); }, `cap${idx}-start`)} />
        <NumField label={t("dashboard.aiEditor.editor.to")} value={c.endSec} min={0} max={total} onChange={(v) => set((cc) => { cc.endSec = toFrame(clampSafe(v, cc.startSec + MIN_LEN, total)); }, `cap${idx}-end`)} />
      </div>

      <Button variant="danger" fullWidth onClick={onDelete}>
        🗑 {t("dashboard.aiEditor.editor.deleteCaption")}
      </Button>
    </div>
  );
}

/* ── Panneau PLAN (segment) ── */
/* ── Panneau INCRUSTATION (image / carte posée sur un plan) ── */
function OverlayPanel({ o, set, onDelete }: { o: SegOverlay; set: (fn: (o: SegOverlay) => void, key?: string) => void; onDelete: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2.5">
      <div className="text-sm font-bold text-ink">🖼️ {t("editorKit.overlay")}</div>
      <p className="text-xs leading-relaxed text-ink-muted">{t("editorKit.overlayHint")}</p>
      <div className="grid grid-cols-2 gap-2">
        <NumField label={t("editorKit.posX")} value={o.x ?? 0} step={0.5} onChange={(v) => set((x) => { x.x = v; }, "ovx")} />
        <NumField label={t("editorKit.posY")} value={o.y ?? 0} step={0.5} onChange={(v) => set((x) => { x.y = v; }, "ovy")} />
        <NumField label={t("editorKit.width")} value={o.width ?? 40} step={0.5} min={3} max={200} onChange={(v) => set((x) => { x.width = clampN(v, 3, 200); }, "ovw")} />
        <NumField label={t("editorKit.opacity")} value={Math.round((o.opacity ?? 1) * 100)} step={5} min={0} max={100} onChange={(v) => set((x) => { x.opacity = clampN(v, 0, 100) / 100; }, "ovo")} />
      </div>
      <Button variant="danger" onClick={onDelete}>{t("editorKit.delete")}</Button>
    </div>
  );
}

function SegmentPanel({ seg, idx, count, mat, mutate, onMove, onDelete }: {
  seg: EditSegment; idx: number; count: number; mat?: Mat;
  mutate: (fn: (d: EditPlan) => void, key?: string) => void;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const set = (fn: (s: EditSegment) => void, key?: string) => mutate((d) => { const s = d.segments[idx]; if (s) fn(s); }, key);
  const matDur = mat?.analysis?.durationSec;
  const isVideo = mat?.kind === "video";
  const fx = segEffectCount(seg);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2.5">
        <div className="h-12 w-9 shrink-0 overflow-hidden rounded-field bg-black/30">
          {mat?.analysis?.thumb && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mat.analysis.thumb} alt="" className="h-full w-full object-cover" />
          )}
        </div>
        <div className="min-w-0">
          <div className="text-sm font-bold text-ink">🎬 {t("dashboard.aiEditor.editor.panelSegment", { n: idx + 1 })}</div>
          <div className="truncate text-xs text-ink-muted">{mat?.name}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <NumField
          label={t("dashboard.aiEditor.editor.trimStart")}
          value={seg.startSec ?? 0} min={0} max={matDur}
          onChange={(v) => set((s) => { s.startSec = clampN(v, 0, (s.endSec ?? matDur ?? v + 0.1) - 0.1); }, `seg${idx}-start`)}
        />
        <NumField
          label={t("dashboard.aiEditor.editor.trimEnd")}
          value={seg.endSec ?? matDur ?? 3} min={0} max={matDur}
          onChange={(v) => set((s) => { s.endSec = Math.max((s.startSec ?? 0) + 0.1, matDur != null ? Math.min(v, matDur) : v); }, `seg${idx}-end`)}
        />
      </div>
      {matDur != null && <p className="text-xs text-ink-muted">{t("dashboard.aiEditor.editor.matDur", { d: matDur.toFixed(1) })}</p>}

      {isVideo && (
        <Field label={t("dashboard.aiEditor.editor.speed")}>
          <select
            value={String(seg.speed ?? 1)}
            onChange={(e) => set((s) => { s.speed = Number(e.target.value); s.speedRamp = undefined; })}
            className={inputCls}
         >
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((v) => <option key={v} value={v}>{v}×</option>)}
            {seg.speed != null && ![0.5, 0.75, 1, 1.25, 1.5, 2].includes(seg.speed) && <option value={seg.speed}>{seg.speed}×</option>}
          </select>
        </Field>
      )}

      {isVideo && (
        <Field label={t("dashboard.aiEditor.editor.volume")}>
          <div className="flex items-center gap-2.5">
            <input
              type="range" min={0} max={2} step={0.05}
              value={seg.mute ? 0 : seg.volume ?? 1}
              onChange={(e) => set((s) => { const v = Number(e.target.value); s.volume = v; s.mute = v === 0; }, `seg${idx}-vol`)}
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-line-strong accent-primary"
            />
            <button
              onClick={() => set((s) => { s.mute = !s.mute; })}
              className={`shrink-0 rounded-field border px-2 py-1 text-xs ${seg.mute ? "border-danger/50 bg-danger/10 text-danger" : "border-line bg-surface text-ink-muted"}`}
              title={t("dashboard.aiEditor.editor.muteLbl")}
           >
              {seg.mute ? "🔇" : "🔊"}
            </button>
          </div>
        </Field>
      )}

      {(seg.transition && seg.transition !== "cut") || fx > 0 ? (
        <p className="rounded-card border border-line bg-subtle px-2.5 py-2 text-xs leading-relaxed text-ink-muted">
          {seg.transition && seg.transition !== "cut" ? `${t("dashboard.aiEditor.editor.transitionChip")} : ${seg.transition}. ` : ""}
          {fx > 0 ? t("dashboard.aiEditor.editor.effectsNote", { n: fx }) : ""}
        </p>
      ) : null}

      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => onMove(-1)} disabled={idx === 0} className="flex-1">← {t("dashboard.aiEditor.editor.moveLeft")}</Button>
        <Button variant="secondary" onClick={() => onMove(1)} disabled={idx === count - 1} className="flex-1">{t("dashboard.aiEditor.editor.moveRight")} →</Button>
      </div>
      <Button variant="danger" fullWidth onClick={onDelete} disabled={count <= 1}>
        🗑 {t("dashboard.aiEditor.editor.deleteSegment")}
      </Button>
    </div>
  );
}

/* ── Panneau MUSIQUE ── */
function AudioPanel({ plan, materials, total, mutate, onRemoved }: {
  plan: EditPlan; materials: Mat[]; total: number;
  mutate: (fn: (d: EditPlan) => void, key?: string) => void;
  onRemoved: () => void;
}) {
  const { t } = useTranslation();
  const candidates = materials.filter((m) => m.kind === "audio" || m.kind === "video");
  const a = plan.audio;

  return (
    <div className="space-y-2.5">
      <div className="text-sm font-bold text-ink">🎵 {t("dashboard.aiEditor.editor.panelAudio")}</div>

      {!a ? (
        <>
          <p className="text-xs text-ink-muted">{t("dashboard.aiEditor.editor.noMusic")}</p>
          <Field label={t("dashboard.aiEditor.editor.addMusic")}>
            <select
              value=""
              onChange={(e) => { if (e.target.value) mutate((d) => { d.audio = { materialId: e.target.value, mode: "mix", volume: 0.8, duck: true }; }); }}
              className={inputCls}
           >
              <option value="">—</option>
              {candidates.map((m) => <option key={m.id} value={m.id}>{m.kind === "audio" ? "🎵" : "🎬"} {m.name}</option>)}
            </select>
          </Field>
        </>
      ) : (
        <>
          <Field label={t("dashboard.aiEditor.editor.music")}>
            <select
              value={a.materialId}
              onChange={(e) => mutate((d) => { if (d.audio) d.audio.materialId = e.target.value; })}
              className={inputCls}
           >
              {candidates.map((m) => <option key={m.id} value={m.id}>{m.kind === "audio" ? "🎵" : "🎬"} {m.name}</option>)}
            </select>
          </Field>
          <Field label={t("dashboard.aiEditor.editor.volume")}>
            <input
              type="range" min={0} max={2} step={0.05} value={a.volume ?? 1}
              onChange={(e) => mutate((d) => { if (d.audio) d.audio.volume = Number(e.target.value); }, "audio-vol")}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-line-strong accent-primary"
            />
          </Field>
          <NumField
            label={t("dashboard.aiEditor.editor.musicEnd")}
            value={a.endSec ?? total} min={1} max={total}
            onChange={(v) => mutate((d) => { if (d.audio) d.audio.endSec = v >= total - 0.05 ? undefined : clampN(v, 1, total); }, "audio-end")}
          />
          <Field label={t("dashboard.aiEditor.editor.modeLbl")}>
            <div className="flex gap-1.5">
              {(["mix", "replace"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => mutate((d) => { if (d.audio) d.audio.mode = m; })}
                  className={`flex-1 rounded-control border px-2 py-1.5 text-xs font-semibold transition ${(a.mode ?? "mix") === m ? "border-primary bg-primary/10 text-primary" : "border-line bg-surface text-ink-muted hover:text-ink"}`}
               >
                  {m === "mix" ? t("dashboard.aiEditor.editor.modeMix") : t("dashboard.aiEditor.editor.modeReplace")}
                </button>
              ))}
            </div>
          </Field>
          <Button
            variant="danger"
            fullWidth
            onClick={() => { mutate((d) => { d.audio = undefined; }); onRemoved(); }}
         >
            🗑 {t("dashboard.aiEditor.editor.removeMusic")}
          </Button>
        </>
      )}
    </div>
  );
}
