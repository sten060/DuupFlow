// scripts/fast-edit-timing-check.mts
//
// Vérifie le placement des textes d'un template Fast Edit sur des rushes de
// TOUTES durées (la durée d'un rush n'est presque jamais celle du montage).
// Règle testée (resolveWindow, src/lib/fast-edit/template-doc.ts) :
//   1. un texte apparaît à l'heure où il est posé sur la timeline ;
//   2. un texte qui touche la fin de la timeline reste jusqu'à la fin de la vidéo ;
//   3. un petit texte de fin (≤ 3 s) reste collé à la fin ;
//   4. rush plus court : les textes posés tout en fin de montage sont resserrés
//      dans la dernière seconde utile (visibles, ordre d'apparition gardé).
// Lancer : npx tsx scripts/fast-edit-timing-check.mts   (échoue si une règle casse)

import { resolveWindow, squeezeKnee, buildPlan, normalizeDoc, type Anchor, type TemplateDoc } from "../src/lib/fast-edit/template-doc";

const F = 1 / 30;
const near = (a: number, b: number, tol = F + 1e-6) => Math.abs(a - b) <= tol;
let fails = 0, checks = 0;
const ok = (cond: boolean, msg: string) => { checks++; if (!cond) { fails++; console.log("  ✗ " + msg); } };

type El = { name: string; anchor: Anchor };
type Case = { name: string; base: number; els: El[] };
const st = (offset: number, duration: number): Anchor => ({ mode: "start", offset, duration });
const en = (offset: number, duration: number): Anchor => ({ mode: "end", offset, duration });
const full: Anchor = { mode: "full", offset: 0, duration: 10 };

const CASES: Case[] = [
  { name: "Quiz signes astro (cas réel)", base: 10, els: [
    { name: "question", anchor: full }, { name: "liste", anchor: st(0.633, 9.367) }, { name: "réponses", anchor: en(0, 7.433) }] },
  { name: "Hook + CTA", base: 10, els: [{ name: "hook 0-3", anchor: st(0, 3) }, { name: "CTA fin 2 s", anchor: en(0, 2) }] },
  { name: "CTA posé en Début à 8-10", base: 10, els: [{ name: "CTA", anchor: st(8, 2) }] },
  { name: "Texte au milieu", base: 10, els: [{ name: "milieu 4-6", anchor: st(4, 2) }] },
  { name: "Séquence 3 textes", base: 10, els: [{ name: "A 0-3", anchor: st(0, 3) }, { name: "B 3-6", anchor: st(3, 3) }, { name: "C 6-10", anchor: st(6, 4) }] },
  { name: "Fin avec décalage", base: 10, els: [{ name: "7-9", anchor: en(1, 2) }] },
  { name: "Presque au bout (9,95 s)", base: 10, els: [{ name: "2-9.95", anchor: st(2, 7.95) }] },
  { name: "Monté sur un exemple de 6,6 s", base: 6.6, els: [{ name: "liste", anchor: st(0.5, 6.1) }, { name: "révélation", anchor: st(2, 4.6) }, { name: "CTA", anchor: en(0, 1.5) }] },
  { name: "Monté sur un exemple de 30 s", base: 30, els: [{ name: "intro", anchor: st(0, 4) }, { name: "milieu", anchor: st(12, 5) }, { name: "fin", anchor: st(20, 10) }, { name: "CTA", anchor: en(0, 3) }] },
  { name: "Texte plus long que la timeline", base: 10, els: [{ name: "start 2 + 20 s", anchor: st(2, 20) }, { name: "fin 15 s", anchor: en(0, 15) }] },
  { name: "Flash d'1 image", base: 10, els: [{ name: "1 frame à 5 s", anchor: st(5, F) }] },
];
const DURS = [1, 2, 4, 6.6, 9.5, 10, 10.02, 12, 15, 30, 60, 180];

for (const c of CASES) {
  console.log(`• ${c.name} (timeline ${c.base} s)`);
  const design = c.els.map((e) => resolveWindow(e.anchor, c.base));
  // Studio : la timeline affichée = la fenêtre sans base = la fenêtre avec base = durée.
  c.els.forEach((e, i) => {
    const w = resolveWindow(e.anchor, c.base, c.base);
    ok(near(w[0], design[i][0], 1e-9) && near(w[1], design[i][1], 1e-9), `${e.name} : studio ≠ rendu sur une vidéo de même durée`);
  });
  for (const D of DURS) {
    const wins = c.els.map((e) => resolveWindow(e.anchor, D, c.base));
    c.els.forEach((e, i) => {
      const [s, en_] = wins[i];
      const [s0, e0] = design[i];
      const L = e0 - s0;
      const tag = `${e.name} sur ${D} s → [${s}, ${en_}]`;
      ok(s >= 0 && en_ <= D + 1e-9 && en_ - s >= F - 0.001, `${tag} : hors vidéo ou vide`);
      if (e.anchor.mode === "full") { ok(s === 0 && near(en_, D), `${tag} : « toute la vidéo » ne couvre pas tout`); return; }
      const toEnd = c.base - e0 <= 0.1;
      const sticky = toEnd && L <= Math.min(3, c.base / 2);
      if (toEnd) ok(near(en_, D), `${tag} : touche la fin du montage mais s'arrête avant la fin`);
      if (sticky) ok(near(en_ - s, Math.min(L, D)), `${tag} : petit texte de fin pas collé à la fin`);
      else if (D >= c.base || s0 <= squeezeKnee(D).K) ok(near(s, s0), `${tag} : n'apparaît pas à son heure (${s0})`);
      else ok(s >= squeezeKnee(D).K - F && s <= squeezeKnee(D).T + F && D - s >= Math.min(0.5, D / 2) - F, `${tag} : fin de montage mal resserrée`);
      if (!toEnd && D >= c.base) ok(near(s, s0) && near(en_, e0), `${tag} : vidéo plus longue, fenêtre déformée`);
    });
    // Ordre d'apparition conservé (hors petits textes collés à la fin).
    const order = c.els.map((e, i) => ({ i, s0: design[i][0], s: wins[i][0], full: e.anchor.mode === "full",
      sticky: c.base - design[i][1] <= 0.1 && design[i][1] - design[i][0] <= Math.min(3, c.base / 2) }))
      .filter((x) => !x.full && !x.sticky).sort((a, b) => a.s0 - b.s0);
    for (let k = 1; k < order.length; k++) ok(order[k].s >= order[k - 1].s - 1e-9, `ordre cassé sur ${D} s (${c.els[order[k - 1].i].name} / ${c.els[order[k].i].name})`);
  }
}

// Bout en bout : buildPlan prend doc.base (10 s si absent) et le rush coupé (variation).
const doc = normalizeDoc({ v: 2, hook: null, elements: [
  { id: "q", kind: "text", anchor: full, style: { text: "Question" } },
  { id: "l", kind: "text", anchor: st(0.633, 9.367), style: { text: "Liste" } },
  { id: "r", kind: "text", anchor: en(0, 7.433), style: { text: "Réponses" } },
] }) as TemplateDoc;
const cap = (d: TemplateDoc, dur: number, rush?: { trimStart: number; trimEnd: number }) =>
  buildPlan(d, { materialId: "m", durationSec: dur, portrait: true, imageMaterials: {}, values: {},
    ...(rush ? { rush: { ...rush, scale: 1, offsetX: 0, offsetY: 0, volume: 1, brightness: 0, mirror: false } as never } : {}) }).captions;
console.log("• buildPlan");
for (const D of [6.6, 15]) {
  const c = cap(doc, D);
  ok(near(c[2].startSec, 2.567) && near(c[2].endSec, D), `réponses sur ${D} s : [${c[2].startSec}, ${c[2].endSec}]`);
  ok(near(c[1].endSec, D), `liste sur ${D} s finit à ${c[1].endSec}`);
}
const cut = cap(doc, 15, { trimStart: 1, trimEnd: 1 });
ok(near(cut[2].startSec, 2.567) && near(cut[2].endSec, 13), `rush 15 s coupé de 1 s de chaque côté : réponses [${cut[2].startSec}, ${cut[2].endSec}]`);
const based = normalizeDoc({ ...doc, base: 20 }) as TemplateDoc;
ok(based.base === 20, "base perdue au nettoyage");

console.log(fails ? `\n✗ ${fails} échec(s) sur ${checks} vérifications` : `\n✓ ${checks} vérifications OK`);
process.exit(fails ? 1 : 0);
