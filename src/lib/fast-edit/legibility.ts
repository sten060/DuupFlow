// src/lib/fast-edit/legibility.ts
//
// LISIBILITÉ GÉRÉE PAR LE MOTEUR (aucune IA) : pour chaque vidéo, on mesure la
// luminosité de l'image DERRIÈRE chaque texte. Si la couleur du texte ne
// contraste pas assez (ratio WCAG < 3) et qu'aucun contour ni fond ne le
// protège déjà, on ajoute un contour contrasté (noir sur clair, blanc sur
// foncé). Simple calcul sur 3 images miniatures (108×192) par vidéo.

import { execFile } from "child_process";
import type { EditPlan, EditCaption } from "@/lib/ai-editor/plan-types";
import { hexLum, contrast } from "./variants";

const W = 108, H = 192; // 1/10 du cadre 1080×1920
/** sRGB 0–255 → linéaire (table, pour la luminance WCAG). */
const LIN = Array.from({ length: 256 }, (_, v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
export type Frames = { t: number; rgb: Buffer }[];

function grab(bin: string, file: string, t: number): Promise<Buffer | null> {
  return new Promise((resolve) => {
    execFile(bin, [
      "-v", "error", "-ss", t.toFixed(2), "-i", file, "-frames:v", "1",
      // Même cadrage que le rendu 9:16 (remplissage) — suffisant pour une moyenne.
      "-vf", `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`,
      "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1",
    ], { encoding: "buffer", maxBuffer: W * H * 3 + 1024, timeout: 30_000 }, (err, out) => {
      resolve(!err && out && out.length >= W * H * 3 ? out.subarray(0, W * H * 3) : null);
    });
  });
}

/** 3 images miniatures d'une vidéo (début, milieu, fin). */
export async function sampleFrames(bin: string, file: string, durationSec: number): Promise<Frames> {
  const D = Math.max(0.5, durationSec);
  const times = [Math.min(0.5, D * 0.1), D * 0.5, D * 0.85];
  const out: Frames = [];
  for (const t of times) {
    const rgb = await grab(bin, file, t);
    if (rgb) out.push({ t, rgb });
  }
  return out;
}

/** Luminance moyenne (0–1) d'une zone de l'image (coordonnées en % du cadre). */
function zoneLum(rgb: Buffer, x0: number, y0: number, x1: number, y1: number): number {
  const xa = Math.max(0, Math.floor((x0 / 100) * W)), xb = Math.min(W, Math.ceil((x1 / 100) * W));
  const ya = Math.max(0, Math.floor((y0 / 100) * H)), yb = Math.min(H, Math.ceil((y1 / 100) * H));
  let sum = 0, cnt = 0;
  for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
    const i = (y * W + x) * 3;
    sum += 0.2126 * LIN[rgb[i]] + 0.7152 * LIN[rgb[i + 1]] + 0.0722 * LIN[rgb[i + 2]]; cnt++;
  }
  return cnt ? sum / cnt : 0.5;
}

/** Rectangle occupé (≈) par une caption, en % du cadre 1080×1920. */
function boxOf(c: EditCaption): [number, number, number, number] {
  const fs = c.fontSize ?? 62;
  const wrap = c.wrapWidth ?? 1080 * 0.9;
  const textW = Math.min(wrap, c.text.length * fs * 0.55);
  const lines = c.text.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil((l.length * fs * 0.55) / wrap)), 0);
  const h = lines * fs * (c.lineHeight ?? 1.24);
  const cx = c.x ?? 50, cy = c.y ?? (c.position === "top" ? 20 : c.position === "center" ? 50 : 75);
  const wPct = (textW / 1080) * 100, hPct = (h / 1920) * 100;
  return [cx - wPct / 2, cy - hPct / 2, cx + wPct / 2, cy + hPct / 2];
}

const hasBox = (c: EditCaption) => !!c.background && c.background !== "none" && (c.backgroundOpacity ?? 1) >= 0.6;

export type LegibilityFix = { text: string; ratio: number; added: "outline" };

/**
 * Ajoute un contour aux captions illisibles sur CETTE vidéo. Modifie le plan
 * en place et renvoie ce qui a été corrigé (pour le journal).
 */
export function ensureLegible(plan: EditPlan, frames: Frames): LegibilityFix[] {
  if (!frames.length) return [];
  const fixes: LegibilityFix[] = [];
  for (const c of plan.captions ?? []) {
    if (hasBox(c)) continue; // un fond opaque garantit déjà le contraste (validé dans la fiche)
    const color = c.color ?? "#FFFFFF";
    const lt = hexLum(color);
    // Un contour épais et contrasté protège déjà le texte.
    const sw = c.strokeWidth ?? 0, fs = c.fontSize ?? 62;
    if (sw >= Math.max(4, fs * 0.06) && c.strokeColor && contrast(hexLum(c.strokeColor), lt) >= 3) continue;
    const mid = (c.startSec + c.endSec) / 2;
    const f = frames.reduce((a, b) => (Math.abs(b.t - mid) < Math.abs(a.t - mid) ? b : a));
    const [x0, y0, x1, y1] = boxOf(c);
    const ratio = contrast(lt, zoneLum(f.rgb, x0, y0, x1, y1));
    if (ratio >= 3) continue;
    c.strokeColor = lt > 0.4 ? "#000000" : "#FFFFFF";
    c.strokeWidth = Math.max(sw, Math.round(fs * 0.07)); // assez pour détacher le texte, sans l'empâter
    fixes.push({ text: c.text.slice(0, 40), ratio: Math.round(ratio * 100) / 100, added: "outline" });
  }
  return fixes;
}
