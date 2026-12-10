// ToggleChip.tsx
"use client";
import React from "react";

type ToggleChipProps = {
  name: string;
  label: string;
  hint?: string;
  value?: string;
  /** permet d'avoir la case cochée par défaut */
  defaultChecked?: boolean;
  /** couleur d'accent pour l'état coché */
  accent?: "indigo" | "pink";
};

const accentStyles = {
  indigo: "peer-checked:border-primary peer-checked:bg-primary/10",
  pink: "peer-checked:border-accent peer-checked:bg-accent/10",
};

export default function ToggleChip({
  name,
  label,
  hint,
  value = "1",
  defaultChecked = false,
  accent = "indigo",
}: ToggleChipProps) {
  return (
    <label className="block">
      <input
        type="checkbox"
        name={name}
        value={value}
        defaultChecked={defaultChecked}
        className="peer sr-only"
      />
      <div className={`select-none rounded-control border border-line bg-surface px-4 py-3 transition-all hover:border-line-strong peer-focus-visible:ring-4 peer-focus-visible:ring-primary/15 ${accentStyles[accent]}`}>
        <div className="font-medium text-sm text-ink">{label}</div>
        {hint && <div className="text-xs text-ink-muted mt-0.5">{hint}</div>}
      </div>
    </label>
  );
}