"use client";
import { useState } from "react";

// Éditeur — petits contrôles PARTAGÉS de l'inspecteur (champs compacts,
// bascules, icônes). Design system : fieldClasses + Button.

import { Button, fieldClasses } from "@/components/ui";

/* ── Petits contrôles partagés (volontairement discrets : l'aperçu est la star,
   les réglages sont un inspecteur, pas un formulaire). ── */
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-0.5 block text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</span>
      {children}
    </label>
  );
}
export function NumField({ label, value, step = 0.1, min, max, onChange }: { label: string; value: number; step?: number; min?: number; max?: number; onChange: (v: number) => void }) {
  // Brouillon texte local : on peut VIDER le champ pour retaper une valeur
  // (avant : « » valait 0 → la valeur sautait au minimum, puis 20 + « 6 » = 206).
  const shown = String(Math.round(value * 100) / 100);
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Field label={label}>
      <input
        type="number" value={draft ?? shown} step={step} min={min} max={max}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          if (raw.trim() === "") return;
          const v = Number(raw);
          if (Number.isFinite(v)) onChange(v);
        }}
        onBlur={() => setDraft(null)}
        className={fieldClasses({ className: "h-8 !px-2 !text-xs tabular-nums" })}
      />
    </Field>
  );
}
// Inspecteur compact : même champ que partout (fieldClasses), en 32 px / 12 px.
export const inputCls = fieldClasses({ className: "h-8 !px-2 !text-xs" });

/* Petit bouton-bascule (B/U/I, casse, alignement). */
export function ToggleBtn({ active, onClick, label, bold, italic, underline }: { active: boolean; onClick: () => void; label: React.ReactNode; bold?: boolean; italic?: boolean; underline?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-8 flex-1 rounded-field border text-xs transition ${bold ? "font-bold" : "font-semibold"} ${italic ? "italic" : ""} ${underline ? "underline" : ""} ${active ? "border-primary bg-primary/10 text-primary" : "border-line bg-surface text-ink-muted hover:text-ink"}`}
   >
      {label}
    </button>
  );
}

/* Bouton d'icône de la barre d'outils timeline. */
export function IconBtn({ onClick, disabled, title, children }: { onClick: () => void; disabled?: boolean; title: string; children: React.ReactNode }) {
  return (
    <Button variant="secondary" iconOnly onClick={onClick} disabled={disabled} title={title} aria-label={title}>
      {children}
    </Button>
  );
}

/* Icône « scinder » : deux crochets dos à dos autour de la coupe. `side` = la
   partie SUPPRIMÉE (estompée) pour les variantes rogner-gauche/rogner-droite. */
export function SplitIcon({ side }: { side?: "left" | "right" }) {
  return (
    <svg viewBox="0 0 18 12" className="h-3.5 w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
      <path d="M6.5 1 H2.5 V11 H6.5" opacity={side === "left" ? 0.3 : 1} />
      <path d="M11.5 1 H15.5 V11 H11.5" opacity={side === "right" ? 0.3 : 1} />
      <path d="M9 0.5 V11.5" strokeDasharray={side ? undefined : "2.5 2"} />
    </svg>
  );
}

/* Icônes d'alignement des lignes (façon CapCut : barres alignées gauche/centre/droite). */
export function AlignIcon({ v }: { v: "left" | "center" | "right" }) {
  const rows: Array<[number, number]> = v === "left" ? [[0, 16], [0, 10], [0, 13]] : v === "right" ? [[0, 16], [6, 10], [3, 13]] : [[0, 16], [3, 10], [1.5, 13]];
  return (
    <svg viewBox="0 0 16 12" className="mx-auto h-3 w-4" fill="currentColor" aria-hidden>
      {rows.map(([x, w], i) => <rect key={i} x={x} y={i * 5} width={w} height={2} rx={1} />)}
    </svg>
  );
}

