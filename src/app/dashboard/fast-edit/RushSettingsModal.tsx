"use client";
// Fenêtre ⚙️ de « Varier aussi la vidéo » : chaque effet s'active / se
// désactive et sa limite se règle (bornée, voir lib/fast-edit/rush.ts).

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
  const fmt = (n: number) => String(n).replace(".", ",");

  // Réglette compacte, sans libellé (la valeur est affichée sur la ligne de l'effet).
  const slider = (o: { val: number; min: number; max: number; step: number; onChange: (n: number) => void }) => (
    <input type="range" min={o.min} max={o.max} step={o.step} value={o.val}
      onChange={(e) => o.onChange(Number(e.target.value))} className="w-full accent-primary" />
  );

  // Une ligne par effet : case + nom + valeur. La réglette n'apparaît que si l'effet est actif.
  const row = (k: Key, emoji: string, value: string | null, control?: React.ReactNode, hint?: string) => (
    <div className="py-3">
      <label className="flex cursor-pointer items-center gap-3">
        <input type="checkbox" checked={v[k]} onChange={(e) => set({ [k]: e.target.checked } as Partial<RushOptions>)} className="h-4 w-4 accent-primary" />
        <span className={`flex-1 text-sm font-medium ${v[k] ? "text-ink" : "text-ink-muted"}`}>{emoji} {t(`fastEdit.rush.set.${k}`)}</span>
        {value && v[k] && <span className="text-sm font-semibold tabular-nums text-ink">{value}</span>}
      </label>
      {hint && <p className="mt-1 pl-7 text-xs text-ink-muted">{hint}</p>}
      {control && v[k] && <div className="mt-2 pl-7">{control}</div>}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="rush-set-title">
      <div className="absolute inset-0 bg-ink/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-card border border-line bg-surface p-8 shadow-2">
        <h2 id="rush-set-title" className="text-xl font-bold text-ink">{t("fastEdit.rush.set.title")}</h2>
        <p className="mt-1 text-sm text-ink-muted">{t("fastEdit.rush.set.lead")}</p>

        <div className="mt-5 divide-y divide-line">
          {row("zoom", "🔍", `${v.zoomMin}–${v.zoomMax} %`, (
            <div className="grid grid-cols-2 gap-4">
              {slider({ val: v.zoomMin, min: RUSH_LIMITS.zoom[0], max: RUSH_LIMITS.zoom[1], step: 1, onChange: (n) => set({ zoomMin: n, zoomMax: Math.max(n, v.zoomMax) }) })}
              {slider({ val: v.zoomMax, min: RUSH_LIMITS.zoom[0], max: RUSH_LIMITS.zoom[1], step: 1, onChange: (n) => set({ zoomMax: n, zoomMin: Math.min(n, v.zoomMin) }) })}
            </div>
          ))}
          {row("mirror", "🪞", null, undefined, t("fastEdit.rush.set.mirrorDesc"))}
          {row("cut", "✂️", `${fmt(v.cutMax)} s`, slider({ val: v.cutMax, min: RUSH_LIMITS.cutMax[0], max: RUSH_LIMITS.cutMax[1], step: 0.1, onChange: (n) => set({ cutMax: Math.round(n * 10) / 10 }) }))}
          {row("sound", "🔊", `± ${v.soundMax} %`, slider({ val: v.soundMax, min: RUSH_LIMITS.soundMax[0], max: RUSH_LIMITS.soundMax[1], step: 1, onChange: (n) => set({ soundMax: n }) }))}
          {row("light", "☀️", `± ${v.lightMax} %`, slider({ val: v.lightMax, min: RUSH_LIMITS.lightMax[0], max: RUSH_LIMITS.lightMax[1], step: 1, onChange: (n) => set({ lightMax: n }) }))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={() => setV(RUSH_DEFAULTS)} className="text-sm text-ink-muted underline-offset-2 hover:text-ink hover:underline">
            {t("fastEdit.rush.set.reset")}
          </button>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>{t("fastEdit.rush.set.cancel")}</Button>
            <Button variant="primary" onClick={() => { onSave(v); onClose(); }}>{t("fastEdit.rush.set.save")}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
