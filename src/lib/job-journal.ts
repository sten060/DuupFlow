// LE CARNET DES TÂCHES LONGUES (table server_jobs, migration 063).
//
// Problème : duplications, rendus, exports… ne vivaient que dans la mémoire du
// serveur. Une mise à jour (redéploiement) éteignait le serveur en plein
// travail : le client restait sur « en cours » et le quota RÉSERVÉ au départ
// n'était jamais rendu (il payait une vidéo jamais reçue).
//
// Principe :
//   1. openJob()  — la tâche s'inscrit au carnet avec ce qu'elle a réservé.
//   2. job.setDelivered(n) — ce qui est DÉJÀ livré au client (gardé quoi qu'il arrive).
//   3. job.settle() — fin normale : rend le quota non livré et ferme la ligne.
//   4. Si le serveur s'éteint avant settle() :
//        · arrêt propre (SIGTERM) → le serveur laisse finir ce qu'il peut, puis
//          marque le reste « interrupted » et rend le quota non livré ;
//        · arrêt brutal → plus de battement de cœur ; le prochain serveur trouve
//          la ligne orpheline (sweepOrphans) et fait la même chose.
//      Le client voit un avis dans la cloche (/api/jobs/interrupted).
//
// EXACTEMENT UNE restitution : settle() et l'interruption passent par la même
// bascule conditionnelle en base (status 'running' → autre chose). Celui qui
// gagne rend le quota, l'autre ne fait rien. Pas de double remboursement même
// si la tâche se termine pile pendant l'arrêt.
//
// Migration 063 pas encore appliquée ? Le carnet se désactive tout seul et
// chaque tâche rend son quota comme avant (aucune régression).

import os from "os";
import { createAdminClient } from "@/lib/supabase/admin";
import type { UsageType } from "@/lib/usage";

export type JobKind =
  | "video_dup" | "image_dup" | "ai_detection" | "compress"
  | "ai_editor_generate" | "ai_editor_render" | "ai_auto" | "mcp_dup"
  | "drive_export" | "account_import";

type Quota = { type: UsageType; count: number; trialCredit?: boolean };

const HEARTBEAT_MS = 60_000;
/** Sans battement de cœur depuis ce délai → la tâche est orpheline. */
const ORPHAN_AFTER_MS = Math.max(10_000, parseInt(process.env.JOB_ORPHAN_AFTER_MS ?? "", 10) || 3 * 60_000);
const SWEEP_EVERY_MS = 2 * 60_000;

type State = {
  bootId: string;
  disabled: boolean;          // table absente → carnet inactif
  draining: boolean;          // arrêt en cours
  running: Set<JobHandle>;
  timersStarted: boolean;
};
const G = globalThis as unknown as { __duupJobJournal?: State };
const S: State = (G.__duupJobJournal ??= {
  bootId: `${os.hostname()}-${process.pid}-${Date.now().toString(36)}`,
  disabled: false,
  draining: false,
  running: new Set(),
  timersStarted: false,
});

const isMissingTable = (e: { code?: string; message?: string } | null | undefined) =>
  !!e && (e.code === "42P01" || e.code === "PGRST205" || /server_jobs/.test(e.message ?? "") && /exist|find/i.test(e.message ?? ""));

function disable(reason: string) {
  if (S.disabled) return;
  S.disabled = true;
  console.warn(`[job-journal] carnet DÉSACTIVÉ (${reason}) — appliquer la migration 063_server_jobs.sql. Les quotas sont rendus comme avant.`);
}

type RefundFn = (userId: string, type: UsageType, count: number, trialCredit: boolean) => Promise<void>;
// Import paresseux : lib/usage tire des modules réservés au serveur Next
// (server-only), inutiles tant qu'aucune restitution n'est à faire.
let refundImpl: RefundFn = async (userId, type, count, trialCredit) => {
  const { releaseUsage } = await import("@/lib/usage");
  await releaseUsage(userId, type, count, trialCredit);
};
/** Tests uniquement (scripts/job-journal-e2e.mts) : intercepte les restitutions. */
export function __setRefundForTests(fn: RefundFn) { refundImpl = fn; }

async function refund(userId: string, q: Quota | null, unused: number) {
  if (!q || unused <= 0) return;
  await refundImpl(userId, q.type, unused, q.trialCredit === true).catch((err) =>
    console.error(`[job-journal] restitution échouée user=${userId} ${q.type}×${unused}:`, err),
  );
}

export class JobHandle {
  delivered = 0;
  private settled = false;
  private lastWrite = 0;
  constructor(
    readonly id: string | null,
    readonly userId: string,
    readonly kind: JobKind,
    readonly quota: Quota | null,
  ) {}

  /** Nombre d'unités DÉJÀ livrées (jamais rendues, même en cas d'interruption). */
  setDelivered(n: number) {
    this.delivered = Math.max(0, Math.min(n, this.quota?.count ?? n));
    if (!this.id || S.disabled) return;
    // Écriture au fil de l'eau, au plus 1×/5 s : l'arrêt propre réécrit la valeur exacte.
    const now = Date.now();
    if (now - this.lastWrite < 5_000) return;
    this.lastWrite = now;
    // Seulement tant que la ligne est « running » : une écriture en retard ne
    // doit jamais écraser le chiffre exact posé par settle() / l'interruption.
    void createAdminClient().from("server_jobs").update({ delivered: this.delivered }).eq("id", this.id).eq("status", "running").then(() => {}, () => {});
  }

  /**
   * Fin normale de la tâche : rend le quota non livré (réservé − livré) et
   * ferme la ligne. Sans effet si la tâche a déjà été soldée (ou interrompue
   * par l'arrêt du serveur, qui a alors déjà rendu le quota).
   */
  async settle(status: "done" | "failed" | "stopped", delivered = this.delivered, failReason?: string | null): Promise<void> {
    if (this.settled) return;
    this.settled = true;
    S.running.delete(this);
    this.delivered = Math.max(0, Math.min(delivered, this.quota?.count ?? delivered));
    const unused = (this.quota?.count ?? 0) - this.delivered;

    if (!this.id || S.disabled) { await refund(this.userId, this.quota, unused); return; }
    const { data, error } = await createAdminClient()
      .from("server_jobs")
      .update({ status, delivered: this.delivered, finished_at: new Date().toISOString() })
      .eq("id", this.id)
      .eq("status", "running")
      .select("id");
    if (error) {
      // Base injoignable : on rend quand même (le client ne doit pas payer l'incident).
      console.error("[job-journal] fermeture impossible, restitution directe:", error.message);
      await refund(this.userId, this.quota, unused);
      return;
    }
    if (data && data.length === 1) await refund(this.userId, this.quota, unused);
    // 0 ligne : déjà interrompue → quota déjà rendu par l'interruption.
    // Raison de l'échec (espace admin) : écriture SÉPARÉE, ignorée si la
    // colonne n'existe pas encore (migration 064 non appliquée).
    if (failReason && status !== "done") {
      await createAdminClient().from("server_jobs").update({ error: String(failReason).slice(0, 500) }).eq("id", this.id).then(() => {}, () => {});
    }
  }

  /** Interruption (arrêt du serveur) : même bascule exclusive que settle(). */
  async interrupt(): Promise<void> {
    if (this.settled) return;
    this.settled = true;
    S.running.delete(this);
    if (!this.id || S.disabled) { await refund(this.userId, this.quota, (this.quota?.count ?? 0) - this.delivered); return; }
    await interruptRow({ id: this.id, user_id: this.userId, quota_type: this.quota?.type ?? null, reserved: this.quota?.count ?? 0, delivered: this.delivered, trial_credit: this.quota?.trialCredit === true });
  }
}

type Row = { id: string; user_id: string | null; quota_type: string | null; reserved: number; delivered: number; trial_credit: boolean };

/** Bascule running → interrupted ; si on a gagné la bascule, rend le non-livré. */
async function interruptRow(row: Row): Promise<boolean> {
  const unused = Math.max(0, (row.reserved ?? 0) - (row.delivered ?? 0));
  const { data, error } = await createAdminClient()
    .from("server_jobs")
    .update({ status: "interrupted", delivered: row.delivered, refunded: row.quota_type ? unused : 0, finished_at: new Date().toISOString() })
    .eq("id", row.id)
    .eq("status", "running")
    .select("id");
  if (error || !data || data.length !== 1) return false;
  if (row.user_id && row.quota_type) {
    await refund(row.user_id, { type: row.quota_type as UsageType, count: row.reserved, trialCredit: row.trial_credit }, unused);
  }
  return true;
}

/**
 * Inscrit une tâche au carnet. Ne lève JAMAIS : si le carnet est indisponible,
 * renvoie une poignée « hors carnet » dont settle() rend le quota comme avant.
 */
export async function openJob(opts: { kind: JobKind; userId: string; label?: string | null; quota?: Quota | null }): Promise<JobHandle> {
  const quota = opts.quota && opts.quota.count > 0 ? opts.quota : null;
  let id: string | null = null;
  if (!S.disabled) {
    try {
      const { data, error } = await createAdminClient()
        .from("server_jobs")
        .insert({
          user_id: opts.userId,
          kind: opts.kind,
          label: (opts.label ?? "").slice(0, 200) || null,
          quota_type: quota?.type ?? null,
          reserved: quota?.count ?? 0,
          trial_credit: quota?.trialCredit === true,
          boot_id: S.bootId,
        })
        .select("id")
        .single();
      if (isMissingTable(error)) disable(error!.message);
      else if (error) console.error("[job-journal] inscription impossible:", error.message);
      else id = data.id as string;
    } catch (err) {
      console.error("[job-journal] inscription impossible:", err);
    }
  }
  const job = new JobHandle(id, opts.userId, opts.kind, quota);
  S.running.add(job);
  startTimers();
  return job;
}

/** true pendant l'arrêt du serveur — les routes peuvent refuser les nouvelles tâches. */
export function isDraining(): boolean {
  return S.draining;
}

export function journalStats() {
  return { bootId: S.bootId, disabled: S.disabled, draining: S.draining, running: S.running.size };
}

// ── Battement de cœur + balayage des orphelines ─────────────────────────────

async function heartbeat() {
  if (S.disabled || S.running.size === 0) return;
  await createAdminClient()
    .from("server_jobs")
    .update({ heartbeat_at: new Date().toISOString() })
    .eq("boot_id", S.bootId)
    .eq("status", "running")
    .then(() => {}, () => {});
}

/**
 * Tâches « running » dont plus personne ne bat le cœur depuis 3 min = leur
 * serveur est mort (arrêt brutal, plantage). On les marque interrompues et on
 * rend leur quota non livré. Sûr à lancer depuis n'importe quelle instance.
 */
export async function sweepOrphans(): Promise<number> {
  if (S.disabled) return 0;
  const cutoff = new Date(Date.now() - ORPHAN_AFTER_MS).toISOString();
  const { data, error } = await createAdminClient()
    .from("server_jobs")
    .select("id, user_id, quota_type, reserved, delivered, trial_credit, boot_id")
    .eq("status", "running")
    .lt("heartbeat_at", cutoff)
    .limit(200);
  if (isMissingTable(error)) { disable(error!.message); return 0; }
  if (error || !data) return 0;
  let n = 0;
  for (const row of data) {
    if (row.boot_id === S.bootId && [...S.running].some((j) => j.id === row.id)) continue; // vivante ici
    if (await interruptRow(row as Row)) n++;
  }
  if (n) console.log(`[job-journal] ${n} tâche(s) orpheline(s) interrompue(s), quota non livré rendu`);
  return n;
}

function startTimers() {
  if (S.timersStarted) return;
  S.timersStarted = true;
  setInterval(() => { void heartbeat(); }, HEARTBEAT_MS).unref?.();
}

/**
 * À appeler au démarrage du serveur (instrumentation) :
 *   · balayage des orphelines (tout de suite, puis toutes les 2 min) ;
 *   · arrêt propre sur SIGTERM/SIGINT (exige NEXT_MANUAL_SIG_HANDLE=true,
 *     sinon Next quitte avant nous — cf. script "start" de package.json).
 */
export function startJobJournal(opts: { sweep: boolean }) {
  startTimers();
  if (opts.sweep) {
    setTimeout(() => { void sweepOrphans(); }, 15_000).unref?.();
    setInterval(() => { void sweepOrphans(); }, SWEEP_EVERY_MS).unref?.();
  }
  const g = globalThis as unknown as { __duupShutdownHooked?: boolean };
  if (g.__duupShutdownHooked) return;
  g.__duupShutdownHooked = true;
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
}

/** Temps laissé aux tâches pour finir avant de les interrompre. */
function graceMs(): number {
  const explicit = parseInt(process.env.SHUTDOWN_GRACE_MS ?? "", 10);
  if (Number.isFinite(explicit) && explicit >= 0) return explicit;
  // Railway laisse RAILWAY_DEPLOYMENT_DRAINING_SECONDS avant de tuer le process :
  // on garde 5 s pour noter les interruptions et rendre les quotas.
  const railway = parseInt(process.env.RAILWAY_DEPLOYMENT_DRAINING_SECONDS ?? "", 10);
  if (Number.isFinite(railway) && railway > 0) return Math.max(0, railway * 1000 - 5_000);
  return 0;
}

async function shutdown(signal: string) {
  S.draining = true;
  const grace = graceMs();
  const t0 = Date.now();
  console.log(`[job-journal] ${signal} reçu — ${S.running.size} tâche(s) en cours, jusqu'à ${Math.round(grace / 1000)} s pour finir`);
  while (S.running.size > 0 && Date.now() - t0 < grace) {
    await new Promise((r) => setTimeout(r, 500));
  }
  const left = [...S.running];
  if (left.length) {
    // Chaque tâche restante : bascule « interrupted » + restitution du non-livré.
    await Promise.allSettled(left.map((j) => j.interrupt()));
    console.log(`[job-journal] ${left.length} tâche(s) interrompue(s) par l'arrêt, quota non livré rendu`);
  }
  process.exit(0);
}
