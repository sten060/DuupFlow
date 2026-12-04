// Vue d'ensemble : les chiffres clés + tout ce qui demande l'attention.
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/guard";
import { allProfiles, authUsers, isLivePaying, isOverdue, isPaidWithoutStripe, recentApiJobs, recentJobs, recentMessages } from "@/lib/admin/data";
import { PLAN_LIMITS } from "@/lib/plans";
import { PAGE, PageHeader, Card, Stat, Badge, PlanBadge, JobStatus, Empty, ClientLink, Table, TD, ago, kindLabel } from "@/app/admin/ui";

export const dynamic = "force-dynamic";

const PRICE: Record<string, number> = { starter: 19, solo: 39, pro: 99, agency: 249 };

export default async function AdminHome() {
  await requireAdmin();
  const [profiles, auth, failedJobs, failedApi, messages] = await Promise.all([
    allProfiles(), authUsers(),
    recentJobs({ sinceHours: 24, statuses: ["failed", "interrupted"], limit: 30 }),
    recentApiJobs({ sinceHours: 24, failedOnly: true, limit: 15 }),
    recentMessages({ limit: 8 }),
  ]);
  const email = (id: string | null) => (id ? auth.get(id)?.email ?? null : null);

  const paying = profiles.filter(isLivePaying);
  const byPlan = (Object.keys(PLAN_LIMITS) as string[]).filter((p) => p !== "free").map((p) => ({ plan: p, n: paying.filter((x) => x.plan === p).length }));
  // Estimation : prix mensuel affiché (les annuels sont comptés au mois).
  const mrr = paying.reduce((s, p) => s + (PRICE[p.plan ?? ""] ?? 0), 0);
  const since = (d: number) => Date.now() - d * 86400_000;
  const new7 = profiles.filter((p) => p.created_at && new Date(p.created_at).getTime() > since(7) && !p.is_guest).length;
  const new30 = profiles.filter((p) => p.created_at && new Date(p.created_at).getTime() > since(30) && !p.is_guest).length;
  const overdue = profiles.filter(isOverdue);
  const leaving = profiles.filter((p) => p.cancel_at_period_end && isLivePaying(p));
  const noStripe = profiles.filter(isPaidWithoutStripe);

  const attention = failedJobs.length + failedApi.length + overdue.length;

  return (
    <main className={PAGE}>
      <PageHeader
        title="Vue d'ensemble"
        subtitle="Les chiffres du moment et tout ce qui mérite un coup d'œil. Clique sur un email pour ouvrir la fiche du client."
        right={attention ? <Badge tone="red">{attention} point{attention > 1 ? "s" : ""} à regarder</Badge> : <Badge tone="green">Rien à signaler ✨</Badge>}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Clients payants" value={paying.length} hint={byPlan.filter((b) => b.n).map((b) => `${b.n} ${b.plan}`).join(" · ") || "—"} />
        <Stat label="Revenu mensuel estimé" value={`${mrr.toLocaleString("fr-FR")} €`} hint="Prix mensuel affiché × abonnés actifs" />
        <Stat label="Nouveaux inscrits" value={new7} hint={`7 derniers jours · ${new30} sur 30 jours`} />
        <Stat label="Impayés" value={overdue.length} tone={overdue.length ? "bad" : "good"} hint="Renouvellement refusé, accès suspendu" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Tâches en échec — 24 h" right={<Link href="/admin/taches" className="dash-btn">Tout voir</Link>}>
          {failedJobs.length === 0 && failedApi.length === 0 ? <Empty>Aucune tâche en échec sur les dernières 24 h 🎉</Empty> : (
            <ul className="space-y-2.5">
              {failedJobs.map((j) => (
                <li key={j.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl px-3 py-2.5" style={{ background: "var(--app-surface-2)" }}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm"><JobStatus status={j.status} /><span className="font-medium text-[var(--app-text)]">{kindLabel(j.kind)}</span></div>
                    <p className="mt-1 text-xs text-[var(--app-text-faint)]"><ClientLink id={j.user_id} email={email(j.user_id)} /> · {ago(j.created_at)}{j.refunded ? ` · ${j.refunded} rendu(s)` : ""}</p>
                    {j.error && <p className="mt-1 text-xs text-[var(--app-text-muted)] break-words">{j.error}</p>}
                  </div>
                </li>
              ))}
              {failedApi.map((j) => (
                <li key={j.id} className="rounded-xl px-3 py-2.5" style={{ background: "var(--app-surface-2)" }}>
                  <div className="flex items-center gap-2 text-sm"><JobStatus status="failed" /><span className="font-medium text-[var(--app-text)]">API · {j.type}</span></div>
                  <p className="mt-1 text-xs text-[var(--app-text-faint)]"><ClientLink id={j.user_id} email={email(j.user_id)} /> · {ago(j.created_at)}</p>
                  {j.error && <p className="mt-1 text-xs text-[var(--app-text-muted)] break-words">{j.error}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Derniers messages" right={<Link href="/admin/messages" className="dash-btn">Tout voir</Link>}>
          {messages.length === 0 ? <Empty>Aucun message.</Empty> : (
            <ul className="space-y-2.5">
              {messages.map((m) => (
                <li key={`${m.kind}-${m.id}`} className="rounded-xl px-3 py-2.5" style={{ background: "var(--app-surface-2)" }}>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge tone={m.kind === "support" ? "sky" : m.kind === "idea" ? "violet" : "amber"}>{m.kind === "support" ? "Support" : m.kind === "idea" ? "Idée" : "Résiliation"}</Badge>
                    <ClientLink id={m.user_id} email={m.user_email} /><span className="text-[var(--app-text-faint)]">· {ago(m.created_at)}</span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-sm text-[var(--app-text-muted)]">{m.title ? <strong className="text-[var(--app-text)]">{m.title} — </strong> : null}{m.body}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title={`Impayés (${overdue.length})`}>
          {overdue.length === 0 ? <Empty>Aucun impayé.</Empty> : (
            <Table head={["Client", "Plan suspendu", "Depuis"]}>
              {overdue.map((p) => (
                <tr key={p.id}><td className={TD}><ClientLink id={p.id} email={email(p.id)} /></td><td className={TD}><PlanBadge plan={p.paused_plan ?? p.plan} /></td><td className={TD}>{ago(p.payment_overdue_since)}</td></tr>
              ))}
            </Table>
          )}
        </Card>

        <Card title={`Plan payant sans abonnement Stripe (${noStripe.length})`}>
          <p className="-mt-2 mb-3 text-xs text-[var(--app-text-faint)]">Offert à la main (normal) ou anomalie à vérifier.</p>
          {noStripe.length === 0 ? <Empty>Aucun.</Empty> : (
            <Table head={["Client", "Plan", "Statut Stripe", "Inscrit"]}>
              {noStripe.map((p) => (
                <tr key={p.id}><td className={TD}><ClientLink id={p.id} email={email(p.id)} /></td><td className={TD}><PlanBadge plan={p.plan} /></td><td className={TD}>{p.subscription_status ?? "aucun"}</td><td className={TD}>{ago(p.created_at)}</td></tr>
              ))}
            </Table>
          )}
        </Card>
      </div>

      {leaving.length > 0 && (
        <Card title={`Résiliations programmées (${leaving.length})`} className="mt-6">
          <p className="-mt-2 mb-3 text-xs text-[var(--app-text-faint)]">Encore abonnés, mais partent à la fin de leur période : c&apos;est le moment de leur écrire.</p>
          <Table head={["Client", "Plan", "Période en cours depuis"]}>
            {leaving.map((p) => (
              <tr key={p.id}><td className={TD}><ClientLink id={p.id} email={email(p.id)} /></td><td className={TD}><PlanBadge plan={p.plan} /></td><td className={TD}>{ago(p.subscription_period_start)}</td></tr>
            ))}
          </Table>
        </Card>
      )}
    </main>
  );
}
