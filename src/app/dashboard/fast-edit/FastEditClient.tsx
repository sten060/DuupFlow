"use client";

// Fast Edit (BETA, en construction — visible des admins seulement).
//
// Parcours : 1. Vidéos brutes (sans texte) → 2. Styles / templates →
// 3. Montage en série (chaque case cochée = un montage ; caption commune ou
// une par vidéo pour les styles qui en demandent une) → 4. Variantes
// VISUELLES (fiches IA appliquées par le moteur) et caption variée → lancer ;
// la duplication reste une étape séparée, après, sur les vidéos produites.
//
// Les réglages (templates, captions, cases, variantes) sont gardés dans le
// navigateur : un rechargement ne fait rien perdre, sauf les vidéos elles-
// mêmes (un navigateur ne garde pas un fichier choisi) — en les rajoutant,
// leurs cases et leurs captions reviennent.
//
// Les templates se créent / se modifient dans l'éditeur plein écran
// (./template), bâti sur la boîte à outils partagée avec l'éditeur manuel.

import { scopedKey, setStorageScope } from "./storage-scope";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useTranslation } from "@/lib/i18n/context";
import { Badge, Button, Card, Input, Select } from "@/components/ui";
import { FAST_EDIT_TEMPLATES, FAST_EDIT_LIMITS } from "@/lib/fast-edit/templates";
import { variableSlots, docHas, type TemplateDoc } from "@/lib/fast-edit/template-doc";
import { useLoopClock } from "../videos/simple/TextOverlaySection";
import { TemplateCardPreview } from "./TemplateCardPreview";
import { RenderPanel, type LaunchJob } from "./RenderPanel";
import InfoTooltip from "@/app/dashboard/components/InfoTooltip";
import { RushSettingsModal } from "./RushSettingsModal";
import { VideoSettingsModal, VID_OPTS_DEFAULT, vidOptsActive, type VidOpts } from "./VideoSettingsModal";
import { FeIcon } from "./icons";
import { RUSH_DEFAULTS, sanitizeRushOptions, type RushOptions } from "@/lib/fast-edit/rush";
import { plural } from "./plural";
import { styledElements } from "@/lib/fast-edit/variants";

type Vid = { key: string; file: File; url: string };
/** Un template, d'où qu'il vienne : DuupFlow, perso ou bibliothèque publique. */
type Tpl = {
  id: string; name: string; doc: TemplateDoc; source: "base" | "mine" | "public";
  isPublic?: boolean; useCount?: number; mine?: boolean;
};
type Tab = "base" | "mine" | "public";
type Sort = "most" | "least" | "recent";
type Has = "hook" | "caption" | "subtitles";
const cellKey = (v: string, t: string) => `${v}::${t}`;

/** Texte d'exemple posé par l'éditeur sur un texte variable neuf. */
const PLACEHOLDER_TEXT = "ta caption ici";
/** Un texte variable n'est À ÉCRIRE que s'il n'a pas de texte à lui : styles
 *  DuupFlow (texte d'exemple) ou texte laissé sur « Ta caption ici ». Un
 *  template perso / public qui a déjà son texte s'utilise tel quel. */
const slotRequired = (x: { source: string }, sample: string) =>
  x.source === "base" || !sample.trim() || sample.trim().toLowerCase() === PLACEHOLDER_TEXT;
const requiredSlots = (x: Tpl) => variableSlots(x.doc).filter((sl) => slotRequired(x, sl.sample));

/* ── Réglages gardés dans le navigateur ─────────────────────────────────── */
const STORE_KEY = "duup.fastEdit.v1";
type Saved = {
  tplIds: string[]; chosen: Record<string, Tpl>; cells: string[];
  vals: Record<string, Record<string, string>>;
  perVid: Record<string, Record<string, Record<string, string>>>;
  perVidOn: string[]; variants: number; varyCaption: boolean; variantMode?: "ai" | "classic"; varyRush?: boolean; rushOpts?: RushOptions; videoKeys: string[];
};
function readSaved(): Saved | null {
  try { const s = JSON.parse(localStorage.getItem(scopedKey(STORE_KEY)) ?? "null"); return s && Array.isArray(s.tplIds) ? s as Saved : null; } catch { return null; }
}
function writeSaved(s: Saved) {
  try { localStorage.setItem(scopedKey(STORE_KEY), JSON.stringify(s)); }
  catch {
    // Trop lourd (templates avec images) : on garde tout sauf les templates.
    try { localStorage.setItem(scopedKey(STORE_KEY), JSON.stringify({ ...s, chosen: {}, tplIds: [] })); } catch { /* plein : tant pis */ }
  }
}

export default function FastEditClient({ userId, launched = false }: { userId: string; launched?: boolean }) {
  if (typeof window !== "undefined") setStorageScope(userId);
  const { t } = useTranslation();
  const [videos, setVideos] = useState<Vid[]>([]);
  const [vidNotice, setVidNotice] = useState<string | null>(null);
  const [tplIds, setTplIds] = useState<string[]>([]);
  const [cells, setCells] = useState<Set<string>>(new Set());
  const [variants, setVariants] = useState(1);
  const [varyCaption, setVaryCaption] = useState(false);
  // Variantes IA (directeur artistique, tokens) ou classiques (règles, gratuit).
  const [variantMode, setVariantMode] = useState<"ai" | "classic">("ai");
  const [varyRush, setVaryRush] = useState(false);
  const [rushOpts, setRushOpts] = useState<RushOptions>(RUSH_DEFAULTS);
  const [rushSettingsOpen, setRushSettingsOpen] = useState(false);
  // Réglages PAR VIDÉO (engrenage de la grille) : son ajouté + anti-détection IA.
  // Pas gardés d'une visite à l'autre : les vidéos, elles non plus.
  const [vidOpts, setVidOpts] = useState<Record<string, VidOpts>>({});
  const [vsetFor, setVsetFor] = useState<string | null>(null);
  // Solde de tokens : sans tokens, seul le mode classique est possible.
  const [noTokens, setNoTokens] = useState(false);
  useEffect(() => {
    void fetch("/api/ai-dup/allowance").then((r) => r.json()).then((d) => {
      const a = d?.allowance;
      if (a) setNoTokens(!a.unlimited && !a.canSend);
    }).catch(() => {});
  }, []);
  // Caption COMMUNE par template (texte variable → texte), et caption PAR
  // VIDÉO (template → vidéo → texte variable → texte) quand on l'active.
  const [vals, setVals] = useState<Record<string, Record<string, string>>>({});
  const [perVid, setPerVid] = useState<Record<string, Record<string, Record<string, string>>>>({});
  const [perVidOn, setPerVidOn] = useState<string[]>([]);
  const setVal = (tplId: string, slot: string, v: string) => setVals((o) => ({ ...o, [tplId]: { ...o[tplId], [slot]: v } }));
  const setVidVal = (tplId: string, vKey: string, slot: string, v: string) =>
    setPerVid((o) => ({ ...o, [tplId]: { ...o[tplId], [vKey]: { ...o[tplId]?.[vKey], [slot]: v } } }));
  /** Texte d'un texte variable pour une vidéo : le sien, sinon le commun. */
  const textFor = (x: Tpl, vKey: string, slot: string) =>
    ((perVidOn.includes(x.id) ? perVid[x.id]?.[vKey]?.[slot] : "") ?? "").trim() || (vals[x.id]?.[slot] ?? "").trim();
  const cellMissing = (x: Tpl, vKey: string) => requiredSlots(x).some((sl) => !textFor(x, vKey, sl.id));

  const router = useRouter();
  const sp = useSearchParams();
  const [tab, setTab] = useState<Tab>(sp.get("tab") === "mine" ? "mine" : sp.get("tab") === "public" ? "public" : "base");
  const inputRef = useRef<HTMLInputElement>(null);

  // Libère les aperçus quand on quitte la page.
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  // Une vidéo ajoutée après coup reçoit les templates déjà choisis (voir plus bas).
  const known = useRef(new Set<string>());

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const all = Array.from(list);
    const files = all.filter((f) => f.type.startsWith("video") || /\.(mp4|mov|m4v|webm)$/i.test(f.name));
    const ignored = all.length - files.length;
    // Calculé AVANT la mise à jour : rien n'est écarté en silence.
    const keys = new Set(videos.map((v) => v.key));
    let room = FAST_EDIT_LIMITS.videos - videos.length;
    const take: File[] = [];
    let over = 0;
    for (const f of files) {
      const key = `${f.name}|${f.size}|${f.lastModified}`;
      if (keys.has(key)) continue; // déjà ajoutée
      if (room <= 0) { over++; continue; }
      keys.add(key); room--; take.push(f);
    }
    if (take.length) {
      setVideos((prev) => [...prev, ...take.map((f) => {
        const url = URL.createObjectURL(f);
        urls.current.push(url);
        return { key: `${f.name}|${f.size}|${f.lastModified}`, file: f, url };
      })]);
    }
    const msgs = [
      ignored ? plural(t, "fastEdit.files.ignored", ignored) : "",
      over ? plural(t, "fastEdit.files.overLimit", over, { max: FAST_EDIT_LIMITS.videos }) : "",
    ].filter(Boolean);
    setVidNotice(msgs.length ? msgs.join(" ") : null);
  };
  const removeVideo = (key: string) => {
    setVideos((vs) => vs.filter((v) => v.key !== key));
    setCells((c) => new Set(Array.from(c).filter((k) => !k.startsWith(`${key}::`))));
    known.current.delete(key); // remise plus tard : ses templates se recochent
    setVidNotice(null);
  };

  // ── Les 3 sources de templates ──────────────────────────────────────────
  const base: Tpl[] = useMemo(() => FAST_EDIT_TEMPLATES.map((x) => ({ id: x.id, name: t(`fastEdit.tpl.${x.id}`), doc: x.doc, source: "base" as const })), [t]);
  const [mine, setMine] = useState<Tpl[]>([]);
  const [pub, setPub] = useState<Tpl[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const [loading, setLoading] = useState<{ mine: boolean; pub: boolean }>({ mine: true, pub: false });
  // ?sort=recent : arrivée depuis la notification « nouveau template public ».
  const [sort, setSort] = useState<Sort>(sp.get("sort") === "recent" ? "recent" : "most");
  const [q, setQ] = useState("");
  const [has, setHas] = useState<Has[]>([]);
  const openEditor = (q = "") => router.push(`/dashboard/fast-edit/template${q}`);
  const [notice, setNotice] = useState<string | null>(null);
  // Les templates choisis restent connus même si on change d'onglet ou de tri.
  const [chosen, setChosen] = useState<Record<string, Tpl>>({});

  const fromApi = (x: { id: string; name: string; overlay: TemplateDoc; isPublic: boolean; useCount: number; mine: boolean }, source: "mine" | "public"): Tpl =>
    ({ id: x.id, name: x.name, doc: x.overlay, source, isPublic: x.isPublic, useCount: x.useCount, mine: x.mine });
  const loadMine = async () => {
    setLoading((l) => ({ ...l, mine: true }));
    const r = await fetch("/api/fast-edit/templates?scope=mine").then((x) => x.json()).catch(() => null);
    setMine((r?.items ?? []).map((x: Parameters<typeof fromApi>[0]) => fromApi(x, "mine")));
    setUnavailable(!!r?.unavailable);
    setLoading((l) => ({ ...l, mine: false }));
  };
  // Recherche publique : seule la DERNIÈRE réponse compte (une réponse lente
  // ne remplace jamais une plus récente).
  const pubReq = useRef(0);
  const loadPub = async () => {
    const n = ++pubReq.current;
    setLoading((l) => ({ ...l, pub: true }));
    const r = await fetch(`/api/fast-edit/templates?scope=public&sort=${sort}&q=${encodeURIComponent(q.trim())}`).then((x) => x.json()).catch(() => null);
    if (n !== pubReq.current) return;
    setPub((r?.items ?? []).map((x: Parameters<typeof fromApi>[0]) => fromApi(x, "public")));
    setUnavailable(!!r?.unavailable);
    setLoading((l) => ({ ...l, pub: false }));
  };
  useEffect(() => { void loadMine(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tab !== "public") return;
    const timer = setTimeout(() => void loadPub(), q ? 300 : 0); // recherche : on attend la fin de la frappe
    return () => clearTimeout(timer);
  }, [tab, sort, q]); // eslint-disable-line react-hooks/exhaustive-deps

  const pubShown = pub.filter((x) => has.every((h) => docHas(x.doc, h)));
  const templates = useMemo(() => tplIds.map((id) => chosen[id]).filter(Boolean), [tplIds, chosen]);

  const setPublic = async (x: Tpl, isPublic: boolean) => {
    const r = await fetch(`/api/fast-edit/templates/${x.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isPublic }) }).catch(() => null);
    if (!r?.ok) { setNotice(t("fastEdit.errSave")); return; }
    const tpl = fromApi((await r.json()).item, "mine");
    setMine((m) => m.map((y) => (y.id === x.id ? tpl : y)));
    setNotice(t(isPublic ? "fastEdit.madePublic" : "fastEdit.madePrivate", { name: x.name }));
  };
  const removeTemplate = async (x: Tpl) => {
    if (!window.confirm(t("fastEdit.confirmDelete", { name: x.name }))) return;
    const r = await fetch(`/api/fast-edit/templates/${x.id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { setNotice(t("fastEdit.errSave")); return; }
    setMine((m) => m.filter((y) => y.id !== x.id));
    if (tplIds.includes(x.id)) toggleTpl(x);
  };
  // Mises à jour « fonctionnelles » : plusieurs clics rapprochés ne
  // s'écrasent pas.
  const toggleTpl = (tpl: Tpl) => {
    const id = tpl.id;
    const removing = tplIds.includes(id);
    if (!removing) setChosen((c) => ({ ...c, [id]: tpl }));
    setTplIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    setCells((c) => {
      const n = new Set(c);
      if (removing) { Array.from(n).forEach((k) => { if (k.endsWith(`::${id}`)) n.delete(k); }); }
      // Nouveau template : coché d'office pour toutes les vidéos.
      else videos.forEach((v) => n.add(cellKey(v.key, id)));
      return n;
    });
  };

  // ── Réglages gardés au rechargement ──
  const [hydrated, setHydrated] = useState(false);
  const [restoredNote, setRestoredNote] = useState(false);
  // Vidéos dont les cases ont été RETROUVÉES : rajoutées, elles reprennent
  // leurs cases enregistrées (pas toutes cochées d'office).
  const restoredKeys = useRef(new Set<string>());
  useEffect(() => {
    const s = readSaved();
    if (s) {
      const chosenSaved = s.chosen ?? {};
      setTplIds(s.tplIds.filter((id) => chosenSaved[id]));
      setChosen(chosenSaved);
      setCells(new Set(s.cells ?? []));
      setVals(s.vals ?? {});
      setPerVid(s.perVid ?? {});
      setPerVidOn(s.perVidOn ?? []);
      setVariants(Math.min(FAST_EDIT_LIMITS.variants.max, Math.max(FAST_EDIT_LIMITS.variants.min, s.variants || 1)));
      setVaryCaption(!!s.varyCaption);
      if (s.variantMode === "classic" || s.variantMode === "ai") setVariantMode(s.variantMode);
      setVaryRush(!!s.varyRush);
      if (s.rushOpts) setRushOpts(sanitizeRushOptions(s.rushOpts));
      (s.cells ?? []).forEach((k) => restoredKeys.current.add(k.split("::")[0]));
      if (s.videoKeys?.length) setRestoredNote(true);
    }
    setHydrated(true);
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => writeSaved({
      tplIds, chosen: Object.fromEntries(tplIds.filter((id) => chosen[id]).map((id) => [id, chosen[id]])),
      cells: Array.from(cells), vals, perVid, perVidOn, variants, varyCaption, variantMode, varyRush, rushOpts, videoKeys: videos.map((v) => v.key),
    }), 300);
    return () => clearTimeout(timer);
  }, [hydrated, tplIds, chosen, cells, vals, perVid, perVidOn, variants, varyCaption, variantMode, varyRush, rushOpts, videos]);

  useEffect(() => {
    const fresh = videos.filter((v) => !known.current.has(v.key));
    if (!fresh.length) return;
    fresh.forEach((v) => known.current.add(v.key));
    setRestoredNote(false);
    setCells((c) => {
      const n = new Set(c);
      fresh.forEach((v) => {
        if (restoredKeys.current.delete(v.key)) return; // cases retrouvées telles quelles
        tplIds.forEach((id) => n.add(cellKey(v.key, id)));
      });
      return n;
    });
  }, [videos, tplIds]);

  const toggleCell = (k: string) => setCells((c) => { const n = new Set(c); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const setMany = (keys: string[], on: boolean) => setCells((c) => { const n = new Set(c); keys.forEach((k) => (on ? n.add(k) : n.delete(k))); return n; });

  const activeCells = Array.from(cells).filter((k) => videos.some((v) => k.startsWith(`${v.key}::`)) && tplIds.some((id) => k.endsWith(`::${id}`)));
  const edits = activeCells.length;
  // Un template sans texte n'a rien à varier : 1 seule version (comme le serveur).
  const outputs = activeCells.reduce((n, k) => {
    const x = templates.find((t) => k.endsWith(`::${t.id}`));
    return n + (x && styledElements(x.doc).length ? variants : 1);
  }, 0);
  // Une vidéo ajoutée doit être cochée au moins une fois : sinon on bloque le
  // lancement (pas de vidéo envoyée pour rien, ni d'oubli silencieux).
  const unchecked = templates.length ? videos.filter((v) => !templates.some((x) => cells.has(cellKey(v.key, x.id)))) : [];
  const missingCaption = templates.some((x) => videos.some((v) => cells.has(cellKey(v.key, x.id)) && cellMissing(x, v.key)));
  // Templates cochés qui demandent une caption : leur bloc « Captions ».
  const captionTpls = templates.filter((x) => requiredSlots(x).length && videos.some((v) => cells.has(cellKey(v.key, x.id))));
  // « Varier la caption » n'a de sens qu'avec 2 variantes et une caption.
  const anyText = templates.some((x) => variableSlots(x.doc).length > 0);
  const varyDisabled = variants < 2 || !anyText || noTokens;
  const aiVariants = variantMode === "ai" && !noTokens;

  const clock = useLoopClock(2200) - 0.3;

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-6 pt-6">
      {/* En-tête */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-ink">Fast Edit</h1>
            <Badge variant="accent">{t("fastEdit.newBadge")}</Badge>
            {!launched && <Badge variant="warning">{t("fastEdit.adminOnly")}</Badge>}
          </div>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-muted">{t("fastEdit.subtitle")}</p>
        </div>
      </div>

      {/* 1 · Vidéos */}
      <Step n={1} tourId="fe-videos" title={t("fastEdit.s1Title")} hint={t("fastEdit.s1Hint", { max: FAST_EDIT_LIMITS.videos, sec: FAST_EDIT_LIMITS.maxSec })} right={videos.length ? <Badge variant="primary">{plural(t, "fastEdit.nVideos", videos.length)}</Badge> : null}>
        {restoredNote && !videos.length && <p className="mb-3 rounded-field bg-primary/10 px-3 py-2 text-xs font-medium text-ink">{t("fastEdit.restored")}</p>}
        <button type="button" onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
          className="flex w-full flex-col items-center justify-center rounded-card border-2 border-dashed border-line bg-subtle px-6 py-8 text-center transition hover:border-primary/50">
          <span className="text-sm font-semibold text-ink">{t("fastEdit.drop")}</span>
          <span className="mt-1 text-xs text-ink-muted">{t("fastEdit.dropHint")}</span>
        </button>
        <input ref={inputRef} type="file" accept="video/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        {vidNotice && <p className="mt-3 rounded-field bg-warning/10 px-3 py-2 text-xs font-medium text-warning">{vidNotice}</p>}
        {videos.length > 0 && (
          <div className="mt-4 divide-y divide-line rounded-card border border-line">
            {videos.map((v, i) => (
              <div key={v.key} className="flex items-center gap-3 px-3 py-2.5">
                <span className="w-5 shrink-0 text-center text-xs font-semibold tabular-nums text-ink-muted">{i + 1}</span>
                <video src={`${v.url}#t=0.1`} muted playsInline preload="metadata" className="h-14 w-8 shrink-0 rounded-field bg-black object-cover" />
                <p className="min-w-0 flex-1 truncate text-xs font-semibold text-ink">{v.file.name}</p>
                <Button variant="secondary" iconOnly onClick={() => removeVideo(v.key)} aria-label={t("fastEdit.remove")} title={t("fastEdit.remove")}>✕</Button>
              </div>
            ))}
          </div>
        )}
      </Step>

      {/* 2 · Templates */}
      <Step n={2} tourId="fe-templates" title={t("fastEdit.s2Title")} hint={t("fastEdit.s2Hint")} right={tplIds.length ? <Badge variant="primary">{plural(t, "fastEdit.nTemplates", tplIds.length)}</Badge> : null}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-control bg-subtle p-1">
            {(["base", "mine", "public"] as const).map((k) => (
              <button key={k} type="button" onClick={() => setTab(k)} aria-pressed={tab === k}
                className={`rounded-field px-3 py-1.5 text-xs font-semibold transition ${tab === k ? "bg-surface text-ink shadow-1" : "text-ink-muted hover:text-ink"}`}>
                {t(`fastEdit.tab_${k}`)}{k === "mine" && mine.length ? ` · ${mine.length}` : ""}
              </button>
            ))}
          </div>
          <span data-tour-id="fe-create"><Button variant="secondary" onClick={() => openEditor()}>＋ {t("fastEdit.create")}</Button></span>
        </div>
        {notice && <p className="mt-3 rounded-field bg-primary/10 px-3 py-2 text-xs font-medium text-ink">{notice}</p>}
        {unavailable && tab !== "base" && (
          <p className="mt-3 rounded-field bg-warning/10 px-3 py-2 text-xs font-medium text-warning">{t("fastEdit.errUnavailable")}</p>
        )}

        {tab === "base" && (
          <>
            <p className="mt-3 text-xs text-ink-muted">{t("fastEdit.baseHint")}</p>
            <Grid>{base.map((x) => <TemplateCard key={x.id} tpl={x} on={tplIds.includes(x.id)} onClick={() => toggleTpl(x)} clock={clock} values={vals[x.id] ?? {}} onValue={(slot, v) => setVal(x.id, slot, v)}
              actions={[{ icon: "copy", label: t("fastEdit.duplicateEdit"), onClick: () => openEditor(`?from=${x.id}`) }]} />)}</Grid>
          </>
        )}

        {tab === "mine" && (
          <>
            <p className="mt-3 text-xs text-ink-muted">{t("fastEdit.mineHint")}</p>
            <Grid>
              <button type="button" onClick={() => openEditor()}
                className="flex min-h-64 flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-line px-3 text-center transition hover:border-primary/50">
                <span className="grid h-10 w-10 place-items-center rounded-pill bg-primary/10 text-xl text-primary">＋</span>
                <span className="text-xs font-semibold text-ink">{t("fastEdit.create")}</span>
              </button>
              {mine.map((x) => (
                <TemplateCard key={x.id} tpl={x} on={tplIds.includes(x.id)} onClick={() => toggleTpl(x)} clock={clock}
                  values={vals[x.id] ?? {}} onValue={(slot, v) => setVal(x.id, slot, v)}
                  actions={[
                    { icon: "edit", label: t("fastEdit.edit"), onClick: () => openEditor(`?id=${x.id}`) },
                    { icon: "globe", label: x.isPublic ? t("fastEdit.isPublic") : t("fastEdit.makePublic"), onClick: () => setPublic(x, !x.isPublic), active: x.isPublic },
                    { icon: "trash", label: t("fastEdit.delete"), onClick: () => removeTemplate(x), danger: true },
                  ]} />
              ))}
            </Grid>
            {!loading.mine && !mine.length && !unavailable && <p className="mt-3 text-xs text-ink-muted">{t("fastEdit.mineEmpty")}</p>}
          </>
        )}

        {tab === "public" && (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("fastEdit.searchPh")} className="w-56" aria-label={t("fastEdit.searchPh")} />
              <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="w-48" aria-label={t("fastEdit.sortLabel")}>
                <option value="most">{t("fastEdit.sort_most")}</option>
                <option value="least">{t("fastEdit.sort_least")}</option>
                <option value="recent">{t("fastEdit.sort_recent")}</option>
              </Select>
              <span className="ml-1 text-xs text-ink-muted">{t("fastEdit.withLabel")}</span>
              {(["hook", "caption", "subtitles"] as const).map((h) => (
                <button key={h} type="button" aria-pressed={has.includes(h)} onClick={() => setHas((cur) => (cur.includes(h) ? cur.filter((x) => x !== h) : [...cur, h]))}
                  className={`rounded-pill border px-3 py-1 text-xs font-medium transition ${has.includes(h) ? "border-primary bg-primary/10 text-ink" : "border-line text-ink-muted hover:text-ink"}`}>
                  {t(`fastEdit.has_${h}`)}
                </button>
              ))}
            </div>
            {loading.pub && !pub.length ? (
              <p className="mt-4 text-xs text-ink-muted">{t("fastEdit.loading")}</p>
            ) : !pubShown.length ? (
              <p className="mt-4 rounded-card border border-dashed border-line px-4 py-6 text-center text-sm text-ink-muted">{t(pub.length ? "fastEdit.pubNoMatch" : "fastEdit.pubEmpty")}</p>
            ) : (
              <Grid>{pubShown.map((x) => <TemplateCard key={x.id} tpl={x} on={tplIds.includes(x.id)} onClick={() => toggleTpl(x)} clock={clock} values={vals[x.id] ?? {}} onValue={(slot, v) => setVal(x.id, slot, v)}
                actions={[{ icon: "copy", label: t("fastEdit.duplicateEdit"), onClick: () => openEditor(`?from=${x.id}`) }]} />)}</Grid>
            )}
          </>
        )}
      </Step>

      {/* 3 · Matrice + captions */}
      <Step n={3} tourId="fe-matrix" title={t("fastEdit.s3Title")} hint={t("fastEdit.s3Hint")} right={edits ? <Badge variant="primary">{plural(t, "fastEdit.nEdits", edits)}</Badge> : null}>
        {!videos.length || !templates.length ? (
          <p className="rounded-card border border-dashed border-line px-4 py-6 text-center text-sm text-ink-muted">{t("fastEdit.matrixEmpty")}</p>
        ) : (
          <div className="overflow-x-auto rounded-card border border-line">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-subtle">
                  <th className="sticky left-0 z-10 bg-subtle px-3 py-2.5 text-left text-xs font-semibold text-ink-muted">{t("fastEdit.colVideo")}</th>
                  {templates.map((x) => {
                    const keys = videos.map((v) => cellKey(v.key, x.id));
                    const all = keys.every((k) => cells.has(k));
                    return (
                      <th key={x.id} className="px-2 py-2.5 text-center">
                        <button type="button" onClick={() => setMany(keys, !all)} className="text-xs font-semibold text-ink hover:text-primary" title={t("fastEdit.toggleCol")}>
                          {x.name}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {videos.map((v, i) => {
                  const keys = templates.map((x) => cellKey(v.key, x.id));
                  const all = keys.every((k) => cells.has(k));
                  return (
                    <tr key={v.key} className="border-t border-line">
                      <td className="sticky left-0 z-10 bg-surface px-3 py-2">
                        <div className="flex max-w-64 items-center gap-2">
                          <button type="button" onClick={() => setMany(keys, !all)} title={t("fastEdit.toggleRow")}
                            className={`flex min-w-0 flex-1 items-center gap-2 text-left hover:text-primary ${unchecked.includes(v) ? "text-warning" : "text-ink"}`}>
                            <span className="text-xs font-semibold tabular-nums text-ink-muted">{i + 1}</span>
                            <span className="truncate text-xs">{v.file.name}</span>
                          </button>
                          {/* Réglages de la vidéo : son ajouté, anti-détection IA */}
                          {vidOpts[v.key]?.sound && <span className="text-primary" title={t("fastEdit.vset.hasSound")}><FeIcon name="music" className="h-3.5 w-3.5" /></span>}
                          {vidOpts[v.key]?.aiMask && <span className="text-primary" title={t("fastEdit.vset.hasAi")}><FeIcon name="shield" className="h-3.5 w-3.5" /></span>}
                          <button type="button" onClick={() => setVsetFor(v.key)} title={t("fastEdit.vset.open")} aria-label={`${t("fastEdit.vset.open")} — ${v.file.name}`}
                            className={`grid h-7 w-7 shrink-0 place-items-center rounded-pill border transition ${vidOptsActive(vidOpts[v.key]) ? "border-primary bg-primary/10 text-primary" : "border-line bg-subtle text-ink-muted hover:border-primary hover:text-primary"}`}>
                            <FeIcon name="gear" className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                      {templates.map((x) => {
                        const k = cellKey(v.key, x.id);
                        const on = cells.has(k);
                        const warn = on && cellMissing(x, v.key);
                        return (
                          <td key={x.id} className="px-2 py-2 text-center">
                            <button type="button" role="checkbox" aria-checked={on} onClick={() => toggleCell(k)}
                              aria-label={`${v.file.name} × ${x.name}`} title={warn ? t("fastEdit.cellMissing") : undefined}
                              className={`inline-grid h-8 w-8 place-items-center rounded-field border text-sm font-bold transition ${on ? (warn ? "border-warning bg-warning/15 text-warning" : "border-primary bg-primary text-white") : "border-line bg-surface text-transparent hover:border-primary/50"}`}>
                              {warn ? "!" : "✓"}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Captions des styles qui en demandent une : commune, ou une par vidéo. */}
        {captionTpls.map((x) => {
          const on = perVidOn.includes(x.id);
          const slots = requiredSlots(x);
          const vids = videos.filter((v) => cells.has(cellKey(v.key, x.id)));
          return (
            <div key={x.id} className="mt-4 rounded-card border border-line">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <p className="text-sm font-semibold text-ink">{t("fastEdit.captions.title", { name: x.name })}</p>
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-muted">
                  <input type="checkbox" checked={on} className="h-4 w-4 accent-primary"
                    onChange={(e) => setPerVidOn((l) => (e.target.checked ? [...l, x.id] : l.filter((id) => id !== x.id)))} />
                  {t("fastEdit.captions.perVideo")}
                </label>
              </div>
              <div className="space-y-2 border-t border-line px-4 py-3">
                {!on ? (
                  // Texte commun : il s'écrit sous le style (étape 2), où l'aperçu le montre.
                  <p className="text-xs text-ink-muted">
                    {slots.every((sl) => (vals[x.id]?.[sl.id] ?? "").trim())
                      ? t("fastEdit.captions.sameSet", { text: (vals[x.id]?.[slots[0].id] ?? "").trim() })
                      : t("fastEdit.captions.sameEmpty")}
                  </p>
                ) : (
                  vids.map((v) => (
                    <div key={v.key} className="grid items-center gap-2 sm:grid-cols-3">
                      <span className="truncate text-xs font-medium text-ink" title={v.file.name}>{videos.indexOf(v) + 1}. {v.file.name}</span>
                      <div className="space-y-2 sm:col-span-2">
                        {slots.map((sl) => {
                          const common = (vals[x.id]?.[sl.id] ?? "").trim();
                          return (
                            <Input key={sl.id} value={perVid[x.id]?.[v.key]?.[sl.id] ?? ""} maxLength={200}
                              onChange={(e) => setVidVal(x.id, v.key, sl.id, e.target.value)}
                              aria-label={`${v.file.name} — ${sl.name}`}
                              placeholder={common ? t("fastEdit.captions.fallback", { text: common }) : t("fastEdit.yourCaptionPh")} />
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
        {unchecked.length > 0 && <p className="mt-2 text-xs font-medium text-warning">{plural(t, "fastEdit.unchecked", unchecked.length, { names: unchecked.map((v) => v.file.name).join(", ") })}</p>}
        {missingCaption && <p className="mt-2 text-xs font-medium text-warning">{t("fastEdit.missingCaption")}</p>}
      </Step>

      {/* 4 · Variantes : combien → comment (IA / classiques) → caption. */}
      <Step n={4} title={t("fastEdit.s4Title")} hint={t("fastEdit.s4Hint")}>
        <div className="space-y-3">
          {/* a · Combien */}
          <div data-tour-id="fe-variants" className="rounded-card border border-line bg-surface px-4 py-3">
            <p className="text-sm font-semibold text-ink">{t("fastEdit.variantsTitle")}</p>
            <p className="mt-0.5 text-xs leading-snug text-ink-muted">{t("fastEdit.variantsDesc")}</p>
            <div className="mt-3 inline-flex items-center gap-2">
              <Button variant="secondary" iconOnly onClick={() => setVariants((n) => Math.max(FAST_EDIT_LIMITS.variants.min, n - 1))} aria-label="−">−</Button>
              <span className="w-8 text-center text-lg font-bold tabular-nums text-ink">{variants}</span>
              <Button variant="secondary" iconOnly onClick={() => setVariants((n) => Math.min(FAST_EDIT_LIMITS.variants.max, n + 1))} aria-label="+">+</Button>
              <span className="text-xs text-ink-muted">{plural(t, "fastEdit.perEdit", variants)}</span>
            </div>
          </div>

          {/* b · Comment : avec l'IA (tokens) ou classiques (gratuit) */}
          {variants > 1 && (
            <div>
              <p className="mb-2 text-sm font-semibold text-ink">{t("fastEdit.mode.title")}</p>
              <div className="grid gap-3 md:grid-cols-2" role="radiogroup" aria-label={t("fastEdit.mode.title")}>
                <label className={`flex items-start gap-3 rounded-card border px-4 py-3 transition ${noTokens ? "cursor-not-allowed border-line bg-subtle opacity-70" : aiVariants ? "cursor-pointer border-primary bg-primary/10" : "cursor-pointer border-line bg-surface hover:border-line-strong"}`}>
                  <input type="radio" name="variantMode" checked={aiVariants} disabled={noTokens} onChange={() => setVariantMode("ai")} className="mt-1 h-4 w-4 accent-primary" />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">✨ {t("fastEdit.mode.aiTitle")} <Badge variant="primary">{t("fastEdit.mode.aiBadge")}</Badge></span>
                    <span className="mt-0.5 block text-xs leading-snug text-ink-muted">{t("fastEdit.mode.aiDesc")}</span>
                    {noTokens && (
                      <span className="mt-1.5 block text-xs font-medium text-warning">
                        {t("fastEdit.mode.aiNoTokens")} <Link href="/dashboard/abonnement" className="font-semibold underline">{t("fastEdit.tokens.buy")}</Link>
                      </span>
                    )}
                  </span>
                </label>
                <label className={`flex cursor-pointer items-start gap-3 rounded-card border px-4 py-3 transition ${!aiVariants ? "border-primary bg-primary/10" : "border-line bg-surface hover:border-line-strong"}`}>
                  <input type="radio" name="variantMode" checked={!aiVariants} onChange={() => setVariantMode("classic")} className="mt-1 h-4 w-4 accent-primary" />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">⚡ {t("fastEdit.mode.classicTitle")} <Badge variant="success">{t("fastEdit.mode.classicBadge")}</Badge></span>
                    <span className="mt-0.5 block text-xs leading-snug text-ink-muted">{t("fastEdit.mode.classicDesc")}</span>
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* c · Option : retoucher la vidéo elle-même (gratuit, sans IA) */}
          <label data-tour-id="fe-rush" className={`flex cursor-pointer items-start gap-3 rounded-card border px-4 py-3 transition ${varyRush ? "border-primary bg-primary/10" : "border-line bg-surface hover:border-line-strong"}`}>
            <input type="checkbox" checked={varyRush} onChange={(e) => setVaryRush(e.target.checked)} className="mt-1 h-4 w-4 accent-primary" />
            <span>
              <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                🎬 {t("fastEdit.rush.title")} <Badge variant="success">{t("fastEdit.mode.classicBadge")}</Badge>
                {/* « i » : le détail, sans cocher la case au clic */}
                <span onClick={(e) => e.preventDefault()}>
                  <InfoTooltip>
                    <span className="block max-w-xs text-left text-xs font-normal leading-relaxed text-ink">
                      <span className="mb-1.5 block font-semibold">{t("fastEdit.rush.infoTitle")}</span>
                      {(["zoom", "mirror", "cut", "sound", "light"] as const).map((k) => (
                        <span key={k} className="block">{t(`fastEdit.rush.info.${k}`)}</span>
                      ))}
                      <span className="mt-1.5 block text-ink-muted">{t("fastEdit.rush.infoEnd")}</span>
                    </span>
                  </InfoTooltip>
                </span>
                {/* ⚙️ : régler / désactiver chaque effet */}
                <button type="button" title={t("fastEdit.rush.set.open")} aria-label={t("fastEdit.rush.set.open")}
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); setRushSettingsOpen(true); }}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-pill border border-line bg-subtle text-ink-muted transition hover:border-primary hover:text-primary">
                  <FeIcon name="gear" className="h-4 w-4" />
                </button>
              </span>
              <span className="mt-0.5 block text-xs leading-snug text-ink-muted">{t("fastEdit.rush.desc")}</span>
            </span>
          </label>

          {rushSettingsOpen && <RushSettingsModal value={rushOpts} onSave={(o) => { setRushOpts(o); setVaryRush(true); }} onClose={() => setRushSettingsOpen(false)} />}

          {/* d · Option : reformuler la caption (IA, tokens) */}
          <label className={`flex items-start gap-3 rounded-card border px-4 py-3 transition ${varyDisabled ? "cursor-not-allowed border-line bg-subtle opacity-60" : varyCaption ? "cursor-pointer border-primary bg-primary/10" : "cursor-pointer border-line bg-surface hover:border-line-strong"}`}>
            <input type="checkbox" checked={varyCaption && !varyDisabled} disabled={varyDisabled} onChange={(e) => setVaryCaption(e.target.checked)} className="mt-1 h-4 w-4 accent-primary" />
            <span>
              <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">{t("fastEdit.varyCaptionTitle")} <Badge variant="primary">{t("fastEdit.mode.aiBadge")}</Badge></span>
              <span className="mt-0.5 block text-xs leading-snug text-ink-muted">
                {variants < 2 ? t("fastEdit.varyNeed2") : !anyText ? t("fastEdit.varyNoText") : noTokens ? t("fastEdit.mode.aiNoTokens") : t("fastEdit.varyCaptionDesc")}
              </span>
            </span>
          </label>
        </div>
      </Step>

      {vsetFor && videos.some((v) => v.key === vsetFor) && (
        <VideoSettingsModal
          videoName={videos.find((v) => v.key === vsetFor)!.file.name}
          value={vidOpts[vsetFor] ?? VID_OPTS_DEFAULT}
          multi={videos.length > 1}
          onSave={(o) => setVidOpts((m) => ({ ...m, [vsetFor]: o }))}
          onSaveAll={(o) => setVidOpts(Object.fromEntries(videos.map((v) => [v.key, o])))}
          onClose={() => setVsetFor(null)}
        />
      )}

      {/* Barre d'action + rendu du montage en série */}
      <RenderPanel
        edits={edits} outputs={outputs} variants={variants} varyCaption={varyCaption && !varyDisabled} variantAi={aiVariants} varyRush={varyRush} rushOpts={rushOpts} blocked={unchecked.length ? plural(t, "fastEdit.unchecked", unchecked.length, { names: unchecked.map((v) => v.file.name).join(", ") }) : missingCaption ? t("fastEdit.run.blocked") : null}
        buildJobs={(): { files: File[]; jobs: LaunchJob[]; opts: (VidOpts | null)[] } => {
          const used = videos.filter((v) => templates.some((x) => cells.has(cellKey(v.key, x.id))));
          const jobs: LaunchJob[] = [];
          used.forEach((v, vi) => templates.forEach((x) => {
            if (!cells.has(cellKey(v.key, x.id))) return;
            jobs.push({ video: vi, videoName: v.file.name, templateId: x.id, templateName: x.name, base: x.source === "base", values: valuesFor(x, (slot) => textFor(x, v.key, slot)), textual: styledElements(x.doc).length > 0 });
          }));
          return { files: used.map((v) => v.file), jobs, opts: used.map((v) => (vidOptsActive(vidOpts[v.key]) ? vidOpts[v.key] : null)) };
        }}
      />
    </div>
  );
}

/** Textes envoyés au rendu pour une vidéo : ce qui a été écrit, sinon le
 *  texte du template (utile à « Varier la caption », qui reformule ce texte). */
function valuesFor(x: Tpl, typed: (slot: string) => string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const sl of variableSlots(x.doc)) {
    const v = typed(sl.id);
    if (v) out[sl.id] = v;
    else if (!slotRequired(x, sl.sample)) out[sl.id] = sl.sample;
  }
  return out;
}

/* ── Petits éléments ───────────────────────────────────────────────────── */

function Step({ n, title, hint, right, tourId, children }: { n: number; title: string; hint?: string; right?: React.ReactNode; tourId?: string; children: React.ReactNode }) {
  return (
    <Card padding="lg" data-tour-id={tourId}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-pill bg-primary text-xs font-bold text-white">{n}</span>
          <div>
            <h2 className="text-base font-semibold text-ink">{title}</h2>
            {hint && <p className="mt-0.5 text-xs leading-snug text-ink-muted">{hint}</p>}
          </div>
        </div>
        {right}
      </div>
      {children}
    </Card>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{children}</div>;
}

type CardAction = { icon: "copy" | "edit" | "globe" | "trash"; label: string; onClick: () => void; active?: boolean; danger?: boolean };

/** Petites icônes (trait 2 px, couleur du texte) — pas de dépendance. */
function Icon({ name }: { name: CardAction["icon"] }) {
  const d = {
    copy: "M9 9h10v10H9zM5 15V5h10",
    edit: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
    globe: "M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c2.5 2.6 2.5 15.4 0 18M12 3c-2.5 2.6-2.5 15.4 0 18",
    trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  }[name];
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

/** Vignette d'un template : aperçu (vignette + textes du moteur), nom sur une
 *  ligne, actions en icônes posées sur l'aperçu (visibles au survol), et —
 *  quand il est choisi ET qu'il demande une caption (styles DuupFlow) — le
 *  champ de la caption commune, reflété en direct. */
function TemplateCard({ tpl, on, onClick, clock, actions, values, onValue }: {
  tpl: Tpl; on: boolean; onClick: () => void; clock: number; actions?: CardAction[];
  values: Record<string, string>; onValue: (slot: string, v: string) => void;
}) {
  const { t } = useTranslation();
  const slots = requiredSlots(tpl);
  const desc = tpl.source === "base" ? t(`fastEdit.tpl.${tpl.id}_desc`) : null;
  const showUses = tpl.source === "public" || (tpl.source === "mine" && tpl.isPublic);
  return (
    <div className={`group relative overflow-hidden rounded-card border bg-surface transition ${on ? "border-primary ring-2 ring-primary/30" : "border-line hover:border-primary/40"}`}>
      <button type="button" onClick={onClick} aria-pressed={on} className="block w-full text-left">
        <TemplateCardPreview doc={tpl.doc} values={values} clock={clock} />
        <div className="px-2.5 py-2">
          <div className="flex items-center gap-1.5">
            <p className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{tpl.name}</p>
            {tpl.source === "mine" && tpl.isPublic && <span className="shrink-0 text-xs text-success" title={t("fastEdit.isPublic")}>●</span>}
            {tpl.source === "public" && tpl.mine && <span className="shrink-0"><Badge variant="neutral">{t("fastEdit.yours")}</Badge></span>}
          </div>
          {desc && <p className="truncate text-xs text-ink-muted" title={desc}>{desc}</p>}
          {showUses && <p className="text-xs text-ink-muted">{plural(t, "fastEdit.uses", tpl.useCount ?? 0)}</p>}
        </div>
      </button>
      {/* Badges et actions PAR-DESSUS l'aperçu (frères du bouton : pas de bouton dans un bouton). */}
      {on && <span className="pointer-events-none absolute right-2 top-2 z-20 grid h-6 w-6 place-items-center rounded-pill bg-primary text-xs font-bold text-white shadow-1">✓</span>}
      {!!actions?.length && (
        <div className="absolute left-2 top-2 z-20 flex gap-1 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
          {actions.map((a) => (
            <button key={a.icon} type="button" onClick={a.onClick} title={a.label} aria-label={a.label}
              className={`grid h-8 w-8 place-items-center rounded-pill bg-surface/95 shadow-1 transition hover:bg-surface ${a.danger ? "text-ink-muted hover:text-danger" : a.active ? "text-success" : "text-ink-muted hover:text-ink"}`}>
              <Icon name={a.icon} />
            </button>
          ))}
        </div>
      )}
      {on && slots.length > 0 && (
        <div className="space-y-2 px-2.5 pb-2.5">
          {slots.map((sl) => (
            <label key={sl.id} className="block">
              <span className="mb-1 block text-xs font-medium text-ink-muted">{sl.name === "Caption" ? t("fastEdit.yourCaption") : sl.name}</span>
              <Input value={values[sl.id] ?? ""} maxLength={200} onChange={(e) => onValue(sl.id, e.target.value)} placeholder={t("fastEdit.yourCaptionPh")} />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
