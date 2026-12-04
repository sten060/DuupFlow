// Alertes : prévenir Sten par email AVANT que les clients ne s'en plaignent.
// Un « veilleur » regarde toutes les 10 min :
//   · tâches qui échouent en rafale (carnet server_jobs + jobs de l'API) ;
//   · disque presque plein ;
//   · file d'attente ffmpeg saturée (machine débordée).
// Chaque type d'alerte part au plus 1 fois par heure (pas de spam).
// Destinataire : ALERT_EMAIL, sinon hello@duupflow.com. ALERTS=0 désactive.

import os from "os";
import { createAdminClient } from "@/lib/supabase/admin";

const CHECK_EVERY_MS = 10 * 60_000;
const THROTTLE_MS = 3600_000;
const WINDOW_MIN = 30;

type AlertState = { started: boolean; lastSent: Map<string, number>; queueHighSince: number | null };
const S: AlertState = ((globalThis as { __duupAlerts?: AlertState }).__duupAlerts ??= {
  started: false, lastSent: new Map(), queueHighSince: null,
});

const esc = (t: string) => t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));

/** Envoie une alerte (au plus 1 par heure pour une même `key`). Ne jette jamais. */
export async function sendAlert(key: string, title: string, lines: string[]): Promise<boolean> {
  const last = S.lastSent.get(key) ?? 0;
  if (Date.now() - last < THROTTLE_MS) return false;
  S.lastSent.set(key, Date.now());
  console.error(`[alerte] ${title} — ${lines.join(" | ")}`);
  // Hors Railway (Mac de dev, scripts de test) : log seulement, jamais d'email —
  // sinon on reçoit des alertes sur le disque du Mac. ALERTS_EMAIL_LOCAL=1 force l'envoi.
  const onRailway = !!(process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID);
  if (!onRailway && process.env.ALERTS_EMAIL_LOCAL !== "1") return false;
  try {
    const { sendBrevoEmail } = await import("@/lib/brevo");
    await sendBrevoEmail({
      to: process.env.ALERT_EMAIL || "hello@duupflow.com",
      toName: "DuupFlow", // Brevo refuse un destinataire sans nom (400 « name is missing »)
      subject: `⚠️ DuupFlow — ${title}`,
      htmlContent: `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5">
        <h2 style="margin:0 0 12px">⚠️ ${esc(title)}</h2>
        <ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
        <p style="color:#666;font-size:13px">Serveur ${esc(os.hostname())} · ${new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}<br>
        Détails : https://www.duupflow.com/api/health/details (clé CRON_SECRET)<br>
        Prochaine alerte de ce type au plus tôt dans 1 h.</p></div>`,
    });
    return true;
  } catch (e) {
    console.error("[alerte] email non envoyé :", (e as Error).message);
    return false;
  }
}

async function checkFailures() {
  const since = new Date(Date.now() - WINDOW_MIN * 60_000).toISOString();
  const db = createAdminClient();
  // 1) Carnet des tâches (duplications, Éditeur IA, exports Drive…).
  const { data, error } = await db.from("server_jobs").select("kind,status").gte("created_at", since);
  if (!error && data) {
    const done = data.filter((r) => r.status !== "running");
    const failed = done.filter((r) => r.status === "failed" || r.status === "interrupted");
    if (failed.length >= 5 && failed.length / Math.max(1, done.length) >= 0.3) {
      const byKind = new Map<string, number>();
      for (const r of failed) byKind.set(r.kind, (byKind.get(r.kind) ?? 0) + 1);
      await sendAlert("jobs-failing", "beaucoup de tâches échouent", [
        `${failed.length} échecs sur ${done.length} tâches terminées ces ${WINDOW_MIN} dernières minutes`,
        ...[...byKind].map(([k, n]) => `${k} : ${n} échec(s)`),
      ]);
    }
  }
  // 2) Jobs de l'API publique.
  const api = await db.from("api_jobs").select("status").gte("updated_at", since);
  if (!api.error && api.data) {
    const ended = api.data.filter((r) => r.status === "completed" || r.status === "failed");
    const failed = ended.filter((r) => r.status === "failed").length;
    if (failed >= 5 && failed / Math.max(1, ended.length) >= 0.3) {
      await sendAlert("api-failing", "l'API publique échoue en rafale", [
        `${failed} jobs API échoués sur ${ended.length} ces ${WINDOW_MIN} dernières minutes`,
      ]);
    }
  }
}

async function checkDisk() {
  const { diskUsage, runJanitor } = await import("@/lib/janitor");
  const low = (await diskUsage()).filter((d) => d.freePct < 15);
  if (!low.length) return;
  // On tente d'abord un ménage immédiat, puis on remesure.
  await runJanitor().catch(() => 0);
  const still = (await diskUsage()).filter((d) => d.freePct < 15);
  if (still.length) {
    await sendAlert("disk-low", "disque presque plein", still.map((d) =>
      `${d.path} : ${d.freeGb} Go libres sur ${d.totalGb} Go (${d.freePct} %) — même après le ménage automatique`));
  }
}

async function checkQueue() {
  const { ffmpegGateStats } = await import("@/lib/ffmpeg-gate");
  const g = ffmpegGateStats();
  // File pleine sur 2 contrôles d'affilée (≥ 10 min) → la machine ne suit plus.
  if (g.active >= g.max && g.waiting >= g.max) {
    if (S.queueHighSince == null) { S.queueHighSince = Date.now(); return; }
    const [l1, l5] = os.loadavg();
    await sendAlert("queue-saturated", "le serveur est débordé", [
      `${g.active}/${g.max} traitements vidéo en cours, ${g.waiting} en file d'attente depuis plus de 10 min`,
      `charge machine : ${l1.toFixed(1)} (1 min) / ${l5.toFixed(1)} (5 min) sur ${os.cpus().length} cœurs`,
      "Les clients attendent plus longtemps que d'habitude : envisager plus de CPU sur Railway.",
    ]);
  } else {
    S.queueHighSince = null;
  }
}

export async function runWatchdog() {
  for (const check of [checkFailures, checkDisk, checkQueue]) {
    try { await check(); } catch (e) { console.warn(`[alerte] contrôle ${check.name} en échec :`, (e as Error).message); }
  }
}

export function startAlerts() {
  if (S.started || process.env.ALERTS === "0") return;
  S.started = true;
  setInterval(() => { runWatchdog().catch(() => {}); }, CHECK_EVERY_MS).unref();
  console.log(`[alerte] veilleur actif (toutes les 10 min → ${process.env.ALERT_EMAIL || "hello@duupflow.com"})`);
}
