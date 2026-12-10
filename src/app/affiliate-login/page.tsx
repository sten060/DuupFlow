"use client";

import { createClient } from "@/lib/supabase/client";
import { useState } from "react";
import Link from "next/link";
import { Button, Card, Field, Input } from "@/components/ui";

export default function AffiliateLoginPage() {
  const supabase = createClient();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/affiliate/dashboard`,
      },
    });
    if (error) setError(error.message);
    else setSent(true);
    setLoading(false);
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-between bg-subtle px-4 py-10">
      {/* Logo */}
      <Link href="/" className="text-xl font-bold tracking-tight">
        <span className="text-ink">Duup</span>
        <span className="dash-flow">Flow</span>
      </Link>

      {/* Card */}
      <Card padding="lg" className="w-full max-w-sm">
        {sent ? (
          <div className="text-center space-y-5">
            <div className="mx-auto h-16 w-16 rounded-card flex items-center justify-center border border-success/20 bg-success/10 text-success">
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                <polyline points="22,6 12,13 2,6" />
              </svg>
            </div>
            <div>
              <h2 className="text-xl font-bold text-ink mb-1">Vérifie ta boîte mail</h2>
              <p className="text-ink-muted text-sm">
                Un lien de connexion a été envoyé à{" "}
                <span className="text-ink font-medium">{email}</span>
              </p>
            </div>
            <p className="text-ink-muted text-xs">Expire dans 1 heure · Vérifie tes spams</p>
            <button
              onClick={() => { setSent(false); setEmail(""); }}
              className="text-sm text-primary hover:underline"
            >
              Utiliser une autre adresse
            </button>
          </div>
        ) : (
          <>
            <div className="mb-8 text-center">
              <div className="mx-auto mb-4 h-12 w-12 rounded-control flex items-center justify-center border border-primary/20 bg-primary/10 text-primary">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
                </svg>
              </div>
              <h1 className="text-2xl font-bold text-ink mb-1.5">Espace partenaire</h1>
              <p className="text-ink-muted text-sm">Connecte-toi pour accéder à ton tableau de bord</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <Field label="Adresse email partenaire">
                {(id) => (
                  <Input
                    id={id}
                    type="email"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="toi@exemple.com"
                  />
                )}
              </Field>

              {error && (
                <div className="rounded-control border border-danger/20 bg-danger/10 px-4 py-2.5 text-xs text-danger">
                  {error}
                </div>
              )}

              <Button type="submit" fullWidth loading={loading}>
                {loading ? "Envoi…" : "Envoyer le lien de connexion"}
              </Button>
            </form>

            <p className="text-center text-xs text-ink-muted mt-6">
              Cet espace est réservé aux partenaires DuupFlow.
              <br />
              Pour toute question : <span className="text-ink">hello@duupflow.com</span>
            </p>
          </>
        )}
      </Card>

      {/* Footer */}
      <div className="flex gap-4 text-xs text-ink-muted">
        <Link href="/fr/legal" className="hover:text-ink transition">Mentions légales</Link>
        <span>·</span>
        <Link href="/fr/legal/privacy" className="hover:text-ink transition">Confidentialité</Link>
      </div>
    </div>
  );
}
