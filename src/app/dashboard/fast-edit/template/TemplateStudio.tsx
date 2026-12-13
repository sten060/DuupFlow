"use client";

// ── FAST EDIT · ÉDITEUR DE TEMPLATE (plein écran) ────────────────────────────
// Bâti sur la boîte à outils PARTAGÉE avec l'éditeur manuel de l'Éditeur IA
// (src/app/dashboard/components/editor-kit) : textes rasterisés par le moteur
// (pixel-perfect), glisser / redimensionner à la souris, timeline zoomable
// avec règle et poignées de rognage, panneau de style des textes.
//
// Ce qui est propre au template :
//   · une VIDÉO D'EXEMPLE (la sienne, ou la démo) — le template ne la modifie
//     pas : il ne contient que des éléments posés par-dessus ;
//   · l'ANCRAGE de chaque élément (depuis le début / jusqu'à la fin / toute
//     la vidéo), pour s'adapter à la durée de chaque rush du montage en série ;
//   · les TEXTES VARIABLES (nommés) remplis au moment de générer ;
//   · les sous-titres (prévisualisés avec un texte d'exemple : la vraie voix
//     est transcrite au rendu), les images / logos, le hook d'ouverture.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createPortal } from "react-dom";
import { useTranslation } from "@/lib/i18n/context";
import { Badge, Button, Input } from "@/components/ui";
import type { EditCaption, OverlayAnim } from "@/lib/ai-editor/plan-types";
import {
  HOOKS, HOOK_SECONDS, DEMO_DURATION, TPL_LIMITS, resolveWindow, anchorFromWindow, subtitleCaptions, normalizeDoc,
  newId, newText, newSubtitles,
  type TemplateDoc, type TplElement, type TplText, type TplSubs, type TplImage, type Anchor, type AnchorMode, type Hook, type Word, type SubMode,
} from "@/lib/fast-edit/template-doc";
import { FAST_EDIT_TEMPLATES } from "@/lib/fast-edit/templates";
import { clampN, fmt, useCaptionPngs, captionBox, wrapFromBox, clampWrap } from "../../components/editor-kit/core";
import { PreviewStage, CaptionLayer, type StageItem } from "../../components/editor-kit/Stage";
import { TimelineEditor, type Row, type TimelineAction } from "../../components/editor-kit/Timeline";
import { useEditorKeys } from "../../components/editor-kit/keys";
import { toFrame, MIN_LEN } from "../../components/editor-kit/timeline-model";
import { TextStyleFields } from "../../components/editor-kit/TextStyleFields";
import { Field, NumField, inputCls, ToggleBtn } from "../../components/editor-kit/controls";
import { HookLayer, hookShake } from "../../videos/simple/TextOverlaySection";

export const DRAFT_KEY = "duup_fe_template_draft";
const DEMO_SRC = "/fast-edit/demo.mp4";
const EMPTY: TemplateDoc = { v: 2, hook: null, elements: [] };
const ANIMS: OverlayAnim[] = ["none", "fade", "pop", "slideUp", "slideDown", "slideLeft", "slideRight"];

/* Sous-titres d'aperçu : une phrase d'exemple qui défile sur toute la vidéo
   (la vraie voix de chaque rush est transcrite au moment du rendu). */
function sampleWords(sentence: string, D: number): Word[] {
  const ws = sentence.split(/\s+/).filter(Boolean);
  const out: Word[] = [];
  let t = 0.15;
  while (t < D - 0.3) {
    for (const w of ws) {
      if (t > D - 0.3) break;
      out.push({ text: w, startSec: t, endSec: t + 0.36 });
      t += 0.4;
    }
    t += 0.5;
  }
  return out;
}
/** Bloc de sous-titre affiché à l'instant t (karaoké : mot actif coloré). */
function subFrame(el: TplSubs, c: EditCaption, t: number): EditCaption {
  const words = c.words ?? [];
  const k = Math.max(0, words.findIndex((w) => t >= w.start && t < w.end + 0.04));
  const base: EditCaption = { ...c, words: undefined, animation: undefined };
  if (el.mode === "karaoke" && words.length) {
    return { ...base, text: words.map((w) => w.text).join(" "), spans: words.map((w, i) => ({ text: w.text, color: i === k ? (el.style.highlightColor ?? "#facc15") : undefined })) };
  }
  if (el.mode === "wordByWord" && words.length) return { ...base, text: words.slice(0, k + 1).map((w) => w.text).join(" ") };
  return base;
}

export default function TemplateStudio() {
  const { t } = useTranslation();
  const router = useRouter();
  const sp = useSearchParams();
  const editId = sp.get("id");

  const [name, setName] = useState("");
  const [doc, setDoc] = useState<TemplateDoc>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  // Sélection multiple (timeline : Maj/⌘-clic, rectangle) — le DERNIER est
  // celui du panneau de droite.
  const [selIds, setSelIds] = useState<string[]>([]);
  const sel = selIds[selIds.length - 1] ?? null;
  const setSel = useCallback((id: string | null) => setSelIds(id ? [id] : []), []);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  /* ── Chargement : modifier / dupliquer / brouillon / nouveau ── */
  useEffect(() => {
    let dead = false;
    const fresh = (d: TemplateDoc): TemplateDoc => ({ ...d, thumb: undefined, elements: d.elements.map((e) => ({ ...structuredClone(e), id: newId() })) });
    (async () => {
      try {
        const from = sp.get("from");
        if (editId) {
          const r = await fetch(`/api/fast-edit/templates/${editId}`).then((x) => x.json());
          if (!r?.item?.mine) throw new Error(t("fastEdit.studio.notFound"));
          if (!dead) { setName(r.item.name); setDoc(r.item.overlay); }
        } else if (from) {
          const base = FAST_EDIT_TEMPLATES.find((x) => x.id === from);
          if (base) { if (!dead) { setName(`${t(`fastEdit.tpl.${base.id}`)} — ${t("fastEdit.studio.copy")}`); setDoc(fresh(base.doc)); } }
          else {
            const r = await fetch(`/api/fast-edit/templates/${from}`).then((x) => x.json());
            if (!r?.item) throw new Error(t("fastEdit.studio.notFound"));
            if (!dead) { setName(`${r.item.name} — ${t("fastEdit.studio.copy")}`); setDoc(fresh(r.item.overlay)); }
          }
        } else if (sp.get("draft")) {
          const raw = sessionStorage.getItem(DRAFT_KEY);
          const d = raw ? JSON.parse(raw) : null;
          const nd = normalizeDoc(d?.doc);
          if (!dead && nd) { setName(String(d?.name ?? "")); setDoc(nd); }
        } else if (!dead) {
          // Nouveau : on part d'une caption variable + des sous-titres.
          setDoc({ v: 2, hook: null, elements: [newText({}, "Caption"), newSubtitles()] });
        }
      } catch (e) {
        if (!dead) setLoadErr((e as Error).message || t("fastEdit.errSave"));
      } finally {
        if (!dead) setLoading(false);
      }
    })();
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── « Tu es sûr de vouloir quitter ? » : modifications non enregistrées ──
   * Repère = l'état juste après le chargement. Trois sorties surveillées :
   * un lien de l'app (fenêtre DuupFlow), le bouton retour du navigateur et
   * la fermeture / le rechargement de l'onglet (message du navigateur). */
  const snap = (n: string, d: TemplateDoc) => JSON.stringify([n.trim(), d.hook, d.elements]);
  const baseline = useRef<string | null>(null);
  const leaving = useRef(false); // enregistré ou sortie confirmée : plus de garde
  const dirty = useRef(false);
  useEffect(() => { if (!loading && baseline.current === null) baseline.current = snap(name, doc); }, [loading]); // eslint-disable-line react-hooks/exhaustive-deps
  dirty.current = !leaving.current && baseline.current !== null && snap(name, doc) !== baseline.current;
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => { if (dirty.current) { e.preventDefault(); e.returnValue = ""; } };
    const onClick = (e: MouseEvent) => {
      if (!dirty.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaveTo(url.pathname + url.search + url.hash);
    };
    // Retour du navigateur : une entrée « garde » au-dessus de la page.
    history.pushState(history.state, "", location.href);
    const onPop = () => {
      if (!dirty.current || window.confirm(t("fastEdit.studio.leaveConfirm"))) { leaving.current = true; history.back(); return; }
      history.pushState(history.state, "", location.href);
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
    };
  }, [t]);

  /* ── Historique (annuler / refaire) : chaque geste = une entrée ── */
  const hist = useRef<{ stack: TemplateDoc[]; idx: number; key: string; at: number }>({ stack: [], idx: -1, key: "", at: 0 });
  useEffect(() => { if (!loading && hist.current.idx < 0) hist.current = { stack: [structuredClone(doc)], idx: 0, key: "", at: 0 }; }, [loading, doc]);
  const mutate = useCallback((fn: (d: TemplateDoc) => void, key = "") => {
    setDoc((prev) => {
      const next = structuredClone(prev);
      fn(next);
      const h = hist.current;
      const now = Date.now();
      h.stack = h.stack.slice(0, h.idx + 1);
      if (key && key === h.key && now - h.at < 1500) h.stack[h.idx] = structuredClone(next);
      else { h.stack.push(structuredClone(next)); h.idx++; if (h.stack.length > 100) { h.stack.shift(); h.idx--; } }
      h.key = key; h.at = now;
      return next;
    });
  }, []);
  const undo = () => { const h = hist.current; if (h.idx > 0) { h.idx--; h.key = ""; setDoc(structuredClone(h.stack[h.idx])); } };
  const redo = () => { const h = hist.current; if (h.idx < h.stack.length - 1) { h.idx++; h.key = ""; setDoc(structuredClone(h.stack[h.idx])); } };
  const setEl = (id: string, fn: (e: TplElement) => void, key = "") => mutate((d) => { const e = d.elements.find((x) => x.id === id); if (e) fn(e); }, key);

  /* ── Vidéo d'exemple + horloge ── */
  const [sample, setSample] = useState<{ url: string; name: string | null }>({ url: DEMO_SRC, name: null });
  const [D, setD] = useState(DEMO_DURATION);
  const [tNow, setTNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sampleInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (sample.url.startsWith("blob:")) URL.revokeObjectURL(sample.url); }, [sample.url]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v) setTNow(v.currentTime);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  const seek = useCallback((tt: number) => {
    const v = videoRef.current;
    const x = clampN(tt, 0, D);
    if (v) v.currentTime = x;
    setTNow(x);
  }, [D]);
  const playPause = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) { if (v.currentTime >= D - 0.05) v.currentTime = 0; void v.play(); setPlaying(true); } else { v.pause(); setPlaying(false); }
  }, [D]);

  /* ── Éléments → textes affichés sur la scène ── */
  const subWords = useMemo(() => sampleWords(t("fastEdit.studio.sampleSub"), D), [t, D]);
  const capEls = doc.elements.filter((e): e is TplText | TplSubs => e.kind !== "image");
  const subChunks = useMemo(() => new Map(capEls.filter((e): e is TplSubs => e.kind === "subtitles").map((e) => [e.id, subtitleCaptions(e, subWords, resolveWindow(e.anchor, D))])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(capEls), subWords, D]);
  const stageCaps: EditCaption[] = capEls.map((e) => {
    const [s, en] = resolveWindow(e.anchor, D);
    if (e.kind === "text") return { ...e.style, text: e.style.text || " ", startSec: s, endSec: en };
    const chunks = subChunks.get(e.id) ?? [];
    const cur = chunks.find((c) => tNow >= c.startSec && tNow < c.endSec) ?? chunks[0];
    return cur ? subFrame(e, cur, tNow) : { ...e.style, text: "…", startSec: s, endSec: en };
  });
  const prefetch = useMemo(() => capEls.flatMap((e) => (e.kind === "subtitles"
    ? (subChunks.get(e.id) ?? []).flatMap((c) => (c.words ?? []).map((w) => subFrame(e, c, w.start + 0.01)))
    : [])),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [subChunks]);
  const pngs = useCaptionPngs(stageCaps, "9:16", prefetch);
  const visibleCap = (i: number) => {
    const e = capEls[i];
    if (!e) return false;
    if (e.kind === "subtitles") return (subChunks.get(e.id) ?? []).some((c) => tNow >= c.startSec && tNow < c.endSec);
    const [s, en] = resolveWindow(e.anchor, D);
    return tNow >= s && tNow <= en;
  };

  /* ── Images / logos ── */
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const addImage = async (f: File | undefined) => {
    if (!f) return;
    const n = doc.elements.filter((e) => e.kind === "image").length;
    if (n >= TPL_LIMITS.images) { setErr(t("fastEdit.studio.maxImages", { n: TPL_LIMITS.images })); return; }
    const url = URL.createObjectURL(f);
    try {
      const img = await new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
      // Réduite à 600 px max (WebP) : un logo n'a pas besoin de plus, et le
      // template reste léger à charger dans les bibliothèques.
      const k = Math.min(1, 600 / Math.max(img.width, img.height));
      const cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k));
      cv.getContext("2d")!.drawImage(img, 0, 0, cv.width, cv.height);
      let src = cv.toDataURL("image/webp", 0.86);
      if (!src.startsWith("data:image/webp")) src = cv.toDataURL("image/png");
      if (src.length > TPL_LIMITS.imageBytes * 1.37) { setErr(t("fastEdit.studio.imageTooBig")); return; }
      const el: TplImage = { id: newId(), kind: "image", anchor: { mode: "full", offset: 0, duration: D }, src, x: 35, y: 8, width: 30, aspect: cv.width / cv.height };
      mutate((d) => { d.elements.push(el); });
      setSel(el.id);
    } catch { setErr(t("fastEdit.studio.imageErr")); } finally { URL.revokeObjectURL(url); }
  };
  /* ── Gestes sur l'APERÇU : relatifs à l'état du début du geste (pas d'erreur
     cumulée), une clé de fusion par geste = une seule annulation. ── */
  const gesture = useRef<{ key: string; doc: TemplateDoc; wrap0?: number } | null>(null);
  const gestureN = useRef(0);
  const onStageBegin = (id: string, kind: "move" | "resize" | "width") => {
    gestureN.current++;
    const i = capEls.findIndex((e) => e.id === id);
    const wrap0 = kind === "width" && i >= 0 && stageCaps[i] ? wrapFromBox(stageCaps[i], captionBox(stageCaps[i], pngs[i], 9 / 16).w) : undefined;
    gesture.current = { key: `stage${gestureN.current}`, doc: structuredClone(doc), wrap0 };
  };
  const onStageWidth = (id: string, f: number) => {
    const g = gesture.current;
    if (!g || g.wrap0 == null) return;
    setEl(id, (x) => { if (x.kind !== "image") x.style.wrapWidth = clampWrap(g.wrap0! * f); }, g.key);
  };
  const onStageMove = (id: string, dx: number, dy: number) => {
    const g = gesture.current;
    const e0 = g?.doc.elements.find((x) => x.id === id);
    if (!g || !e0) return;
    setEl(id, (x) => {
      if (x.kind === "image" && e0.kind === "image") { x.x = Math.round((e0.x + dx * 100) * 10) / 10; x.y = Math.round((e0.y + dy * 100) * 10) / 10; }
      else if (x.kind !== "image" && e0.kind !== "image") {
        x.style.x = Math.round(clampN((e0.style.x ?? 50) + dx * 100, 0, 100) * 10) / 10;
        x.style.y = Math.round(clampN((e0.style.y ?? 50) + dy * 100, 0, 100) * 10) / 10;
      }
    }, g.key);
  };
  const onStageResize = (id: string, f: number) => {
    const g = gesture.current;
    const e0 = g?.doc.elements.find((x) => x.id === id);
    if (!g || !e0) return;
    setEl(id, (x) => {
      if (x.kind === "image" && e0.kind === "image") {
        const w = clampN(e0.width * f, 4, 100);
        const hk = (9 / 16) / e0.aspect; // hauteur % = largeur % × ratio cadre / ratio image
        x.width = Math.round(w * 10) / 10;
        x.x = Math.round((e0.x + (e0.width - w) / 2) * 10) / 10;
        x.y = Math.round((e0.y + ((e0.width - w) * hk) / 2) * 10) / 10;
      } else if (x.kind !== "image" && e0.kind !== "image") {
        x.style.fontSize = Math.round(clampN((e0.style.fontSize ?? 70) * f, 20, 400));
      }
    }, g.key);
  };

  /* ── Ajout / suppression / ordre ── */
  const add = (el: TplElement) => {
    if (el.kind !== "image" && doc.elements.filter((x) => x.kind !== "image").length >= TPL_LIMITS.texts) { setErr(t("fastEdit.studio.maxTexts", { n: TPL_LIMITS.texts })); return; }
    if (doc.elements.length >= TPL_LIMITS.elements) { setErr(t("fastEdit.studio.maxElements", { n: TPL_LIMITS.elements })); return; }
    if (el.kind !== "subtitles" && el.anchor.mode === "start") el.anchor = { ...el.anchor, offset: Math.round(clampN(tNow, 0, Math.max(0, D - 1)) * 10) / 10 };
    mutate((d) => { d.elements.push(el); });
    setSel(el.id);
  };
  const remove = useCallback((id: string) => { mutate((d) => { d.elements = d.elements.filter((x) => x.id !== id); }); setSel(null); }, [mutate, setSel]);
  const removeSelected = () => { if (!selIds.length) return; mutate((d) => { d.elements = d.elements.filter((x) => !selIds.includes(x.id)); }); setSelIds([]); };
  const move = (id: string, dir: -1 | 1) => mutate((d) => {
    const i = d.elements.findIndex((x) => x.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= d.elements.length) return;
    [d.elements[i], d.elements[j]] = [d.elements[j], d.elements[i]];
  });

  /* ── Timeline : les gestes arrivent en ACTIONS au relâchement. Un élément
     garde son ancrage ; « toute la vidéo » qu'on déplace ou rogne devient
     « depuis le début » (ou « jusqu'à la fin » si on rogne son début). ── */
  const shiftWindow = (x: TplElement, s: number, en: number, trimmedStart: boolean) => {
    const am: AnchorMode = x.anchor.mode === "full" ? (trimmedStart ? "end" : "start") : x.anchor.mode;
    x.anchor = anchorFromWindow(am, toFrame(s), toFrame(en), D);
  };
  const onTimelineAction = (a: TimelineAction): string | null => {
    if (a.kind === "trim") {
      const el = doc.elements.find((x) => x.id === a.id);
      if (!el) return null;
      const [s0, e0] = resolveWindow(el.anchor, D);
      mutate((d) => {
        const x = d.elements.find((y) => y.id === a.id);
        if (!x) return;
        if (a.edge === "start") shiftWindow(x, clampN(a.value, 0, e0 - MIN_LEN), e0, true);
        else shiftWindow(x, s0, clampN(a.value, s0 + MIN_LEN, D), false);
      });
      return null;
    }
    if (a.kind !== "move") return null;
    const wins = a.ids.map((id) => ({ id, w: (() => { const el = doc.elements.find((x) => x.id === id); return el ? resolveWindow(el.anchor, D) : null; })() }));
    if (wins.some(({ w }) => w && w[1] + a.delta > D + 0.01)) return t("editorKit.errPastEnd");
    mutate((d) => {
      for (const { id, w } of wins) {
        const x = d.elements.find((y) => y.id === id);
        if (x && w) shiftWindow(x, Math.max(0, w[0] + a.delta), w[1] + a.delta, false);
      }
    });
    return null;
  };

  useEditorKeys({
    playPause, undo, redo,
    remove: removeSelected,
    clear: () => setSelIds([]),
    selectAll: () => setSelIds(doc.elements.filter((e) => e.kind !== "subtitles").map((e) => e.id)),
    nudge: (sec) => {
      if (!selIds.length) return false;
      const wins = selIds.map((id) => { const el = doc.elements.find((x) => x.id === id); return el ? resolveWindow(el.anchor, D) : null; });
      if (wins.some((w) => w && (w[0] + sec < 0 || w[1] + sec > D + 0.01))) return true;
      mutate((d) => { selIds.forEach((id, i) => { const x = d.elements.find((y) => y.id === id); const w = wins[i]; if (x && w) shiftWindow(x, w[0] + sec, w[1] + sec, false); }); }, "nudge");
      return true;
    },
    seekBy: (sec) => seek(tNow + sec),
  });

  /* ── Enregistrement (+ vignette : image de la vidéo + images posées) ── */
  const makeThumb = async (): Promise<string | undefined> => {
    try {
      const cv = document.createElement("canvas");
      cv.width = 270; cv.height = 480;
      const g = cv.getContext("2d")!;
      const v = videoRef.current;
      if (v && v.videoWidth) {
        const k = Math.max(cv.width / v.videoWidth, cv.height / v.videoHeight); // cover
        const w = v.videoWidth * k, h = v.videoHeight * k;
        g.drawImage(v, (cv.width - w) / 2, (cv.height - h) / 2, w, h);
      } else { g.fillStyle = "#312e81"; g.fillRect(0, 0, cv.width, cv.height); }
      for (const el of doc.elements) {
        if (el.kind !== "image") continue;
        const img = await new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = el.src; });
        const w = (el.width / 100) * cv.width;
        g.globalAlpha = el.opacity ?? 1;
        g.drawImage(img, (el.x / 100) * cv.width, (el.y / 100) * cv.height, w, w / el.aspect);
        g.globalAlpha = 1;
      }
      return cv.toDataURL("image/jpeg", 0.72);
    } catch { return undefined; }
  };
  const save = async () => {
    setErr(null);
    if (!name.trim()) { setErr(t("fastEdit.ed.needName")); return; }
    const clean = normalizeDoc({ ...doc, base: D }); // durée de la timeline de montage (repli des ancrages au rendu)
    if (!clean) { setErr(t("fastEdit.ed.needContent")); return; }
    setSaving(true);
    const thumb = await makeThumb();
    const body = JSON.stringify({ name: name.trim(), overlay: { ...clean, thumb } });
    const r = await fetch(editId ? `/api/fast-edit/templates/${editId}` : "/api/fast-edit/templates", {
      method: editId ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body,
    }).catch(() => null);
    setSaving(false);
    if (!r?.ok) {
      const code = r ? (await r.json().catch(() => ({})))?.code : null;
      setErr(t(code === "LIMIT" ? "fastEdit.errLimit" : r?.status === 503 ? "fastEdit.errUnavailable" : "fastEdit.errSave"));
      return;
    }
    sessionStorage.removeItem(DRAFT_KEY);
    leaving.current = true; dirty.current = false;
    router.push("/dashboard/fast-edit?tab=mine");
  };

  const selEl = doc.elements.find((x) => x.id === sel) ?? null;
  const hook = doc.hook;
  const hookT = tNow; // le hook se joue à l'ouverture de la vidéo

  /* Éléments attrapables sur l'aperçu (du plus haut au plus bas) et pistes. */
  const stageItems: StageItem[] = [];
  capEls.forEach((e, i) => { if (visibleCap(i)) stageItems.push({ id: e.id, kind: "text", widthHandle: true, ...captionBox(stageCaps[i], pngs[i], 9 / 16) }); });
  doc.elements.forEach((el) => {
    if (el.kind !== "image") return;
    const [s, en] = resolveWindow(el.anchor, D);
    if (tNow < s || tNow > en) return;
    const w = el.width / 100, h = (el.shape === "circle" ? el.width * (9 / 16) : (el.width * (9 / 16)) / el.aspect) / 100;
    stageItems.push({ id: el.id, kind: "media", cx: el.x / 100 + w / 2, cy: el.y / 100 + h / 2, w, h });
  });
  stageItems.reverse(); // les derniers éléments sont dessinés au-dessus

  const tlRows: Row[] = [
    ...(hook ? [{ id: "hook", kind: "static" as const, clips: [{ id: "hook", start: 0, end: Math.min(D, HOOK_SECONDS[hook]), label: `✨ ${t(`textOverlay.hook_${hook}`)}`, tone: "hook" as const, move: false as const }] }] : []),
    ...[...doc.elements].reverse().map((el): Row => {
      const [s, en] = resolveWindow(el.anchor, D);
      return {
        id: el.id, kind: "static", height: 30,
        clips: [{
          id: el.id, start: s, end: en, label: elementLabel(el, t),
          tone: el.kind === "image" ? "media" : el.kind === "subtitles" ? "subs" : el.variable ? "variable" : "text",
          move: "free", trimStart: true, trimEnd: true, maxEnd: D, noMarquee: el.kind === "subtitles",
        }],
      };
    }),
  ];

  if (loading) return <Shell><p className="m-auto text-sm text-ink-muted">{t("fastEdit.loading")}</p></Shell>;
  if (loadErr) return <Shell><div className="m-auto text-center"><p className="text-sm text-danger">{loadErr}</p><Button variant="secondary" href="/dashboard/fast-edit" className="mt-4">{t("fastEdit.studio.back")}</Button></div></Shell>;

  return (
    <Shell>
      {leaveTo && createPortal(
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="fe-leave-title">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setLeaveTo(null)} />
          <div className="relative w-full max-w-xl rounded-card border border-line bg-surface p-8 shadow-2">
            <h2 id="fe-leave-title" className="text-xl font-bold text-ink">{t("fastEdit.studio.leaveTitle")}</h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">{t("fastEdit.studio.leaveBody")}</p>
            <div className="mt-8 flex flex-wrap justify-end gap-2">
              <Button variant="danger" onClick={() => { const to = leaveTo; leaving.current = true; dirty.current = false; setLeaveTo(null); router.push(to); }}>{t("fastEdit.studio.leaveYes")}</Button>
              <Button onClick={() => setLeaveTo(null)}>{t("fastEdit.studio.leaveNo")}</Button>
            </div>
          </div>
        </div>,
        document.body,
      )}
      {/* En-tête */}
      <header className="flex flex-wrap items-center gap-2 border-b border-line bg-surface px-4 py-2.5">
        <Button variant="secondary" href="/dashboard/fast-edit">← {t("fastEdit.studio.back")}</Button>
        <Input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={t("fastEdit.ed.namePh")} aria-label={t("fastEdit.ed.name")} className="w-64" />
        <Badge variant="accent">{t("fastEdit.newBadge")}</Badge>
        <div className="mx-2 h-6 w-px bg-line" />
        <Button variant="secondary" onClick={() => add(newText())}>＋ {t("fastEdit.studio.addText")}</Button>
        <Button variant="secondary" onClick={() => {
          // Nom de champ UNIQUE (« Caption », puis « Caption 2 », « Caption 3 »…) :
          // il sert d'étiquette au moment de remplir le montage en série.
          const taken = new Set(doc.elements.flatMap((e) => (e.kind === "text" && e.variable ? [e.variable.name] : [])));
          let name = "Caption", n = 2;
          while (taken.has(name)) name = `Caption ${n++}`;
          add(newText({}, name));
        }}>＋ {t("fastEdit.studio.addVariable")}</Button>
        <Button variant="secondary" onClick={() => add(newSubtitles())} disabled={doc.elements.some((e) => e.kind === "subtitles")}>＋ {t("fastEdit.studio.addSubs")}</Button>
        <Button variant="secondary" onClick={() => imageInput.current?.click()}>＋ {t("fastEdit.studio.addImage")}</Button>
        <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(e) => { void addImage(e.target.files?.[0]); e.target.value = ""; }} />
        <div className="ml-auto flex items-center gap-2">
          <Button variant="secondary" iconOnly onClick={undo} title={t("fastEdit.studio.undo")} aria-label={t("fastEdit.studio.undo")}>↩︎</Button>
          <Button variant="secondary" iconOnly onClick={redo} title={t("fastEdit.studio.redo")} aria-label={t("fastEdit.studio.redo")}>↪︎</Button>
          <Button onClick={save} disabled={saving}>{saving ? t("fastEdit.ed.saving") : t("fastEdit.studio.save")}</Button>
        </div>
      </header>
      {err && <p className="border-b border-line bg-danger/10 px-4 py-1.5 text-xs font-medium text-danger">{err}</p>}

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_340px]">
        {/* Scène */}
        <div className="flex min-h-0 flex-col items-center gap-3 p-4">
          <PreviewStage
            ratio={9 / 16} items={stageItems} selected={sel} playing={playing}
            onSelect={setSel} onBegin={onStageBegin} onMove={onStageMove} onResize={onStageResize} onWidth={onStageWidth} onEnd={() => { gesture.current = null; }}
            screenRef={stageRef}
          >
            <video
              ref={videoRef} src={sample.url} playsInline preload="auto"
              onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setD(Math.round(d * 100) / 100); }}
              onEnded={() => setPlaying(false)}
              className="absolute inset-0 h-full w-full object-cover"
              style={hookShake(hook, hookT)}
            />
            {doc.elements.map((el) => {
              if (el.kind !== "image") return null;
              const [s, en] = resolveWindow(el.anchor, D);
              if (tNow < s || tNow > en) return null;
              return (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={el.id} src={el.src} alt="" draggable={false} className="pointer-events-none absolute block"
                  style={{ left: `${el.x}%`, top: `${el.y}%`, width: `${el.width}%`, zIndex: 20, opacity: el.opacity ?? 1, borderRadius: el.shape === "circle" ? "50%" : el.borderRadius ? `${el.borderRadius / 10}%` : undefined, aspectRatio: el.shape === "circle" ? "1 / 1" : undefined, objectFit: "cover" }} />
              );
            })}
            <CaptionLayer captions={stageCaps} pngs={pngs} visible={visibleCap} />
            {hook && <HookLayer effect={hook} time={hookT} />}
          </PreviewStage>

          {/* Transport + vidéo d'exemple */}
          <div className="flex w-full max-w-xl items-center gap-3" onPointerDown={(e) => e.stopPropagation()}>
            <Button iconOnly onClick={playPause} aria-label={playing ? t("dashboard.aiEditor.editor.pause") : t("dashboard.aiEditor.editor.play")}>{playing ? "❚❚" : "▶"}</Button>
            <span className="w-12 text-right font-mono text-xs tabular-nums text-ink-muted">{fmt(tNow)}</span>
            <input type="range" min={0} max={D} step={0.05} value={Math.min(tNow, D)} onChange={(e) => seek(Number(e.target.value))} className="h-1.5 flex-1 cursor-pointer accent-primary" aria-label={t("fastEdit.studio.scrub")} />
            <span className="w-12 font-mono text-xs tabular-nums text-ink-muted">{fmt(D)}</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-ink-muted" onPointerDown={(e) => e.stopPropagation()}>
            <span>🎬 {sample.name ? t("fastEdit.studio.sampleMine", { name: sample.name }) : t("fastEdit.studio.sampleDemo")}</span>
            <Button variant="secondary" onClick={() => sampleInput.current?.click()}>{t("fastEdit.studio.sampleUpload")}</Button>
            {sample.name && <Button variant="secondary" onClick={() => { setSample({ url: DEMO_SRC, name: null }); setPlaying(false); setTNow(0); }}>{t("fastEdit.studio.sampleUseDemo")}</Button>}
            <input ref={sampleInput} type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { setSample({ url: URL.createObjectURL(f), name: f.name }); setPlaying(false); setTNow(0); } e.target.value = ""; }} />
          </div>
          <p className="text-xs text-ink-muted">{t("fastEdit.studio.overNote")}</p>
        </div>

        {/* Inspecteur */}
        <aside className="min-h-0 overflow-y-auto border-l border-line bg-surface p-4">
          {selIds.length > 1 ? (
            <div className="space-y-3">
              <div className="text-sm font-bold text-ink">{t("editorKit.nSelected", { n: selIds.length })}</div>
              <p className="text-xs leading-relaxed text-ink-muted">{t("editorKit.multiHint")}</p>
              <Button variant="danger" onClick={removeSelected}>{t("editorKit.deleteN", { n: selIds.length })}</Button>
            </div>
          ) : selEl ? (
            <ElementPanel key={selEl.id} el={selEl} D={D} setEl={setEl} onDelete={() => remove(selEl.id)} onMove={(dir) => move(selEl.id, dir)} />
          ) : (
            <TemplatePanel doc={doc} mutate={mutate} onPick={setSel} />
          )}
        </aside>
      </div>

      {/* Timeline */}
      <div className="border-t border-line bg-surface px-4 pb-3 pt-2">
        <TimelineEditor
          rows={tlRows} total={D} tNow={tNow} playing={playing}
          selection={selIds} onSelect={setSelIds} onSeek={seek} onAction={onTimelineAction}
          maxHeight={220}
          rowName={(r) => (r.id === "hook" ? "✨" : anchorIcon(doc.elements.find((e) => e.id === r.id)?.anchor.mode ?? "start"))}
          toolbar={<span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("fastEdit.studio.timeline")}</span>}
        />
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="fixed inset-0 z-[90] flex flex-col bg-subtle">{children}</div>;
}

const anchorIcon = (m: AnchorMode) => (m === "start" ? "⇤" : m === "end" ? "⇥" : "↔");
function elementLabel(el: TplElement, t: (k: string, v?: Record<string, string | number>) => string): string {
  if (el.kind === "image") return `🖼 ${t("fastEdit.studio.image")}`;
  if (el.kind === "subtitles") return `💬 ${t("fastEdit.studio.subs")}`;
  return el.variable ? `✍️ {${el.variable.name}}` : `T ${el.style.text || t("fastEdit.studio.text")}`;
}

/* ── Panneau « Template » (rien de sélectionné) ── */
function TemplatePanel({ doc, mutate, onPick }: { doc: TemplateDoc; mutate: (fn: (d: TemplateDoc) => void, key?: string) => void; onPick: (id: string) => void }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold text-ink">✨ {t("fastEdit.studio.hookTitle")}</p>
        <p className="mt-0.5 text-xs text-ink-muted">{t("fastEdit.studio.hookHint")}</p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <ToggleBtn active={!doc.hook} onClick={() => mutate((d) => { d.hook = null; })} label={t("fastEdit.ed.noHook")} />
          {HOOKS.map((h: Hook) => <ToggleBtn key={h} active={doc.hook === h} onClick={() => mutate((d) => { d.hook = h; })} label={t(`textOverlay.hook_${h}`)} />)}
        </div>
      </div>
      <div>
        <p className="text-sm font-bold text-ink">🧩 {t("fastEdit.studio.elements")}</p>
        {!doc.elements.length && <p className="mt-1 text-xs text-ink-muted">{t("fastEdit.studio.noElements")}</p>}
        <div className="mt-2 space-y-1">
          {[...doc.elements].reverse().map((el) => (
            <button key={el.id} type="button" onClick={() => onPick(el.id)} className="flex w-full items-center gap-2 rounded-field border border-line px-2.5 py-1.5 text-left text-xs text-ink hover:border-primary/50">
              <span className="truncate font-semibold">{elementLabel(el, t)}</span>
              <span className="ml-auto shrink-0 text-ink-muted">{anchorIcon(el.anchor.mode)} {t(`fastEdit.studio.anchor_${el.anchor.mode}`)}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="rounded-card border border-line bg-subtle p-3 text-xs leading-relaxed text-ink-muted">
        <p className="font-semibold text-ink">💡 {t("fastEdit.studio.tipsTitle")}</p>
        <p className="mt-1">{t("fastEdit.studio.tip1")}</p>
        <p className="mt-1">{t("fastEdit.studio.tip2")}</p>
      </div>
    </div>
  );
}

/* ── Panneau de l'élément sélectionné ── */
function ElementPanel({ el, D, setEl, onDelete, onMove }: {
  el: TplElement; D: number;
  setEl: (id: string, fn: (e: TplElement) => void, key?: string) => void;
  onDelete: () => void; onMove: (dir: -1 | 1) => void;
}) {
  const { t } = useTranslation();
  const set = (fn: (e: TplElement) => void, key = "") => setEl(el.id, fn, key ? `${key}${el.id}` : "");
  const setStyle = (fn: (cc: EditCaption) => void, key?: string) => set((x) => { if (x.kind !== "image") fn(x.style as EditCaption); }, key);
  const styleAsCaption = el.kind !== "image" ? ({ ...el.style, startSec: 0, endSec: 1 } as EditCaption) : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-sm font-bold text-ink">{elementLabel(el, t)}</p>
        <div className="flex gap-1">
          <Button variant="secondary" iconOnly onClick={() => onMove(1)} title={t("fastEdit.studio.forward")} aria-label={t("fastEdit.studio.forward")}>↑</Button>
          <Button variant="secondary" iconOnly onClick={() => onMove(-1)} title={t("fastEdit.studio.backward")} aria-label={t("fastEdit.studio.backward")}>↓</Button>
        </div>
      </div>

      {/* Contenu */}
      {el.kind === "text" && (
        <div className="space-y-2.5">
          <Field label={el.variable ? t("fastEdit.studio.sampleText") : t("dashboard.aiEditor.editor.text")}>
            <textarea value={el.style.text} rows={Math.min(10, Math.max(2, el.style.text.split("\n").length))} maxLength={TPL_LIMITS.textChars} onChange={(e) => setStyle((cc) => { cc.text = e.target.value; }, "txt")} className={`${inputCls} !h-auto resize-none py-1.5`} />
          </Field>
        </div>
      )}
      {el.kind === "subtitles" && (
        <div className="space-y-2.5">
          <p className="text-xs text-ink-muted">{t("fastEdit.studio.subsHint")}</p>
          <div className="grid grid-cols-3 gap-1.5">
            {(["karaoke", "wordByWord", "phrase"] as SubMode[]).map((m) => (
              <ToggleBtn key={m} active={el.mode === m} onClick={() => set((x) => { if (x.kind === "subtitles") { x.mode = m; if (m === "wordByWord" && x.maxWords > 3) x.maxWords = 1; } })} label={t(`fastEdit.studio.sub_${m}`)} />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <NumField label={t("fastEdit.studio.maxWords")} value={el.maxWords} step={1} min={1} max={8} onChange={(v) => set((x) => { if (x.kind === "subtitles") x.maxWords = Math.round(clampN(v, 1, 8)); }, "mw")} />
            {el.mode === "karaoke" && (
              <Field label={t("fastEdit.studio.highlight")}>
                <input type="color" value={/^#[0-9a-f]{6}$/i.test(el.style.highlightColor ?? "") ? el.style.highlightColor : "#facc15"} onChange={(e) => setStyle((cc) => { cc.highlightColor = e.target.value; }, "hl")}
                  className="h-8 w-full cursor-pointer rounded-field border border-line bg-surface" />
              </Field>
            )}
          </div>
        </div>
      )}
      {el.kind === "image" && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <NumField label={t("fastEdit.studio.width")} value={el.width} step={1} min={4} max={100} onChange={(v) => set((x) => { if (x.kind === "image") x.width = clampN(v, 4, 100); }, "w")} />
            <NumField label={t("fastEdit.studio.opacity")} value={Math.round((el.opacity ?? 1) * 100)} step={5} min={5} max={100} onChange={(v) => set((x) => { if (x.kind === "image") x.opacity = clampN(v, 5, 100) / 100; }, "op")} />
            <NumField label={t("fastEdit.studio.radius")} value={el.borderRadius ?? 0} step={4} min={0} max={400} onChange={(v) => set((x) => { if (x.kind === "image") x.borderRadius = clampN(v, 0, 400) || undefined; }, "br")} />
            <Field label={t("fastEdit.studio.shape")}>
              <div className="flex gap-1.5">
                <ToggleBtn active={el.shape !== "circle"} onClick={() => set((x) => { if (x.kind === "image") x.shape = undefined; })} label="▭" />
                <ToggleBtn active={el.shape === "circle"} onClick={() => set((x) => { if (x.kind === "image") x.shape = "circle"; })} label="◯" />
              </div>
            </Field>
            <Field label={t("editorKit.enter")}>
              <select value={el.enter ?? "none"} onChange={(e) => set((x) => { if (x.kind === "image") x.enter = e.target.value === "none" ? undefined : (e.target.value as OverlayAnim); })} className={inputCls}>
                {ANIMS.map((a) => <option key={a} value={a}>{t(`fastEdit.studio.anim_${a}`)}</option>)}
              </select>
            </Field>
            <Field label={t("editorKit.exit")}>
              <select value={el.exit ?? "none"} onChange={(e) => set((x) => { if (x.kind === "image") x.exit = e.target.value === "none" ? undefined : (e.target.value as OverlayAnim); })} className={inputCls}>
                {ANIMS.map((a) => <option key={a} value={a}>{t(`fastEdit.studio.anim_${a}`)}</option>)}
              </select>
            </Field>
          </div>
        </div>
      )}

      {/* Timing adaptatif */}
      <AnchorFields anchor={el.anchor} D={D} onChange={(a, key) => set((x) => { x.anchor = a; }, key)} />

      {/* Apparence (panneau partagé avec l'éditeur manuel) */}
      {styleAsCaption && (
        <div className="border-t border-line pt-3">
          <TextStyleFields c={styleAsCaption} set={setStyle} k={`st${el.id}`} showAnimations={el.kind === "text"} />
        </div>
      )}

      <Button variant="danger" fullWidth onClick={onDelete}>🗑 {t("fastEdit.studio.delete")}</Button>
    </div>
  );
}

function AnchorFields({ anchor, D, onChange }: { anchor: Anchor; D: number; onChange: (a: Anchor, key?: string) => void }) {
  const { t } = useTranslation();
  const [s, e] = resolveWindow(anchor, D);
  return (
    <div className="rounded-card border border-line p-2.5">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">⏱ {t("fastEdit.studio.timing")}</p>
      <div className="mt-1.5 grid grid-cols-3 gap-1.5">
        {(["start", "end", "full"] as AnchorMode[]).map((m) => (
          <ToggleBtn key={m} active={anchor.mode === m} label={t(`fastEdit.studio.anchor_${m}`)}
            onClick={() => {
              // « Fin » colle l'élément à la toute fin ; « Début » le garde où il est.
              const len = anchor.mode === "full" ? Math.min(3, D) : Math.round((e - s) * 20) / 20;
              onChange(m === "full" ? { mode: m, offset: 0, duration: D } : m === "end" ? { mode: m, offset: 0, duration: len } : { mode: m, offset: anchor.mode === "start" ? anchor.offset : 0, duration: len });
            }} />
        ))}
      </div>
      {anchor.mode !== "full" && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <NumField label={t(anchor.mode === "start" ? "fastEdit.studio.fromStart" : "fastEdit.studio.beforeEnd")} value={anchor.offset} step={0.1} min={0} max={600}
            onChange={(v) => onChange({ ...anchor, offset: Math.max(0, v) }, "aoff")} />
          <NumField label={t("fastEdit.studio.duration")} value={anchor.duration} step={0.1} min={MIN_LEN} max={600}
            onChange={(v) => onChange({ ...anchor, duration: Math.max(MIN_LEN, v) }, "adur")} />
        </div>
      )}
      <p className="mt-2 text-xs text-ink-muted">{t(`fastEdit.studio.anchorHelp_${anchor.mode}`, { a: Math.round(anchor.offset * 100) / 100, b: Math.round((anchor.offset + anchor.duration) * 100) / 100, d: Math.round(anchor.duration * 100) / 100 })}</p>
    </div>
  );
}
