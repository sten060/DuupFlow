// Briques visuelles de l'espace admin — branchées sur le design system
// (Card, Badge, tokens) pour un rendu identique en clair et en sombre.

import Link from "next/link";
import { Badge as DsBadge, cardClasses, type BadgeVariant } from "@/components/ui";

export const PAGE = "px-4 py-6 sm:px-8 sm:py-8 2xl:px-12 max-w-[1400px]";
export const CARD = cardClasses({ padding: "none" });

const TZ = "Europe/Paris";
export function fmtDate(iso: string | null | undefined, withTime = true): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("fr-FR", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric", ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}) });
}
export function ago(iso: string | null | undefined): string {
  if (!iso) return "jamais";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  if (s < 86400 * 30) return `il y a ${Math.floor(s / 86400)} j`;
  return fmtDate(iso, false);
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold text-ink tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-ink-muted mt-2 max-w-2xl leading-relaxed">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function Card({ title, right, children, className = "" }: { title?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`${CARD} p-5 sm:p-6 ${className}`}>
      {(title || right) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-base font-semibold text-ink">{title}</h2>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, tone = "default" }: { label: string; value: React.ReactNode; hint?: string; tone?: "default" | "good" | "warn" | "bad" }) {
  const color = tone === "good" ? "text-success" : tone === "warn" ? "text-warning" : tone === "bad" ? "text-danger" : "text-ink";
  return (
    <div className={`${CARD} p-5`}>
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <p className={`mt-2 text-3xl font-semibold tracking-tight ${color}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

// Tons historiques de l'admin → variantes de la pastille du design system.
const TONES = {
  indigo: "primary",
  sky: "primary",
  green: "success",
  amber: "warning",
  red: "danger",
  gray: "neutral",
  violet: "accent",
} satisfies Record<string, BadgeVariant>;
export function Badge({ children, tone = "gray" }: { children: React.ReactNode; tone?: keyof typeof TONES }) {
  return <DsBadge variant={TONES[tone] ?? "neutral"}>{children}</DsBadge>;
}

const PLAN_TONE: Record<string, keyof typeof TONES> = { free: "gray", starter: "gray", solo: "indigo", pro: "violet", agency: "indigo" };
const PLAN_LABEL: Record<string, string> = { free: "Gratuit", starter: "Starter", solo: "Solo", pro: "Pro", agency: "Agence" };
export function PlanBadge({ plan }: { plan: string | null | undefined }) {
  const p = plan ?? "free";
  return <Badge tone={PLAN_TONE[p] ?? "gray"}>{PLAN_LABEL[p] ?? p}</Badge>;
}

const JOB_STATUS: Record<string, [string, keyof typeof TONES]> = {
  done: ["✅ Réussie", "green"], failed: ["❌ Échouée", "red"], interrupted: ["⚠️ Interrompue", "amber"],
  stopped: ["⏹ Arrêtée", "gray"], running: ["⏳ En cours", "sky"],
  completed: ["✅ Réussie", "green"], queued: ["⏳ En file", "sky"], processing: ["⏳ En cours", "sky"],
};
export function JobStatus({ status }: { status: string }) {
  const [l, t] = JOB_STATUS[status] ?? [status, "gray" as const];
  return <Badge tone={t}>{l}</Badge>;
}

export const KIND_LABEL: Record<string, string> = {
  video_dup: "Duplication vidéo", image_dup: "Duplication image", ai_detection: "Masquage IA",
  compress: "Compresseur", ai_editor_generate: "Éditeur IA (variantes)", ai_editor_render: "Éditeur IA (rendu)",
  ai_auto: "Duplication IA 1 clic", mcp_dup: "Duplication via Claude", drive_export: "Export Drive", account_import: "Import de compte",
};
export const kindLabel = (k: string) => KIND_LABEL[k] ?? k;

const SUB_STATUS: Record<string, [string, keyof typeof TONES]> = {
  active: ["Actif", "green"], trialing: ["Essai", "sky"], past_due: ["Impayé", "red"], unpaid: ["Impayé", "red"],
  canceled: ["Résilié", "gray"], incomplete: ["Incomplet", "amber"], incomplete_expired: ["Expiré", "gray"], paused: ["En pause", "amber"],
};
export function SubStatus({ status }: { status: string | null | undefined }) {
  if (!status) return <Badge tone="gray">Aucun abonnement</Badge>;
  const [l, t] = SUB_STATUS[status] ?? [status, "gray" as const];
  return <Badge tone={t}>{l}</Badge>;
}

/** Onglet / filtre (contrôle, pas un bouton) : actif = bordure primaire + aplat léger. */
export function tabClass(active: boolean): string {
  return `inline-flex items-center gap-1.5 rounded-control border px-3 py-1.5 text-sm font-medium transition-colors ${
    active ? "border-primary bg-primary/10 text-ink" : "border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink"
  }`;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-card border border-dashed border-line px-4 py-6 text-center text-sm text-ink-muted">{children}</p>;
}

export function ClientLink({ id, email }: { id: string | null; email: string | null }) {
  if (!id) return <span className="text-ink-muted">{email ?? "—"}</span>;
  return <Link href={`/admin/clients/${id}`} className="font-medium text-ink hover:text-primary transition-colors">{email ?? id.slice(0, 8)}</Link>;
}

export const TH = "px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted";
export const TD = "px-3 py-3 align-top text-sm text-ink-muted";
export function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="-mx-2 overflow-x-auto">
      <table className="w-full min-w-[640px] border-separate border-spacing-0">
        <thead><tr>{head.map((h) => <th key={h} className={`${TH} border-b border-line`}>{h}</th>)}</tr></thead>
        <tbody className="[&>tr>td]:border-b [&>tr>td]:border-line/60 [&>tr:last-child>td]:border-b-0">{children}</tbody>
      </table>
    </div>
  );
}
