// src/lib/fast-edit/art-director.ts
// 🤖 Rôle IA : voir src/lib/ai-registry.ts → fast-edit.art-director (page admin /admin/ia).
//
// DIRECTEUR ARTISTIQUE ENCADRÉ des variantes Fast Edit (décision Sten 12/12).
// UN appel Claude par template et par lancement : il REGARDE une image de la
// vidéo et CHOISIT, pour chaque groupe de zones et chaque variante, un style
// dans un CATALOGUE FERMÉ (variants.ts → STYLE_OPTIONS). Il n'invente rien.
// Le CODE vérifie derrière (pickFromIds + curatedSheets) : style inconnu,
// même couleur sur deux groupes, doublon ou copie de l'original → ce choix
// est écarté et remplacé par un tirage au hasard dans les mêmes règles.
// Tailles, police, position, hiérarchie : jamais l'IA, toujours le code.

import { execFile } from "child_process";
import Anthropic from "@anthropic-ai/sdk";
import type { TemplateDoc } from "./template-doc";
import { MAX_VARIANTS, STYLE_OPTIONS, artGroups, extraVivid, familyOf, pickFromIds, styledElements, vividCount, type GroupStyle } from "./variants";
import { usdOf, type VariantsUsage } from "./variants-ai";

export const ART_DIRECTOR_MODEL = process.env.FAST_EDIT_ART_MODEL || "claude-sonnet-5-5";

/** Une image de la vidéo (cadrage 9:16 du rendu), en JPEG léger. */
export function grabFrameJpeg(bin: string, file: string, t: number): Promise<Buffer | null> {
  return new Promise((resolve) => {
    execFile(bin, [
      "-v", "error", "-ss", Math.max(0, t).toFixed(2), "-i", file, "-frames:v", "1",
      "-vf", "scale=360:640:force_original_aspect_ratio=increase,crop=360:640",
      "-f", "image2", "-c:v", "mjpeg", "-q:v", "5", "pipe:1",
    ], { encoding: "buffer", maxBuffer: 4 * 1024 * 1024, timeout: 30_000 }, (err, out) => {
      resolve(!err && out && out.length > 1000 ? out : null);
    });
  });
}

const SYSTEM = `Tu es le directeur artistique de Fast Edit (DuupFlow). Un créateur pose un TEMPLATE de textes sur ses vidéos verticales (TikTok / Reels) et paie pour des VARIANTES BELLES : le même template avec d'autres styles de texte, pour que chaque compte où il poste ait un rendu différent. Tu fais mieux que le hasard : chaque variante doit avoir l'air pensée par un designer.

Tu reçois une image de la vidéo et les GROUPES de zones de texte (zones qui ont le même style sur le template). Pour chaque variante, tu choisis UN style par groupe, UNIQUEMENT parmi les identifiants du catalogue.

RÈGLES DE DESIGN
1. Respecte l'AMBIANCE du template. Chaque couleur est « sobre » (blanc, noir, bleu nuit, gris, crème, sable, bordeaux, vert sapin) ou « vive » (les autres). La RECETTE du template = son nombre de couleurs vives. Une variante garde la même recette : template sobre → variantes sobres ; template avec une seule touche vive → une seule touche vive. Ne pars jamais sur des couleurs qui n'ont rien à voir.
2. Les CERCLES : le message te dit, pour chaque variante, combien de couleurs vives elle peut ajouter à la recette (0 = reste dans la recette). Les premières variantes restent proches du template ; seules les dernières d'une grande série s'écartent, et toujours avec harmonie.
3. Inspire-toi des COULEURS PRINCIPALES DE LA VIDÉO : une couleur bien visible dans l'image (vêtement, décor, objet) peut devenir la couleur d'un texte ou d'un fond, associée à une sobre. Exemple : robe rose → texte blanc + fond rose. Cohérent, différent du template, beau.
4. Joue sur l'INVERSION : si deux groupes ont des couleurs opposées (ex. texte noir sur fond blanc / texte blanc sur fond noir), une variante peut simplement inverser les deux.
5. Tout peut varier : un groupe sans fond peut prendre un fond, un groupe avec fond peut le perdre. Mélange les variantes avec fonds, sans fonds et mixtes.
6. Deux groupes d'une même variante n'ont JAMAIS la même couleur dominante (texte s'il est sans fond, fond sinon) : les zones différentes restent différentes.
7. Lisibilité sur CETTE image : pas de texte clair sans fond sur une zone claire, pas de texte sombre sans fond sur une zone sombre. En cas de doute, un fond.
8. Toutes les variantes sont différentes entre elles et du template d'origine.
Réponds uniquement avec le JSON demandé.`;

const hashOf = (s: string) => { let h = 7; for (const ch of s) h = (Math.imul(h, 33) + ch.charCodeAt(0)) | 0; return h; };

/** Les choix du directeur artistique pour `count` variantes (null = à tirer au hasard). */
export async function directArt(doc: TemplateDoc, count: number, frame: Buffer | null, seed: string): Promise<{ picks: (GroupStyle[] | null)[]; usage: VariantsUsage | null; error?: string }> {
  const gl = artGroups(doc);
  const n = Math.max(1, Math.min(MAX_VARIANTS, Math.floor(count)));
  // Il propose 2× plus de variantes que demandé ; on en tire n au hasard
  // (graine du lancement) : deux lancements ne donnent pas la même série.
  const m = Math.min(2 * MAX_VARIANTS, 2 * n);
  if (!gl.length) return { picks: [], usage: null };
  if (!process.env.ANTHROPIC_API_KEY) return { picks: [], usage: null, error: "ANTHROPIC_API_KEY absente" };

  const els = new Map(styledElements(doc).map((e) => [e.id, e]));
  const v0 = vividCount(gl.map((g) => g.orig));
  const idOf = (g: GroupStyle) => (g.bg === "none" ? `sans-fond:${g.color}` : `fond:${g.bgColor}/texte:${g.color}`);
  const groups = gl.map((g, k) => ({
    groupe: k,
    style_d_origine: idOf(g.orig),
    familles: { texte: familyOf(g.orig.color), ...(g.orig.bg !== "none" && g.orig.bgColor ? { fond: familyOf(g.orig.bgColor) } : {}) },
    zones: g.ids.map((id) => {
      const s = els.get(id)!.style;
      return { texte: s.text.slice(0, 60), x_pct: Math.round(s.x ?? 50), y_pct: Math.round(s.y ?? 50), taille: s.fontSize ?? 62 };
    }),
  }));
  // Catalogue présenté dans un ordre propre à CE lancement : d'un lancement
  // à l'autre, l'IA ne retombe pas toujours sur les mêmes premiers choix.
  const h = hashOf(seed);
  const ids = STYLE_OPTIONS.map((o) => o.id).sort((a, b) => ((h ^ hashOf(a)) >>> 0) % 997 - ((h ^ hashOf(b)) >>> 0) % 997);

  const sch = {
    type: "object", additionalProperties: false, required: ["variants"],
    properties: { variants: { type: "array", items: { type: "object", additionalProperties: false, required: ["styles"], properties: {
      styles: { type: "array", items: { type: "string", enum: ids } },
    } } } },
  };
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (frame) content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: frame.toString("base64") } });
  content.push({ type: "text", text: `${frame ? "Image de la vidéo ci-dessus." : "Pas d'image disponible : vise des styles lisibles partout (fonds)."}
Catalogue (identifiants autorisés) : ${ids.join(", ")}
Groupes du template : ${JSON.stringify(groups)}
Recette du template : ${v0} couleur(s) vive(s).
Écris ${m} variante(s), toutes différentes, dans cet ordre de liberté : ${Array.from({ length: m }, (_, i) => `n°${i + 1} : ≤ ${v0 + extraVivid(Math.floor(i / 2), n + 1)} vive(s)`).join(" ; ")}. Pour chacune, "styles" = un identifiant par groupe, dans l'ordre des groupes (${gl.length} identifiant(s)).` });

  const client = new Anthropic();
  try {
    const res = await client.beta.messages.create({
      model: ART_DIRECTOR_MODEL, max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default", // refus de sécurité → l'API relance sur un autre modèle
      output_config: { effort: "medium", format: { type: "json_schema", schema: sch } },
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content }],
    });
    const u = res.usage;
    const base = { input: u.input_tokens, output: u.output_tokens, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 };
    const usage: VariantsUsage = { model: res.model, ...base, usd: Math.round(usdOf(ART_DIRECTOR_MODEL, base) * 1e6) / 1e6 };
    if (res.stop_reason !== "end_turn") return { picks: [], usage, error: `arrêt ${res.stop_reason}` };
    const text = res.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text").map((b) => b.text).join("");
    const raw = (JSON.parse(text) as { variants?: { styles?: unknown }[] }).variants ?? [];
    const valid = raw.slice(0, m).map((v) => pickFromIds(gl, v.styles)).filter((p): p is GroupStyle[] => !!p);
    // Mélange propre à ce lancement, puis chaque variante (de la plus proche à
    // la plus libre) prend une proposition qui respecte SA recette — le CODE
    // garantit l'ambiance, l'IA ne peut pas sortir des cercles.
    let r = h >>> 0;
    const rnd = () => ((r = (Math.imul(r ^ (r >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296);
    for (let i = valid.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [valid[i], valid[j]] = [valid[j], valid[i]]; }
    const extra = valid.map((p) => Math.max(0, vividCount(p) - v0));
    const used = new Set<number>();
    const picks: (GroupStyle[] | null)[] = [];
    for (let i = 0; i < n; i++) {
      const cap = extraVivid(i, n + 1);
      let k = valid.findIndex((_, x) => !used.has(x) && extra[x] === cap);
      if (k < 0) k = valid.findIndex((_, x) => !used.has(x) && extra[x] <= cap);
      if (k >= 0) used.add(k);
      picks.push(k >= 0 ? valid[k] : null);
    }
    console.log(`[fast-edit/art] ${res.model} · ${gl.length} groupe(s) · ${valid.length}/${m} propositions valides · ${picks.filter(Boolean).length}/${n} dans la recette (${v0} vive(s)) · in=${usage.input} out=${usage.output} · $${usage.usd}`);
    return { picks, usage };
  } catch (e) {
    const msg = e instanceof Anthropic.APIError ? `API Claude ${e.status}` : (e as Error).message.slice(0, 120);
    console.error(`[fast-edit/art] ${msg}`);
    return { picks: [], usage: null, error: msg };
  }
}
