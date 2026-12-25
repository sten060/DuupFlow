// src/lib/ai-editor/render-jobs.ts
//
// ── RENDUS EN TÂCHE DE FOND (« système de ticket ») ──────────────────────────
// Problème résolu : un rendu peut prendre plusieurs minutes (mesuré en prod :
// 251 s pour 50 s de vidéo avec sous-titres). Le client MCP, lui, abandonne au
// bout d'environ une minute — le serveur terminait le travail POUR PERSONNE, et
// chaque relance empilait un rendu fantôme qui occupait une des 2 places de
// rendu jusqu'à bloquer TOUS les outils (« the connector's server isn't
// responding », y compris sur get_reference).
//
// Principe : create_variant lance le rendu et attend un court instant (sous la
// patience du client). Si c'est fini → réponse normale, rien ne change pour les
// petits montages. Sinon → un TICKET, et Claude vient chercher le résultat avec
// get_render (qui patiente lui aussi un peu à chaque appel).
//
// Volontairement EN MÉMOIRE : un redéploiement perd les tickets en cours (le
// serveur redémarre de toute façon, le rendu est perdu avec). La variante, elle,
// est persistée par renderVariant dès qu'elle est prête.

import { renderVariant, renderSlotStats } from "./render";
import type { EditPlan, OutKeyframe } from "./plan-types";
import type { ProjectVariant } from "./store";

export type RenderJob = {
  id: string;
  userId: string;
  projectId: string;
  label: string;
  startedAt: number;
  /** Début du travail RÉEL (créneau de rendu obtenu). Tant que c'est `null`,
   *  le job ATTEND SON TOUR — il ne consomme rien. Distinguer les deux est
   *  indispensable : annoncer « rendu en cours · 8 min » à un job qui n'a pas
   *  commencé fait croire que le serveur est bloqué (incident du 20/08). */
  renderStartedAt: number | null;
  finishedAt: number | null;
  status: "running" | "done" | "failed";
  result: { variant: ProjectVariant; keyframes: OutKeyframe[]; durationSec: number; notes?: string[] } | null;
  error: string | null;
  /** Résolveurs en attente (long polling) réveillés dès la fin du rendu. */
  waiters: Array<() => void>;
  /** Annulation (cancel_render) : abort() tue le ffmpeg en cours et libère le
   *  créneau en quelques secondes. `cancelled` distingue un vrai échec d'un stop
   *  volontaire dans les messages. */
  abort: AbortController;
  cancelled: boolean;
};

// Rangée sur globalThis : en dev, Next peut ré-évaluer ce module (recompilation
// d'une route) et un Map « nu » repartirait vide → rendus en cours « perdus ».
const G = globalThis as unknown as { __duupRenderJobs?: Map<string, RenderJob> };
const JOBS: Map<string, RenderJob> = G.__duupRenderJobs ?? (G.__duupRenderJobs = new Map<string, RenderJob>());
const JOB_TTL_MS = 30 * 60 * 1000; // on garde 30 min : le temps que Claude vienne chercher

function newJobId(): string {
  return `rj_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

function sweep(): void {
  const now = Date.now();
  for (const [id, j] of JOBS) {
    if (j.finishedAt && now - j.finishedAt > JOB_TTL_MS) JOBS.delete(id);
  }
}

/** Lance un rendu en tâche de fond et renvoie son ticket immédiatement. */
export function startRenderJob(
  userId: string, projectId: string, plan: EditPlan,
  opts?: { derivedFrom?: string; onDone?: (job: RenderJob) => void | Promise<void>; onFailed?: (job: RenderJob) => void | Promise<void> },
): RenderJob {
  sweep();
  const job: RenderJob = {
    id: newJobId(), userId, projectId,
    label: typeof plan.label === "string" ? plan.label : "",
    startedAt: Date.now(), renderStartedAt: null, finishedAt: null,
    status: "running", result: null, error: null, waiters: [],
    abort: new AbortController(), cancelled: false,
  };
  JOBS.set(job.id, job);

  // Détaché VOLONTAIREMENT (pas de await) : la requête MCP rend la main tout de
  // suite. Aucune exception ne doit remonter ici — elle serait non capturée.
  void (async () => {
    try {
      const res = await renderVariant(userId, projectId, plan, {
        derivedFrom: opts?.derivedFrom,
        onStart: () => { job.renderStartedAt = Date.now(); },
        signal: job.abort.signal,
      });
      if ("error" in res) { job.status = "failed"; job.error = res.error; }
      else { job.status = "done"; job.result = res; }
    } catch (e) {
      job.status = "failed";
      job.error = job.cancelled ? "Rendu annulé à ta demande — rien n'est facturé."
        : `Rendu échoué : ${(e as Error)?.message?.slice(0, 200) ?? "erreur interne"}`;
    } finally {
      job.finishedAt = Date.now();
      if (job.status === "done" && opts?.onDone) { try { await opts.onDone(job); } catch { /* best-effort */ } }
      // Échec : l'appelant a pu réserver du quota avant de lancer le rendu — il
      // doit pouvoir le rendre, sinon un rendu raté reste facturé.
      if (job.status !== "done" && opts?.onFailed) { try { await opts.onFailed(job); } catch { /* best-effort */ } }
      for (const w of job.waiters.splice(0)) w();
    }
  })();

  return job;
}

export function getRenderJob(id: string): RenderJob | null {
  sweep();
  return JOBS.get(id) ?? null;
}

/** Annule un rendu (en file OU en plein encodage : le ffmpeg est tué). Le
 *  créneau est libéré en quelques secondes et le quota rendu via onFailed.
 *  Renvoie l'état constaté, pour un message honnête côté MCP. */
export function cancelRenderJob(job: RenderJob): "cancelled" | "already-finished" {
  if (job.status !== "running") return "already-finished";
  job.cancelled = true;
  job.abort.abort();
  return "cancelled";
}

/** Tickets encore en cours pour ce user (pour guider Claude s'il a perdu l'id). */
export function runningJobsFor(userId: string): RenderJob[] {
  sweep();
  return [...JOBS.values()].filter((j) => j.userId === userId && j.status === "running");
}

/** Attend la fin du rendu, au plus `ms`. Renvoie le job (terminé ou non).
 *  C'est ce qui évite à Claude de rappeler 15 fois : on tient la réponse un
 *  court instant (sous sa limite de patience) puis on répond l'état réel. */
/** Un montage de ce projet est-il encore en file ou en cours ? (ménage Fast Edit) */
export function projectHasLiveJob(userId: string, projectId: string): boolean {
  return runningJobsFor(userId).some((j) => j.projectId === projectId);
}

export function waitForJob(job: RenderJob, ms: number): Promise<RenderJob> {
  if (job.status !== "running") return Promise.resolve(job);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      const i = job.waiters.indexOf(wake);
      if (i >= 0) job.waiters.splice(i, 1);
      resolve(job);
    }, ms);
    const wake = () => { clearTimeout(timer); resolve(job); };
    job.waiters.push(wake);
  });
}

/** Durée écoulée, formatée pour un message lisible. */
export function jobElapsed(job: RenderJob): string {
  const ms = (job.finishedAt ?? Date.now()) - job.startedAt;
  return fmt(ms);
}

/** Durée de RENDU seule (hors attente en file). `null` si pas encore démarré. */
export function jobRenderElapsed(job: RenderJob): string | null {
  if (!job.renderStartedAt) return null;
  return fmt((job.finishedAt ?? Date.now()) - job.renderStartedAt);
}

function fmt(ms: number): string {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")}s`;
}

/** Vrai si le job n'a pas encore obtenu son créneau : il ATTEND SON TOUR. */
export function isQueued(job: RenderJob): boolean {
  return job.status === "running" && job.renderStartedAt === null;
}

/** Place dans la file (1 = prochain servi). `null` si le rendu a déjà commencé.
 *  La file est FIFO : on compte les jobs soumis AVANT celui-ci et qui attendent
 *  encore. Tous users confondus — les créneaux sont partagés par le serveur. */
export function queuePosition(job: RenderJob): number | null {
  if (!isQueued(job)) return null;
  sweep();
  let ahead = 0;
  for (const j of JOBS.values()) if (isQueued(j) && j.startedAt < job.startedAt) ahead++;
  return ahead + 1;
}

/** État global de la file, pour un message honnête au client MCP. */
export function queueSnapshot(): { active: number; max: number; waiting: number } {
  return renderSlotStats();
}
