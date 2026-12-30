"use client";

// Boutons d'action de la fiche client. Chaque action ouvre une fenêtre de
// confirmation (montant + raison obligatoire), puis s'inscrit dans l'historique.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Select, Textarea, cardClasses } from "@/components/ui";
import { refundQuota, resetCounters, giftTokens, giftPlan, removeGiftedPlan, type ActionResult } from "./actions";

type Kind = "refund" | "reset" | "tokens" | "plan" | "unplan";

const PLANS = [
  { k: "solo", label: "Solo" }, { k: "pro", label: "Pro" }, { k: "agency", label: "Agence" }, { k: "starter", label: "Starter" },
];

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
  const [giftDays, setGiftDays] = useState("0");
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
      else if (open === "plan") r = await giftPlan(userId, giftTo, reason, Number(giftDays));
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
            className={cardClasses({ padding: "sm", interactive: true, className: "text-left disabled:cursor-not-allowed disabled:opacity-50" })}
          >
            <span className="text-xl">{b.icon}</span>
            <p className="mt-2 text-sm font-semibold text-ink">{b.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">{b.disabled ?? b.text}</p>
          </button>
        ))}
      </div>

      {open && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-sm px-4" onClick={() => !pending && setOpen(null)}>
          <div className="w-full max-w-2xl rounded-card border border-line bg-surface p-7 shadow-2 sm:p-9" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-semibold text-ink">{titles[open]}</h2>
            <p className="mt-1.5 text-sm text-ink-muted">Pour <strong className="text-ink-muted">{email}</strong></p>

            <div className="mt-7 space-y-5">
              {open === "refund" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-ink-muted">Quoi ?</span>
                    <Select value={type} onChange={(e) => setType(e.target.value as typeof type)}>
                      <option value="videos">Vidéos</option><option value="images">Images</option><option value="ai_signatures">Masquage IA</option>
                    </Select>
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-ink-muted">Combien ?</span>
                    <Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
                  </label>
                </div>
              )}
              {open === "tokens" && (
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-ink-muted">Nombre de tokens</span>
                  <Input type="number" min={100} step={100} value={amount} onChange={(e) => setAmount(e.target.value)} />
                  <span className="mt-1.5 block text-xs text-ink-muted">Repère : 10 000 tokens = 1 €.</span>
                </label>
              )}
              {open === "plan" && (
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-ink-muted">Plan offert</span>
                  <Select value={giftTo} onChange={(e) => setGiftTo(e.target.value)}>
                    {PLANS.map((p) => <option key={p.k} value={p.k}>{p.label}</option>)}
                  </Select>
                  <span className="mb-1.5 mt-4 block text-sm font-medium text-ink-muted">Durée</span>
                  <Select value={giftDays} onChange={(e) => setGiftDays(e.target.value)}>
                    <option value="0">Sans limite</option>
                    <option value="7">7 jours (essai)</option>
                    <option value="15">15 jours (essai)</option>
                    <option value="30">30 jours (essai)</option>
                  </Select>
                  <span className="mt-1.5 block text-xs text-ink-muted">
                    {giftDays === "0" ? <>Actif tout de suite, sans durée limite, jusqu&apos;à ce que tu le retires.</>
                      : <>Actif tout de suite. À la fin des {giftDays} jours, le client repasse en gratuit tout seul.</>}
                  </span>
                </label>
              )}
              {open === "reset" && <p className="text-sm leading-relaxed text-ink-muted">Vidéos, images et masquage IA repartent à 0 pour ce mois-ci. La date de renouvellement ne bouge pas.</p>}
              {open === "unplan" && <p className="text-sm leading-relaxed text-ink-muted">Le client repasse en <strong>gratuit</strong> immédiatement. Ses fichiers et son historique sont conservés.</p>}

              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-ink-muted">Raison <span className="text-ink-muted">(gardée dans l&apos;historique)</span></span>
                <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex. : 4 copies en échec le 3/12, signalé au support" />
              </label>
            </div>

            {result && (
              <div className={`mt-5 rounded-card border px-4 py-3 text-sm text-ink ${result.ok
                ? "border-success/25 bg-success/10"
                : "border-danger/25 bg-danger/10"}`}>
                {result.message}
              </div>
            )}

            <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button variant="secondary" disabled={pending} onClick={() => setOpen(null)}>Annuler</Button>
              <Button variant={open === "unplan" ? "danger" : "primary"} disabled={pending || reason.trim().length < 3} onClick={submit}>
                {pending ? "En cours…" : "Confirmer"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
