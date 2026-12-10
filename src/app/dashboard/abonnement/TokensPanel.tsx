"use client";

import { useCallback, useEffect, useState } from "react";
import {
  TOPUP_PACKS,
  MIN_TOPUP_CENTS,
  formatTokens,
  formatEur,
  packBonusCents,
} from "@/lib/tokens";
import { useTranslation } from "@/lib/i18n/context";
import { Button, Card, Input } from "@/components/ui";

type LedgerEntry = {
  id: string;
  delta_cents: number;
  reason: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

type ApiState = {
  plan: string | null;
  balanceCents: number;
  ledger: LedgerEntry[];
};

/**
 * Tokens section — extracted from the former /dashboard/tokens page so it can
 * live inside the unified "Plan & token" module (/dashboard/abonnement).
 * Self-contained: fetches /api/tokens and reads the ?topup=success|cancel flag
 * that Stripe appends on return (success_url now points to this page).
 */
export default function TokensPanel() {
  const { t, locale } = useTranslation();
  const [state, setState] = useState<ApiState | null>(null);
  const [loading, setLoading] = useState(true);
  const [topupBusy, setTopupBusy] = useState(false);
  const [customEur, setCustomEur] = useState<number>(MIN_TOPUP_CENTS / 100);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/tokens", { cache: "no-store" });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || `HTTP ${res.status}`);
      setState(j);
    } catch (e: any) {
      setErr(e?.message || "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      const topup = url.searchParams.get("topup");
      if (topup === "success") setFlash(t("dashboard.tokens.flashSuccess"));
      if (topup === "cancel") setFlash(t("dashboard.tokens.flashCancel"));
      if (topup) {
        url.searchParams.delete("topup");
        window.history.replaceState({}, "", url.toString());
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh]);

  async function handlePackTopup(packId: string) {
    setErr(null);
    setTopupBusy(true);
    try {
      const res = await fetch("/api/stripe/topup-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packId }),
      });
      const j = await res.json();
      if (!res.ok || !j.url) throw new Error(j?.error || `HTTP ${res.status}`);
      window.location.href = j.url;
    } catch (e: any) {
      setErr(e?.message || "Topup failed");
      setTopupBusy(false);
    }
  }

  async function handleCustomTopup() {
    const priceCents = Math.round(customEur * 100);
    if (priceCents < MIN_TOPUP_CENTS) return;
    setErr(null);
    setTopupBusy(true);
    try {
      const res = await fetch("/api/stripe/topup-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priceCents }),
      });
      const j = await res.json();
      if (!res.ok || !j.url) throw new Error(j?.error || `HTTP ${res.status}`);
      window.location.href = j.url;
    } catch (e: any) {
      setErr(e?.message || "Topup failed");
      setTopupBusy(false);
    }
  }

  const balanceCents = state?.balanceCents ?? 0;
  const dateLocale = locale === "en" ? "en-US" : "fr-FR";

  return (
    <section className="mt-2">
      {/* Section header */}
      <div className="mb-5">
        <h2 className="text-xl font-semibold tracking-tight text-ink">
          {t("dashboard.tokens.heading")}
        </h2>
        <p className="text-sm text-ink-muted mt-1">
          {t("dashboard.tokens.subtitle")}
        </p>
      </div>

      {flash && (
        <div className="mb-5 rounded-card border border-success/30 bg-success/5 px-4 py-2.5 text-sm text-success">
          {flash}
        </div>
      )}
      {err && (
        <div className="mb-5 rounded-card border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">
          {err}
        </div>
      )}

      {/* Balance card */}
      <Card className="mb-6 flex items-baseline gap-3">
        <p className="text-4xl font-bold text-ink">
          {loading ? "—" : formatTokens(balanceCents)}
        </p>
        <span className="text-base text-ink-muted">tokens</span>
        <span className="ml-auto text-xs text-ink-muted">{t("dashboard.tokens.available")}</span>
      </Card>

      {/* Topup packs */}
      <div className="mb-6">
        <h3 className="text-sm font-semibold text-ink mb-3">{t("dashboard.tokens.buyTitle")}</h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {TOPUP_PACKS.map((pack) => {
            const tokens = formatTokens(pack.creditCents, 0);
            const bonusCents = packBonusCents(pack);
            const bonusTokens = bonusCents > 0 ? formatTokens(bonusCents, 0) : null;
            return (
              <button
                key={pack.id}
                type="button"
                disabled={topupBusy}
                onClick={() => handlePackTopup(pack.id)}
                className={[
                  "relative rounded-card p-4 text-left shadow-1 transition-[border-color,box-shadow] hover:shadow-2 disabled:opacity-50",
                  pack.highlight
                    ? "border-2 border-primary bg-surface"
                    : "border border-line bg-surface hover:border-line-strong",
                ].join(" ")}
              >
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  {pack.label}
                </p>
                <p className="mt-1 text-xl font-bold text-ink">
                  {tokens} tokens
                </p>
                {bonusTokens && (
                  <p className="mt-0.5 text-xs font-medium text-success">
                    {t("dashboard.tokens.bonusOffered", { n: bonusTokens })}
                  </p>
                )}
                <p className="mt-2 text-xs text-ink-muted">{formatEur(pack.priceCents)}</p>
              </button>
            );
          })}
        </div>

        {/* Custom amount */}
        <div className="mt-4">
          <label className="block text-xs font-medium text-ink-muted mb-1.5">
            {t("dashboard.tokens.customLabel", { min: formatEur(MIN_TOPUP_CENTS) })}
          </label>
          <div className="flex gap-2 max-w-md">
            <div className="relative flex-1">
              <Input
                type="number"
                min={MIN_TOPUP_CENTS / 100}
                step={1}
                value={customEur}
                onChange={(e) => setCustomEur(Math.max(MIN_TOPUP_CENTS / 100, Number(e.target.value)))}
                className="pr-10"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-ink-muted">€</span>
            </div>
            <Button
              disabled={topupBusy || customEur * 100 < MIN_TOPUP_CENTS}
              onClick={handleCustomTopup}
            >
              {t("dashboard.tokens.pay")}
            </Button>
          </div>
          <p className="mt-1.5 text-xs text-ink-muted">
            {t("dashboard.tokens.approx", { n: formatTokens(customEur * 100, 1).replace(/\.0$/, "") })}
          </p>
        </div>
      </div>

      {/* History — collapsible */}
      <Card padding="none">
        <button
          type="button"
          onClick={() => setHistoryOpen((o) => !o)}
          className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-subtle transition rounded-card"
        >
          <span className="text-sm font-semibold text-ink">
            {t("dashboard.tokens.historyTitle")}
            {state?.ledger?.length ? (
              <span className="ml-2 text-xs text-ink-muted font-normal">
                ({state.ledger.length})
              </span>
            ) : null}
          </span>
          <svg
            viewBox="0 0 12 12"
            className={`h-3 w-3 text-ink-muted transition-transform ${historyOpen ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M2 4l4 4 4-4" />
          </svg>
        </button>

        {historyOpen && (
          <div className="border-t border-line px-4 py-3">
            {loading ? (
              <p className="text-xs text-ink-muted">{t("dashboard.tokens.loading")}</p>
            ) : !state || state.ledger.length === 0 ? (
              <p className="text-xs text-ink-muted">{t("dashboard.tokens.noTx")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-ink-muted border-b border-line">
                      <th className="font-medium pb-2 pr-4">{t("dashboard.tokens.colDate")}</th>
                      <th className="font-medium pb-2 pr-4">{t("dashboard.tokens.colReason")}</th>
                      <th className="font-medium pb-2 pr-4 text-right">{t("dashboard.tokens.colTokens")}</th>
                      <th className="font-medium pb-2 text-right">{t("dashboard.tokens.colEur")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.ledger.map((row) => {
                      const positive = row.delta_cents >= 0;
                      return (
                        <tr key={row.id} className="border-b border-line last:border-0">
                          <td className="py-2 pr-4 text-ink-muted whitespace-nowrap">
                            {new Date(row.created_at).toLocaleString(dateLocale, {
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                          <td className="py-2 pr-4 text-ink-muted">{row.reason === "ai_editor_chat" ? t("dashboard.tokens.reasonAiEditorChat") : row.reason}</td>
                          <td className={`py-2 pr-4 text-right font-medium ${positive ? "text-success" : "text-danger"}`}>
                            {positive ? "+" : ""}
                            {formatTokens(row.delta_cents)}
                          </td>
                          <td className={`py-2 text-right font-mono ${positive ? "text-success/85" : "text-danger/85"}`}>
                            {positive ? "+" : ""}
                            {formatEur(row.delta_cents)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Card>
    </section>
  );
}
