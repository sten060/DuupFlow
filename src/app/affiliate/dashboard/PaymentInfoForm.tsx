"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Badge, Button, Card, Input } from "@/components/ui";

export type PaymentInfo = {
  iban?: string;
  bic?: string;
  account_name?: string;
  paypal?: string;
} | null;

export default function PaymentInfoForm({ initial }: { initial: PaymentInfo }) {
  const [iban, setIban] = useState(initial?.iban ?? "");
  const [bic, setBic] = useState(initial?.bic ?? "");
  const [account_name, setAccountName] = useState(initial?.account_name ?? "");
  const [paypal, setPaypal] = useState(initial?.paypal ?? "");
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSaved(false);

    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;

    const res = await fetch("/api/affiliate/payment-info", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ iban, bic, account_name, paypal }),
    });

    const data = await res.json();
    setLoading(false);
    if (!res.ok) { setError(data.error ?? "Erreur"); return; }
    setSaved(true);
  }

  const hasInfo = initial?.iban || initial?.paypal;

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="px-6 py-4 flex items-center justify-between border-b border-line">
        <div>
          <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
            Coordonnées de virement
          </p>
          {hasInfo && (
            <p className="text-xs text-success mt-0.5">✓ Coordonnées enregistrées</p>
          )}
        </div>
        {!hasInfo && (
          <Badge variant="warning">À renseigner</Badge>
        )}
      </div>

      <form onSubmit={handleSave} className="px-6 py-5 space-y-4">
        <p className="text-xs text-ink-muted">
          Ces informations sont utilisées pour vous virer votre commission chaque mois. Elles ne sont visibles que par nous.
        </p>

        {/* IBAN section */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider">Virement SEPA</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-ink-muted block mb-1">IBAN</label>
              <Input
                type="text"
                value={iban}
                onChange={(e) => setIban(e.target.value)}
                placeholder="FR76 3000 6000 0112 3456 7890 189"
                className="font-mono"
              />
            </div>
            <div>
              <label className="text-xs text-ink-muted block mb-1">BIC / SWIFT</label>
              <Input
                type="text"
                value={bic}
                onChange={(e) => setBic(e.target.value)}
                placeholder="BNPAFRPPXXX"
                className="font-mono"
              />
            </div>
          </div>
          <div>
            <label className="text-xs text-ink-muted block mb-1">Titulaire du compte</label>
            <Input
              type="text"
              value={account_name}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="Jean Dupont ou SARL Agence…"
            />
          </div>
        </div>

        {/* Separator */}
        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-line" />
          <span className="text-xs text-ink-muted">ou</span>
          <div className="flex-1 h-px bg-line" />
        </div>

        {/* PayPal */}
        <div>
          <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider mb-2">PayPal</p>
          <div>
            <label className="text-xs text-ink-muted block mb-1">Email PayPal</label>
            <Input
              type="email"
              value={paypal}
              onChange={(e) => setPaypal(e.target.value)}
              placeholder="votre@email.com"
            />
          </div>
        </div>

        {error && <p className="text-xs text-danger">{error}</p>}

        <Button type="submit" loading={loading}>
          {loading ? "Enregistrement…" : saved ? "Enregistré ✓" : "Sauvegarder mes coordonnées"}
        </Button>
      </form>
    </Card>
  );
}
