// Toutes les tâches longues (carnet des tâches) : filtre par issue, 7 jours.
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/guard";
import { authUsers, jobsBreakdown, recentJobs } from "@/lib/admin/data";
import { PAGE, PageHeader, Card, Stat, JobStatus, Empty, ClientLink, Table, TD, ago, fmtDate, kindLabel } from "@/app/admin/ui";

export const dynamic = "force-dynamic";

const FILTERS = [
  { k: "problems", label: "Problèmes", statuses: ["failed", "interrupted"] },
  { k: "all", label: "Toutes", statuses: undefined },
  { k: "running", label: "En cours", statuses: ["running"] },
];

export default async function TasksPage({ searchParams }: { searchParams: { f?: string } }) {
  await requireAdmin();
  const f = FILTERS.find((x) => x.k === searchParams.f) ?? FILTERS[0];
  const [jobs, auth, day] = await Promise.all([
    recentJobs({ sinceHours: 24 * 7, statuses: f.statuses, limit: 300 }),
    authUsers(),
    jobsBreakdown(24),
  ]);
  const tot = day.reduce((s, d) => s + d.total, 0);
  const bad = day.reduce((s, d) => s + d.failed + d.interrupted, 0);
  const rate = tot ? Math.round(((tot - bad) / tot) * 100) : 100;

  return (
    <main className={PAGE}>
      <PageHeader title="Tâches" subtitle="Chaque duplication, rendu Éditeur IA, export Drive… avec son issue. « Rendu » = quota rendu automatiquement au client." />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Tâches — 24 h" value={tot} />
        <Stat label="Taux de réussite — 24 h" value={`${rate} %`} tone={rate >= 95 ? "good" : rate >= 85 ? "warn" : "bad"} />
        <Stat label="Échecs — 24 h" value={day.reduce((s, d) => s + d.failed, 0)} tone={bad ? "bad" : "good"} />
        <Stat label="Interrompues — 24 h" value={day.reduce((s, d) => s + d.interrupted, 0)} hint="Coupées par une mise à jour" />
      </div>

      {day.length > 0 && (
        <Card title="Par type — 24 h" className="mt-6">
          <Table head={["Type", "Total", "Réussies", "Échouées", "Interrompues", "Arrêtées", "En cours"]}>
            {day.map((d) => (
              <tr key={d.kind}><td className={`${TD} text-[var(--app-text)]`}>{kindLabel(d.kind)}</td><td className={TD}>{d.total}</td><td className={TD}>{d.done}</td><td className={TD} style={d.failed ? { color: "#ef4444" } : {}}>{d.failed}</td><td className={TD}>{d.interrupted}</td><td className={TD}>{d.stopped}</td><td className={TD}>{d.running}</td></tr>
            ))}
          </Table>
        </Card>
      )}

      <Card
        className="mt-6"
        title={`7 derniers jours — ${jobs.length}${jobs.length >= 300 ? "+" : ""} tâche(s)`}
        right={<div className="flex gap-2">{FILTERS.map((x) => <Link key={x.k} href={`/admin/taches?f=${x.k}`} className="dash-btn" style={f.k === x.k ? { color: "var(--app-text)", borderColor: "var(--app-accent)" } : {}}>{x.label}</Link>)}</div>}
      >
        {jobs.length === 0 ? <Empty>Rien ici sur les 7 derniers jours.</Empty> : (
          <Table head={["Quand", "Client", "Type", "Issue", "Livré", "Rendu", "Détail"]}>
            {jobs.map((j) => (
              <tr key={j.id}>
                <td className={TD} title={fmtDate(j.created_at)}>{ago(j.created_at)}</td>
                <td className={TD}><ClientLink id={j.user_id} email={j.user_id ? auth.get(j.user_id)?.email ?? null : null} /></td>
                <td className={TD}>{kindLabel(j.kind)}</td>
                <td className={TD}><JobStatus status={j.status} /></td>
                <td className={TD}>{j.quota_type ? `${j.delivered} / ${j.reserved}` : "—"}</td>
                <td className={TD}>{j.refunded || "—"}</td>
                <td className={`${TD} max-w-[340px] break-words text-xs`}>{j.error ?? ""}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </main>
  );
}
