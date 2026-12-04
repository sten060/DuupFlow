// Santé du serveur : ce que voit le veilleur des alertes, en lisible.
import os from "os";
import { requireAdmin } from "@/lib/admin/guard";
import { ffmpegGateStats } from "@/lib/ffmpeg-gate";
import { heavyStats } from "@/lib/cpu-budget";
import { journalStats } from "@/lib/job-journal";
import { diskUsage, janitorStats } from "@/lib/janitor";
import { PAGE, PageHeader, Card, Stat, Badge, fmtDate, ago } from "@/app/admin/ui";

export const dynamic = "force-dynamic";

function Bar({ value, max, label, detail }: { value: number; max: number; label: string; detail: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const color = pct >= 90 ? "#ef4444" : pct >= 70 ? "#f59e0b" : "#10b981";
  return (
    <div>
      <div className="flex justify-between text-sm"><span className="text-[var(--app-text-muted)]">{label}</span><span className="font-medium text-[var(--app-text)]">{detail}</span></div>
      <div className="mt-1.5 h-2.5 rounded-full bg-[var(--app-surface-2)] overflow-hidden"><div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} /></div>
    </div>
  );
}

export default async function HealthPage() {
  await requireAdmin();
  const cpus = os.cpus().length;
  const [l1, l5, l15] = os.loadavg();
  const mem = process.memoryUsage();
  const g = ffmpegGateStats();
  const h = heavyStats();
  const j = journalStats();
  const jan = janitorStats();
  const disks = await diskUsage();
  const loadPct = Math.round((l5 / cpus) * 100);
  const memUsed = os.totalmem() - os.freemem();
  const worstDisk = disks.reduce((m, d) => Math.min(m, d.freePct), 100);
  const ok = loadPct < 90 && worstDisk >= 15 && !(g.active >= g.max && g.waiting >= g.max);

  return (
    <main className={PAGE}>
      <PageHeader
        title="Santé serveur"
        subtitle={`Machine ${os.hostname()} · en ligne depuis ${Math.round(process.uptime() / 60)} min. Les valeurs sont celles de cet instant : recharge la page pour les mettre à jour.`}
        right={ok ? <Badge tone="green">Tout va bien</Badge> : <Badge tone="red">Sous tension</Badge>}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Charge processeur (5 min)" value={`${loadPct} %`} tone={loadPct >= 90 ? "bad" : loadPct >= 70 ? "warn" : "good"} hint={`${l5.toFixed(1)} sur ${cpus} cœurs`} />
        <Stat label="Traitements vidéo en cours" value={`${g.active} / ${g.max}`} hint={g.waiting ? `${g.waiting} en file d'attente` : "Personne n'attend"} tone={g.waiting >= g.max ? "bad" : g.waiting ? "warn" : "good"} />
        <Stat label="Tâches suivies en cours" value={j.running} hint={j.disabled ? "Carnet désactivé (table absente)" : j.draining ? "Arrêt en cours (mise à jour)" : "Carnet des tâches actif"} />
        <Stat label="Place libre (disque)" value={`${worstDisk} %`} tone={worstDisk < 15 ? "bad" : worstDisk < 30 ? "warn" : "good"} hint={disks[0] ? `${disks[0].freeGb} Go sur ${disks[0].totalGb} Go` : "—"} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Processeur & mémoire">
          <div className="space-y-5">
            <Bar label="Charge (1 min)" value={l1} max={cpus} detail={`${l1.toFixed(1)} / ${cpus}`} />
            <Bar label="Charge (15 min)" value={l15} max={cpus} detail={`${l15.toFixed(1)} / ${cpus}`} />
            <Bar label="Mémoire de la machine" value={memUsed} max={os.totalmem()} detail={`${(memUsed / 1e9).toFixed(1)} / ${(os.totalmem() / 1e9).toFixed(1)} Go`} />
            <p className="text-xs text-[var(--app-text-faint)]">Mémoire de l&apos;app DuupFlow : {(mem.rss / 1e6).toFixed(0)} Mo.</p>
          </div>
        </Card>

        <Card title="File d'attente vidéo (le « videur »)">
          <div className="space-y-5">
            <Bar label="Traitements ffmpeg" value={g.active} max={g.max} detail={`${g.active} / ${g.max} · ${g.waiting} en attente`} />
            <Bar label="Encodages lourds" value={h.encode.active} max={h.encode.max} detail={`${h.encode.active} / ${h.encode.max} · ${h.encode.waiting} en attente`} />
            <Bar label="Rendus Éditeur IA" value={h.render.active} max={h.render.max} detail={`${h.render.active} / ${h.render.max} · ${h.render.waiting} en attente`} />
            <p className="text-xs text-[var(--app-text-faint)]">Réglages Railway : FFMPEG_MAX_PROCS = {g.max}, FFMPEG_THREADS = {g.threads}.</p>
          </div>
        </Card>

        <Card title="Disque">
          <div className="space-y-5">
            {disks.map((d) => <Bar key={d.path} label={d.path} value={d.totalGb - d.freeGb} max={d.totalGb} detail={`${d.freeGb} Go libres sur ${d.totalGb} Go`} />)}
            <p className="text-xs text-[var(--app-text-faint)]">Ménage automatique toutes les 6 h. Dernier passage : {jan.lastRunAt ? `${ago(jan.lastRunAt)} (${jan.lastDeleted} éléments supprimés)` : "pas encore depuis le démarrage"}.</p>
          </div>
        </Card>

        <Card title="Alertes email">
          <p className="text-sm text-[var(--app-text-muted)] leading-relaxed">
            Un veilleur vérifie toutes les 10 min et écrit à <strong className="text-[var(--app-text)]">{process.env.ALERT_EMAIL || "hello@duupflow.com"}</strong> si :
          </p>
          <ul className="mt-3 space-y-1.5 text-sm text-[var(--app-text-muted)]">
            <li>❌ beaucoup de tâches échouent d&apos;un coup (≥ 5 et ≥ 30 % en 30 min)</li>
            <li>💾 le disque passe sous 15 % de place libre</li>
            <li>🔥 la file vidéo reste pleine plus de 10 min</li>
          </ul>
          <p className="mt-3 text-xs text-[var(--app-text-faint)]">Au plus un email par heure pour un même problème. Page générée le {fmtDate(new Date().toISOString())}.</p>
        </Card>
      </div>
    </main>
  );
}
