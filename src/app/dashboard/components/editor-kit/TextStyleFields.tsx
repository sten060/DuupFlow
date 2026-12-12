"use client";

// Éditeur — réglages de STYLE d'un texte (PARTAGÉ : panneau texte de l'éditeur
// manuel de l'Éditeur IA + éditeur de template Fast Edit).
//
// Tout ce qui est réglé ici est une primitive du moteur (EditCaption) : ce que
// l'aperçu montre est exactement ce qui sera rendu. Le TEXTE lui-même (et ses
// cas spéciaux : spans, karaoké, compteur, texte variable) reste géré par
// chaque éditeur ; ce panneau ne touche qu'à l'apparence et aux animations.

import { useTranslation } from "@/lib/i18n/context";
import type { EditCaption } from "@/lib/ai-editor/plan-types";
import { CAPTION_FONTS, FONT_CATALOG, FONT_GROUPS, type CaptionFont } from "@/lib/ai-editor/font-catalog";
import { clampN } from "./core";
import { Field, NumField, inputCls, ToggleBtn, AlignIcon } from "./controls";

type Set = (fn: (cc: EditCaption) => void, key?: string) => void;

/* ── Fond : 4 choix lisibles, traduits en primitives moteur ── */
export type BgKind = "none" | "band" | "rounded" | "square";
export function bgKind(c: EditCaption): BgKind {
  const hasBox = c.style === "sticker" || c.style === "box" || (typeof c.background === "string" && c.background.toLowerCase() !== "none");
  if (!hasBox) return "none";
  if (c.boxShape === "lines") return "band";
  if (c.style === "sticker") return "rounded";
  return (c.borderRadius ?? 16) >= 12 ? "rounded" : "square";
}
export function applyBg(cc: EditCaption, k: BgKind): void {
  if (k === "none") { cc.style = "outline"; cc.background = undefined; cc.boxShape = undefined; cc.borderRadius = undefined; cc.backgroundOpacity = undefined; return; }
  cc.style = "box";
  if (typeof cc.background !== "string" || cc.background.toLowerCase() === "none") cc.background = "#111111";
  cc.boxShape = k === "band" ? "lines" : undefined;
  cc.borderRadius = k === "band" ? 10 : k === "rounded" ? 34 : 0;
}

const HEX = /^#[0-9a-f]{6}$/i;
const colorOr = (v: string | undefined, d: string) => (HEX.test(v ?? "") ? v! : d);

const ENTER = ["none", "fade", "pop", "slideUp", "typewriter"] as const;
const EXIT = ["none", "fade", "pop", "slideUp", "slideDown"] as const;
const WEIGHTS = [300, 400, 500, 600, 700, 800, 900] as const;

export function TextStyleFields({ c, set, k, showAnimations = true }: {
  c: EditCaption;
  set: Set;
  /** Préfixe des clés de fusion d'historique (une frappe = une entrée). */
  k: string;
  showAnimations?: boolean;
}) {
  const { t } = useTranslation();
  const isOutline = bgKind(c) === "none";
  const noStroke = String(c.strokeColor ?? "").toLowerCase() === "none" || (c.strokeWidth != null && c.strokeWidth <= 0);
  const hasShadow = !!c.shadowColor;
  const groups = FONT_GROUPS;

  return (
    <div className="space-y-3">
      {/* Police + graisse */}
      <Field label={t("editorKit.font")}>
        <select value={(c.font as string) ?? "sans"} onChange={(e) => set((cc) => { cc.font = e.target.value as CaptionFont; })} className={inputCls}>
          {groups.map((g) => (
            <optgroup key={g} label={t(`editorKit.fontGroup_${g}`)}>
              {CAPTION_FONTS.filter((f) => FONT_CATALOG[f].group === g).map((f) => (
                <option key={f} value={f} style={{ fontFamily: `'${FONT_CATALOG[f].family}'` }}>{FONT_CATALOG[f].family}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </Field>

      <div className="grid grid-cols-3 gap-2">
        <NumField label={t("editorKit.size")} value={c.fontSize ?? (c.size === "s" ? 52 : c.size === "l" ? 92 : 70)} step={2} min={20} max={200}
          onChange={(v) => set((cc) => { cc.fontSize = clampN(v, 20, 200); }, `${k}-fsz`)} />
        <Field label={t("editorKit.weight")}>
          <select value={c.fontWeight ?? (isOutline ? 900 : 800)} onChange={(e) => set((cc) => { cc.fontWeight = Number(e.target.value); })} className={inputCls}>
            {WEIGHTS.map((w) => <option key={w} value={w}>{t(`editorKit.w${w}`)}</option>)}
          </select>
        </Field>
        <Field label={t("editorKit.color")}>
          <input type="color" value={colorOr(c.color, "#ffffff")}
            onChange={(e) => set((cc) => { cc.color = e.target.value; if (cc.fill) cc.fill = { type: "solid", color: e.target.value }; }, `${k}-color`)}
            className="h-8 w-full cursor-pointer rounded-field border border-line bg-surface" />
        </Field>
      </div>

      {/* Motif + casse */}
      <div className="grid grid-cols-2 gap-2">
        <Field label={t("editorKit.motif")}>
          <div className="flex gap-1.5">
            <ToggleBtn active={!!c.italic} onClick={() => set((cc) => { cc.italic = !cc.italic || undefined; })} label="I" italic />
            <ToggleBtn active={!!c.underline} onClick={() => set((cc) => { cc.underline = !cc.underline || undefined; })} label="U" underline />
          </div>
        </Field>
        <Field label={t("editorKit.case")}>
          <div className="flex gap-1.5">
            {([["uppercase", "TT"], ["lowercase", "tt"], ["capitalize", "Tt"]] as const).map(([v, lbl]) => (
              <ToggleBtn key={v} active={c.textTransform === v} onClick={() => set((cc) => { cc.textTransform = cc.textTransform === v ? undefined : v; })} label={lbl} />
            ))}
          </div>
        </Field>
      </div>

      {/* Alignement + interlettrage + interligne */}
      <Field label={t("editorKit.align")}>
        <div className="flex gap-1.5">
          {(["left", "center", "right"] as const).map((v) => (
            <ToggleBtn key={v} active={(c.align ?? "center") === v} onClick={() => set((cc) => { cc.align = v === "center" ? undefined : v; })} label={<AlignIcon v={v} />} />
          ))}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <NumField label={t("editorKit.letterSpacing")} value={c.letterSpacing ?? 0} step={1} min={-20} max={40}
          onChange={(v) => set((cc) => { cc.letterSpacing = clampN(v, -20, 40) || undefined; }, `${k}-ls`)} />
        <NumField label={t("editorKit.lineHeight")} value={c.lineHeight ?? 1.24} step={0.05} min={0.9} max={2.2}
          onChange={(v) => set((cc) => { cc.lineHeight = clampN(v, 0.9, 2.2); }, `${k}-lh`)} />
      </div>

      {/* Fond */}
      <Section title={t("editorKit.bg")}>
        <div className="grid grid-cols-4 gap-1.5">
          {(["none", "band", "rounded", "square"] as const).map((b) => (
            <ToggleBtn key={b} active={bgKind(c) === b} onClick={() => set((cc) => applyBg(cc, b))} label={t(`editorKit.bg_${b}`)} />
          ))}
        </div>
        {!isOutline && (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Field label={t("editorKit.bgColor")}>
              <input type="color" value={colorOr(c.background, "#111111")} onChange={(e) => set((cc) => { cc.background = e.target.value; }, `${k}-bg`)}
                className="h-8 w-full cursor-pointer rounded-field border border-line bg-surface" />
            </Field>
            <NumField label={t("editorKit.bgOpacity")} value={Math.round((c.backgroundOpacity ?? 1) * 100)} step={5} min={10} max={100}
              onChange={(v) => set((cc) => { const o = clampN(v, 10, 100) / 100; cc.backgroundOpacity = o >= 1 ? undefined : o; }, `${k}-bgo`)} />
          </div>
        )}
      </Section>

      {/* Contour */}
      <Section title={t("editorKit.stroke")}>
        <div className="grid grid-cols-2 gap-2">
          <NumField label={t("editorKit.strokeWidth")} value={noStroke ? 0 : (c.strokeWidth ?? 0)} step={1} min={0} max={24}
            onChange={(v) => set((cc) => {
              const w = Math.round(clampN(v, 0, 24));
              if (w <= 0) { cc.strokeWidth = 0; cc.strokeColor = "none"; }
              else { cc.strokeWidth = w; if (!HEX.test(cc.strokeColor ?? "")) cc.strokeColor = "#000000"; }
            }, `${k}-sw`)} />
          <Field label={t("editorKit.strokeColor")}>
            <input type="color" value={colorOr(c.strokeColor, "#000000")} disabled={noStroke}
              onChange={(e) => set((cc) => { cc.strokeColor = e.target.value; }, `${k}-sc`)}
              className="h-8 w-full cursor-pointer rounded-field border border-line bg-surface disabled:opacity-40" />
          </Field>
        </div>
      </Section>

      {/* Ombre + néon */}
      <Section title={t("editorKit.shadow")} on={hasShadow} onToggle={(v) => set((cc) => {
        if (v) { cc.shadowColor = "#000000"; cc.shadowBlur = 14; cc.shadowOffset = 5; }
        else { cc.shadowColor = undefined; cc.shadowBlur = undefined; cc.shadowOffset = undefined; }
      })}>
        {hasShadow && (
          <div className="grid grid-cols-3 gap-2">
            <Field label={t("editorKit.color")}>
              <input type="color" value={colorOr(c.shadowColor, "#000000")} onChange={(e) => set((cc) => { cc.shadowColor = e.target.value; }, `${k}-shc`)}
                className="h-8 w-full cursor-pointer rounded-field border border-line bg-surface" />
            </Field>
            <NumField label={t("editorKit.blur")} value={c.shadowBlur ?? 14} step={1} min={0} max={60} onChange={(v) => set((cc) => { cc.shadowBlur = clampN(v, 0, 60); }, `${k}-shb`)} />
            <NumField label={t("editorKit.offset")} value={c.shadowOffset ?? 5} step={1} min={0} max={40} onChange={(v) => set((cc) => { cc.shadowOffset = clampN(v, 0, 40); }, `${k}-sho`)} />
          </div>
        )}
      </Section>
      <Section title={t("editorKit.neon")} on={!!c.glow} onToggle={(v) => set((cc) => { cc.glow = v ? { color: colorOr(cc.color, "#22d3ee"), intensity: 0.9 } : undefined; })}>
        {c.glow && (
          <Field label={t("editorKit.color")}>
            <input type="color" value={colorOr(c.glow.color, "#22d3ee")} onChange={(e) => set((cc) => { cc.glow = { color: e.target.value, intensity: cc.glow?.intensity ?? 0.9 }; }, `${k}-glow`)}
              className="h-8 w-full cursor-pointer rounded-field border border-line bg-surface" />
          </Field>
        )}
      </Section>

      {/* Animations */}
      {showAnimations && (
        <Section title={t("editorKit.animations")}>
          <div className="grid grid-cols-2 gap-2">
            <Field label={t("editorKit.enter")}>
              <select value={ENTER.includes(c.animation as (typeof ENTER)[number]) ? c.animation : "none"} onChange={(e) => set((cc) => { cc.animation = e.target.value === "none" ? undefined : (e.target.value as EditCaption["animation"]); })} className={inputCls}>
                {ENTER.map((a) => <option key={a} value={a}>{t(`editorKit.anim_${a}`)}</option>)}
              </select>
            </Field>
            <Field label={t("editorKit.exit")}>
              <select value={c.exitAnimation ?? "none"} onChange={(e) => set((cc) => { cc.exitAnimation = e.target.value === "none" ? undefined : (e.target.value as EditCaption["exitAnimation"]); })} className={inputCls}>
                {EXIT.map((a) => <option key={a} value={a}>{t(`editorKit.anim_${a}`)}</option>)}
              </select>
            </Field>
          </div>
        </Section>
      )}
    </div>
  );
}

function Section({ title, on, onToggle, children }: { title: string; on?: boolean; onToggle?: (v: boolean) => void; children?: React.ReactNode }) {
  return (
    <div className="border-t border-line pt-2.5">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{title}</span>
        {onToggle && (
          <button type="button" role="switch" aria-checked={!!on} aria-label={title} onClick={() => onToggle(!on)}
            className={`relative h-5 w-9 rounded-pill transition ${on ? "bg-primary" : "bg-line-strong"}`}>
            <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-pill bg-surface shadow-1 transition ${on ? "translate-x-4" : ""}`} />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}
