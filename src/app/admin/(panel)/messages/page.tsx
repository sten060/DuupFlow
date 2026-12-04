// Boîte de réception : support, idées d'amélioration, avis de résiliation.
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/guard";
import { recentMessages } from "@/lib/admin/data";
import { PAGE, PageHeader, Card, Badge, Empty, ClientLink, fmtDate } from "@/app/admin/ui";

export const dynamic = "force-dynamic";

const TABS = [
  { k: "all", label: "Tout" }, { k: "support", label: "Support" }, { k: "idea", label: "Idées" }, { k: "cancel", label: "Résiliations" },
] as const;

export default async function MessagesPage({ searchParams }: { searchParams: { t?: string } }) {
  await requireAdmin();
  const tab = TABS.find((x) => x.k === searchParams.t)?.k ?? "all";
  const all = await recentMessages({ limit: 200 });
  const list = tab === "all" ? all : all.filter((m) => m.kind === tab);
  const count = (k: string) => (k === "all" ? all.length : all.filter((m) => m.kind === k).length);

  return (
    <main className={PAGE}>
      <PageHeader title="Messages" subtitle="Tout ce que les clients t'ont écrit depuis l'app. Les mêmes messages arrivent aussi par email sur hello@." />
      <div className="mb-5 flex flex-wrap gap-2">
        {TABS.map((x) => (
          <Link key={x.k} href={`/admin/messages?t=${x.k}`} className="dash-btn" style={tab === x.k ? { color: "var(--app-text)", borderColor: "var(--app-accent)" } : {}}>
            {x.label} <span className="text-[var(--app-text-faint)]">{count(x.k)}</span>
          </Link>
        ))}
      </div>
      {list.length === 0 ? <Empty>Aucun message.</Empty> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map((m) => (
            <Card key={`${m.kind}-${m.id}`}>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge tone={m.kind === "support" ? "sky" : m.kind === "idea" ? "violet" : "amber"}>{m.kind === "support" ? "Support" : m.kind === "idea" ? "Idée" : "Résiliation"}</Badge>
                <ClientLink id={m.user_id} email={m.user_email} />
                <span className="text-[var(--app-text-faint)]">· {fmtDate(m.created_at)}</span>
                {m.kind === "idea" && m.extra && <Badge tone="gray">{m.extra}</Badge>}
              </div>
              {m.title && <p className="mt-3 text-sm font-semibold text-[var(--app-text)]">{m.title}</p>}
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[var(--app-text-muted)]">{m.body}</p>
              {m.kind === "support" && m.extra && m.extra !== m.user_email && <p className="mt-3 text-xs text-[var(--app-text-faint)]">Contact donné : {m.extra}</p>}
            </Card>
          ))}
        </div>
      )}
    </main>
  );
}
