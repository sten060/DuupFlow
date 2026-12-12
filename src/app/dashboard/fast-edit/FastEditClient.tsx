"use client";

// Fast Edit (BETA, en construction — visible des admins seulement).
//
// Parcours : 1. Vidéos brutes (sans texte) → 2. Styles / templates (et le
// texte de leur caption) — bibliothèque, ou
// clonage d'un format depuis un lien) → 3. Montage en série (chaque
// case cochée = un montage) → 4. Variantes VISUELLES (fiches IA appliquées
// par le moteur) et caption variée → lancer ; la duplication reste une étape
// séparée, après, sur toutes les vidéos produites.
//
// Les templates se créent / se modifient dans l'éditeur plein écran
// (./template), bâti sur la boîte à outils partagée avec l'éditeur manuel.
// Le clonage depuis un lien arrive ensuite (bouton désactivé, avec la raison).

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslation } from "@/lib/i18n/context";
import { Badge, Button, Card, Input, Select } from "@/components/ui";
import { FAST_EDIT_TEMPLATES, FAST_EDIT_LIMITS } from "@/lib/fast-edit/templates";
import { variableSlots, docHas, type TemplateDoc } from "@/lib/fast-edit/template-doc";
import type { VariantSheet } from "@/lib/fast-edit/variants";
import { useLoopClock } from "../videos/simple/TextOverlaySection";
import { TemplateCardPreview } from "./TemplateCardPreview";
import { RenderPanel, type LaunchJob } from "./RenderPanel";

type Vid = { key: string; file: File; url: string };
/** Un template, d'où qu'il vienne : DuupFlow, perso ou bibliothèque publique. */
type Tpl = {
  id: string; name: string; doc: TemplateDoc; source: "base" | "mine" | "public";
  isPublic?: boolean; useCount?: number; mine?: boolean;
};
type Tab = "base" | "mine" | "public" | "clone";
type Sort = "most" | "least" | "recent";
type Has = "hook" | "caption" | "subtitles";
const cellKey = (v: string, t: string) => `${v}::${t}`;

export default function FastEditClient() {
  const { t } = useTranslation();
  const [videos, setVideos] = useState<Vid[]>([]);
  const [tplIds, setTplIds] = useState<string[]>([]);
  const [cells, setCells] = useState<Set<string>>(new Set());
  const [variants, setVariants] = useState(1);
  const [varyCaption, setVaryCaption] = useState(false);
  // Textes VARIABLES par template (« Caption », « CTA »…) : appliqués sur
  // toutes les vidéos montées avec ce template (les rushes sont bruts).
  const [vals, setVals] = useState<Record<string, Record<string, string>>>({});
  const setVal = (tplId: string, slot: string, v: string) => setVals((o) => ({ ...o, [tplId]: { ...o[tplId], [slot]: v } }));
  const missingVar = (x: Tpl) => variableSlots(x.doc).some((sl) => !(vals[x.id]?.[sl.id] ?? "").trim());
  const router = useRouter();
  const sp = useSearchParams();
  const [tab, setTab] = useState<Tab>(sp.get("tab") === "mine" ? "mine" : "base");
  const [cloneUrl, setCloneUrl] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Libère les aperçus quand on quitte la page.
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const files = Array.from(list).filter((f) => f.type.startsWith("video") || /\.(mp4|mov|m4v|webm)$/i.test(f.name));
    setVideos((prev) => {
      const next = [...prev];
      for (const f of files) {
        if (next.length >= FAST_EDIT_LIMITS.videos) break;
        const key = `${f.name}|${f.size}|${f.lastModified}`;
        if (next.some((v) => v.key === key)) continue; // déjà ajoutée
        const url = URL.createObjectURL(f);
        urls.current.push(url);
        next.push({ key, file: f, url });
      }
      return next;
    });
  };
  const removeVideo = (key: string) => {
    setVideos((vs) => vs.filter((v) => v.key !== key));
    setCells((c) => new Set(Array.from(c).filter((k) => !k.startsWith(`${key}::`))));
  };

  // ── Les 3 sources de templates ──────────────────────────────────────────
  const base: Tpl[] = useMemo(() => FAST_EDIT_TEMPLATES.map((x) => ({ id: x.id, name: t(`fastEdit.tpl.${x.id}`), doc: x.doc, source: "base" as const })), [t]);
  const [mine, setMine] = useState<Tpl[]>([]);
  const [pub, setPub] = useState<Tpl[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const [loading, setLoading] = useState<{ mine: boolean; pub: boolean }>({ mine: true, pub: false });
  const [sort, setSort] = useState<Sort>("most");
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
    if (r?.unavailable) setUnavailable(true);
    setLoading((l) => ({ ...l, mine: false }));
  };
  const loadPub = async () => {
    setLoading((l) => ({ ...l, pub: true }));
    const r = await fetch(`/api/fast-edit/templates?scope=public&sort=${sort}&q=${encodeURIComponent(q.trim())}`).then((x) => x.json()).catch(() => null);
    setPub((r?.items ?? []).map((x: Parameters<typeof fromApi>[0]) => fromApi(x, "public")));
    if (r?.unavailable) setUnavailable(true);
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
  // Une vidéo ajoutée après coup reçoit les templates déjà choisis.
  const known = useRef(new Set<string>());
  useEffect(() => {
    const fresh = videos.filter((v) => !known.current.has(v.key));
    if (!fresh.length) return;
    fresh.forEach((v) => known.current.add(v.key));
    setCells((c) => { const n = new Set(c); fresh.forEach((v) => tplIds.forEach((id) => n.add(cellKey(v.key, id)))); return n; });
  }, [videos, tplIds]);

  const toggleCell = (k: string) => setCells((c) => { const n = new Set(c); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const setMany = (keys: string[], on: boolean) => setCells((c) => { const n = new Set(c); keys.forEach((k) => (on ? n.add(k) : n.delete(k))); return n; });

  const activeCells = Array.from(cells).filter((k) => videos.some((v) => k.startsWith(`${v.key}::`)) && tplIds.some((id) => k.endsWith(`::${id}`)));
  const edits = activeCells.length;
  const outputs = edits * variants;
  const missingCaption = templates.some((x) => missingVar(x) && videos.some((v) => cells.has(cellKey(v.key, x.id))));

  // Fiches de variantes enregistrées par template (aperçus ; aucun appel IA ici).
  const [sheets, setSheets] = useState<Record<string, VariantSheet[]>>({});
  const [genBusy, setGenBusy] = useState<string | null>(null);
  const [genNote, setGenNote] = useState<string | null>(null);
  const sheetKey = templates.map((x) => x.id).join(",");
  useEffect(() => {
    if (variants < 2) return;
    for (const x of templates) {
      if (sheets[x.id]) continue;
      fetch(`/api/fast-edit/variants?templateId=${encodeURIComponent(x.id)}${x.source === "base" ? "&base=1" : ""}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((b) => setSheets((o) => ({ ...o, [x.id]: Array.isArray(b?.sheets) ? b.sheets : [] })))
        .catch(() => {});
    }
  }, [sheetKey, variants]); // eslint-disable-line react-hooks/exhaustive-deps
  const newVariants = async (x: Tpl) => {
    setGenBusy(x.id); setGenNote(null);
    const r = await fetch("/api/fast-edit/variants", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ templateId: x.id, base: x.source === "base", count: variants }),
    }).catch(() => null);
    const b = r ? await r.json().catch(() => null) : null;
    setGenBusy(null);
    if (r?.ok && Array.isArray(b?.sheets)) { setSheets((o) => ({ ...o, [x.id]: b.sheets })); if (b.note) setGenNote(b.note); }
    else setGenNote(b?.error ?? t("fastEdit.variants.err"));
  };

  const clock = useLoopClock(2200) - 0.3;

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-6 pt-6">
      {/* En-tête */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-ink">Fast Edit</h1>
            <Badge variant="accent">{t("fastEdit.newBadge")}</Badge>
            <Badge variant="warning">{t("fastEdit.adminOnly")}</Badge>
          </div>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-muted">{t("fastEdit.subtitle")}</p>
        </div>
      </div>

      {/* 1 · Vidéos */}
      <Step n={1} title={t("fastEdit.s1Title")} hint={t("fastEdit.s1Hint", { max: FAST_EDIT_LIMITS.videos, sec: FAST_EDIT_LIMITS.maxSec })} right={videos.length ? <Badge variant="primary">{t("fastEdit.nVideos", { n: videos.length })}</Badge> : null}>
        <button type="button" onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
          className="flex w-full flex-col items-center justify-center rounded-card border-2 border-dashed border-line bg-subtle px-6 py-8 text-center transition hover:border-primary/50">
          <span className="text-sm font-semibold text-ink">{t("fastEdit.drop")}</span>
          <span className="mt-1 text-xs text-ink-muted">{t("fastEdit.dropHint")}</span>
        </button>
        <input ref={inputRef} type="file" accept="video/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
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
      <Step n={2} title={t("fastEdit.s2Title")} hint={t("fastEdit.s2Hint")} right={tplIds.length ? <Badge variant="primary">{t("fastEdit.nTemplates", { n: tplIds.length })}</Badge> : null}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-control bg-subtle p-1">
            {(["base", "mine", "public", "clone"] as const).map((k) => (
              <button key={k} type="button" onClick={() => setTab(k)} aria-pressed={tab === k}
                className={`rounded-field px-3 py-1.5 text-xs font-semibold transition ${tab === k ? "bg-surface text-ink shadow-1" : "text-ink-muted hover:text-ink"}`}>
                {t(`fastEdit.tab_${k}`)}{k === "mine" && mine.length ? ` · ${mine.length}` : ""}
              </button>
            ))}
          </div>
          <Button variant="secondary" onClick={() => openEditor()}>＋ {t("fastEdit.create")}</Button>
        </div>
        {notice && <p className="mt-3 rounded-field bg-primary/10 px-3 py-2 text-xs font-medium text-ink">{notice}</p>}
        {unavailable && tab !== "base" && tab !== "clone" && (
          <p className="mt-3 rounded-field bg-warning/10 px-3 py-2 text-xs font-medium text-warning">⚠️ {t("fastEdit.errUnavailable")}</p>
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
                className="flex flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-line px-3 text-center transition hover:border-primary/50" style={{ minHeight: 260 }}>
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

        {tab === "clone" && (
          <div className="mt-4 rounded-card border border-line bg-subtle p-4">
            <p className="text-sm text-ink">{t("fastEdit.cloneIntro")}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Input value={cloneUrl} onChange={(e) => setCloneUrl(e.target.value)} placeholder="https://www.tiktok.com/@…/video/…" className="min-w-0 flex-1" aria-label={t("fastEdit.tab_clone")} />
              <Button disabled title={t("fastEdit.soonStep")}>{t("fastEdit.cloneCta")}</Button>
            </div>
            <p className="mt-2 text-xs text-ink-muted">🚧 {t("fastEdit.soonStep")} {t("fastEdit.cloneToEditor")}</p>
          </div>
        )}
      </Step>

      {/* 3 · Matrice */}
      <Step n={3} title={t("fastEdit.s3Title")} hint={t("fastEdit.s3Hint")} right={edits ? <Badge variant="primary">{t("fastEdit.nEdits", { n: edits })}</Badge> : null}>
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
                  <th className="w-16 px-2 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {videos.map((v, i) => {
                  const keys = templates.map((x) => cellKey(v.key, x.id));
                  const all = keys.every((k) => cells.has(k));
                  return (
                    <tr key={v.key} className="border-t border-line">
                      <td className="sticky left-0 z-10 bg-surface px-3 py-2">
                        <span className="flex max-w-[220px] items-center gap-2">
                          <span className="text-xs font-semibold tabular-nums text-ink-muted">{i + 1}</span>
                          <span className="truncate text-xs text-ink">{v.file.name}</span>
                        </span>
                      </td>
                      {templates.map((x) => {
                        const k = cellKey(v.key, x.id);
                        const on = cells.has(k);
                        const warn = on && missingVar(x);
                        return (
                          <td key={x.id} className="px-2 py-2 text-center">
                            <button type="button" role="checkbox" aria-checked={on} onClick={() => toggleCell(k)}
                              aria-label={`${v.file.name} × ${x.name}`}
                              className={`inline-grid h-8 w-8 place-items-center rounded-field border text-sm font-bold transition ${on ? (warn ? "border-warning bg-warning/15 text-warning" : "border-primary bg-primary text-white") : "border-line bg-surface text-transparent hover:border-primary/50"}`}>
                              {warn ? "!" : "✓"}
                            </button>
                          </td>
                        );
                      })}
                      <td className="px-2 py-2 text-right">
                        <button type="button" onClick={() => setMany(keys, !all)} className="text-xs font-semibold text-primary hover:underline">
                          {t(all ? "fastEdit.none" : "fastEdit.all")}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {missingCaption && <p className="mt-2 text-xs font-medium text-warning">⚠️ {t("fastEdit.missingCaption")}</p>}
      </Step>

      {/* 4 · Variantes : le même template décliné visuellement (fiches IA). */}
      <Step n={4} title={t("fastEdit.s4Title")} hint={t("fastEdit.s4Hint")}>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-card border border-line bg-surface px-4 py-3">
            <p className="text-sm font-semibold text-ink">🎛️ {t("fastEdit.variantsTitle")}</p>
            <p className="mt-0.5 text-xs leading-snug text-ink-muted">{t("fastEdit.variantsDesc")}</p>
            <div className="mt-3 inline-flex items-center gap-2">
              <Button variant="secondary" iconOnly onClick={() => setVariants((n) => Math.max(FAST_EDIT_LIMITS.variants.min, n - 1))} aria-label="−">−</Button>
              <span className="w-8 text-center text-lg font-bold tabular-nums text-ink">{variants}</span>
              <Button variant="secondary" iconOnly onClick={() => setVariants((n) => Math.min(FAST_EDIT_LIMITS.variants.max, n + 1))} aria-label="+">+</Button>
              <span className="text-xs text-ink-muted">{t("fastEdit.perEdit")}</span>
            </div>
          </div>
          <label className={`flex cursor-pointer items-start gap-3 rounded-card border px-4 py-3 transition ${varyCaption ? "border-primary bg-primary/10" : "border-line bg-surface hover:border-line-strong"}`}>
            <input type="checkbox" checked={varyCaption} onChange={(e) => setVaryCaption(e.target.checked)} className="mt-1 h-4 w-4 accent-primary" />
            <span>
              <span className="block text-sm font-semibold text-ink">✍️ {t("fastEdit.varyCaptionTitle")}</span>
              <span className="mt-0.5 block text-xs leading-snug text-ink-muted">{t("fastEdit.varyCaptionDesc")}</span>
            </span>
          </label>
        </div>
        {variants > 1 && templates.length > 0 && (
          // Pas d'aperçu des variantes (trop de place) : une ligne par template,
          // son état, et « Nouvelles variantes » pour en régénérer.
          <div className="mt-4">
            {genNote && <p className="mb-2 rounded-field bg-warning/10 px-3 py-2 text-xs font-medium text-warning">⚠️ {genNote}</p>}
            <ul className="divide-y divide-line rounded-card border border-line">
              {templates.map((x) => {
                const ready = (sheets[x.id]?.length ?? 0) >= variants - 1;
                return (
                  <li key={x.id} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{x.name}</span>
                    <span className="hidden text-xs text-ink-muted sm:inline">{ready ? t("fastEdit.variants.ready") : t("fastEdit.variants.atLaunch")}</span>
                    <button type="button" onClick={() => newVariants(x)} disabled={genBusy !== null}
                      className="shrink-0 text-xs font-semibold text-primary transition hover:underline disabled:opacity-50">
                      {genBusy === x.id ? t("fastEdit.variants.generating") : t("fastEdit.variants.regen")}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-xs text-ink-muted">💾 {t("fastEdit.variants.savedHint")}</p>
          </div>
        )}
      </Step>

      {/* Barre d'action + rendu du montage en série */}
      <RenderPanel
        edits={edits} outputs={outputs} variants={variants} varyCaption={varyCaption} blocked={missingCaption}
        buildJobs={(): { files: File[]; jobs: LaunchJob[] } => {
          const used = videos.filter((v) => templates.some((x) => cells.has(cellKey(v.key, x.id))));
          const jobs: LaunchJob[] = [];
          used.forEach((v, vi) => templates.forEach((x) => {
            if (!cells.has(cellKey(v.key, x.id))) return;
            jobs.push({ video: vi, videoName: v.file.name, templateId: x.id, templateName: x.name, base: x.source === "base", values: vals[x.id] ?? {} });
          }));
          return { files: used.map((v) => v.file), jobs };
        }}
      />
    </div>
  );
}

/* ── Petits éléments ───────────────────────────────────────────────────── */

function Step({ n, title, hint, right, children }: { n: number; title: string; hint?: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card padding="lg">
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
 *  quand il est choisi — un champ par TEXTE VARIABLE, reflété en direct. */
function TemplateCard({ tpl, on, onClick, clock, actions, values, onValue }: {
  tpl: Tpl; on: boolean; onClick: () => void; clock: number; actions?: CardAction[];
  values: Record<string, string>; onValue: (slot: string, v: string) => void;
}) {
  const { t } = useTranslation();
  const slots = variableSlots(tpl.doc);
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
          {showUses && <p className="text-xs text-ink-muted">{t("fastEdit.uses", { n: tpl.useCount ?? 0 })}</p>}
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
