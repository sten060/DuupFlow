"use client";

// Vitrine du design system DuupFlow — /design-system (développement uniquement).
// Montre en un seul écran tout ce que docs/design-system.md décrit : couleurs,
// typographie, boutons, badges, cartes, champs, en thème clair ET sombre.
// En production la page renvoie un 404 (voir le garde ci-dessous).

import { useEffect, useState } from "react";
import { Badge, Button, Card, Field, Input, Select, Textarea, type BadgeVariant, type ButtonVariant } from "@/components/ui";

const COLORS: { name: string; cls: string; role: string }[] = [
  { name: "canvas", cls: "bg-canvas", role: "Fond de page" },
  { name: "subtle", cls: "bg-subtle", role: "Fond de section, rail" },
  { name: "surface", cls: "bg-surface", role: "Cartes, champs" },
  { name: "line", cls: "bg-line", role: "Bordures" },
  { name: "ink", cls: "bg-ink", role: "Texte principal" },
  { name: "ink-muted", cls: "bg-ink-muted", role: "Texte secondaire" },
  { name: "primary", cls: "bg-primary", role: "Action, lien, sélection" },
  { name: "accent", cls: "bg-accent", role: "Accent (rare)" },
  { name: "success", cls: "bg-success", role: "Réussite" },
  { name: "warning", cls: "bg-warning", role: "Attention" },
  { name: "danger", cls: "bg-danger", role: "Erreur, destructif" },
];

const SIZES = [
  ["text-4xl", "Titre de page (hero)"],
  ["text-3xl", "Titre de section"],
  ["text-2xl", "Titre de bloc"],
  ["text-xl", "Sous-titre"],
  ["text-lg", "Chapô"],
  ["text-base", "Texte courant"],
  ["text-sm", "Interface, boutons"],
  ["text-xs", "Légendes, badges"],
] as const;

const BUTTONS: { v: ButtonVariant; when: string }[] = [
  { v: "primary", when: "L'action principale d'une zone" },
  { v: "secondary", when: "Tout le reste" },
  { v: "special", when: "Le CTA majeur — 1 seul par écran" },
  { v: "danger", when: "Supprimer, résilier, retirer" },
];

const BADGES: BadgeVariant[] = ["neutral", "primary", "accent", "success", "warning", "danger"];

function Section({ title, lead, children }: { title: string; lead: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line py-12">
      <h2 className="text-2xl font-semibold text-ink">{title}</h2>
      <p className="mt-1 text-sm text-ink-muted">{lead}</p>
      <div className="mt-6">{children}</div>
    </section>
  );
}

export default function DesignSystemPage() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const prev = el.getAttribute("data-theme");
    el.setAttribute("data-theme", dark ? "dark" : "light");
    return () => {
      if (prev) el.setAttribute("data-theme", prev);
      else el.removeAttribute("data-theme");
    };
  }, [dark]);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="mx-auto max-w-5xl px-6 py-12">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Badge variant="primary">Design system</Badge>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight">
              Duup<span className="bg-brand-gradient bg-clip-text text-transparent">Flow</span>, le style
            </h1>
            <p className="mt-3 max-w-xl text-lg text-ink-muted">
              Une police, une palette, quatre boutons, une forme de badge, une forme de carte. Tout vient de
              <code className="mx-1 rounded-field bg-subtle px-1.5 py-0.5 text-sm">docs/design-system.md</code>.
            </p>
          </div>
          <Button variant="secondary" onClick={() => setDark((d) => !d)}>
            {dark ? "☀️ Thème clair" : "🌙 Thème sombre (dashboard)"}
          </Button>
        </header>

        <Section title="Couleurs" lead="Chaque couleur a un rôle. Jamais de couleur en dur dans le code.">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {COLORS.map((c) => (
              <div key={c.name} className="overflow-hidden rounded-control border border-line bg-surface">
                <div className={`h-16 ${c.cls}`} />
                <div className="px-3 py-2">
                  <p className="text-sm font-semibold">{c.name}</p>
                  <p className="text-xs text-ink-muted">{c.role}</p>
                </div>
              </div>
            ))}
            <div className="overflow-hidden rounded-control border border-line bg-surface">
              <div className="h-16 bg-brand-gradient" />
              <div className="px-3 py-2">
                <p className="text-sm font-semibold">gradient</p>
                <p className="text-xs text-ink-muted">Bleu → violet, rare</p>
              </div>
            </div>
          </div>
        </Section>

        <Section title="Typographie" lead="General Sans partout · graisses 400, 500, 600, 700 · 8 tailles.">
          <div className="space-y-3">
            {SIZES.map(([cls, label]) => (
              <div key={cls} className="flex items-baseline gap-4">
                <span className="w-20 shrink-0 text-xs text-ink-muted">{cls}</span>
                <span className={`${cls} font-semibold`}>{label}</span>
              </div>
            ))}
            <div className="flex flex-wrap gap-6 pt-3 text-lg">
              <span className="font-normal">Normal 400</span>
              <span className="font-medium">Medium 500</span>
              <span className="font-semibold">Semi-gras 600</span>
              <span className="font-bold">Gras 700</span>
            </div>
          </div>
        </Section>

        <Section title="Boutons" lead="4 types, une seule taille. Passe la souris dessus pour voir les animations.">
          <div className="space-y-5">
            {BUTTONS.map(({ v, when }) => (
              <div key={v} className="grid items-center gap-3 sm:grid-cols-[160px_1fr]">
                <div>
                  <p className="text-sm font-semibold">{v}</p>
                  <p className="text-xs text-ink-muted">{when}</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button variant={v}>{v === "special" ? "Commencer maintenant" : "Enregistrer"}</Button>
                  <Button variant={v} disabled>Désactivé</Button>
                  <Button variant={v} loading>Chargement</Button>
                </div>
              </div>
            ))}
            <div className="grid items-center gap-3 sm:grid-cols-[160px_1fr]">
              <div>
                <p className="text-sm font-semibold">fullWidth</p>
                <p className="text-xs text-ink-muted">Étiré pour une section (carte de prix, mobile)</p>
              </div>
              <div className="max-w-sm"><Button fullWidth>Choisir Pro</Button></div>
            </div>
          </div>
        </Section>

        <Section title="Badges" lead="Une seule forme (coins arrondis 8 px), 6 couleurs. Ils informent, ils ne se cliquent jamais.">
          <div className="flex flex-wrap gap-3">
            {BADGES.map((v) => <Badge key={v} variant={v}>{v}</Badge>)}
            <Badge variant="success" dot>En ligne</Badge>
            <Badge variant="accent">Le plus populaire</Badge>
            <Badge variant="primary">API + MCP inclus</Badge>
          </div>
        </Section>

        <Section title="Cartes" lead="Arrondi 16 px, bordure standard, ombre niveau 1. Le verre est réservé à la landing.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <p className="text-sm font-semibold">default</p>
              <p className="mt-1 text-sm text-ink-muted">La carte standard, partout.</p>
            </Card>
            <Card variant="subtle">
              <p className="text-sm font-semibold">subtle</p>
              <p className="mt-1 text-sm text-ink-muted">Bloc secondaire, encart.</p>
            </Card>
            <Card variant="featured">
              <p className="text-sm font-semibold">featured</p>
              <p className="mt-1 text-sm text-ink-muted">L'élément recommandé (plan Pro).</p>
            </Card>
            <div className="rounded-card bg-brand-gradient p-4">
              <Card variant="glass">
                <p className="text-sm font-semibold text-ink">glass</p>
                <p className="mt-1 text-sm text-ink-muted">Uniquement sur la landing.</p>
              </Card>
            </div>
            <Card interactive>
              <p className="text-sm font-semibold">interactive</p>
              <p className="mt-1 text-sm text-ink-muted">Carte cliquable : elle se soulève au survol.</p>
            </Card>
          </div>
        </Section>

        <Section title="Champs" lead="Un seul style pour input, select et textarea.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nom du créateur" hint="Visible par ton équipe">
              {(id) => <Input id={id} placeholder="Ex. Léa" />}
            </Field>
            <Field label="Plateforme">
              {(id) => (
                <Select id={id} defaultValue="ig">
                  <option value="ig">Instagram</option>
                  <option value="tt">TikTok</option>
                </Select>
              )}
            </Field>
            <Field label="Email" error="Adresse invalide">
              {(id) => <Input id={id} invalid defaultValue="lea@" />}
            </Field>
            <Field label="Message">
              {(id) => <Textarea id={id} rows={3} placeholder="Ton message…" />}
            </Field>
          </div>
        </Section>
      </div>
    </div>
  );
}
