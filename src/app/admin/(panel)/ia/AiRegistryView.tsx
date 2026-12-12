// Contenu de la page admin « IA » : quelle IA travaille sur quel module, pourquoi, et avec
// quel modèle EN CE MOMENT sur ce serveur. Tout vient du registre unique
// src/lib/ai-registry.ts — on ne décrit rien ici, on l'affiche.
import { AI_ROLES, keyConfigured, liveModel, type AiRole } from "@/lib/ai-registry";
import { PAGE, PageHeader, Card, Stat, Badge, Table, TD } from "@/app/admin/ui";

const PROVIDER_TONE: Record<string, "violet" | "sky" | "green" | "amber" | "gray"> = {
  "Anthropic (Claude)": "violet",
  "Google (Gemini)": "sky",
  Deepgram: "green",
  "WaveSpeed (ByteDance)": "amber",
};

function KeyBadge({ r }: { r: AiRole }) {
  const k = keyConfigured(r);
  if (k === null) return <Badge tone="gray">Sans clé</Badge>;
  return k ? <Badge tone="green">Clé présente</Badge> : <Badge tone="red">Clé absente</Badge>;
}

function Model({ r }: { r: AiRole }) {
  const m = liveModel(r);
  return (
    <span className="font-mono text-xs text-ink whitespace-nowrap">
      {m.model}
      {m.overridden && <span className="ml-1.5 font-sans text-warning">(remplacé par {r.modelEnv})</span>}
    </span>
  );
}

function List({ items, tone }: { items: string[]; tone: "yes" | "no" }) {
  return (
    <ul className="space-y-1.5">
      {items.map((t) => (
        <li key={t} className="flex gap-2 text-sm text-ink-muted leading-relaxed">
          <span className={tone === "yes" ? "text-success" : "text-danger"}>{tone === "yes" ? "✓" : "✕"}</span>
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

function RoleCard({ r }: { r: AiRole }) {
  return (
    <div id={r.id} className="scroll-mt-6">
      <Card
        title={<span>{r.module} <span className="ml-1 font-mono text-xs font-normal text-ink-muted">{r.id}</span></span>}
        right={<div className="flex flex-wrap gap-2"><Badge tone={PROVIDER_TONE[r.provider] ?? "gray"}>{r.provider}</Badge><KeyBadge r={r} /></div>}
      >
        <p className="text-base text-ink leading-relaxed">{r.role}</p>
        <p className="mt-1.5 text-xs text-ink-muted">📍 {r.where} · Modèle : <Model r={r} /></p>

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">L&apos;IA décide</p>
            <List items={r.decides} tone="yes" />
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">Le code décide (jamais l&apos;IA)</p>
            <List items={r.neverDecides} tone="no" />
          </div>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-3">
          <div className="rounded-control bg-subtle p-4">
            <p className="text-xs font-semibold text-ink">💡 Pourquoi cette IA</p>
            <p className="mt-1.5 text-sm text-ink-muted leading-relaxed">{r.why}</p>
          </div>
          <div className="rounded-control bg-subtle p-4">
            <p className="text-xs font-semibold text-ink">🛟 Si elle tombe</p>
            <p className="mt-1.5 text-sm text-ink-muted leading-relaxed">{r.fallback}</p>
          </div>
          <div className="rounded-control bg-subtle p-4">
            <p className="text-xs font-semibold text-ink">💶 Coût</p>
            <p className="mt-1.5 text-sm text-ink-muted leading-relaxed">{r.cost}</p>
          </div>
        </div>

        {r.next && <p className="mt-4 rounded-control bg-primary/10 px-4 py-3 text-sm text-ink">🔭 Piste : {r.next}</p>}

        <div className="mt-4 flex flex-wrap gap-1.5">
          {r.files.map((f) => <span key={f} className="rounded-field bg-subtle px-2 py-1 font-mono text-xs text-ink-muted">{f}</span>)}
        </div>
      </Card>
    </div>
  );
}

export default function AiRegistryView() {
  const active = AI_ROLES.filter((r) => r.status === "actif");
  const inactive = AI_ROLES.filter((r) => r.status === "inactif");
  const providers = new Set(active.map((r) => r.provider));
  const missing = active.filter((r) => keyConfigured(r) === false);
  const overridden = active.filter((r) => liveModel(r).overridden);

  return (
    <main className={PAGE}>
      <PageHeader
        title="IA par module"
        subtitle="Quelle IA travaille où, ce qu'elle décide, ce qu'elle ne décide pas, et pourquoi. Le modèle affiché est celui réellement utilisé par ce serveur. Source unique : src/lib/ai-registry.ts — toute modification d'IA passe par ce fichier."
        right={missing.length ? <Badge tone="red">{missing.length} clé(s) manquante(s)</Badge> : <Badge tone="green">Toutes les clés sont là</Badge>}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="IA actives" value={active.length} hint={`sur ${new Set(active.map((r) => r.module.split(" — ")[0])).size} modules`} />
        <Stat label="Fournisseurs" value={providers.size} hint={[...providers].map((p) => p.split(" (")[0]).join(" · ")} />
        <Stat label="Clés manquantes" value={missing.length} tone={missing.length ? "bad" : "good"} hint={missing.length ? missing.map((r) => r.id).join(", ") : "Rien à signaler"} />
        <Stat label="Modèles remplacés" value={overridden.length} tone={overridden.length ? "warn" : "default"} hint={overridden.length ? "Une variable d'env change le modèle" : "Modèles par défaut du code"} />
      </div>

      <div className="mt-6">
        <Card title="Vue d'ensemble">
          <Table head={["Module", "IA", "Modèle actif", "Son rôle", ""]}>
            {active.map((r) => (
              <tr key={r.id}>
                <td className={`${TD} font-medium text-ink`}>{r.module}</td>
                <td className={TD}><Badge tone={PROVIDER_TONE[r.provider] ?? "gray"}>{r.provider}</Badge></td>
                <td className={TD}><Model r={r} /></td>
                <td className={TD}>{r.role}</td>
                <td className={TD}><a href={`#${r.id}`} className="text-primary hover:underline whitespace-nowrap">Détail →</a></td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>

      <Card className="mt-6" title="📜 Les règles">
        <ul className="space-y-2 text-sm text-ink-muted leading-relaxed">
          <li>• <b className="text-ink">L&apos;IA lit, écrit et regarde.</b> Tout ce qui protège le user (placement, bornes, quotas, facturation) reste du code.</li>
          <li>• <b className="text-ink">Chaque IA a un plan B.</b> Si elle tombe, le module continue en mode dégradé — jamais d&apos;écran bloqué.</li>
          <li>• <b className="text-ink">Changer de modèle</b> : la variable d&apos;env indiquée suffit (sans redéployer de code), sinon modifier le code ET le registre dans le même commit.</li>
          <li>• <b className="text-ink">Ajouter une IA</b> : la déclarer dans le registre, puis lancer <span className="font-mono text-xs">npx tsx scripts/ai-registry-check.mts</span> (il échoue si un appel IA n&apos;y est pas).</li>
        </ul>
      </Card>

      <h2 className="mt-10 mb-4 text-xl font-semibold text-ink">En détail</h2>
      <div className="space-y-6">{active.map((r) => <RoleCard key={r.id} r={r} />)}</div>

      {inactive.length > 0 && (
        <>
          <h2 className="mt-10 mb-1 text-xl font-semibold text-ink">Inactives</h2>
          <p className="mb-4 text-sm text-ink-muted">Code encore présent mais plus appelé par l&apos;interface : à relancer ou à supprimer.</p>
          <div className="space-y-6 opacity-80">{inactive.map((r) => <RoleCard key={r.id} r={r} />)}</div>
        </>
      )}
    </main>
  );
}
