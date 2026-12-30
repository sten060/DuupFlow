// Le « concierge » : ménage automatique du disque, sans dépendre d'un cron
// extérieur (la route /api/cron/cleanup existe, mais rien ne garantit qu'elle
// soit appelée). Toutes les 6 h + 10 min après chaque démarrage :
//   · sorties de duplication / variantes de l'Éditeur IA expirées (1 h, même
//     rétention que le cron — l'historique IA garde ses 5 jours) ;
//   · fichiers ET dossiers de travail orphelins dans /tmp (> 6 h) ;
//   · lots Fast Edit (projets cachés + rushes) sans activité depuis 6 h.
// Mesure aussi la place libre (utilisée par la page de santé et les alertes).

import os from "os";
import path from "path";
import fs from "fs/promises";

const EVERY_MS = 6 * 3600_000;
const FIRST_RUN_MS = 10 * 60_000;

type DiskInfo = { path: string; totalGb: number; freeGb: number; freePct: number };
type JanitorState = { started: boolean; lastRunAt: number | null; lastDeleted: number; running: boolean };
const S: JanitorState = ((globalThis as { __duupJanitor?: JanitorState }).__duupJanitor ??= {
  started: false, lastRunAt: null, lastDeleted: 0, running: false,
});

export function outBase(): string {
  return process.env.OUT_BASE ?? path.join(process.cwd(), "public", "out");
}

async function statDisk(p: string): Promise<DiskInfo | null> {
  try {
    const s = await fs.statfs(p);
    const total = s.blocks * s.bsize, free = s.bavail * s.bsize;
    if (!total) return null;
    return { path: p, totalGb: +(total / 1e9).toFixed(1), freeGb: +(free / 1e9).toFixed(1), freePct: Math.round((free / total) * 100) };
  } catch { return null; }
}

/** Place libre sur le volume des sorties et sur /tmp (dédoublonné si même disque). */
export async function diskUsage(): Promise<DiskInfo[]> {
  const out = await statDisk(outBase());
  const tmp = await statDisk(os.tmpdir());
  return [out, tmp].filter((d, i, arr): d is DiskInfo =>
    !!d && arr.findIndex((x) => x && x.totalGb === d.totalGb && x.freeGb === d.freeGb) === i);
}

/** Lots Fast Edit finis depuis plus de 2 h (rushes et montages compris). */
export async function cleanFastEdit(maxAgeMs: number): Promise<number> {
  const { cleanupFastEditProjects } = await import("@/lib/ai-editor/store");
  const { projectHasLiveJob } = await import("@/lib/ai-editor/render-jobs");
  return cleanupFastEditProjects(maxAgeMs, projectHasLiveJob).catch(() => 0);
}

export async function runJanitor(): Promise<number> {
  if (S.running) return 0;
  S.running = true;
  try {
    const { cleanupOldFiles } = await import("@/app/dashboard/utils");
    const { cleanupOldVariants } = await import("@/lib/ai-editor/store");
    const files = await cleanupOldFiles(3600_000).catch(() => 0);
    const variants = await cleanupOldVariants(3600_000).catch(() => 0);
    const { FAST_EDIT_KEEP_MS } = await import("@/lib/ai-editor/store");
    const fastEdit = await cleanFastEdit(FAST_EDIT_KEEP_MS);
    S.lastRunAt = Date.now();
    S.lastDeleted = files + variants + fastEdit;
    const disks = (await diskUsage()).map((d) => `${d.path} ${d.freeGb}/${d.totalGb} Go libres (${d.freePct} %)`).join(" · ");
    console.log(`[janitor] ménage : ${files} fichiers/dossiers + ${variants} variantes + ${fastEdit} lots Fast Edit supprimés · ${disks}`);
    return S.lastDeleted;
  } finally {
    S.running = false;
  }
}

export function janitorStats() {
  return { lastRunAt: S.lastRunAt ? new Date(S.lastRunAt).toISOString() : null, lastDeleted: S.lastDeleted };
}

export function startJanitor() {
  if (S.started) return;
  S.started = true;
  setTimeout(() => { runJanitor().catch(() => {}); }, FIRST_RUN_MS).unref();
  setInterval(() => { runJanitor().catch(() => {}); }, EVERY_MS).unref();
  // Plans offerts à durée limitée : vérifiés toutes les heures (au plus 1 h de
  // retard sur la date affichée), indépendamment du ménage des fichiers.
  const gifts = () => { void import("@/lib/gift-expiry").then((m) => m.expireGiftedPlans()).catch(() => {}); };
  setTimeout(gifts, 2 * 60_000).unref();
  setInterval(gifts, 3600_000).unref();
  console.log("[janitor] ménage automatique actif (toutes les 6 h)");
}
