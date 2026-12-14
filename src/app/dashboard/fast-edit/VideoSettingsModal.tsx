"use client";
// Réglages d'UNE vidéo (engrenage de la grille « Montage en série ») : son
// ajouté (par-dessus / à la place du son de la vidéo, volume) et anti-détection
// IA. Appliqués à tous les montages de cette vidéo (voir render route).

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { Button } from "@/components/ui";
import { FeIcon } from "./icons";

export type VidOpts = { aiMask: boolean; sound: File | null; soundMode: "mix" | "replace"; soundVolume: number };
export const VID_OPTS_DEFAULT: VidOpts = { aiMask: false, sound: null, soundMode: "mix", soundVolume: 60 };
export const vidOptsActive = (o: VidOpts | undefined) => !!o && (o.aiMask || !!o.sound);

/** Son : MP3, M4A, WAV, AAC — 50 Mo max (une musique, pas un film). */
const SOUND_MAX_BYTES = 50 * 1024 * 1024;
const SOUND_EXT = /\.(mp3|m4a|wav|aac)$/i;

export function VideoSettingsModal({ videoName, value, onSave, onSaveAll, onClose, multi }: {
  videoName: string;
  value: VidOpts;
  onSave: (v: VidOpts) => void;
  /** Appliquer les mêmes réglages à toutes les vidéos de la grille. */
  onSaveAll: (v: VidOpts) => void;
  onClose: () => void;
  multi: boolean;
}) {
  const { t } = useTranslation();
  const [v, setV] = useState<VidOpts>(value);
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  const set = (p: Partial<VidOpts>) => setV((x) => ({ ...x, ...p }));
  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!SOUND_EXT.test(f.name)) return setErr(t("fastEdit.vset.soundBadType"));
    if (f.size > SOUND_MAX_BYTES) return setErr(t("fastEdit.vset.soundTooBig"));
    setErr(null);
    set({ sound: f });
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="vset-title">
      <div className="absolute inset-0 bg-ink/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-card border border-line bg-surface p-8 shadow-2">
        <h2 id="vset-title" className="text-xl font-bold text-ink">{t("fastEdit.vset.title")}</h2>
        <p className="mt-1 truncate text-sm text-ink-muted" title={videoName}>{videoName}</p>

        <div className="mt-5 divide-y divide-line">
          {/* Son ajouté */}
          <div className="pb-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink"><FeIcon name="music" className="h-4 w-4 text-primary" />{t("fastEdit.vset.soundTitle")}</p>
            <p className="mt-0.5 text-xs leading-snug text-ink-muted">{t("fastEdit.vset.soundDesc")}</p>
            <input ref={input} type="file" accept="audio/*,.mp3,.m4a,.wav,.aac" className="hidden"
              onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
            {!v.sound ? (
              <div className="mt-3"><Button variant="secondary" onClick={() => input.current?.click()}>{t("fastEdit.vset.soundPick")}</Button></div>
            ) : (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 truncate rounded-field bg-subtle px-3 py-2 text-xs font-medium text-ink" title={v.sound.name}>{v.sound.name}</span>
                  <Button variant="secondary" onClick={() => input.current?.click()}>{t("fastEdit.vset.soundChange")}</Button>
                  <Button variant="secondary" onClick={() => set({ sound: null })}>{t("fastEdit.vset.soundRemove")}</Button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t("fastEdit.vset.soundTitle")}>
                  {(["mix", "replace"] as const).map((m) => (
                    <label key={m} className={`flex cursor-pointer items-start gap-3 rounded-control border px-3 py-2 transition ${v.soundMode === m ? "border-primary bg-primary/10" : "border-line bg-surface hover:border-line-strong"}`}>
                      <input type="radio" name="vsetMode" checked={v.soundMode === m} onChange={() => set({ soundMode: m })} className="mt-1 h-4 w-4 accent-primary" />
                      <span>
                        <span className="block text-sm font-semibold text-ink">{t(`fastEdit.vset.mode.${m}`)}</span>
                        <span className="mt-0.5 block text-xs text-ink-muted">{t(`fastEdit.vset.modeDesc.${m}`)}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <label className="block">
                  <span className="flex items-center justify-between text-xs font-medium text-ink-muted">
                    {t("fastEdit.vset.volume")} <span className="font-semibold tabular-nums text-ink">{v.soundVolume} %</span>
                  </span>
                  <input type="range" min={10} max={100} step={5} value={v.soundVolume}
                    onChange={(e) => set({ soundVolume: Number(e.target.value) })} className="mt-1 w-full accent-primary" />
                </label>
              </div>
            )}
            {err && <p className="mt-2 text-xs font-medium text-danger">{err}</p>}
          </div>

          {/* Anti-détection IA */}
          <label className="flex cursor-pointer items-start gap-3 pt-5">
            <input type="checkbox" checked={v.aiMask} onChange={(e) => set({ aiMask: e.target.checked })} className="mt-1 h-4 w-4 accent-primary" />
            <span>
              <span className="flex items-center gap-2 text-sm font-semibold text-ink"><FeIcon name="shield" className="h-4 w-4 text-primary" />{t("fastEdit.vset.aiTitle")}</span>
              <span className="mt-0.5 block text-xs leading-snug text-ink-muted">{t("fastEdit.vset.aiDesc")}</span>
            </span>
          </label>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
          {multi ? (
            <button type="button" onClick={() => { onSaveAll(v); onClose(); }} className="text-sm text-ink-muted underline-offset-2 hover:text-ink hover:underline">
              {t("fastEdit.vset.applyAll")}
            </button>
          ) : <span />}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>{t("fastEdit.vset.cancel")}</Button>
            <Button variant="primary" onClick={() => { onSave(v); onClose(); }}>{t("fastEdit.vset.save")}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
