"use client";
// Fenêtre ⚙️ de « Varier aussi la vidéo » : chaque effet s'active / se
// désactive et ses limites se règlent (bornées, voir lib/fast-edit/rush.ts).

import { useEffect, useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { Button } from "@/components/ui";
import { RUSH_DEFAULTS, RUSH_LIMITS, type RushOptions } from "@/lib/fast-edit/rush";

type Key = "zoom" | "mirror" | "cut" | "sound" | "light";

export function RushSettingsModal({ value, onSave, onClose }: {
  value: RushOptions;
  onSave: (v: RushOptions) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [v, setV] = useState<RushOptions>(value);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  const set = (p: Partial<RushOptions>) => setV((x) => ({ ...x, ...p }));

  const slider = ({ label, val, min, max, step, unit, onChange, disabled }: {
    label: string; val: number; min: number; max: number; step: number; unit: string; onChange: (n: number) => void; disabled: boolean;
  }) => (
    <label className={`mt-3 block ${disabled ? "opacity-50" : ""}`}>
      <span className="flex items-center justify-between text-xs text-ink-muted">
        <span>{label}</span>
        <span className="font-semibold tabular-nums text-ink">{String(val).replace(".", ",")} {unit}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={val} disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full accent-primary" />
    </label>
  );

  const row = (k: Key, emoji: string, children?: React.ReactNode) => (
    <div className={`rounded-card border px-4 py-3 transition ${v[k] ? "border-primary bg-primary/10" : "border-line bg-surface"}`}>
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" checked={v[k]} onChange={(e) => set({ [k]: e.target.checked } as Partial<RushOptions>)} className="mt-1 h-4 w-4 accent-primary" />
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-ink">{emoji} {t(`fastEdit.rush.set.${k}`)}</span>
          <span className="mt-0.5 block text-xs leading-snug text-ink-muted">{t(`fastEdit.rush.set.${k}Desc`)}</span>
        </span>
      </label>
      {children && <div className="pl-7">{children}</div>}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="rush-set-title">
      <div className="absolute inset-0 bg-ink/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-card border border-line bg-surface p-8 shadow-2">
        <h2 id="rush-set-title" className="text-xl font-bold text-ink">⚙️ {t("fastEdit.rush.set.title")}</h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">{t("fastEdit.rush.set.lead")}</p>

        <div className="mt-6 space-y-3">
          {row("zoom", "🔍", <>
            {slider({ label: t("fastEdit.rush.set.zoomMin"), val: v.zoomMin, min: RUSH_LIMITS.zoom[0], max: RUSH_LIMITS.zoom[1], step: 1, unit: "%",
              disabled: !v.zoom, onChange: (n) => set({ zoomMin: n, zoomMax: Math.max(n, v.zoomMax) }) })}
            {slider({ label: t("fastEdit.rush.set.zoomMax"), val: v.zoomMax, min: RUSH_LIMITS.zoom[0], max: RUSH_LIMITS.zoom[1], step: 1, unit: "%",
              disabled: !v.zoom, onChange: (n) => set({ zoomMax: n, zoomMin: Math.min(n, v.zoomMin) }) })}
          </>)}
          {row("mirror", "🪞")}
          {row("cut", "✂️", slider({ label: t("fastEdit.rush.set.cutMax"), val: v.cutMax, min: RUSH_LIMITS.cutMax[0], max: RUSH_LIMITS.cutMax[1], step: 0.1, unit: "s",
            disabled: !v.cut, onChange: (n) => set({ cutMax: Math.round(n * 10) / 10 }) }))}
          {row("sound", "🔊", slider({ label: t("fastEdit.rush.set.soundMax"), val: v.soundMax, min: RUSH_LIMITS.soundMax[0], max: RUSH_LIMITS.soundMax[1], step: 1, unit: "%",
            disabled: !v.sound, onChange: (n) => set({ soundMax: n }) }))}
          {row("light", "☀️", slider({ label: t("fastEdit.rush.set.lightMax"), val: v.lightMax, min: RUSH_LIMITS.lightMax[0], max: RUSH_LIMITS.lightMax[1], step: 1, unit: "%",
            disabled: !v.light, onChange: (n) => set({ lightMax: n }) }))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-2">
          <Button variant="secondary" onClick={() => setV(RUSH_DEFAULTS)}>{t("fastEdit.rush.set.reset")}</Button>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>{t("fastEdit.rush.set.cancel")}</Button>
            <Button variant="primary" onClick={() => { onSave(v); onClose(); }}>{t("fastEdit.rush.set.save")}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
