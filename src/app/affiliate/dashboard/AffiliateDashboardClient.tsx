"use client";

import { useState } from "react";
import CopyButton from "./CopyButton";
import PaymentInfoForm, { type PaymentInfo } from "./PaymentInfoForm";
import LogoutButton from "./LogoutButton";
import { Brand } from "@/components/landing/shell";
import { Badge, Card, type BadgeVariant } from "@/components/ui";

type Payment = {
  amount_cents: number;
  commission_cents: number;
  plan: string | null;
  billing_reason: string | null;
  paid_at: string;
  commission_paid_at: string | null;
};

type Payout = {
  id: string;
  amount_cents: number;
  note: string | null;
  paid_at: string;
};

type Props = {
  affiliate: {
    name: string;
    code: string;
    commission_pct: number;
    discount_pct: number | null;
    stripe_promotion_code_id: string | null;
    payment_info: PaymentInfo;
  };
  affiliateLink: string;
  filleulDiscountPct: number | null;
  payments: Payment[];
  payouts: Payout[];
  clicks: number;
  freeSignups: number;
  payingClients: number;
  monthCommissionCents: number;
  totalEarnedCents: number;
  totalPaidCents: number;
};

function StatCard({ label, value, sub, accent }: { label: string; value: string | number; sub?: string; accent: string }) {
  return (
    <Card padding="none" className="p-5">
      <div className="flex items-center gap-2 mb-2">
        <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${accent}`} />
        <p className="text-xs font-medium text-ink-muted uppercase tracking-wider">{label}</p>
      </div>
      <p className="text-2xl font-bold tracking-tight text-ink tabular-nums">{value}</p>
      {sub && <p className="text-xs text-ink-muted mt-1">{sub}</p>}
    </Card>
  );
}

export default function AffiliateDashboardClient({
  affiliate,
  affiliateLink,
  filleulDiscountPct,
  payments,
  payouts,
  clicks,
  freeSignups,
  payingClients,
  monthCommissionCents,
  totalEarnedCents,
  totalPaidCents,
}: Props) {
  const [tab, setTab] = useState<"dashboard" | "payout">("dashboard");
  const balanceCents = totalEarnedCents - totalPaidCents;

  const tabs = [
    { id: "dashboard" as const, label: "Tableau de bord" },
    { id: "payout" as const, label: "Payout" },
  ];

  return (
    <div className="min-h-screen bg-subtle text-ink">
      {/* Top bar */}
      <div className="sticky top-0 z-10 border-b border-line bg-surface/85 backdrop-blur">
        <div className="max-w-3xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          {/* Left: brand + name + commission */}
          <div className="flex items-center gap-3 min-w-0">
            <img src="/logo-mark.png" alt="" className="h-7 w-7 object-contain shrink-0" />
            <div className="min-w-0 leading-tight">
              <Brand className="block text-base font-bold tracking-tight" />
              <span className="block text-xs text-ink-muted truncate">{affiliate.name}</span>
            </div>
            <Badge variant="primary">{affiliate.commission_pct}%</Badge>
          </div>

          {/* Right: tabs + logout */}
          <div className="flex items-center gap-2">
            <nav className="flex items-center gap-1 rounded-control bg-subtle p-1 ring-1 ring-line">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-3.5 py-1.5 rounded-control text-xs font-semibold transition ${
                    tab === t.id ? "bg-surface text-ink shadow-1" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </nav>
            <LogoutButton />
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-3xl mx-auto px-6 py-8 space-y-6">
        {/* ── DASHBOARD TAB ── */}
        {tab === "dashboard" && (
          <>
            {/* Affiliate link */}
            <Card padding="none" className="p-5">
              <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider mb-3">Votre lien d&apos;affiliation</p>
              <div className="flex items-center gap-3">
                <code className="flex-1 rounded-field px-4 py-2.5 text-sm text-ink truncate bg-subtle ring-1 ring-line">
                  {affiliateLink}
                </code>
                <CopyButton text={affiliateLink} />
              </div>
              <p className="text-xs text-ink-muted mt-3">
                Sert à tracker vos filleuls et votre commission.
              </p>
            </Card>

            {/* Code promo filleuls */}
            {affiliate.stripe_promotion_code_id && (
              <Card padding="none" className="p-5">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider">Code promo filleuls</p>
                  {filleulDiscountPct != null && (
                    <Badge variant="accent">-{filleulDiscountPct}%</Badge>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <code className="flex-1 rounded-field px-4 py-2.5 text-base font-mono font-bold tracking-wider text-ink bg-subtle ring-1 ring-line">
                    {affiliate.code}
                  </code>
                  <CopyButton text={affiliate.code} />
                </div>
                <p className="text-xs text-ink-muted mt-3">
                  {filleulDiscountPct != null ? (
                    <>Vos filleuls obtiennent <span className="font-semibold text-ink">-{filleulDiscountPct}%</span> sur leur 1<sup>er</sup> mois en saisissant ce code au checkout.</>
                  ) : (
                    <>Vos filleuls saisissent ce code au checkout pour bénéficier de la réduction.</>
                  )}
                </p>
              </Card>
            )}

            {/* Stats */}
            <div className="grid grid-cols-3 gap-3">
              <StatCard label="Clics sur le lien" value={clicks} accent="bg-warning" />
              <StatCard label="Inscrits (free)" value={freeSignups} accent="bg-ink-muted" />
              <StatCard label="Abonnés payants" value={payingClients} accent="bg-success" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <StatCard
                label="Commission ce mois"
                value={`${(monthCommissionCents / 100).toFixed(2)}€`}
                sub={`${affiliate.commission_pct}% des achats`}
                accent="bg-primary"
              />
              <StatCard
                label="Total gagné"
                value={`${(totalEarnedCents / 100).toFixed(2)}€`}
                sub={`${payments.length} transaction${payments.length > 1 ? "s" : ""}`}
                accent="bg-accent"
              />
              <StatCard
                label="Solde à verser"
                value={`${(balanceCents / 100).toFixed(2)}€`}
                sub={balanceCents === 0 ? "Tout est à jour ✓" : "En attente de virement"}
                accent={balanceCents === 0 ? "bg-success" : "bg-warning"}
              />
            </div>

            {/* Payment history */}
            {payments.length > 0 && (
              <Card padding="none" className="overflow-hidden">
                <div className="px-6 py-4 border-b border-line">
                  <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider">Historique des commissions</p>
                </div>
                <div>
                  {payments.map((p, i) => {
                    const date = new Date(p.paid_at).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
                    const planVariant: BadgeVariant = p.plan === "pro" ? "accent" : p.plan === "starter" ? "neutral" : "primary";
                    const commission = (p.commission_cents / 100).toFixed(2);
                    const amount = (p.amount_cents / 100).toFixed(2);
                    const now15dAgo = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000);
                    const stripeDate = new Date(p.paid_at);
                    let statusLabel: string, statusVariant: BadgeVariant;
                    if (p.commission_paid_at) {
                      const d = new Date(p.commission_paid_at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
                      statusLabel = `Versée le ${d}`; statusVariant = "success";
                    } else if (stripeDate < now15dAgo) {
                      statusLabel = "Validée"; statusVariant = "primary";
                    } else {
                      const dLeft = 15 - Math.floor((Date.now() - stripeDate.getTime()) / 86400000);
                      statusLabel = `En attente (${dLeft}j)`; statusVariant = "warning";
                    }
                    return (
                      <div key={i} className={`flex items-center justify-between px-6 py-3.5 ${i < payments.length - 1 ? "border-b border-line" : ""}`}>
                        <div className="flex items-center gap-3">
                          <Badge variant={planVariant}>
                            {p.plan === "agency" ? "Agence" : p.plan === "pro" ? "Pro" : p.plan === "starter" ? "Starter" : "Solo"}
                          </Badge>
                          <span className="text-xs text-ink-muted">{date}</span>
                          {p.billing_reason === "subscription_cycle" && (
                            <span className="text-xs text-ink-muted hidden sm:block">renouvellement</span>
                          )}
                        </div>
                        <div className="flex items-center gap-4">
                          <Badge variant={statusVariant} className="hidden sm:inline-flex">
                            {statusLabel}
                          </Badge>
                          <span className="text-xs text-ink-muted hidden sm:block">{amount}€ encaissé</span>
                          <span className="text-sm font-semibold tabular-nums text-success">+{commission}€</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}

            {payments.length === 0 && (
              <p className="text-sm text-ink-muted text-center py-8">Aucune commission enregistrée pour l&apos;instant.</p>
            )}

            <p className="text-xs text-ink-muted text-center">
              La commission est versée manuellement en fin de mois.
              Questions : <span className="text-ink-muted font-medium">hello@duupflow.com</span>
            </p>
          </>
        )}

        {/* ── PAYOUT TAB ── */}
        {tab === "payout" && (
          <>
            <PaymentInfoForm initial={affiliate.payment_info} />

            {/* Payout history */}
            <Card padding="none" className="overflow-hidden">
              <div className="px-6 py-4 border-b border-line">
                <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider">Virements reçus</p>
              </div>
              <div>
                {payouts.length === 0 ? (
                  <p className="text-xs text-ink-muted text-center py-10">Aucun virement reçu pour l&apos;instant.</p>
                ) : (
                  <>
                    {payouts.map((p, i) => {
                      const date = new Date(p.paid_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
                      return (
                        <div key={p.id} className={`flex items-center justify-between px-6 py-4 ${i < payouts.length - 1 ? "border-b border-line" : ""}`}>
                          <div>
                            <p className="text-sm text-ink">{date}</p>
                            {p.note && <p className="text-xs text-ink-muted mt-0.5">{p.note}</p>}
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="h-5 w-5 rounded-full flex items-center justify-center bg-success/15">
                              <svg className="h-3 w-3 text-success" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                                <path d="M5 13l4 4L19 7" />
                              </svg>
                            </div>
                            <span className="text-base font-bold tabular-nums text-success">
                              {(p.amount_cents / 100).toFixed(2)}€
                            </span>
                          </div>
                        </div>
                      );
                    })}
                    <div className="flex items-center justify-between px-6 py-3.5 border-t border-line bg-subtle">
                      <p className="text-xs font-semibold text-ink-muted">Total reçu</p>
                      <p className="text-sm font-bold tabular-nums text-success">
                        {(payouts.reduce((s, p) => s + p.amount_cents, 0) / 100).toFixed(2)}€
                      </p>
                    </div>
                  </>
                )}
              </div>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
