"use client";

// Boutons d'action de la fiche client. Chaque action ouvre une fenêtre de
// confirmation (montant + raison obligatoire), puis s'inscrit dans l'historique.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { refundQuota, resetCounters, giftTokens, giftPlan, removeGiftedPlan, type ActionResult } from "./actions";

type Kind = "refund" | "reset" | "tokens" | "plan" | "unplan";

const PLANS = [
  { k: "solo", label: "Solo" }, { k: "pro", label: "Pro" }, { k: "agency", label: "Agence" }, { k: "starter", label: "Starter" },
];

const INPUT = "w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)] px-4 py-3 text-sm text-[var(--app-text)] outline-none placeholder:text-[var(--app-text-faint)] focus:border-[var(--app-accent)]";

export default function ClientActions({ userId, email, plan, paysViaStripe, isGuest }: {
  userId: string; email: string; plan: string; paysViaStripe: boolean; isGuest: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Kind | null>(null);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const [type, setType] = useState<"videos" | "images" | "ai_signatures">("videos");
  const [amount, setAmount] = useState("");
  const [giftTo, setGiftTo] = useState("pro");
  const [reason, setReason] = useState("");

  const planLocked = paysViaStripe || isGuest;
  const hasPaidPlan = plan !== "free";

  function openModal(k: Kind) {
    setOpen(k); setResult(null); setReason(""); setAmount(k === "tokens" ? "10000" : "1");
  }

  function submit() {
    setResult(null);
    start(async () => {
      let r: ActionResult;
      if (open === "refund") r = await refundQuota(userId, type, Number(amount), reason);
      else if (open === "reset") r = await resetCounters(userId, reason);
      else if (open === "tokens") r = await giftTokens(userId, Number(amount), reason);
      else if (open === "plan") r = await giftPlan(userId, giftTo, reason);
      else r = await removeGiftedPlan(userId, reason);
      setResult(r);
      if (r.ok) { router.refresh(); setTimeout(() => setOpen(null), 1400); }
    });
  }

  const buttons: { k: Kind; icon: string; title: string; text: string; disabled?: string }[] = [
    { k: "refund", icon: "↩️", title: "Rendre du quota", text: "Des copies ont planté et ont été décomptées ? Rends-les." },
    { k: "tokens", icon: "🎁", title: "Offrir des tokens IA", text: "Geste commercial ou dédommagement après un bug." },
    hasPaidPlan && !paysViaStripe && !isGuest
      ? { k: "unplan" as Kind, icon: "⛔", title: "Retirer le plan offert", text: "Le client repasse en gratuit." }
      : { k: "plan" as Kind, icon: "⭐", title: "Offrir un plan", text: "Partenaire, influenceur… sans paiement Stripe.",
          disabled: paysViaStripe ? "Ce client paie via Stripe : son plan se gère depuis Stripe." : isGuest ? "Invité : il hérite du plan de son hôte." : undefined },
    { k: "reset", icon: "🔄", title: "Remettre les compteurs à zéro", text: "Le quota du mois repart de zéro (date de renouvellement inchangée)." },
  ];

  const titles: Record<Kind, string> = {
    refund: "↩️ Rendre du quota", reset: "🔄 Remettre les compteurs à zéro", tokens: "🎁 Offrir des tokens IA",
    plan: "⭐ Offrir un plan", unplan: "⛔ Retirer le plan offert",
  };

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {buttons.map((b) => (
          <button
            key={b.k} type="button" disabled={!!b.disabled} onClick={() => openModal(b.k)} title={b.disabled}
            className="dash-card rounded-2xl p-4 text-left transition hover:border-[var(--app-border-strong)] hover:-translate-y-0.5 disabled:opacity-50 disabled:hover:translate-y-0 disabled:cursor-not-allowed"
          >
            <span className="text-xl">{b.icon}</span>
            <p className="mt-2 text-sm font-semibold text-[var(--app-text)]">{b.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--app-text-faint)]">{b.disabled ?? b.text}</p>
          </button>
        ))}
      </div>

      {open && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-sm px-4" onClick={() => !pending && setOpen(null)}>
          <div className="w-full max-w-2xl rounded-2xl p-7 sm:p-9" style={{ background: "var(--app-bg-2)", border: "1px solid var(--app-border)", boxShadow: "0 24px 60px rgba(0,0,0,.35)" }} onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-semibold text-[var(--app-text)]">{titles[open]}</h2>
            <p className="mt-1.5 text-sm text-[var(--app-text-faint)]">Pour <strong className="text-[var(--app-text-muted)]">{email}</strong></p>

            <div className="mt-7 space-y-5">
              {open === "refund" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-[var(--app-text-muted)]">Quoi ?</span>
                    <select value={type} onChange={(e) => setType(e.target.value as typeof type)} className={INPUT}>
                      <option value="videos">Vidéos</option><option value="images">Images</option><option value="ai_signatures">Masquage IA</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-[var(--app-text-muted)]">Combien ?</span>
                    <input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} className={INPUT} />
                  </label>
                </div>
              )}
              {open === "tokens" && (
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-[var(--app-text-muted)]">Nombre de tokens</span>
                  <input type="number" min={100} step={100} value={amount} onChange={(e) => setAmount(e.target.value)} className={INPUT} />
                  <span className="mt-1.5 block text-xs text-[var(--app-text-faint)]">Repère : 10 000 tokens = 1 €.</span>
                </label>
              )}
              {open === "plan" && (
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-[var(--app-text-muted)]">Plan offert</span>
                  <select value={giftTo} onChange={(e) => setGiftTo(e.target.value)} className={INPUT}>
                    {PLANS.map((p) => <option key={p.k} value={p.k}>{p.label}</option>)}
                  </select>
                  <span className="mt-1.5 block text-xs text-[var(--app-text-faint)]">Actif tout de suite, sans durée limite, jusqu&apos;à ce que tu le retires.</span>
                </label>
              )}
              {open === "reset" && <p className="text-sm leading-relaxed text-[var(--app-text-muted)]">Vidéos, images et masquage IA repartent à 0 pour ce mois-ci. La date de renouvellement ne bouge pas.</p>}
              {open === "unplan" && <p className="text-sm leading-relaxed text-[var(--app-text-muted)]">Le client repasse en <strong>gratuit</strong> immédiatement. Ses fichiers et son historique sont conservés.</p>}

              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-[var(--app-text-muted)]">Raison <span className="text-[var(--app-text-faint)]">(gardée dans l&apos;historique)</span></span>
                <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex. : 4 copies en échec le 3/12, signalé au support" className={INPUT} />
              </label>
            </div>

            {result && (
              <div className="mt-5 rounded-xl px-4 py-3 text-sm" style={result.ok
                ? { background: "rgba(16,185,129,0.10)", border: "1px solid rgba(16,185,129,0.25)", color: "var(--app-text)" }
                : { background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.25)", color: "var(--app-text)" }}>
                {result.message}
              </div>
            )}

            <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button type="button" disabled={pending} onClick={() => setOpen(null)} className="rounded-xl px-5 py-3 text-sm font-medium text-[var(--app-text-muted)] hover:text-[var(--app-text)] border border-[var(--app-border)] transition">Annuler</button>
              <button type="button" disabled={pending || reason.trim().length < 3} onClick={submit}
                className="rounded-xl px-6 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-40"
                style={{ background: open === "unplan" ? "#ef4444" : "linear-gradient(135deg,#6366F1,#38BDF8)" }}>
                {pending ? "En cours…" : "Confirmer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
