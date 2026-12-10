// Liste des clients : recherche par email / nom / agence + filtre par plan.
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/guard";
import { allProfiles, authUsers, isLivePaying, isOverdue, isPaidWithoutStripe } from "@/lib/admin/data";
import { PAGE, PageHeader, Card, Badge, PlanBadge, SubStatus, Empty, Table, TD, ago, fmtDate, tabClass } from "@/app/admin/ui";
import { Button, Input } from "@/components/ui";

export const dynamic = "force-dynamic";

const FILTERS: { k: string; label: string }[] = [
  { k: "all", label: "Tous" }, { k: "paying", label: "Payants" }, { k: "free", label: "Gratuits" },
  { k: "overdue", label: "Impayés" }, { k: "guests", label: "Invités" }, { k: "nostripe", label: "Sans Stripe" },
];

export default async function ClientsPage({ searchParams }: { searchParams: { q?: string; f?: string; plan?: string } }) {
  await requireAdmin();
  const [profiles, auth] = await Promise.all([allProfiles(), authUsers()]);
  const q = (searchParams.q ?? "").trim().toLowerCase();
  const f = searchParams.f ?? "all";

  let rows = profiles.map((p) => ({ p, a: auth.get(p.id) }));
  if (q) rows = rows.filter(({ p, a }) => [a?.email, p.first_name, p.agency_name, p.id, p.stripe_customer_id].some((v) => v?.toLowerCase().includes(q)));
  if (f === "paying") rows = rows.filter(({ p }) => isLivePaying(p));
  if (f === "free") rows = rows.filter(({ p }) => !p.is_guest && (p.plan ?? "free") === "free");
  if (f === "overdue") rows = rows.filter(({ p }) => isOverdue(p));
  if (f === "guests") rows = rows.filter(({ p }) => p.is_guest);
  if (f === "nostripe") rows = rows.filter(({ p }) => isPaidWithoutStripe(p));
  const total = rows.length;
  const shown = rows.slice(0, 200);

  const href = (k: string) => `/admin/clients?${new URLSearchParams({ ...(q ? { q } : {}), f: k })}`;

  return (
    <main className={PAGE}>
      <PageHeader title="Clients" subtitle={`${profiles.length} comptes au total. Cherche par email, prénom, agence ou identifiant Stripe.`} />

      <Card>
        <form action="/admin/clients" className="flex flex-col gap-3 sm:flex-row">
          <input type="hidden" name="f" value={f} />
          <Input
            name="q" defaultValue={searchParams.q ?? ""} placeholder="Rechercher un client…" autoFocus
            className="flex-1"
          />
          <Button type="submit">Rechercher</Button>
        </form>
        <div className="mt-4 flex flex-wrap gap-2">
          {FILTERS.map((x) => (
            <Link key={x.k} href={href(x.k)} className={tabClass(f === x.k)}>{x.label}</Link>
          ))}
        </div>
      </Card>

      <Card className="mt-6" title={`${total} résultat${total > 1 ? "s" : ""}${total > shown.length ? ` (200 premiers affichés)` : ""}`}>
        {shown.length === 0 ? <Empty>Aucun client ne correspond.</Empty> : (
          <Table head={["Client", "Plan", "Abonnement", "Inscrit", "Dernière connexion"]}>
            {shown.map(({ p, a }) => (
              <tr key={p.id} className="hover:bg-subtle transition-colors">
                <td className={TD}>
                  <Link href={`/admin/clients/${p.id}`} className="block">
                    <span className="font-medium text-ink hover:text-primary">{a?.email ?? p.id.slice(0, 8)}</span>
                    <span className="block text-xs text-ink-muted">{[p.first_name, p.agency_name].filter(Boolean).join(" · ") || "—"}</span>
                  </Link>
                </td>
                <td className={TD}><div className="flex flex-wrap gap-1"><PlanBadge plan={p.plan} />{p.is_guest && <Badge tone="gray">Invité</Badge>}</div></td>
                <td className={TD}>{isOverdue(p) ? <Badge tone="red">Impayé</Badge> : <SubStatus status={p.subscription_status} />}{p.cancel_at_period_end && <span className="ml-1"><Badge tone="amber">Part bientôt</Badge></span>}</td>
                <td className={TD} title={fmtDate(p.created_at)}>{ago(p.created_at)}</td>
                <td className={TD} title={fmtDate(a?.lastSignIn)}>{ago(a?.lastSignIn)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </main>
  );
}
