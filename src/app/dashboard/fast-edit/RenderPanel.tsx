"use client";

// Fast Edit — barre d'action + rendu du MONTAGE EN SÉRIE.
// 1. Envoie les rushes (par morceaux), 2. lance la série (le serveur répond
// tout de suite avec un ticket et prépare en tâche de fond), 3. suit le
// ticket puis chaque rendu jusqu'à la vidéo finie (lecture + téléchargement),
// 4. duplication optionnelle, série par série.
//
// Les séries sont GARDÉES dans le navigateur 2 h (décision Sten 12/12 :
// rechargement, onglet fermé, retour plus tard sur DuupFlow), puis retirées
// toutes seules (les projets côté serveur, eux, vivent 6 h). Un rechargement
// ou une 2e série ne font jamais disparaître les résultats d'avant ; le suivi
// reprend tout seul.

import { scopedKey } from "./storage-scope";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTranslation } from "@/lib/i18n/context";
import { Badge, Button, Card } from "@/components/ui";
import { usePlanGate } from "../components/PlanGate";
import { FAST_EDIT_LIMITS, fastEditTokenEstimateCents } from "@/lib/fast-edit/templates";
import { formatTokens } from "@/lib/tokens";
import { plural } from "./plural";
import { FeIcon } from "./icons";

/** Qualité choisie AU TÉLÉCHARGEMENT (comme CapCut) : 1080p = le rendu tel
 *  quel ; 720p / 4K = converti à la demande par /api/fast-edit/export. */
type Quality = 720 | 1080 | 2160;
const QUALITIES: { q: Quality; label: string }[] = [{ q: 720, label: "720p" }, { q: 1080, label: "1080p" }, { q: 2160, label: "4K" }];
/** Déclenche le téléchargement d'une URL (même origine : le nom vient du serveur). */
function triggerDownload(url: string) {
  const a = document.createElement("a");
  a.href = url; a.download = ""; a.rel = "noopener";
  document.body.appendChild(a); a.click(); a.remove();
}

/** Envoie UN rush au serveur PAR MORCEAUX (8 Mo) : la mémoire du serveur
 *  ne dépend jamais du poids de la vidéo. Rejette avec le message du serveur. */
async function uploadOne(file: File, onPct: (pct: number) => void): Promise<string> {
  const err = async (r: Response | null) => new Error((r ? (await r.json().catch(() => null))?.error : null) || "");
  const init = await fetch(`/api/fast-edit/upload?name=${encodeURIComponent(file.name)}&size=${file.size}`, { method: "POST" }).catch(() => null);
  if (!init?.ok) throw await err(init);
  const { uploadId, chunk } = (await init.json()) as { uploadId: string; chunk: number };
  let offset = 0;
  while (offset < file.size) {
    const part = file.slice(offset, offset + chunk);
    let r: Response | null = null;
    let moved = false;
    // 3 essais par morceau (coupure réseau passagère).
    for (let attempt = 0; attempt < 3 && !r?.ok; attempt++) {
      if (attempt) await new Promise((res) => setTimeout(res, 800 * attempt));
      r = await fetch(`/api/fast-edit/upload?id=${uploadId}&offset=${offset}`, { method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: part }).catch(() => null);
      if (r?.status === 409) { // déjà reçu ou en cours d'écriture : on reprend où le serveur en est
        const b = await r.json().catch(() => null);
        if (typeof b?.received === "number") { offset = b.received; moved = true; }
        break;
      }
      if (r && !r.ok && r.status < 500) break; // refus définitif (trop lourde…)
    }
    if (moved) { await new Promise((res) => setTimeout(res, 300)); continue; }
    if (!r?.ok) throw await err(r);
    const b = await r.json().catch(() => null);
    offset = typeof b?.received === "number" ? b.received : offset + part.size;
    onPct(Math.min(100, Math.round((offset / file.size) * 100)));
  }
  return uploadId;
}
/** Rushes déjà envoyés (même fichier choisi) : pas renvoyés si on relance
 *  après un échec. Oubliés dès qu'une série les a utilisés (le serveur les
 *  a alors rangés dans le projet de la série). */
const sentFiles = new WeakMap<File, string>();

export type LaunchJob = { video: number; videoName: string; templateId: string; templateName: string; base: boolean; values: Record<string, string>; /** a des textes à varier */ textual: boolean };
type Row = { videoName: string; templateName: string; variant: number; jobId: string | null; status: string; variantId?: string | null; durationSec?: number | null; error?: string | null; position?: number | null };
type Dup = { id: string; status: string; progress: number; requested: number; message?: string | null; files: { name: string; url: string }[]; doneAt?: number };
type Batch = {
  batchId: string; createdAt: number; status: "preparing" | "launched" | "failed" | "lost" | "cancelled";
  step: string; error: string | null; projectId: string | null; notes: string[];
  /** Montages demandés (pour nommer les rendus quand le ticket revient). */
  jobs: Pick<LaunchJob, "videoName" | "templateName">[];
  rows: Row[]; dup: Dup | null;
  /** Tokens IA débités pour les variantes de cette série (centimes). */
  tokensCents?: number;
  /** Fin de la série (plus aucun montage en cours) : départ des 2 h d'affichage. */
  finishedAt?: number;
  /** « Tout arrêter » : montages en file annulés et tokens IA remboursés. */
  stopped?: { cancelled: number; refundedCents: number };
};
type Allowance = { includedLeftCents: number; balanceCents: number; canSend: boolean; unlimited?: boolean };

const BATCHES_KEY = "duup.fastEdit.batches.v1";
/** 2 h à l'écran comptées depuis la FIN de la série (dernière vidéo sortie) —
 *  même durée que le serveur (FAST_EDIT_KEEP_MS, lib/ai-editor/store.ts). */
const BATCH_TTL_MS = 2 * 3600_000;
/** Garde-fou : une série qui ne se termine jamais (onglet fermé, serveur
 *  redémarré…) ne reste pas indéfiniment. */
const UNFINISHED_MAX_MS = 24 * 3600_000;
/** Série finie = lancée (ou échouée) et plus aucun montage en cours. */
function isFinished(b: Batch): boolean {
  return b.status !== "preparing" && !b.rows.some((r) => r.status === "running");
}
function isAlive(b: Batch, now = Date.now()): boolean {
  return b.finishedAt ? now - b.finishedAt < BATCH_TTL_MS : now - b.createdAt < UNFINISHED_MAX_MS;
}
/** Les copies de duplication sont effacées du serveur 1 h après leur création. */
const DUP_TTL_MS = 3600_000;
const MAX_KEPT = 6;
function readBatches(): Batch[] {
  try {
    const l = JSON.parse(localStorage.getItem(scopedKey(BATCHES_KEY)) ?? "[]") as Batch[];
    if (!Array.isArray(l)) return [];
    // Séries enregistrées avant finishedAt : on part de leur lancement (prudent).
    return l.filter((b) => b?.batchId)
      .map((b) => (!b.finishedAt && isFinished(b) ? { ...b, finishedAt: b.createdAt } : b))
      .filter((b) => isAlive(b));
  } catch { return []; }
}

/** Durée d'une vidéo lue dans le navigateur (0 si illisible : le serveur tranchera). */
function videoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    const done = (sec: number) => { clearTimeout(timer); URL.revokeObjectURL(url); v.removeAttribute("src"); resolve(Number.isFinite(sec) ? sec : 0); };
    const timer = setTimeout(() => done(0), 8000);
    v.preload = "metadata";
    v.onloadedmetadata = () => done(v.duration);
    v.onerror = () => done(0);
    v.src = url;
  });
}

export function RenderPanel({ edits, outputs, variants, varyCaption, variantAi, varyRush, rushOpts, blocked, buildJobs }: {
  edits: number; outputs: number; variants: number; varyCaption: boolean; variantAi: boolean; varyRush: boolean; rushOpts: import("@/lib/fast-edit/rush").RushOptions;
  /** Raison qui empêche de lancer (affichée telle quelle), ou null. */
  blocked: string | null;
  /** opts = réglages ⚙ de chaque vidéo (son ajouté, anti-IA), alignés sur files. */
  buildJobs: () => { files: File[]; jobs: LaunchJob[]; opts: (import("./VideoSettingsModal").VidOpts | null)[] };
}) {
  const { t, locale } = useTranslation();
  const planGate = usePlanGate();
  const [sending, setSending] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [dupSending, setDupSending] = useState<string | null>(null);
  /** Vidéos cochées, par série (ids de variantes) — comme le duplicateur. */
  const [sel, setSel] = useState<Record<string, string[]>>({});
  const [deleting, setDeleting] = useState<string | null>(null);
  // Qualité de téléchargement par série, et conversion en cours (720p / 4K).
  const [quality, setQuality] = useState<Record<string, Quality>>({});
  const [converting, setConverting] = useState<{ batchId: string; q: Quality; done: number; total: number } | null>(null);
  const [dlErr, setDlErr] = useState<Record<string, string>>({});
  /** Télécharge 1 vidéo (one) ou une archive (zip) dans la qualité choisie :
   *  1080p part tout de suite ; 720p / 4K est d'abord converti (progression). */
  const downloadIn = async (b: Batch, ids: string[], kind: "one" | "zip") => {
    if (!b.projectId || !ids.length || converting) return;
    const q = quality[b.batchId] ?? 1080;
    const url = kind === "one"
      ? `/api/ai-editor/variant?projectId=${b.projectId}&id=${ids[0]}&dl=1&q=${q}`
      : `/api/ai-editor/variant/zip?projectId=${b.projectId}&ids=${ids.join(",")}&q=${q}`;
    setDlErr((m) => ({ ...m, [b.batchId]: "" }));
    if (q === 1080) return triggerDownload(url);
    setConverting({ batchId: b.batchId, q, done: 0, total: ids.length });
    try {
      const r = await fetch("/api/fast-edit/export", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId: b.projectId, ids, quality: q }) }).catch(() => null);
      const body = r ? await r.json().catch(() => null) : null;
      if (!r?.ok || !body?.id) throw new Error(body?.error || t("fastEdit.dl.err"));
      for (;;) {
        await new Promise((res) => setTimeout(res, 1500));
        const st = await fetch(`/api/fast-edit/export?id=${body.id}`).then((x) => x.json()).catch(() => null);
        if (!st || st.status === "unknown") throw new Error(t("fastEdit.dl.err"));
        setConverting({ batchId: b.batchId, q, done: st.done ?? 0, total: st.total ?? ids.length });
        if (st.status === "failed") throw new Error(st.error || t("fastEdit.dl.err"));
        if (st.status === "done") break;
      }
      triggerDownload(url);
    } catch (e) {
      setDlErr((m) => ({ ...m, [b.batchId]: (e as Error).message || t("fastEdit.dl.err") }));
    } finally {
      setConverting(null);
    }
  };
  const [tick, setTick] = useState(0);
  const resultsRef = useRef<HTMLDivElement>(null);
  /** Fichiers de chaque série (pour oublier leurs envois une fois utilisés). */
  const filesOf = useRef(new Map<string, File[]>());
  // Tokens IA (même enveloppe que le Claude intégré / la Duplication IA).
  const [allowance, setAllowance] = useState<Allowance | null>(null);
  const refreshAllowance = async () => {
    const d = await fetch("/api/ai-dup/allowance").then((r) => r.json()).catch(() => null);
    if (d?.allowance) setAllowance(d.allowance);
  };
  useEffect(() => { void refreshAllowance(); }, []);

  // Séries gardées : relues au chargement, réécrites à chaque changement.
  useEffect(() => { setBatches(readBatches()); setLoaded(true); }, []);
  // Page restée ouverte : les séries finies depuis plus de 2 h disparaissent d'elles-mêmes.
  const [, setNow] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(Date.now());
      setBatches((l) => (l.some((b) => !isAlive(b)) ? l.filter((b) => isAlive(b)) : l));
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(scopedKey(BATCHES_KEY), JSON.stringify(batches.slice(0, MAX_KEPT))); } catch { /* plein : tant pis */ }
  }, [batches, loaded]);
  // Dernière vidéo sortie → les 2 h d'affichage commencent maintenant.
  useEffect(() => {
    if (batches.some((b) => !b.finishedAt && isFinished(b))) {
      setBatches((l) => l.map((b) => (!b.finishedAt && isFinished(b) ? { ...b, finishedAt: Date.now() } : b)));
    }
  }, [batches]);
  const patch = (id: string, f: (b: Batch) => Batch) => setBatches((l) => l.map((b) => (b.batchId === id ? f(b) : b)));

  const launch = async () => {
    setErr(null);
    const { files, jobs, opts } = buildJobs();
    if (!jobs.length) return;
    // Plan gratuit : fenêtre « ce module nécessite un plan » AVANT tout envoi.
    if (!planGate.guard("ai_editor")) return;
    // Trop lourde : refusée AVANT l'envoi (le serveur coupe net à 2 Go).
    const heavy = files.find((f) => f.size > FAST_EDIT_LIMITS.uploadBytes);
    if (heavy) { setErr(t("fastEdit.run.tooBig", { name: heavy.name })); return; }
    // Trop longue : le moteur monte 90 s max — on le dit AVANT d'envoyer 1 Go pour rien.
    setSending(t("fastEdit.run.checking"));
    for (const f of files) {
      const sec = await videoDuration(f);
      if (sec > FAST_EDIT_LIMITS.maxSec + 2) { setSending(null); setErr(t("fastEdit.run.tooLong", { name: f.name, max: FAST_EDIT_LIMITS.maxSec })); return; }
    }
    // 1) Les rushes, UN PAR UN (le serveur les écrit directement sur disque).
    //    2) Le lancement. Si le serveur a perdu un envoi (balayé, redémarré),
    //    on renvoie SEULEMENT celui-là et on relance, une fois.
    for (let round = 0; round < 2; round++) {
      const uploads: string[] = [];
      const soundIds: (string | null)[] = [];
      try {
        for (let i = 0; i < files.length; i++) {
          const f = files[i];
          let id = sentFiles.get(f);
          if (!id) {
            setSending(t("fastEdit.run.uploading", { i: i + 1, n: files.length, pct: 0 }));
            id = await uploadOne(f, (pct) => setSending(t("fastEdit.run.uploading", { i: i + 1, n: files.length, pct })));
            sentFiles.set(f, id);
          }
          uploads.push(id);
        }
        // Sons ajoutés (réglage ⚙ par vidéo) : même tuyau d'envoi que les rushes,
        // gardés en cache aussi (le même son sur 10 vidéos part une seule fois).
        for (const o of opts) {
          const snd = o?.sound;
          if (!snd) { soundIds.push(null); continue; }
          let sid = sentFiles.get(snd);
          if (!sid) {
            setSending(t("fastEdit.vset.uploadingSound", { pct: 0 }));
            sid = await uploadOne(snd, (pct) => setSending(t("fastEdit.vset.uploadingSound", { pct })));
            sentFiles.set(snd, sid);
          }
          soundIds.push(sid);
        }
      } catch (e) {
        setSending(null);
        setErr((e as Error).message || t("fastEdit.run.sendErr"));
        return;
      }
      setSending(t("fastEdit.run.launching"));
      const r = await fetch("/api/fast-edit/render", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uploads, names: files.map((f) => f.name), variants, varyCaption, variantAi, varyRush, rushOpts,
          videoOpts: opts.map((o, i) => (o ? {
            aiMask: o.aiMask,
            sound: soundIds[i] ? { upload: soundIds[i], mode: o.soundMode, volume: o.soundVolume / 100 } : null,
          } : null)),
          jobs: jobs.map((j) => ({ video: j.video, templateId: j.templateId, base: j.base, values: j.values, label: `${j.templateName} · ${j.videoName.replace(/\.[a-z0-9]+$/i, "")}` })),
        }),
      }).catch(() => null);
      const body = r ? await r.json().catch(() => null) : null;
      if (r?.status === 410 && body?.code === "UPLOAD_MISSING" && round === 0) {
        for (const i of (body.missing ?? []) as number[]) if (files[i]) sentFiles.delete(files[i]);
        continue;
      }
      if (r?.status === 410 && body?.code === "SOUND_MISSING" && round === 0) {
        for (const i of (body.missing ?? []) as number[]) { const snd = opts[i]?.sound; if (snd) sentFiles.delete(snd); }
        continue;
      }
      setSending(null);
      if (!r?.ok || !body?.batchId) { setErr(body?.error ?? t("fastEdit.run.sendErr")); return; }
      filesOf.current.set(body.batchId, [...files, ...opts.flatMap((o) => (o?.sound ? [o.sound] : []))]);
      const b: Batch = {
        batchId: body.batchId, createdAt: Date.now(), status: "preparing", step: t("fastEdit.run.launching"),
        error: null, projectId: null, notes: [], jobs: jobs.map((j) => ({ videoName: j.videoName, templateName: j.templateName })), rows: [], dup: null,
      };
      setBatches((l) => [b, ...l].slice(0, MAX_KEPT));
      setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
      return;
    }
  };

  // Suivi : tickets en préparation, puis rendus en cours (toutes les 3 s).
  const preparing = batches.filter((b) => b.status === "preparing");
  /** Annuler une série EN PRÉPARATION : le serveur s'arrête à la prochaine
   *  étape (quelques secondes), rend le quota ; le suivi du ticket voit « cancelled ». */
  const [cancelling, setCancelling] = useState<string[]>([]);
  const cancelBatch = async (b: Batch) => {
    if (!window.confirm(t("fastEdit.run.confirmCancel"))) return;
    setErr(null);
    setCancelling((l) => [...l, b.batchId]);
    const r = await fetch(`/api/fast-edit/render?batch=${b.batchId}`, { method: "DELETE" }).catch(() => null);
    const body = r ? await r.json().catch(() => null) : null;
    if (!r?.ok) { setCancelling((l) => l.filter((x) => x !== b.batchId)); setErr(body?.error ?? t("fastEdit.run.cancelErr")); return; }
    patch(b.batchId, (x) => ({ ...x, step: t("fastEdit.run.cancelling") }));
  };
  /** « Tout arrêter » une série LANCÉE : le serveur annule les montages en file
   *  (non comptés, tokens IA remboursés au prorata) ; ceux déjà en encodage vont
   *  au bout et les vidéos prêtes restent. `ask` : false quand la barre du bas a
   *  déjà demandé confirmation pour toutes les séries. */
  const [stopping, setStopping] = useState<string[]>([]);
  const stopBatch = async (b: Batch, ask = true) => {
    if (ask && !window.confirm(t("fastEdit.run.confirmStop"))) return;
    setErr(null);
    setStopping((l) => [...l, b.batchId]);
    const r = await fetch(`/api/fast-edit/render?batch=${b.batchId}`, { method: "DELETE" }).catch(() => null);
    const body = r ? await r.json().catch(() => null) : null;
    setStopping((l) => l.filter((x) => x !== b.batchId));
    if (!r?.ok) { setErr(body?.error ?? t("fastEdit.run.stopErr")); return; }
    const cancelled = Number(body?.cancelled) || 0, refundedCents = Number(body?.refundedCents) || 0;
    patch(b.batchId, (x) => ({ ...x, stopped: { cancelled, refundedCents }, tokensCents: Math.max(0, (x.tokensCents ?? 0) - refundedCents) }));
    if (refundedCents) void refreshAllowance();
  };
  /** Barre du bas : arrête TOUT ce qui tourne (préparations comprises), une seule confirmation. */
  const stopAll = async () => {
    if (!window.confirm(t("fastEdit.run.confirmStop"))) return;
    const live = batches.filter((b) => b.status === "preparing" || (b.status === "launched" && !b.stopped && b.rows.some((r) => r.status === "running")));
    for (const b of live) {
      if (b.status === "preparing") {
        setCancelling((l) => [...l, b.batchId]);
        await fetch(`/api/fast-edit/render?batch=${b.batchId}`, { method: "DELETE" }).catch(() => null);
        patch(b.batchId, (x) => ({ ...x, step: t("fastEdit.run.cancelling") }));
      } else await stopBatch(b, false);
    }
  };
  const runningIds = batches.flatMap((b) => b.rows.filter((r) => r.jobId && r.status === "running").map((r) => r.jobId!));
  const watching = preparing.map((b) => b.batchId).join(",") + "|" + runningIds.join(",");
  useEffect(() => {
    if (!preparing.length && !runningIds.length) return;
    const id = window.setTimeout(async () => {
      for (const b of preparing) {
        const r = await fetch(`/api/fast-edit/render?batch=${b.batchId}`).then((x) => x.json()).catch(() => null);
        if (!r) continue;
        if (r.status === "preparing") { patch(b.batchId, (x) => ({ ...x, step: r.step || x.step })); continue; }
        if (r.status === "unknown") { patch(b.batchId, (x) => ({ ...x, status: "lost", error: t("fastEdit.run.lostBatch") })); continue; }
        if (r.status === "cancelled") { patch(b.batchId, (x) => ({ ...x, status: "cancelled", step: "", error: null })); continue; }
        if (r.status === "failed") { patch(b.batchId, (x) => ({ ...x, status: "failed", error: r.error || t("fastEdit.run.sendErr") })); continue; }
        // Lancée : les envois ont été rangés dans le projet, on les oublie.
        filesOf.current.get(b.batchId)?.forEach((f) => sentFiles.delete(f));
        if (r.tokensCents) void refreshAllowance();
        patch(b.batchId, (x) => ({
          ...x, status: "launched", projectId: r.projectId, notes: r.notes ?? [], tokensCents: r.tokensCents ?? 0,
          rows: (r.jobs as { jobId: string | null; job: number; variant: number; error?: string }[]).map((j) => ({
            videoName: x.jobs[j.job]?.videoName ?? "", templateName: x.jobs[j.job]?.templateName ?? "", variant: j.variant,
            jobId: j.jobId ?? null, status: j.jobId ? "running" : "failed", error: j.error,
          })),
        }));
      }
      if (runningIds.length) {
        const r = await fetch(`/api/fast-edit/render?ids=${runningIds.join(",")}`).then((x) => x.json()).catch(() => null);
        if (r?.jobs) {
          const by = new Map<string, { status?: string; variantId?: string | null; durationSec?: number | null; error?: string | null; position?: number | null }>(
            r.jobs.map((j: { id: string }) => [j.id, j]));
          setBatches((l) => l.map((b) => ({ ...b, rows: b.rows.map((row) => {
            const u = row.jobId ? by.get(row.jobId) : undefined;
            if (!u) return row;
            const lost = u.status === "unknown";
            return { ...row, status: lost ? "failed" : (u.status ?? row.status), variantId: u.variantId, durationSec: u.durationSec, error: lost ? t("fastEdit.run.lost") : (locale === "fr" ? u.error : null), position: u.position };
          }) })));
        }
      }
      setTick((n) => n + 1);
    }, 3000);
    return () => window.clearTimeout(id);
  }, [watching, tick, t]); // eslint-disable-line react-hooks/exhaustive-deps

  // Suivi des duplications en cours.
  const dupRunningIds = batches.filter((b) => b.dup?.status === "running").map((b) => b.batchId).join(",");
  useEffect(() => {
    if (!dupRunningIds) return;
    const id = window.setTimeout(async () => {
      for (const b of batches.filter((x) => x.dup?.status === "running")) {
        const r = await fetch(`/api/fast-edit/duplicate?id=${b.dup!.id}`).then((x) => x.json()).catch(() => null);
        if (!r) continue;
        patch(b.batchId, (x) => ({ ...x, dup: x.dup && (r.status === "unknown"
          ? { ...x.dup, status: "failed", message: t("fastEdit.run.lost") }
          : { ...x.dup, status: r.status, progress: r.progress ?? x.dup.progress, files: r.files ?? x.dup.files, message: r.message, ...(r.status !== "running" ? { doneAt: Date.now() } : {}) }) }));
      }
      setTick((n) => n + 1);
    }, 3000);
    return () => window.clearTimeout(id);
  }, [dupRunningIds, tick, t]); // eslint-disable-line react-hooks/exhaustive-deps

  const duplicate = async (b: Batch) => {
    const ids = b.rows.filter((r) => r.status === "done" && r.variantId).map((r) => r.variantId!);
    if (!b.projectId || !ids.length) return;
    if (!planGate.guard("ai_editor")) return;
    setErr(null); setDupSending(b.batchId);
    const r = await fetch("/api/fast-edit/duplicate", {
      method: "POST", headers: { "Content-Type": "application/json" },
      // Duplication = étape séparée : 1 copie unique par vidéo produite.
      body: JSON.stringify({ projectId: b.projectId, variantIds: ids, count: 1 }),
    }).catch(() => null);
    setDupSending(null);
    const body = r ? await r.json().catch(() => null) : null;
    if (!r?.ok || !body?.id) { setErr(body?.error ?? t("fastEdit.dup.err")); return; }
    patch(b.batchId, (x) => ({ ...x, dup: { id: body.id, status: "running", progress: 0, requested: body.requested ?? ids.length, files: [] } }));
  };

  /** Supprime des vidéos produites d'une série (serveur + écran). */
  const removeVariants = async (b: Batch, ids: string[]) => {
    if (!b.projectId || !ids.length) return;
    if (!window.confirm(plural(t, "fastEdit.run.confirmDelete", ids.length))) return;
    setErr(null); setDeleting(b.batchId);
    const res = await Promise.all(ids.map((id) => fetch("/api/ai-editor/variant", {
      method: "DELETE", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: b.projectId, id }),
    }).then(async (r) => ({ id, ok: r.ok || r.status === 404, msg: r.ok ? null : (await r.json().catch(() => null))?.error as string | undefined }))
      .catch(() => ({ id, ok: false, msg: undefined as string | undefined }))));
    setDeleting(null);
    const gone = new Set(res.filter((x) => x.ok).map((x) => x.id));
    const bad = res.find((x) => !x.ok);
    if (bad) setErr(bad.msg || t("fastEdit.run.deleteErr"));
    setSel((m) => ({ ...m, [b.batchId]: (m[b.batchId] ?? []).filter((id) => !gone.has(id)) }));
    setBatches((l) => l.flatMap((x) => {
      if (x.batchId !== b.batchId) return [x];
      const rows = x.rows.filter((r) => !(r.variantId && gone.has(r.variantId)));
      return rows.length || x.dup ? [{ ...x, rows }] : [];
    }));
  };

  // Appels IA : 1 directeur artistique par template à varier, + 1 par
  // caption différente si « Varier la caption » est coché.
  let aiCalls = 0;
  if (variants > 1 && edits) {
    const { jobs } = buildJobs();
    const textual = jobs.filter((j) => j.textual);
    if (variantAi) aiCalls = new Set(textual.map((j) => j.templateId)).size;
    if (varyCaption) aiCalls += new Set(textual.map((j) => j.templateId + JSON.stringify(j.values))).size;
  }
  const estCents = fastEditTokenEstimateCents(aiCalls, variants);
  const busy = !!sending || preparing.length > 0 || runningIds.length > 0;
  /** Quelque chose peut encore être arrêté (préparation, ou montages d'une série pas déjà arrêtée). */
  const canStop = !sending && batches.some((b) => (b.status === "preparing" && !cancelling.includes(b.batchId))
    || (b.status === "launched" && !b.stopped && b.rows.some((r) => r.status === "running")));
  const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const summary = outputs
    ? `${plural(t, "fastEdit.unit.edit", edits)} × ${plural(t, "fastEdit.unit.variant", variants)} = ${plural(t, "fastEdit.unit.video", outputs)}${outputs < edits * variants ? ` ${t("fastEdit.unit.noText")}` : ""}`
    : t("fastEdit.summaryEmpty");

  return (
    <>
      <div ref={resultsRef} className="space-y-6">
        {batches.map((b) => {
          const done = b.rows.filter((r) => r.status === "done").length;
          const failed = b.rows.filter((r) => r.status === "failed").length;
          const cancelledRows = b.rows.filter((r) => r.status === "cancelled").length;
          const total = b.rows.length;
          const running = b.rows.some((r) => r.status === "running");
          const doneIds = b.rows.filter((r) => r.status === "done" && r.variantId);
          const url = (r: Row, dl = false) => `/api/ai-editor/variant?projectId=${b.projectId}&id=${r.variantId}${dl ? "&dl=1" : ""}`;
          const allIds = doneIds.map((r) => r.variantId!);
          const picked = (sel[b.batchId] ?? []).filter((id) => allIds.includes(id));
          const allPicked = allIds.length > 0 && picked.length === allIds.length;
          const q = quality[b.batchId] ?? 1080;
          const conv = converting?.batchId === b.batchId ? converting : null;
          const toggle = (id: string) => setSel((m) => { const cur = m[b.batchId] ?? []; return { ...m, [b.batchId]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] }; });
          return (
            <Card key={b.batchId} padding="lg">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-ink">{t("fastEdit.run.batchTitle", { time: time(b.createdAt) })}</h2>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {b.tokensCents ? <>{t("fastEdit.tokens.used", { tokens: formatTokens(b.tokensCents) })} · </> : null}
                    {b.status === "preparing" ? b.step
                      : b.status === "cancelled" ? t("fastEdit.run.cancelled")
                      : b.status === "launched" ? <>{plural(t, "fastEdit.run.progress", total, { done })}{failed ? ` · ${t("fastEdit.run.failedN", { n: failed })}` : ""}{cancelledRows ? ` · ${t("fastEdit.run.cancelledN", { n: cancelledRows })}` : ""}</>
                      : <span className="text-danger">{b.error}</span>}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {b.status === "launched" && !running && done > 0 && done === total && <Badge variant="success">{t("fastEdit.run.allDone")}</Badge>}
                  {b.status === "launched" && !running && doneIds.length > 0 && !b.dup && (
                    <Button variant="secondary" onClick={() => duplicate(b)} disabled={dupSending !== null}>
                      {dupSending === b.batchId ? t("fastEdit.dup.runningShort") : plural(t, "fastEdit.dup.cta", doneIds.length)}
                    </Button>
                  )}
                  {b.status === "launched" && running && (
                    <Button variant="danger" onClick={() => void stopBatch(b)} disabled={!!b.stopped || stopping.includes(b.batchId)}>
                      {b.stopped || stopping.includes(b.batchId) ? t("fastEdit.run.stopping") : t("fastEdit.run.stopAll")}
                    </Button>
                  )}
                  {b.status === "preparing" && (
                    <Button variant="secondary" onClick={() => cancelBatch(b)} disabled={cancelling.includes(b.batchId)}>
                      {cancelling.includes(b.batchId) ? t("fastEdit.run.cancelling") : t("fastEdit.run.cancel")}
                    </Button>
                  )}
                  {(b.status !== "preparing" && !running && b.dup?.status !== "running") && (
                    <Button variant="secondary" onClick={() => setBatches((l) => l.filter((x) => x.batchId !== b.batchId))}>{t("fastEdit.run.dismiss")}</Button>
                  )}
                </div>
              </div>

              {b.stopped && (
                <p className="mb-4 rounded-control bg-subtle px-3 py-2 text-xs text-ink-muted">
                  {running ? t("fastEdit.run.stopFinishing") : plural(t, "fastEdit.run.stopped", b.stopped.cancelled)}
                  {b.stopped.refundedCents > 0 && <> · {t("fastEdit.run.refunded", { tokens: formatTokens(b.stopped.refundedCents) })}</>}
                </p>
              )}
              {b.status === "preparing" && (
                <div className="h-2 overflow-hidden rounded-pill bg-subtle"><div className="h-full w-1/3 animate-pulse rounded-pill bg-primary" /></div>
              )}
              {b.notes.map((n) => <p key={n} className="mb-3 rounded-field bg-warning/10 px-3 py-2 text-xs font-medium text-warning">{n}</p>)}

              {/* Barre groupée (comme le duplicateur) : tout / sélection. */}
              {b.projectId && allIds.length > 0 && (
                <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control border border-line bg-subtle px-3 py-2">
                  <label className="mr-1 flex cursor-pointer select-none items-center gap-2 text-xs font-medium text-ink-muted">
                    <input type="checkbox" checked={allPicked} onChange={() => setSel((m) => ({ ...m, [b.batchId]: allPicked ? [] : allIds }))} className="h-4 w-4 cursor-pointer rounded-field accent-primary" />
                    {picked.length > 0 ? plural(t, "fastEdit.run.nSelected", picked.length) : t("fastEdit.run.selectAll")}
                  </label>
                  {picked.length > 0 && (
                    <>
                      <Button variant="secondary" onClick={() => void downloadIn(b, picked, "zip")} disabled={!!converting}>{t("fastEdit.run.downloadSel", { n: picked.length })}</Button>
                      <Button variant="danger" onClick={() => void removeVariants(b, picked)} disabled={deleting !== null || b.dup?.status === "running"}>
                        {deleting === b.batchId ? t("fastEdit.run.deleting") : t("fastEdit.run.deleteSel", { n: picked.length })}
                      </Button>
                    </>
                  )}
                  <span className="flex-1" />
                  {/* Qualité du téléchargement (comme l'export CapCut) */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-ink-muted">{t("fastEdit.dl.quality")}</span>
                    <div className="inline-flex rounded-control border border-line bg-surface p-0.5" role="radiogroup" aria-label={t("fastEdit.dl.quality")}>
                      {QUALITIES.map((o) => (
                        <button key={o.q} type="button" role="radio" aria-checked={q === o.q} disabled={!!converting}
                          onClick={() => setQuality((m) => ({ ...m, [b.batchId]: o.q }))}
                          title={t(`fastEdit.dl.hint${o.q}`)}
                          className={`rounded-field px-2.5 py-1 text-xs font-semibold transition ${q === o.q ? "bg-primary text-white" : "text-ink-muted hover:text-ink"}`}>
                          {o.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Button variant="secondary" onClick={() => void downloadIn(b, allIds, "zip")} disabled={!!converting}>
                    <span className="flex items-center gap-2"><FeIcon name="download" />{plural(t, "fastEdit.run.downloadAll", allIds.length)}</span>
                  </Button>
                </div>
              )}
              {conv && (
                <div className="mb-3 rounded-control border border-line bg-subtle px-3 py-2">
                  <p className="text-xs font-medium text-ink">{t("fastEdit.dl.converting", { q: conv.q === 2160 ? "4K" : `${conv.q}p`, done: conv.done, total: conv.total })}</p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-pill bg-surface">
                    <div className="h-full rounded-pill bg-primary transition-all" style={{ width: `${Math.max(4, (conv.done / Math.max(1, conv.total)) * 100)}%` }} />
                  </div>
                </div>
              )}
              {dlErr[b.batchId] && <p className="mb-3 text-xs font-medium text-danger">{dlErr[b.batchId]}</p>}

              {b.rows.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {b.rows.map((r, i) => (
                    <div key={i} className={`overflow-hidden rounded-card border bg-surface ${r.variantId && picked.includes(r.variantId) ? "border-primary ring-2 ring-primary/40" : "border-line"}`}>
                      <div className="relative grid place-items-center bg-black" style={{ aspectRatio: "9 / 16" }}>
                        {r.status === "done" && r.variantId && (
                          <button type="button" aria-pressed={picked.includes(r.variantId)} title={t("fastEdit.run.select")} aria-label={t("fastEdit.run.select")}
                            onClick={() => toggle(r.variantId!)}
                            className={`absolute left-2 top-2 z-10 grid h-7 w-7 place-items-center rounded-field border-2 border-white transition ${picked.includes(r.variantId) ? "bg-primary text-white" : "bg-ink/30 text-transparent hover:bg-ink/50"}`}>
                            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 6 9 17l-5-5" /></svg>
                          </button>
                        )}
                        {r.status === "done" && r.variantId ? (
                          <video src={url(r)} controls playsInline preload="metadata" className="h-full w-full object-cover" />
                        ) : r.status === "cancelled" ? (
                          <p className="px-3 text-center text-xs text-white/80">{t("fastEdit.run.rowCancelled")}</p>
                        ) : r.status === "failed" ? (
                          <p className="px-3 text-center text-xs text-white/80">{r.error || t("fastEdit.run.failed")}</p>
                        ) : (
                          <p className="px-3 text-center text-xs text-white/80">{r.position ? t("fastEdit.run.queued", { n: r.position }) : t("fastEdit.run.rendering")}</p>
                        )}
                      </div>
                      <div className="space-y-1 px-2.5 py-2">
                        <p className="truncate text-xs font-semibold text-ink">{r.templateName}{b.rows.some((x) => x.variant > 1) ? ` · V${r.variant}` : ""}</p>
                        <p className="truncate text-xs text-ink-muted">{r.videoName}{r.durationSec ? ` · ${r.durationSec.toFixed(1)} s` : ""}</p>
                        {r.status === "done" && r.variantId && (
                          <button type="button" onClick={() => void downloadIn(b, [r.variantId!], "one")} disabled={!!converting}
                            className="block w-full rounded-field border border-line px-2 py-1 text-center text-xs font-medium text-ink-muted hover:text-ink disabled:opacity-60">
                            {t("fastEdit.run.download")}{q !== 1080 ? ` · ${q === 2160 ? "4K" : `${q}p`}` : ""}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {b.dup && (
                <div className="mt-5 border-t border-line pt-4">
                  <p className="text-sm font-semibold text-ink">{t("fastEdit.dup.title")}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {b.dup.status === "running" ? t("fastEdit.dup.running", { pct: b.dup.progress })
                      : b.dup.status === "done" ? plural(t, "fastEdit.dup.done", b.dup.requested, { done: b.dup.files.length })
                      : (b.dup.message || t("fastEdit.dup.err"))}
                  </p>
                  {b.dup.status === "running" && (
                    <div className="mt-2 h-2 overflow-hidden rounded-pill bg-subtle">
                      <div className="h-full rounded-pill bg-primary transition-all" style={{ width: `${Math.max(3, b.dup.progress)}%` }} />
                    </div>
                  )}
                  {b.dup.doneAt && Date.now() - b.dup.doneAt >= DUP_TTL_MS ? (
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <p className="text-xs text-ink-muted">{t("fastEdit.dup.expired")}</p>
                      <Button variant="secondary" onClick={() => patch(b.batchId, (x) => ({ ...x, dup: null }))}>{t("fastEdit.dup.again")}</Button>
                    </div>
                  ) : b.dup.files.length > 0 && (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {b.dup.files.map((f) => (
                        <a key={f.name} href={f.url} download={f.name} className="flex items-center justify-between gap-2 rounded-field border border-line px-3 py-2 text-xs font-medium text-ink-muted hover:text-ink">
                          <span className="truncate">{f.name}</span><span className="shrink-0">{t("fastEdit.run.download")}</span>
                        </a>
                      ))}
                    </div>
                  )}
                  {b.dup.status === "done" && !(b.dup.doneAt && Date.now() - b.dup.doneAt >= DUP_TTL_MS) && <p className="mt-3 text-xs text-ink-muted">{t("fastEdit.dup.alsoInLibrary")}</p>}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* Barre d'action — marge à droite : la bulle d'aide et la cloche
          (fixées en bas à droite) ne la recouvrent jamais. */}
      <div className="sticky bottom-4 z-20 sm:mr-20" data-tour-id="fe-launch">
        <Card padding="md" className="flex flex-wrap items-center justify-between gap-3 shadow-2">
          <div>
            <p className="text-sm font-semibold text-ink">{summary}</p>
            <p className="text-xs text-ink-muted">{err ? <span className="text-danger">{err}</span> : blocked ? <span className="text-warning">{blocked}</span> : busy && !sending ? t("fastEdit.run.waitBatch") : t("fastEdit.run.hint")}</p>
            {edits > 0 && (
              // Toujours visible : coût du lancement (0 sans « Varier la caption »)
              // + ce qu'il reste au user, pour qu'il sache avant de cliquer.
              <p className="mt-1 text-xs text-ink-muted">
                {estCents > 0 ? t("fastEdit.tokens.est", { tokens: formatTokens(estCents) }) : t(variants > 1 ? "fastEdit.tokens.freeClassic" : "fastEdit.tokens.free")}
                {allowance && (allowance.unlimited ? <> · {t("fastEdit.tokens.unlimited")}</>
                  : allowance.canSend ? <> · {t("fastEdit.tokens.left", { included: formatTokens(allowance.includedLeftCents), balance: formatTokens(allowance.balanceCents) })}</>
                  : estCents > 0 ? <> · <span className="text-warning">{t("fastEdit.tokens.empty")}</span> <Link href="/dashboard/abonnement" className="font-semibold underline">{t("fastEdit.tokens.buy")}</Link></>
                  : <> · {t("fastEdit.tokens.none")} <Link href="/dashboard/abonnement" className="font-semibold underline">{t("fastEdit.tokens.buy")}</Link></>)}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canStop && (
              <Button variant="danger" onClick={() => void stopAll()} disabled={stopping.length > 0}>
                {stopping.length > 0 ? t("fastEdit.run.stopping") : t("fastEdit.run.stopAll")}
              </Button>
            )}
            <Button onClick={launch} disabled={!edits || !!blocked || busy}>
              {sending ?? (busy ? t("fastEdit.run.rendering") : t("fastEdit.launch"))}
            </Button>
          </div>
        </Card>
      </div>
    </>
  );
}
