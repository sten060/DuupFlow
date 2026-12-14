"use client";
// Étape « Export » de Fast Edit : qualité de sortie (720p / 1080p / 4K, comme
// CapCut), son ajouté à toutes les vidéos, et anti-détection IA. Le serveur
// applique tout dans le moteur de rendu (voir EditExport, render route).

import { useRef } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { Badge, Button } from "@/components/ui";

export type Quality = 720 | 1080 | 2160;
export type ExportOpts = { quality: Quality; aiMask: boolean; soundMode: "mix" | "replace"; soundVolume: number };
export const EXPORT_DEFAULTS: ExportOpts = { quality: 1080, aiMask: false, soundMode: "mix", soundVolume: 60 };

/** Réglages relus depuis le navigateur : bornés, jamais de valeur inattendue. */
export function sanitizeExport(raw: unknown): ExportOpts {
  const o = (raw ?? {}) as Partial<ExportOpts>;
  const q = Number(o.quality);
  const vol = Number(o.soundVolume);
  return {
    quality: q === 720 || q === 2160 ? q : 1080,
    aiMask: o.aiMask === true,
    soundMode: o.soundMode === "replace" ? "replace" : "mix",
    soundVolume: Number.isFinite(vol) ? Math.max(10, Math.min(100, Math.round(vol))) : EXPORT_DEFAULTS.soundVolume,
  };
}

/** Son : MP3, M4A, WAV, AAC — 50 Mo max (une musique, pas un film). */
export const SOUND_MAX_BYTES = 50 * 1024 * 1024;
const SOUND_EXT = /\.(mp3|m4a|wav|aac)$/i;

const QUALITIES: { q: Quality; key: "720" | "1080" | "4k" }[] = [
  { q: 720, key: "720" },
  { q: 1080, key: "1080" },
  { q: 2160, key: "4k" },
];

export function ExportSettings({ value, onChange, sound, onSound }: {
  value: ExportOpts;
  onChange: (v: ExportOpts) => void;
  sound: File | null;
  onSound: (f: File | null, error?: string) => void;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const set = (p: Partial<ExportOpts>) => onChange({ ...value, ...p });

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!SOUND_EXT.test(f.name)) return onSound(null, t("fastEdit.export.soundBadType"));
    if (f.size > SOUND_MAX_BYTES) return onSound(null, t("fastEdit.export.soundTooBig"));
    onSound(f);
  };

  return (
    <div className="space-y-3">
      {/* a · Qualité */}
      <div className="rounded-card border border-line bg-surface px-4 py-3">
        <p className="text-sm font-semibold text-ink">🎞️ {t("fastEdit.export.qualityTitle")}</p>
        <p className="mt-0.5 text-xs leading-snug text-ink-muted">{t("fastEdit.export.qualityDesc")}</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={t("fastEdit.export.qualityTitle")}>
          {QUALITIES.map(({ q, key }) => (
            <button key={q} type="button" role="radio" aria-checked={value.quality === q} onClick={() => set({ quality: q })}
              className={`rounded-control border px-3 py-2 text-left transition ${value.quality === q ? "border-primary bg-primary/10" : "border-line bg-surface hover:border-line-strong"}`}>
              <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                {t(`fastEdit.export.q.${key}`)}
                {q === 1080 && <Badge variant="primary">{t("fastEdit.export.recommended")}</Badge>}
              </span>
              <span className="mt-0.5 block text-xs text-ink-muted">{t(`fastEdit.export.qDesc.${key}`)}</span>
            </button>
          ))}
        </div>
      </div>

      {/* b · Son */}
      <div className="rounded-card border border-line bg-surface px-4 py-3">
        <p className="text-sm font-semibold text-ink">🎵 {t("fastEdit.export.soundTitle")}</p>
        <p className="mt-0.5 text-xs leading-snug text-ink-muted">{t("fastEdit.export.soundDesc")}</p>
        <input ref={input} type="file" accept="audio/*,.mp3,.m4a,.wav,.aac" className="hidden"
          onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
        {!sound ? (
          <div className="mt-3"><Button variant="secondary" onClick={() => input.current?.click()}>{t("fastEdit.export.soundPick")}</Button></div>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 truncate rounded-field bg-subtle px-3 py-2 text-xs font-medium text-ink" title={sound.name}>{sound.name}</span>
              <Button variant="secondary" onClick={() => input.current?.click()}>{t("fastEdit.export.soundChange")}</Button>
              <Button variant="secondary" onClick={() => onSound(null)}>{t("fastEdit.export.soundRemove")}</Button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t("fastEdit.export.soundTitle")}>
              {(["mix", "replace"] as const).map((m) => (
                <label key={m} className={`flex cursor-pointer items-start gap-3 rounded-control border px-3 py-2 transition ${value.soundMode === m ? "border-primary bg-primary/10" : "border-line bg-surface hover:border-line-strong"}`}>
                  <input type="radio" name="feSoundMode" checked={value.soundMode === m} onChange={() => set({ soundMode: m })} className="mt-1 h-4 w-4 accent-primary" />
                  <span>
                    <span className="block text-sm font-semibold text-ink">{t(`fastEdit.export.mode.${m}`)}</span>
                    <span className="mt-0.5 block text-xs text-ink-muted">{t(`fastEdit.export.modeDesc.${m}`)}</span>
                  </span>
                </label>
              ))}
            </div>
            <label className="block">
              <span className="flex items-center justify-between text-xs font-medium text-ink-muted">
                {t("fastEdit.export.volume")} <span className="font-semibold tabular-nums text-ink">{value.soundVolume} %</span>
              </span>
              <input type="range" min={10} max={100} step={5} value={value.soundVolume}
                onChange={(e) => set({ soundVolume: Number(e.target.value) })} className="mt-1 w-full accent-primary" />
            </label>
          </div>
        )}
      </div>

      {/* c · Anti-détection IA */}
      <label className={`flex cursor-pointer items-start gap-3 rounded-card border px-4 py-3 transition ${value.aiMask ? "border-primary bg-primary/10" : "border-line bg-surface hover:border-line-strong"}`}>
        <input type="checkbox" checked={value.aiMask} onChange={(e) => set({ aiMask: e.target.checked })} className="mt-1 h-4 w-4 accent-primary" />
        <span>
          <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">🛡️ {t("fastEdit.export.aiTitle")}</span>
          <span className="mt-0.5 block text-xs leading-snug text-ink-muted">{t("fastEdit.export.aiDesc")}</span>
        </span>
      </label>

      <p className="text-xs text-ink-muted">🔀 {t("fastEdit.export.names")}</p>
    </div>
  );
}
