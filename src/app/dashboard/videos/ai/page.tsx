"use client";

// « Duplication IA en 1 clic » (BETA).
// Parcours : 1 vidéo déposée → mode (Invisible / Variations) → nombre de copies
// → indications optionnelles → « Dupliquer ». Le serveur analyse, planifie (un
// seul appel Claude), fabrique et vérifie chaque copie (src/lib/ai-dup) ; cet
// écran suit le ticket et remplit la grille au fur et à mesure.
//
// La vidéo est déposée dans un projet conteneur de l'Éditeur IA (même stockage,
// même analyse à l'upload) : /api/ai-auto/session puis /api/ai-editor/material.

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { usePlanGate } from "../../components/PlanGate";
import Link from "next/link";
import { Badge, Button, Card, Input, Textarea, buttonClasses } from "@/components/ui";
import { aiDupCost, aiDupTokenEstimateCents, MIN_COPIES, MAX_COPIES, DEFAULT_COPIES, MAX_INDICATIONS_CHARS } from "@/lib/ai-dup/config";
import { formatTokens } from "@/lib/tokens";
import type { AiDupMode } from "@/lib/ai-dup/types";
import type { PublicAiDupJob } from "@/lib/ai-dup/public-job";

import TutorialVideoButton from "../../components/TutorialVideoButton";
import { useUniqueness, UniquenessBadge, UniquenessDetail, UniquenessSummary } from "../uniqueness/Uniqueness";
import { ModuleHelp } from "../../components/ModuleHelp";
type HistoryItem = {
  id: string; startedAt: number; expiresAt: number; mode: AiDupMode; requested: number;
  done: number; expired: boolean; running: boolean; materialName: string; thumb: string | null;
};

type Mat = {
  id: string;
  name: string;
  kind: "video" | "image" | "audio";
  status?: "analyzing" | "ready" | "failed";
  analysis: { durationSec?: number; thumb?: string | null } | null;
};

// ── VERROU BETA ──────────────────────────────────────────────────────────────
// Fermée aux users tant que NEXT_PUBLIC_AI_AUTO_BETA≠"1" (même verrou que la
// carte d'entrée) : la prod montre « Bientôt disponible », même par l'URL.
const AI_AUTO_OPEN = process.env.NEXT_PUBLIC_AI_AUTO_BETA === "1";

/** Ticket en cours, mémorisé pour survivre à un rechargement de la page. */
const RESUME_KEY = "aiDup.resume";
const readResume = (): { projectId: string; jobId: string } | null => {
  try { return JSON.parse(sessionStorage.getItem(RESUME_KEY) || "null"); } catch { return null; }
};
const writeResume = (v: { projectId: string; jobId: string } | null) => {
  try { if (v) sessionStorage.setItem(RESUME_KEY, JSON.stringify(v)); else sessionStorage.removeItem(RESUME_KEY); } catch { /* stockage indisponible */ }
};

export default function AiDupPage() {
  return AI_AUTO_OPEN ? <AiDupClient /> : <AiDupComingSoon />;
}

function Sparkles({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M12 2l1.6 4.4L18 8l-4.4 1.6L12 14l-1.6-4.4L6 8l4.4-1.6L12 2zm6 10l.9 2.5L21.5 15l-2.6.9L18 18.5l-.9-2.6L14.5 15l2.6-.5L18 12zM6 13l.8 2.2L9 16l-2.2.8L6 19l-.8-2.2L3 16l2.2-.8L6 13z" />
    </svg>
  );
}

function AiDupComingSoon() {
  const { t } = useTranslation();
  return (
    <main className="grid h-full place-items-center p-8">
      <div className="max-w-md text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-card border border-accent/20 bg-accent/10 text-accent">
          <Sparkles />
        </span>
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-ink">{t("dashboard.videos.aiTitle")}</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">{t("dashboard.videos.aiSoonDesc")}</p>
        <Button variant="secondary" href="/dashboard/videos" className="mt-6">
          {t("dashboard.videos.aiSoonBack")}
        </Button>
      </div>
    </main>
  );
}

function AiDupClient() {
  const { t, locale } = useTranslation();
  const { showPlanRequired } = usePlanGate();

  const [projectId, setProjectId] = useState<string | null>(null);
  const [material, setMaterial] = useState<Mat | null>(null);
  const [uploading, setUploading] = useState(false);
  const [mode, setMode] = useState<AiDupMode>("variations");
  const [copies, setCopies] = useState(DEFAULT_COPIES);
  const [indications, setIndications] = useState("");
  // Cacher la caption d'origine et la réécrire sur chaque copie (Variations).
  const [replaceCaption, setReplaceCaption] = useState(true);
  const [launching, setLaunching] = useState(false);
  const [job, setJob] = useState<PublicAiDupJob | null>(null);
  // Score d'unicité (estimation) des copies terminées, calculé en tâche de fond.
  const uniq = useUniqueness(job ? job.copies.filter((c) => c.status === "done" && c.url).map((c) => c.url!) : []);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [drive, setDrive] = useState<{ id: string; status: string; done: number; total: number; folderName: string; folderUrl?: string; error?: string | null } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Tokens IA : offert du mois (partagé avec le Claude intégré) + solde.
  const [allowance, setAllowance] = useState<{ includedLeftCents: number; balanceCents: number; canSend: boolean; unlimited?: boolean } | null>(null);
  const [tokensError, setTokensError] = useState(false);
  // Historique des duplications (sous « Dupliquer ») : revenir sur une
  // grille après « Nouvelle duplication » ou un rechargement.
  const [history, setHistory] = useState<HistoryItem[] | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  // Suppression : 1er clic sur la croix = demande de confirmation sur la ligne.
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const deleteHistory = useCallback(async (id: string) => {
    setDeleting(id);
    setError(null);
    try {
      const r = await fetch(`/api/ai-dup/history?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const d = await r.json().catch(() => null);
      if (!r.ok) { setError(d?.error ?? t("dashboard.videos.aiError")); return; }
      setHistory((h) => (h ? h.filter((x) => x.id !== id) : h));
      if (readResume()?.jobId === id) writeResume(null);
    } finally {
      setDeleting(null);
      setConfirmDelete(null);
    }
  }, [t]);
  const refreshHistory = useCallback(async () => {
    const d = await (await fetch("/api/ai-dup/history").catch(() => null))?.json().catch(() => null);
    if (Array.isArray(d?.items)) setHistory(d.items);
  }, []);
  useEffect(() => { if (!job) void refreshHistory(); }, [job, refreshHistory]);
  const openHistory = useCallback(async (id: string) => {
    setOpening(id);
    setError(null);
    try {
      const r = await fetch(`/api/ai-dup/job?id=${encodeURIComponent(id)}`);
      const d = await r.json().catch(() => null);
      if (!r.ok || !d?.job) { setError(d?.error ?? t("dashboard.videos.aiError")); return; }
      setDrive(null);
      setJob(d.job);
      if (projectId) writeResume({ projectId, jobId: id });
      document.querySelector("main")?.scrollTo?.({ top: 0 });
      window.scrollTo({ top: 0 });
    } finally {
      setOpening(null);
    }
  }, [projectId, t]);

  const refreshAllowance = useCallback(async () => {
    const d = await (await fetch("/api/ai-dup/allowance").catch(() => null))?.json().catch(() => null);
    if (d?.allowance) setAllowance(d.allowance);
  }, []);
  useEffect(() => { void refreshAllowance(); }, [refreshAllowance]);

  // ── Session : reprise d'un lancement en cours, sinon projet vierge ───────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const resume = readResume();
      if (resume) {
        const r = await fetch(`/api/ai-dup/job?id=${encodeURIComponent(resume.jobId)}`).catch(() => null);
        const d = await r?.json().catch(() => null);
        if (!cancelled && r?.ok && d?.job) { setProjectId(resume.projectId); setJob(d.job); return; }
        writeResume(null);
      }
      const res = await fetch("/api/ai-auto/session", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!cancelled && data?.projectId) setProjectId(data.projectId);
    })();
    return () => { cancelled = true; };
  }, []);

  // ── Suivi de l'analyse à l'upload (statut de la vidéo) ───────────────────────
  const refreshMaterial = useCallback(async (id: string) => {
    if (!projectId) return;
    const res = await fetch(`/api/ai-editor/project?id=${projectId}`).catch(() => null);
    const p = (await res?.json().catch(() => null))?.project;
    const m = (p?.materials as Mat[] | undefined)?.find((x) => x.id === id);
    if (m) setMaterial(m);
  }, [projectId]);

  useEffect(() => {
    if (!material || material.status === "ready" || material.status === "failed") return;
    const iv = setInterval(() => void refreshMaterial(material.id), 3000);
    return () => clearInterval(iv);
  }, [material, refreshMaterial]);

  // ── Suivi du lancement ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!job || job.finished) return;
    const iv = setInterval(async () => {
      const r = await fetch(`/api/ai-dup/job?id=${encodeURIComponent(job.id)}`).catch(() => null);
      const d = await r?.json().catch(() => null);
      if (d?.job) setJob(d.job);
      else if (r && r.status === 404) { setError(d?.error ?? t("dashboard.videos.aiError")); setJob((j) => (j ? { ...j, finished: true } : j)); }
    }, 2000);
    return () => clearInterval(iv);
  }, [job, t]);

  useEffect(() => { if (job?.finished) void refreshAllowance(); }, [job?.finished, refreshAllowance]);

  useEffect(() => {
    if (!drive || drive.status !== "running") return;
    const iv = setInterval(async () => {
      const d = await (await fetch(`/api/ai-dup/drive?id=${drive.id}`).catch(() => null))?.json().catch(() => null);
      if (d?.status) setDrive((x) => (x ? { ...x, ...d } : x));
    }, 2000);
    return () => clearInterval(iv);
  }, [drive]);

  // ── Upload (1 vidéo ; en redéposer une remplace la précédente) ──────────────
  const upload = useCallback(async (list: FileList | File[]) => {
    const file = Array.from(list).find((f) => f.type.startsWith("video") || /\.(mp4|mov|m4v|webm)$/i.test(f.name));
    if (!file || !projectId) return;
    setError(null);
    setUploading(true);
    if (material) {
      void fetch("/api/ai-editor/material", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId, materialId: material.id }) }).catch(() => {});
      setMaterial(null);
    }
    try {
      const form = new FormData();
      form.set("projectId", projectId);
      form.set("file", file);
      const res = await fetch("/api/ai-editor/material", { method: "POST", body: form });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.material) setError(data?.error || t("dashboard.videos.aiError"));
      else setMaterial(data.material as Mat);
    } catch {
      setError(t("dashboard.videos.aiError"));
    } finally {
      setUploading(false);
    }
  }, [projectId, material, t]);

  // ── Lancement ────────────────────────────────────────────────────────────────
  const launch = useCallback(async () => {
    if (!projectId || !material || material.status !== "ready" || launching) return;
    setError(null);
    setTokensError(false);
    setLaunching(true);
    try {
      const res = await fetch("/api/ai-dup/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, materialId: material.id, mode, copies, indications: mode === "variations" ? indications : "", replaceCaption: mode === "variations" && replaceCaption }),
      });
      const data = await res.json().catch(() => null);
      if (data?.code === "plan_required") { showPlanRequired("ai_auto"); return; }
      if (data?.code === "tokens") { setTokensError(true); void refreshAllowance(); return; }
      if (!res.ok || !data?.job) { setError(data?.error || t("dashboard.videos.aiError")); return; }
      setJob(data.job);
      setDrive(null);
      writeResume({ projectId, jobId: data.job.id });
    } catch {
      setError(t("dashboard.videos.aiError"));
    } finally {
      setLaunching(false);
    }
  }, [projectId, material, mode, copies, indications, replaceCaption, launching, showPlanRequired, refreshAllowance, t]);

  const sendToDrive = useCallback(async () => {
    if (!job) return;
    setError(null);
    const res = await fetch("/api/ai-dup/drive", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: job.id }) });
    const d = await res.json().catch(() => null);
    if (!res.ok || !d?.exportId) { setError(d?.error || t("dashboard.videos.aiError")); return; }
    setDrive({ id: d.exportId, status: "running", done: 0, total: job.copies.filter((c) => c.status === "done").length, folderName: d.folderName });
  }, [job, t]);

  const reset = () => { writeResume(null); setJob(null); setDrive(null); setError(null); };

  const hiddenInput = (
    <input ref={fileInputRef} type="file" accept="video/*,.mp4,.mov,.m4v,.webm" className="hidden"
      onChange={(e) => { if (e.target.files) void upload(e.target.files); e.target.value = ""; }} />
  );

  // ═══ RÉSULTATS (lancement en cours ou terminé) ══════════════════════════════
  if (job) {
    const done = job.copies.filter((c) => c.status === "done" && !c.expired);
    const stage = job.finished ? (job.status === "failed" ? "failed" : "done") : job.status;
    const zipUrl = `/api/out/zip?files=${encodeURIComponent(done.map((c) => c.fileName).join(","))}`;
    const uniqScores = Object.values(uniq);
    return (
      <main className="relative space-y-6 p-6">
        <PageGlow />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-bold tracking-tight text-ink">{t(`dashboard.videos.aiStage_${stage}`)}</h1>
              <BetaPill />
            </div>
            <p className="mt-1 text-sm text-ink-muted">
              {t("dashboard.videos.aiReadyCount", { done: done.length, total: job.requested })} · {t(job.mode === "invisible" ? "dashboard.videos.aiModeInvisibleTitle" : "dashboard.videos.aiModeVariationsTitle")}
              {job.finished && job.tokensCents ? <> · {t("dashboard.videos.aiTokensUsed", { tokens: formatTokens(job.tokensCents) })}</> : null}
            </p>
          </div>
          {job.finished && (
            <div className="flex flex-wrap items-center gap-2">
              {done.length > 0 && (
                <>
                  <a href={zipUrl} className={buttonClasses()}>
                    <DownloadIcon /> {t("dashboard.videos.aiDownloadAll")}
                  </a>
                  <Button variant="secondary" onClick={() => void sendToDrive()} disabled={drive?.status === "running"} leftIcon={<DriveIcon />}>
                    {t("dashboard.videos.aiDrive")}
                  </Button>
                </>
              )}
              <Button variant="secondary" onClick={reset}>
                {t("dashboard.videos.aiNewRun")}
              </Button>
            </div>
          )}
        </div>

        {/* Progression globale — même barre que la duplication Simple */}
        {!job.finished && (
          <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
            <div className="h-full rounded-full bg-primary transition-[width] duration-700" style={{ width: `${Math.max(3, job.progress)}%` }} />
          </div>
        )}

        {drive && (
          <p className={`rounded-card border px-4 py-2.5 text-sm ${drive.status === "failed" ? "border-danger/25 bg-danger/[0.06] text-danger" : "border-line bg-surface text-ink-muted"}`}>
            {drive.status === "running" && t("dashboard.videos.aiDriveSending", { done: drive.done, total: drive.total })}
            {drive.status === "done" && <>✅ {t("dashboard.videos.aiDriveDone", { folder: drive.folderName })}{drive.folderUrl && <> · <a href={drive.folderUrl} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">{t("dashboard.videos.aiDriveOpen")}</a></>}</>}
            {drive.status === "failed" && drive.error}
          </p>
        )}

        {job.notices.length > 0 && (
          <ul className="space-y-1.5 rounded-card border border-warning/25 bg-warning/[0.06] px-4 py-3 text-sm text-warning">
            {job.notices.map((n) => <li key={n}>ℹ️ {n}</li>)}
          </ul>
        )}
        {(error || job.error) && <p className="rounded-card border border-danger/20 bg-danger/[0.06] px-4 py-2.5 text-sm text-danger">{error ?? job.error}</p>}

        {/* Score d'unicité moyen du lot (estimation) */}
        <UniquenessSummary scores={uniqScores} />

        {/* Grille des copies */}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {job.copies.map((c) => (
            <Card key={c.index} padding="none" className="flex flex-col overflow-hidden">
              {c.status === "done" && c.url ? (
                <video controls preload="metadata" playsInline className="aspect-[9/16] w-full bg-black object-contain" src={c.url} />
              ) : c.expired ? (
                <div className="flex aspect-[9/16] w-full flex-col items-center justify-center bg-subtle px-4 text-center">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-surface text-ink-muted"><ClockIcon /></span>
                  <p className="mt-3 text-xs font-semibold text-ink-muted">{t("dashboard.videos.aiCopyExpired")}</p>
                  <p className="mt-1 text-xs leading-snug text-ink-muted">{t("dashboard.videos.aiCopyExpiredHint")}</p>
                </div>
              ) : (
                <div className={`flex aspect-[9/16] w-full flex-col items-center justify-center px-4 text-center ${c.status === "discarded" ? "bg-danger/[0.05]" : "bg-primary/[0.05]"}`}>
                  {c.status === "discarded"
                    ? <span className="grid h-9 w-9 place-items-center rounded-full bg-danger/15 text-danger">✕</span>
                    : <span className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />}
                  <p className={`mt-3 text-xs font-semibold ${c.status === "discarded" ? "text-danger" : "text-ink"}`}>{t(`dashboard.videos.aiCopy_${c.status}`)}</p>
                  {c.status === "retrying" && c.retryReason && <p className="mt-1 text-xs text-ink-muted">{c.retryReason}</p>}
                  {c.status === "discarded" && (
                    <p className="mt-1 text-xs leading-snug text-ink-muted">{c.error}<br />{t("dashboard.videos.aiRefunded")}</p>
                  )}
                </div>
              )}
              <div className="flex flex-1 flex-col gap-1.5 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">{t("dashboard.videos.aiCopyN", { n: c.index + 1 })}</p>
                  {c.status === "done" && c.url && (
                    <a href={c.url} download={c.fileName ?? undefined} title={t("dashboard.videos.aiDownload")} aria-label={t("dashboard.videos.aiDownload")}
                      className={buttonClasses({ variant: "secondary", iconOnly: true, className: "shrink-0" })}>
                      <DownloadIcon />
                    </a>
                  )}
                </div>
                {c.summary && <p className="text-xs leading-snug text-ink-muted">{c.summary}</p>}
                {c.status === "done" && c.url && uniq[c.url] && (
                  <details className="mt-1">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-ink-muted hover:text-ink">
                      {t("dashboard.uniqueness.details")}
                      <UniquenessBadge score={uniq[c.url]} />
                    </summary>
                    <div className="mt-2"><UniquenessDetail score={uniq[c.url]} mode={job.mode === "variations" ? "aiVariations" : "ai"} /></div>
                  </details>
                )}
              </div>
            </Card>
          ))}
        </div>
        <p className="text-center text-xs text-ink-muted">{t("dashboard.videos.aiDisclaimer")}</p>
      </main>
    );
  }

  // ═══ RÉGLAGES ════════════════════════════════════════════════════════════════
  const ready = material?.status === "ready";
  const analyzing = !!material && material.status !== "ready" && material.status !== "failed";
  const noTokens = mode === "variations" && (tokensError || allowance?.canSend === false);
  const canLaunch = ready && !launching && !(mode === "variations" && allowance?.canSend === false);

  const modeCard = (m: AiDupMode, icon: React.ReactNode, title: string, desc: string, recommended?: boolean) => (
    <button type="button" onClick={() => setMode(m)} aria-pressed={mode === m} aria-label={`${title} — ${desc}`}
      className={`duup-glass rounded-control px-4 py-3.5 text-left ${mode === m ? "duup-choix--on" : ""}`}>
      <span className="flex items-center gap-2.5">
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-control ${mode === m ? "bg-primary/10 text-primary" : "bg-subtle text-ink-muted"}`}>{icon}</span>
        <span className="text-sm font-semibold text-ink">{title}</span>
        {recommended && (
          <Badge variant="success">{t("dashboard.videos.aiRecommended")}</Badge>
        )}
      </span>
      <span className="mt-2 block text-xs leading-snug text-ink-muted">{desc}</span>
    </button>
  );

  return (
    <main className="relative space-y-8 p-6">
      <PageGlow />
      {hiddenInput}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight text-ink">{t("dashboard.videos.aiHeroTitle")}</h1>
            <BetaPill />
          </div>
          <p className="mt-1 text-sm text-ink-muted">{t("dashboard.videos.aiHeroSubtitle")}</p>
        </div>
        <div className="flex items-center gap-2">
          {/* Vidéo démo — `aidup-demo` : le parcours de la mise à jour
              (onboarding/UpdateTour.tsx) pointe ce bouton. */}
          <span data-tour-id="aidup-demo">
            <TutorialVideoButton src="/tutorials/tuto-duplication-ia-fr.mp4" poster="/tutorials/tuto-duplication-ia-fr.jpg" title={t("dashboard.videos.aiHeroTitle")} />
          </span>
          <ModuleHelp slug="duplication-ia" />
        </div>
      </div>

      {/* 1. Vidéo */}
      <div
        data-tour-id="aidup-drop"
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); void upload(e.dataTransfer.files); }}
        onClick={() => !material && !uploading && fileInputRef.current?.click()}
        className={`duup-glass rounded-card ${material ? "p-4" : "cursor-pointer px-6 py-10"} ${dragOver ? "duup-choix--on" : ""}`}
      >
        {material ? (
          <div className="flex items-center gap-4">
            {material.analysis?.thumb
              ? <img src={material.analysis.thumb} alt="" className="h-24 w-[54px] shrink-0 rounded-control bg-black object-cover" />
              : <div className="h-24 w-[54px] shrink-0 rounded-control bg-subtle" />}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("dashboard.videos.aiVideoTitle")}</p>
              <p className="mt-0.5 truncate text-sm font-semibold text-ink">{material.name}</p>
              <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                <Badge variant={ready ? "success" : material.status === "failed" ? "danger" : "warning"}
                  icon={!ready && material.status !== "failed" ? <span className="h-2.5 w-2.5 animate-spin rounded-full border-[1.5px] border-current border-t-transparent" /> : undefined}>
                  {ready ? `✓ ${t("dashboard.videos.aiReady")}` : material.status === "failed" ? t("dashboard.videos.aiFailed") : t("dashboard.videos.aiWaitAnalysis")}
                </Badge>
                {material.analysis?.durationSec ? <span className="text-ink-muted">{Math.round(material.analysis.durationSec)} s</span> : null}
              </p>
            </div>
            <Button variant="secondary" className="shrink-0" onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}>
              {t("dashboard.videos.aiReplace")}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center">
            <span className="grid h-11 w-11 place-items-center rounded-control bg-primary/10 text-primary">
              {uploading ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <UploadIcon />}
            </span>
            <p className="mt-3 text-base font-semibold text-ink">{uploading ? t("dashboard.videos.aiUploading") : t("dashboard.videos.aiDrop")}</p>
            <p className="mt-1 text-xs text-ink-muted">{t("dashboard.videos.aiDropHint")}</p>
          </div>
        )}
      </div>

      <div className="h-px bg-line" />

      {/* 2. Mode */}
      <section data-tour-id="aidup-mode">
        <h3 className="text-sm font-semibold text-ink">{t("dashboard.videos.aiModeTitle")}</h3>
        <p className="mt-0.5 text-xs text-ink-muted">{t("dashboard.videos.aiModeHint")}</p>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {modeCard("invisible", <EyeOffIcon />, t("dashboard.videos.aiModeInvisibleTitle"), t("dashboard.videos.aiModeInvisibleDesc"))}
          {modeCard("variations", <Sparkles className="h-4 w-4" />, t("dashboard.videos.aiModeVariationsTitle"), t("dashboard.videos.aiModeVariationsDesc"), true)}
        </div>
        {mode === "variations" && (
          <label data-tour-id="aidup-rewrite" className="mt-2.5 flex cursor-pointer items-start gap-3 rounded-card border border-line bg-surface px-4 py-3 transition hover:border-line-strong">
            <input type="checkbox" className="sr-only" checked={replaceCaption} onChange={(e) => setReplaceCaption(e.target.checked)} />
            <span aria-hidden className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition ${replaceCaption ? "border-transparent bg-primary" : "border-line-strong bg-subtle"}`}>
              <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-1 transition ${replaceCaption ? "translate-x-4" : ""}`} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink">{t("dashboard.videos.aiReplaceCaption")}</span>
              <span className="mt-0.5 block text-xs leading-snug text-ink-muted">{t("dashboard.videos.aiReplaceCaptionHint")}</span>
            </span>
          </label>
        )}
      </section>

      {/* 3. Nombre de copies */}
      <section data-tour-id="aidup-copies">
        <h3 className="text-sm font-semibold text-ink">{t("dashboard.videos.aiCopiesLabel")}</h3>
        <p className="mt-0.5 text-xs text-ink-muted">{t("dashboard.videos.aiCopiesHint")}</p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <div className="inline-flex rounded-control bg-subtle p-1">
            {COPY_PRESETS.map((n) => (
              <button key={n} type="button" onClick={() => setCopies(n)} aria-pressed={copies === n}
                className={`min-w-[42px] rounded-field px-3 py-1.5 text-sm font-semibold transition ${copies === n ? "bg-surface text-ink shadow-1" : "text-ink-muted hover:text-ink"}`}>
                {n}
              </button>
            ))}
          </div>
          <div className="flex min-w-[220px] flex-1 items-center gap-3">
            <input aria-label={t("dashboard.videos.aiCopiesLabel")} type="range" min={MIN_COPIES} max={MAX_COPIES} value={copies}
              onChange={(e) => setCopies(Number(e.target.value))} className="w-full accent-primary" />
            <Input type="number" min={MIN_COPIES} max={MAX_COPIES} value={copies} aria-label={t("dashboard.videos.aiCopiesLabel")}
              onChange={(e) => setCopies(Math.max(MIN_COPIES, Math.min(MAX_COPIES, Math.floor(Number(e.target.value) || MIN_COPIES))))}
              className="w-[72px] text-center font-semibold" />
          </div>
        </div>
      </section>

      {/* 4. Indications (Variations seulement : en Invisible rien n'est écrit ni dosé) */}
      {mode === "variations" && (
        <section data-tour-id="aidup-indications">
          <div className="flex items-end justify-between gap-3">
            <div>
              <label htmlFor="aidup-ind" className="text-sm font-semibold text-ink">{t("dashboard.videos.aiIndicationsLabel")}</label>
              <p className="mt-0.5 text-xs text-ink-muted">{t("dashboard.videos.aiIndicationsHint")}</p>
            </div>
            <span className="shrink-0 text-xs tabular-nums text-ink-muted">{indications.length}/{MAX_INDICATIONS_CHARS}</span>
          </div>
          {/* Indications pré-écrites : un clic les ajoute au champ, un second
              clic les retire (la pastille reste allumée tant qu'elles y sont). */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {INDICATION_CHIPS.map((k) => {
              const phrase = t(`dashboard.videos.${k}`);
              const on = indications.includes(phrase);
              return (
                <button key={k} type="button" aria-pressed={on}
                  onClick={() => setIndications((cur) => toggleIndication(cur, phrase).slice(0, MAX_INDICATIONS_CHARS))}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${on
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink"}`}>
                  {on ? "✓ " : "+ "}{phrase}
                </button>
              );
            })}
          </div>
          <Textarea id="aidup-ind" rows={3} maxLength={MAX_INDICATIONS_CHARS} value={indications} onChange={(e) => setIndications(e.target.value)}
            placeholder={t("dashboard.videos.aiIndicationsPlaceholder")}
            className="mt-3 resize-none" />
        </section>
      )}

      {/* 5. Barre d'action COLLANTE (même barre que la duplication Simple). Le
          bouton est à GAUCHE : le coin bas-droit appartient à la cloche et au
          chat de support. */}
      <div className="sticky bottom-0 z-30 -mx-6 border-t border-line bg-subtle/80 px-6 py-3.5 backdrop-blur-lg">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pr-20">
          <Button data-tour-id="aidup-submit" onClick={() => void launch()} disabled={!canLaunch} loading={launching}
            leftIcon={<Sparkles className="h-4 w-4" />}>
            {launching ? t("dashboard.videos.aiLaunching") : analyzing ? t("dashboard.videos.aiWaitAnalysis") : t("dashboard.videos.aiLaunch")}
          </Button>
          <div className="text-xs leading-relaxed">
            <p className="font-semibold text-ink">
              {t("dashboard.videos.aiCost", { n: aiDupCost(mode, copies) })}
              <span className="font-normal text-ink-muted">
                {" · "}
                {mode === "variations"
                  ? t("dashboard.videos.aiTokensEst", { tokens: formatTokens(aiDupTokenEstimateCents(mode, copies)) })
                  : t("dashboard.videos.aiNoTokensNeeded")}
              </span>
            </p>
            {mode === "variations" && allowance && (
              <p className="text-ink-muted">{allowance.unlimited ? t("dashboard.videos.aiTokensUnlimited") : t("dashboard.videos.aiTokensLeft", { included: formatTokens(allowance.includedLeftCents), balance: formatTokens(allowance.balanceCents) })}</p>
            )}
          </div>
        </div>
        {noTokens && (
          <p className="mt-3 mr-16 rounded-card border border-warning/25 bg-warning/[0.06] px-4 py-2.5 text-sm text-warning">
            {t("dashboard.videos.aiTokensEmpty")}{" "}
            <Link href="/dashboard/abonnement" className="font-semibold text-primary hover:underline">{t("dashboard.videos.aiBuyTokens")}</Link>
          </p>
        )}
        {error && <p className="mt-3 mr-16 rounded-card border border-danger/20 bg-danger/[0.06] px-4 py-2.5 text-sm text-danger">{error}</p>}
      </div>

      {/* 6. Historique : revenir sur une duplication déjà faite. */}
      {history && history.length > 0 && (
        // pr-16 / pb-24 : la liste ne doit jamais finir sous la cloche et le
        // chat de support (coin bas-droit, fixes).
        <section className="pb-24 pr-16">
          <h3 data-tour-id="aidup-history" className="text-sm font-semibold text-ink">{t("dashboard.videos.aiHistoryTitle")}</h3>
          <p className="mt-0.5 text-xs text-ink-muted">{t("dashboard.videos.aiHistoryHint")}</p>
          <ul className="mt-3 space-y-2">
            {history.map((h) => (
              <Card as="li" key={h.id} padding="none" className="flex items-center gap-3 px-3 py-2.5">
                {h.thumb
                  ? <img src={h.thumb} alt="" className="h-14 w-8 shrink-0 rounded-field bg-black object-cover" />
                  : <div className="h-14 w-8 shrink-0 rounded-field bg-subtle" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{h.materialName}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                    <span>{new Date(h.startedAt).toLocaleString(locale === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                    <span>·</span>
                    <span>{t(h.mode === "invisible" ? "dashboard.videos.aiModeInvisibleTitle" : "dashboard.videos.aiModeVariationsTitle")}</span>
                    <span>·</span>
                    <span>{t("dashboard.videos.aiReadyCount", { done: h.done, total: h.requested })}</span>
                    {h.running && <Badge variant="primary">{t("dashboard.videos.aiHistoryRunning")}</Badge>}
                    {h.expired && <Badge variant="neutral">{t("dashboard.videos.aiHistoryExpired")}</Badge>}
                  </p>
                  {!h.running && (
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {t("dashboard.videos.aiHistoryAutoDelete", { date: new Date(h.expiresAt).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "short" }) })}
                    </p>
                  )}
                </div>
                {confirmDelete === h.id ? (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="text-xs font-medium text-ink-muted">{t("dashboard.videos.aiHistoryDeleteAsk")}</span>
                    <Button variant="danger" onClick={() => void deleteHistory(h.id)} disabled={deleting === h.id}>
                      {deleting === h.id ? "…" : t("dashboard.videos.aiHistoryDeleteYes")}
                    </Button>
                    <Button variant="secondary" onClick={() => setConfirmDelete(null)}>
                      {t("dashboard.videos.aiHistoryDeleteNo")}
                    </Button>
                  </div>
                ) : (
                  <>
                    <Button variant="secondary" className="shrink-0" onClick={() => void openHistory(h.id)} disabled={opening === h.id}>
                      {opening === h.id ? "…" : t("dashboard.videos.aiHistoryView")}
                    </Button>
                    {!h.running && (
                      <Button variant="secondary" iconOnly className="shrink-0 hover:text-danger" onClick={() => setConfirmDelete(h.id)} aria-label={t("dashboard.videos.aiHistoryDelete")} title={t("dashboard.videos.aiHistoryDelete")}>
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
                      </Button>
                    )}
                  </>
                )}
              </Card>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

/* ── Éléments visuels partagés avec les autres pages de duplication ───────── */

/** Indications pré-écrites (clés i18n), affichées en pastilles. */
const INDICATION_CHIPS = ["aiChipTypo", "aiChipColors", "aiChipShapes", "aiChipShort", "aiChipFunny", "aiChipNoEmoji", "aiChipEnglish", "aiChipNoExtra"];

/** Ajoute la phrase aux indications (séparée par « . ») ou la retire si elle y est. */
function toggleIndication(cur: string, phrase: string): string {
  if (cur.includes(phrase)) {
    return cur.split(phrase).join("").replace(/\s*\.\s*\.+/g, ".").replace(/^\s*\.\s*|\s*\.\s*$/g, "").replace(/\s{2,}/g, " ").trim();
  }
  const base = cur.trim();
  return base ? `${base.replace(/[.\s]+$/, "")}. ${phrase}` : phrase;
}

/** Raccourcis du nombre de copies. */
const COPY_PRESETS = [1, 5, 10, 20, 50];

/** Halo bleu en haut de page (comme Simple / Avancé). */
function PageGlow() {
  return (
    <div className="pointer-events-none fixed left-56 right-0 top-0 h-[500px]"
      style={{ background: "radial-gradient(800px 400px at 50% -100px, rgb(var(--ds-primary-rgb) / 0.10), transparent 70%)" }} />
  );
}

function BetaPill() {
  return (
    <Badge variant="accent" icon={<Sparkles className="h-3 w-3" />}>
      Beta
    </Badge>
  );
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
    </svg>
  );
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 15V4M7 9l5-5 5 5M4 15v3a2 2 0 002 2h12a2 2 0 002-2v-3" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 4v11M7 10l5 5 5-5M4 18v1a1 1 0 001 1h14a1 1 0 001-1v-1" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.1A10 10 0 0112 5c5 0 9 4.5 10 7a13 13 0 01-3.2 4.2M6.6 6.6A13 13 0 002 12c1 2.5 5 7 10 7a10 10 0 004.4-1" />
    </svg>
  );
}

function DriveIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
      <path fill="#0F9D58" d="M8 3h8l6 10.5h-8z" />
      <path fill="#FFC107" d="M2 13.5L8 3l4 7-6 10.5z" />
      <path fill="#4285F4" d="M6 20.5l3-5h13l-3 5z" />
    </svg>
  );
}
