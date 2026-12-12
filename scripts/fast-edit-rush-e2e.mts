// TEST RENDU « Varier aussi la vidéo » : chaque effet décoché est ABSENT du
// fichier rendu, chaque effet coché est PRÉSENT (mesuré sur le vrai mp4).
// Lancer : npx tsx scripts/fast-edit-rush-e2e.mts

import fs from "fs/promises"; import os from "os"; import path from "path"; import { spawnSync } from "child_process";
const ROOT = await fs.mkdtemp(path.join(os.tmpdir(), "rush-e2e-"));
process.env.OUT_BASE = ROOT; process.env.AI_EDITOR_MAX_RENDERS = "1";
const { createProject, addMaterial, projectPaths } = await import("../src/lib/ai-editor/store");
const { renderVariant } = await import("../src/lib/ai-editor/render");
const { buildPlan } = await import("../src/lib/fast-edit/template-doc");
const { FAST_EDIT_TEMPLATES } = await import("../src/lib/fast-edit/templates");
const { randomRush, sanitizeRushOptions } = await import("../src/lib/fast-edit/rush");
const FF = path.join(process.cwd(), "node_modules", "@ffmpeg-installer", `${process.platform}-${process.arch}`, "ffmpeg");
const USER = "rush-e2e";
// La démo n'a pas de son : on lui ajoute un son (bruit rose) pour pouvoir mesurer le volume.
const SRC = path.join(ROOT, "src-audio.mp4");
spawnSync(path.join(process.cwd(), "node_modules", "@ffmpeg-installer", `${process.platform}-${process.arch}`, "ffmpeg"),
  ["-v", "error", "-i", "public/fast-edit/demo.mp4", "-f", "lavfi", "-i", "anoisesrc=c=pink:a=0.3", "-shortest", "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-y", SRC]);
const project = await createProject(USER);
const mat = await addMaterial(USER, project.id, { srcPath: SRC, ext: ".mp4", name: "rush.mp4", kind: "video", desc: "", analysis: null, status: "ready" } as any);
const doc = { ...(FAST_EDIT_TEMPLATES as any[]).find((t) => t.id === "ig-title").doc, elements: [] };
const probe = spawnSync(FF, ["-i", SRC], { encoding: "utf8" }).stderr; const m = probe.match(/Duration: (\d+):(\d+):([\d.]+)/)!;
const DUR = +m[1] * 3600 + +m[2] * 60 + +m[3];

const OFF = { zoom: false, mirror: false, cut: false, sound: false, light: false };
async function render(name: string, opts: any | null) {
  const rush = opts ? randomRush(DUR, 1, sanitizeRushOptions(opts)) : undefined; // index 1 = V2 (miroir possible)
  const plan: any = buildPlan(doc, { materialId: (mat as any).id, durationSec: DUR, portrait: true, words: null, imageMaterials: {}, values: {}, ...(rush ? { rush } : {}) } as any);
  const r: any = await renderVariant(USER, project.id, plan);
  if (r.error) throw new Error(name + ": " + r.error);
  return { name, rush, file: path.join(projectPaths(USER, project.id).variantsDir, r.variant.storedName), dur: r.durationSec };
}
function gray(file: string, flip = false) {
  const o = spawnSync(FF, ["-v", "error", "-ss", "3", "-i", file, "-frames:v", "1", "-vf", `scale=72:128${flip ? ",hflip" : ""},format=gray`, "-f", "rawvideo", "-"], { maxBuffer: 1e7 });
  return o.stdout as Buffer;
}
const diff = (a: Buffer, b: Buffer) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
const mean = (a: Buffer) => a.reduce((s, x) => s + x, 0) / a.length;
function vol(file: string) { const e = spawnSync(FF, ["-i", file, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" }).stderr; return +(e.match(/mean_volume: ([-\d.]+)/)?.[1] ?? NaN); }

const ref = await render("référence (aucun effet)", OFF);
const R = gray(ref.file), RF = gray(ref.file, true), RV = vol(ref.file), RL = mean(R);
const lines: string[] = [];
let ok = true;
const check = (label: string, cond: boolean, detail: string) => { lines.push(`${cond ? "✅" : "❌"} ${label} — ${detail}`); if (!cond) ok = false; };

// Chaque effet SEUL (limites fortes pour qu'il soit mesurable).
const cases: [string, any][] = [
  ["zoom seul", { ...OFF, zoom: true, zoomMin: 20, zoomMax: 25 }],
  ["miroir seul", { ...OFF, mirror: true }],
  ["coupe seule", { ...OFF, cut: true, cutMax: 1.5 }],
  ["volume seul", { ...OFF, sound: true, soundMax: 30 }],
  ["lumière seule", { ...OFF, light: true, lightMax: 15 }],
  ["tout décoché", OFF],
  ["tout coché (défauts)", {}],
];
for (const [name, o] of cases) {
  const v = await render(name, o);
  const g = gray(v.file);
  const dImg = diff(g, R), dFlip = diff(g, RF), dDur = Math.abs(v.dur - ref.dur), dVol = Math.abs(vol(v.file) - RV), dLum = Math.abs(mean(g) - RL);
  const mirrored = dFlip + 1 < dImg; // plus proche de la référence retournée
  const st = { zoom: !mirrored ? dImg > 0.5 : dFlip > 0.5, mirror: mirrored, cut: dDur > 0.05, sound: dVol > 0.1, light: dLum > 1.5 };
  const want: Record<string, boolean> = name === "tout décoché" ? { zoom: false, mirror: false, cut: false, sound: false, light: false }
    : name.startsWith("tout coché") ? { mirror: true, cut: true, sound: true }
    : { zoom: name.startsWith("zoom"), mirror: name.startsWith("miroir"), cut: name.startsWith("coupe"), sound: name.startsWith("volume"), light: name.startsWith("lumière") };
  const r = v.rush!;
  const sent: Record<string, boolean> = { zoom: r.scale > 1, mirror: r.mirror, cut: r.trimStart + r.trimEnd > 0, sound: r.volume !== 1, light: r.brightness !== 0 };
  const wantSent = name.startsWith("tout coché") ? { zoom: true, mirror: true, cut: true, sound: true, light: true } : want;
  for (const [k, w] of Object.entries(wantSent)) check(`${name} → ${k} ${w ? "envoyé" : "pas envoyé"} au moteur`, sent[k] === w, JSON.stringify(r));
  for (const [k, w] of Object.entries(want)) {
    if (name.startsWith("lumière") && k === "zoom") continue; // la lumière change aussi les pixels
    if (name.startsWith("zoom") && k === "light") continue;   // recadrer change la moyenne de l'image
    if (name.startsWith("coupe") && (k === "zoom" || k === "light")) continue; // la coupe décale la frame mesurée
    check(`${name} → ${k} ${w ? "présent" : "absent"}`, (st as any)[k] === w,
      `image Δ${dImg.toFixed(1)} / Δmiroir ${dFlip.toFixed(1)} · durée ${v.dur.toFixed(2)}s (réf ${ref.dur.toFixed(2)}) · son Δ${dVol.toFixed(2)} dB · lumière Δ${dLum.toFixed(1)}`);
  }
}
console.log(lines.join("\n"));
console.log(ok ? "\nTOUT OK" : "\nÉCHEC");
await fs.rm(ROOT, { recursive: true, force: true });
process.exit(ok ? 0 : 1);
