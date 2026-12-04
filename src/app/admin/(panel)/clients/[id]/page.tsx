// Fiche client : tout ce qu'il faut pour répondre à un client en 10 secondes.
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { authUsers, isOverdue, recentApiJobs, recentJobs, recentMessages, type ProfileRow } from "@/lib/admin/data";
import { effectivePlanForUser } from "@/lib/usage";
import { getPlanLimits, hasProFeatures } from "@/lib/plans";
import { isCompProEmail } from "@/lib/comp-pro";
import { etatCredits } from "@/lib/trial-credits";
import { fetchLedger } from "@/lib/tokens-server";
import { formatTokens } from "@/lib/tokens";
import { adminHistory } from "@/lib/admin/audit";
import ClientActions from "./ClientActions";
import { PAGE, Card, Badge, PlanBadge, SubStatus, JobStatus, Empty, ClientLink, Table, TD, ago, fmtDate, kindLabel } from "@/app/admin/ui";

export const dynamic = "force-dynamic";

const EVENT_LABEL: Record<string, string> = { video_duplication: "Vidéos dupliquées", image_duplication: "Images dupliquées", ai_editor_render: "Vidéos Éditeur IA" };
const LEDGER_LABEL: Record<string, string> = {
  topup: "Achat de tokens", topup_admin: "Offert par l'admin", admin_adjust: "Ajustement manuel", refund_failure: "Remboursement (échec)",
  image_solo: "Image générée", image_pro: "Image générée", welcome_free: "Bienvenue", welcome_solo: "Bienvenue Solo", welcome_pro: "Bienvenue Pro",
  welcome_bonus_200: "Bonus de bienvenue", variation_ia_launch: "Bonus lancement",
};

const ACTION_LABEL: Record<string, string> = {
  refund_quota: "↩️ Quota rendu", reset_counters: "🔄 Compteurs remis à zéro", gift_tokens: "🎁 Tokens offerts",
  gift_plan: "⭐ Plan offert", remove_plan: "⛔ Plan retiré",
};
function describe(action: string, d: Record<string, unknown>): string {
  const n = (v: unknown) => Number(v ?? 0).toLocaleString("fr-FR");
  if (action === "refund_quota") return `${n(d.amount)} ${d.type === "videos" ? "vidéo(s)" : d.type === "images" ? "image(s)" : "masquage(s) IA"}`;
  if (action === "gift_tokens") return `${n(d.tokens)} tokens`;
  if (action === "gift_plan") return `${d.from ?? "free"} → ${d.to}`;
  if (action === "remove_plan") return `${d.from} → free`;
  if (action === "reset_counters") { const b = d.before as Record<string, number> | undefined; return b ? `avant : ${b.videos_count} vidéos, ${b.images_count} images` : ""; }
  return "";
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b border-[color-mix(in_srgb,var(--app-border)_55%,transparent)] last:border-b-0">
      <span className="text-sm text-[var(--app-text-faint)] shrink-0">{label}</span>
      <span className="text-sm text-[var(--app-text)] text-right min-w-0 break-words">{children}</span>
    </div>
  );
}

function Meter({ used, limit, label }: { used: number; limit: number; label: string }) {
  const unlimited = !Number.isFinite(limit);
  const pct = unlimited || limit <= 0 ? 0 : Math.min(100, Math.round((used / limit) * 100));
  const color = pct >= 100 ? "#ef4444" : pct >= 80 ? "#f59e0b" : "#6366F1";
  return (
    <div>
      <div className="flex justify-between text-sm"><span className="text-[var(--app-text-muted)]">{label}</span><span className="font-medium text-[var(--app-text)]">{unlimited ? "Illimité" : `${used} / ${limit}`}</span></div>
      {!unlimited && <div className="mt-1.5 h-2 rounded-full bg-[var(--app-surface-2)] overflow-hidden"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} /></div>}
    </div>
  );
}

export default async function ClientPage({ params }: { params: { id: string } }) {
  await requireAdmin();
  const id = params.id;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = createAdminClient();

  const { data: profile } = await db.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!profile) notFound();
  const p = profile as ProfileRow & Record<string, unknown>;
  const auth = await authUsers();
  const a = auth.get(id);
  const email = a?.email ?? null;

  const since30 = new Date(Date.now() - 30 * 86400_000).toISOString();
  const [effPlan, usageRow, ledger, jobs, apiJobs, messages, guests, host, workspaces, events, ips, keys] = await Promise.all([
    effectivePlanForUser(id).catch(() => null),
    db.from("usage_tracking").select("images_count,videos_count,ai_signatures_count,period_start").eq("user_id", id).maybeSingle().then((r) => r.data),
    fetchLedger(id, 60).then((l) => l.filter((x) => x.delta_cents !== 0).slice(0, 15)).catch(() => []),
    recentJobs({ userId: id, limit: 40 }),
    recentApiJobs({ userId: id, limit: 10 }),
    recentMessages({ userId: id, limit: 20 }),
    db.from("profiles").select("id,first_name,created_at").eq("host_user_id", id).then((r) => r.data ?? []),
    p.host_user_id ? db.from("profiles").select("id,plan,agency_name").eq("id", p.host_user_id).maybeSingle().then((r) => r.data) : Promise.resolve(null),
    db.from("workspaces").select("id,name,color,is_default").eq("owner_user_id", id).order("created_at").then((r) => r.data ?? []),
    db.from("usage_events").select("kind,qty,created_at").eq("user_id", id).gte("created_at", since30).limit(5000).then((r) => r.data ?? []),
    email ? db.from("signup_ips").select("ip,created_at").eq("email", email).then((r) => r.data ?? []) : Promise.resolve([]),
    db.from("api_keys").select("id,name,key_prefix,last4,last_used_at,revoked_at").eq("user_id", id).then((r) => r.data ?? []),
  ]);
  const credits = await etatCredits(id, effPlan).catch(() => null);
  const history = await adminHistory({ targetUserId: id, limit: 20 });
  const paysViaStripe = !!p.stripe_subscription_id && ["active", "trialing", "past_due"].includes(String(p.subscription_status));

  const limits = getPlanLimits(effPlan ?? "free");
  const unlimited = hasProFeatures(effPlan);
  const evByKind = new Map<string, number>();
  let lastEvent: string | null = null;
  for (const e of events as { kind: string; qty: number; created_at: string }[]) {
    evByKind.set(e.kind, (evByKind.get(e.kind) ?? 0) + (e.qty ?? 1));
    if (!lastEvent || e.created_at > lastEvent) lastEvent = e.created_at;
  }
  const failed = jobs.filter((j) => j.status === "failed" || j.status === "interrupted").length;
  const comp = isCompProEmail(email);

  return (
    <main className="px-4 py-6 sm:px-8 sm:py-8 2xl:px-12 max-w-[1400px]">
      <Link href="/admin/clients" className="text-sm text-[var(--app-text-faint)] hover:text-[var(--app-text)] transition-colors">← Tous les clients</Link>

      <div className="mt-3 mb-7 flex flex-wrap items-center gap-4">
        <div className="h-14 w-14 rounded-2xl flex items-center justify-center text-white text-xl font-bold shrink-0" style={{ background: "linear-gradient(135deg,#6366F1,#38BDF8)" }}>
          {(p.first_name || email || "?").slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--app-text)] break-all">{email ?? id}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-[var(--app-text-faint)]">
            <PlanBadge plan={effPlan ?? p.plan} />
            {effPlan && effPlan !== (p.plan ?? "free") && <Badge tone="gray">plan en base : {p.plan ?? "free"}</Badge>}
            {isOverdue(p) ? <Badge tone="red">Impayé</Badge> : <SubStatus status={p.subscription_status} />}
            {p.cancel_at_period_end && <Badge tone="amber">Résiliation programmée</Badge>}
            {p.is_guest && <Badge tone="gray">Invité</Badge>}
            {comp && <Badge tone="violet">Pro offert</Badge>}
            {failed > 0 && <Badge tone="red">{failed} tâche(s) en échec</Badge>}
            <span>{[p.first_name, p.agency_name].filter(Boolean).join(" · ")}</span>
          </div>
        </div>
      </div>

      <Card title="Actions" className="mb-6" right={<span className="text-xs text-[var(--app-text-faint)]">Chaque action demande une raison et reste dans l&apos;historique</span>}>
        <ClientActions userId={id} email={email ?? id} plan={p.plan ?? "free"} paysViaStripe={paysViaStripe} isGuest={!!p.is_guest} />
      </Card>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Compte">
          <Row label="Inscrit">{fmtDate(p.created_at ?? a?.createdAt)}</Row>
          <Row label="Dernière connexion">{ago(a?.lastSignIn)}</Row>
          <Row label="Dernière activité">{ago(lastEvent)}</Row>
          <Row label="Connexion via">{a?.provider ?? "—"}</Row>
          <Row label="Venu par">{(p.onboarding_source as string) || "—"}</Row>
          <Row label="IP d'inscription">{(ips as { ip: string }[]).map((x) => x.ip).join(", ") || "—"}</Row>
          <Row label="Identifiant"><span className="font-mono text-xs">{id}</span></Row>
        </Card>

        <Card title="Abonnement">
          <Row label="Plan effectif"><PlanBadge plan={effPlan ?? p.plan} /></Row>
          <Row label="Statut Stripe"><SubStatus status={p.subscription_status} /></Row>
          <Row label="Période en cours depuis">{fmtDate(p.subscription_period_start, false)}</Row>
          {p.trial_end && <Row label="Fin d'essai">{fmtDate(p.trial_end, false)}</Row>}
          {isOverdue(p) && <Row label="Impayé depuis">{fmtDate(p.payment_overdue_since)} ({p.paused_plan ?? "?"} suspendu)</Row>}
          {p.pending_plan && !p.has_paid && <Row label="Plan choisi, pas payé">{p.pending_plan}</Row>}
          <Row label="Stripe">
            {p.stripe_customer_id
              ? <a href={`https://dashboard.stripe.com/customers/${p.stripe_customer_id}`} target="_blank" rel="noreferrer" className="text-[var(--app-accent)] hover:underline">Ouvrir dans Stripe ↗</a>
              : "aucun client Stripe"}
          </Row>
        </Card>

        <Card title="Quotas du mois">
          <div className="space-y-4">
            <Meter label="Vidéos" used={unlimited ? 0 : usageRow?.videos_count ?? 0} limit={limits.videos} />
            <Meter label="Images" used={unlimited ? 0 : usageRow?.images_count ?? 0} limit={limits.images} />
            <Meter label="Masquage IA" used={unlimited ? 0 : usageRow?.ai_signatures_count ?? 0} limit={limits.ai_signatures} />
          </div>
          <div className="mt-4 pt-3 border-t border-[color-mix(in_srgb,var(--app-border)_55%,transparent)]">
            <Row label="Remise à zéro depuis le">{fmtDate(usageRow?.period_start, false)}</Row>
            {credits && credits.dansLaFenetre && <Row label="Crédits d'essai">{credits.restants} / {credits.total}</Row>}
            <Row label="Tokens IA">{formatTokens(Number(p.ai_balance_cents ?? 0))}</Row>
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card title="Activité — 30 jours">
          {evByKind.size === 0 ? <Empty>Aucune activité sur 30 jours.</Empty> : (
            <div className="space-y-1">{[...evByKind].map(([k, n]) => <Row key={k} label={EVENT_LABEL[k] ?? k}>{n.toLocaleString("fr-FR")}</Row>)}</div>
          )}
        </Card>

        <Card title="Équipe & espaces">
          {host && <Row label="Invité de"><ClientLink id={(host as { id: string }).id} email={auth.get((host as { id: string }).id)?.email ?? null} /></Row>}
          {(guests as { id: string }[]).length > 0 && (
            <Row label={`Invités (${guests.length})`}>
              <span className="flex flex-col items-end gap-1">{(guests as { id: string }[]).map((g) => <ClientLink key={g.id} id={g.id} email={auth.get(g.id)?.email ?? null} />)}</span>
            </Row>
          )}
          <Row label="Espaces créateurs">{(workspaces as { name: string }[]).map((w) => w.name).join(", ") || "—"}</Row>
          <Row label="Clés API">{(keys as { revoked_at: string | null }[]).filter((k) => !k.revoked_at).length} active(s)</Row>
          {(keys as { id: string; key_prefix: string; last4: string; last_used_at: string | null; revoked_at: string | null }[]).filter((k) => !k.revoked_at).map((k) => (
            <Row key={k.id} label={`${k.key_prefix}…${k.last4}`}>utilisée {ago(k.last_used_at)}</Row>
          ))}
        </Card>

        <Card title="Tokens — derniers mouvements">
          {ledger.length === 0 ? <Empty>Aucun mouvement.</Empty> : (
            <div>{ledger.map((l) => (
              <Row key={l.id} label={`${LEDGER_LABEL[l.reason] ?? l.reason} · ${ago(l.created_at)}`}>
                <span style={{ color: l.delta_cents >= 0 ? "#10b981" : "var(--app-text-muted)" }}>{l.delta_cents >= 0 ? "+" : "−"}{formatTokens(Math.abs(l.delta_cents))}</span>
              </Row>
            ))}</div>
          )}
        </Card>
      </div>

      <Card title="Tâches récentes" className="mt-6" right={<span className="text-xs text-[var(--app-text-faint)]">Historique depuis la mise en place du carnet des tâches</span>}>
        {jobs.length === 0 ? <Empty>Aucune tâche enregistrée.</Empty> : (
          <Table head={["Quand", "Type", "Issue", "Livré", "Rendu", "Détail"]}>
            {jobs.map((j) => (
              <tr key={j.id}>
                <td className={TD} title={fmtDate(j.created_at)}>{ago(j.created_at)}</td>
                <td className={TD}><span className="text-[var(--app-text)]">{kindLabel(j.kind)}</span>{j.label && <span className="block max-w-[220px] truncate text-xs text-[var(--app-text-faint)]">{j.label}</span>}</td>
                <td className={TD}><JobStatus status={j.status} /></td>
                <td className={TD}>{j.quota_type ? `${j.delivered} / ${j.reserved}` : "—"}</td>
                <td className={TD}>{j.refunded ? j.refunded : "—"}</td>
                <td className={`${TD} max-w-[360px] break-words text-xs`}>{j.error ?? ""}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {apiJobs.length > 0 && (
        <Card title="Jobs API" className="mt-6">
          <Table head={["Quand", "Type", "Issue", "Détail"]}>
            {apiJobs.map((j) => (
              <tr key={j.id}><td className={TD}>{ago(j.created_at)}</td><td className={TD}>{j.type}</td><td className={TD}><JobStatus status={j.status} /></td><td className={`${TD} text-xs break-words`}>{j.error ?? j.message ?? ""}</td></tr>
            ))}
          </Table>
        </Card>
      )}

      <Card title="Historique admin" className="mt-6">
        {history.length === 0 ? <Empty>Aucune action admin sur ce compte.</Empty> : (
          <Table head={["Quand", "Action", "Détail", "Raison", "Par"]}>
            {history.map((h) => (
              <tr key={h.id}>
                <td className={TD} title={fmtDate(h.created_at)}>{ago(h.created_at)}</td>
                <td className={`${TD} text-[var(--app-text)]`}>{ACTION_LABEL[h.action] ?? h.action}</td>
                <td className={`${TD} text-xs`}>{describe(h.action, h.details)}</td>
                <td className={`${TD} text-xs max-w-[280px] break-words`}>{h.reason ?? ""}</td>
                <td className={`${TD} text-xs`}>{h.admin_email ?? "—"}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Card title="Messages de ce client" className="mt-6">
        {messages.length === 0 ? <Empty>Aucun message support, idée ou avis de résiliation.</Empty> : (
          <ul className="space-y-2.5">
            {messages.map((m) => (
              <li key={`${m.kind}-${m.id}`} className="rounded-xl px-4 py-3" style={{ background: "var(--app-surface-2)" }}>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge tone={m.kind === "support" ? "sky" : m.kind === "idea" ? "violet" : "amber"}>{m.kind === "support" ? "Support" : m.kind === "idea" ? "Idée" : "Résiliation"}</Badge>
                  <span className="text-[var(--app-text-faint)]">{fmtDate(m.created_at)}</span>
                </div>
                {m.title && <p className="mt-1.5 text-sm font-semibold text-[var(--app-text)]">{m.title}</p>}
                <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--app-text-muted)]">{m.body}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </main>
  );
}
