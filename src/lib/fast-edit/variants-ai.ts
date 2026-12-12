// src/lib/fast-edit/variants-ai.ts
// 🤖 Rôle IA : voir src/lib/ai-registry.ts → fast-edit.captions (page admin /admin/ia).
//
// UN SEUL appel Claude (Sonnet 5.5) par lot : il écrit N fiches de variantes (JSON
// imposé par schéma) pour UN template, et — si « Varier la caption » est
// coché — N reformulations des textes variables, dans le même appel. Les
// fiches passent ensuite par sanitizeSheet (rien hors liste ne passe) puis
// ensureDistinct (jamais deux variantes identiques). Aucun appel par vidéo.
//
// Claude indisponible / en échec → fiches tirées au hasard DANS LES MÊMES
// RÈGLES (randomSheet) : le lot part quand même.

import Anthropic from "@anthropic-ai/sdk";
import { FONT_CATALOG } from "@/lib/ai-editor/font-catalog";
import type { TemplateDoc } from "./template-doc";
import {
  PALETTE_KEYS, BG_KINDS, SUB_MODES, BOUNDS, SAFE, MAX_VARIANTS,
  styledElements, describeEl, sanitizeSheet, ensureDistinct, randomSheet, type VariantSheet,
} from "./variants";

export const VARIANTS_MODEL = process.env.FAST_EDIT_VARIANTS_MODEL || "claude-sonnet-5-5"; // Sonnet : il ne fait que reformuler du texte (Sten 12/12)

export type VariantsUsage = { model: string; input: number; output: number; cacheRead: number; cacheWrite: number; usd: number };
/** Tarifs ($ / million de tokens) par modèle (écriture cache = 1,25 × entrée). */
const PRICES: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
};
export const usdOf = (model: string, u: Omit<VariantsUsage, "usd" | "model">) => {
  const p = PRICES[model] ?? PRICES["claude-sonnet-5-5"];
  return (u.input * p.input + u.output * p.output + u.cacheRead * p.cacheRead + u.cacheWrite * p.cacheWrite) / 1e6;
};

const SYSTEM = `Tu es le directeur artistique de Fast Edit (DuupFlow). Un créateur a un TEMPLATE de texte posé sur ses vidéos verticales (TikTok / Reels). Tu en crées des VARIANTES VISUELLES : le même template, décliné en couleurs, fond, police, taille et position, pour que chaque compte où il poste ait un rendu différent. Tu ne vois jamais la vidéo : tu écris seulement des fiches JSON, qu'un moteur applique.

RÈGLES STRICTES (toute valeur hors règle est rejetée) :
- Couleurs (texte, fond, mot actif des sous-titres) : UNIQUEMENT les noms de la palette.
- background : none (texte nu avec contour), band (bandeau pleine largeur), rounded (bloc arrondi), square (bloc carré). Avec un fond, choisis une couleur de texte très lisible dessus.
- font : UNIQUEMENT une police de la liste fontsAllowed de l'élément (même famille que l'originale).
- sizePct : entier entre -${BOUNDS.scale * 100} et +${BOUNDS.scale * 100} (variation de taille en %).
- moveX / moveY : entiers entre -${BOUNDS.move} et +${BOUNDS.move} (% du cadre). Reste dans la zone sûre : centre du texte entre x ${SAFE.xMin}-${SAFE.xMax} et y ${SAFE.yMin}-${SAFE.yMax}.
- Sous-titres : highlightColor (mot actif, différent de la couleur du texte) et subtitleMode (karaoke, wordByWord, phrase).
- Ne change JAMAIS le nombre de textes ni leur rôle. Donne une entrée par élément, avec son id.
- Les variantes doivent être nettement différentes les unes des autres ET de l'original, tout en restant belles et cohérentes (une direction artistique par variante : ex. « néon sur noir », « bandeau jaune », « pastel arrondi »).
- Captions (seulement si demandé) : reformule le texte en gardant le sens, la langue, le ton et une longueur proche ; pas d'emoji ajouté s'il n'y en a pas.`;

function schema(withCaptions: boolean) {
  const el = {
    type: "object", additionalProperties: false,
    required: ["id", "textColor", "background", "backgroundColor", "font", "sizePct", "moveX", "moveY", "highlightColor", "subtitleMode"],
    properties: {
      id: { type: "string" },
      textColor: { type: "string", enum: PALETTE_KEYS },
      background: { type: "string", enum: BG_KINDS },
      backgroundColor: { type: "string", enum: PALETTE_KEYS },
      font: { type: "string", enum: Object.keys(FONT_CATALOG) },
      sizePct: { type: "integer" },
      moveX: { type: "integer" },
      moveY: { type: "integer" },
      highlightColor: { type: "string", enum: PALETTE_KEYS },
      subtitleMode: { type: "string", enum: SUB_MODES },
    },
  };
  const variant: Record<string, unknown> = {
    type: "object", additionalProperties: false,
    required: withCaptions ? ["direction", "elements", "captions"] : ["direction", "elements"],
    properties: {
      direction: { type: "string" },
      elements: { type: "array", items: el },
      ...(withCaptions ? { captions: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "text"], properties: { id: { type: "string" }, text: { type: "string" } } } } } : {}),
    },
  };
  return { type: "object", additionalProperties: false, required: ["variants"], properties: { variants: { type: "array", items: variant } } };
}

export type GenerateResult = { sheets: VariantSheet[]; by: "ai" | "random"; usage: VariantsUsage | null; error?: string };

/**
 * N fiches pour un template. `captions` = textes variables saisis (id → texte),
 * fournis seulement si « Varier la caption » est coché.
 */
export async function generateSheets(doc: TemplateDoc, count: number, captions?: Record<string, string>, avoid?: VariantSheet[], allowAi = true): Promise<GenerateResult> {
  const n = Math.max(1, Math.min(MAX_VARIANTS, Math.floor(count)));
  const fallback = (error: string, usage: VariantsUsage | null = null): GenerateResult =>
    ({ sheets: ensureDistinct(doc, Array.from({ length: n }, () => randomSheet(doc))), by: "random", usage, error });
  if (!styledElements(doc).length) return { sheets: [], by: "ai", usage: null };
  if (!allowAi) return fallback("tokens épuisés");
  if (!process.env.ANTHROPIC_API_KEY) return fallback("ANTHROPIC_API_KEY absente");

  const withCaptions = !!captions && Object.values(captions).some((t) => t.trim());
  const user = [
    `Crée ${n} variante(s) de ce template.`,
    `PALETTE : ${PALETTE_KEYS.join(", ")}`,
    `ÉLÉMENTS (original) :`,
    JSON.stringify(styledElements(doc).map(describeEl)),
    ...(avoid?.length ? [`VARIANTES DÉJÀ VUES (l'utilisateur en veut de NOUVELLES : autres couleurs, autres fonds, autres directions) :`, JSON.stringify(avoid.map((s) => s.els))] : []),
    ...(withCaptions ? [`CAPTIONS À REFORMULER (une version différente par variante, mêmes id) :`, JSON.stringify(Object.entries(captions!).map(([id, text]) => ({ id, text })))] : []),
  ].join("\n");

  const client = new Anthropic();
  try {
    const res = await client.beta.messages.create({
      model: VARIANTS_MODEL,
      max_tokens: 16000,
      output_config: { effort: "low", format: { type: "json_schema", schema: schema(withCaptions) } },
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: user }],
    });
    const u = res.usage;
    const base = { input: u.input_tokens, output: u.output_tokens, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 };
    const usage: VariantsUsage = { model: res.model, ...base, usd: Math.round(usdOf(VARIANTS_MODEL, base) * 1e6) / 1e6 };
    console.log(`[fast-edit/variants] ${res.model} · ${n} fiche(s) · in=${usage.input} out=${usage.output} · $${usage.usd}`);
    if (res.stop_reason === "refusal") return fallback("refus du modèle", usage);
    if (res.stop_reason === "max_tokens") return fallback("réponse tronquée", usage);
    const text = res.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text").map((b) => b.text).join("");
    const raw = (JSON.parse(text) as { variants?: unknown[] }).variants ?? [];
    const sheets = raw.slice(0, n).map((v) => sanitizeSheet(doc, v));
    // Moins de fiches que demandé : on complète au hasard (dans les règles).
    while (sheets.length < n) sheets.push(randomSheet(doc));
    return { sheets: ensureDistinct(doc, sheets), by: "ai", usage };
  } catch (e) {
    const msg = e instanceof Anthropic.APIError ? `API Claude ${e.status}` : (e as Error).message.slice(0, 120);
    console.error(`[fast-edit/variants] ${msg}`);
    return fallback(msg);
  }
}

/* ── Reformulation des captions SEULE (« Varier la caption ») ──────────────────
 * Le style des variantes vient des LOOKS dessinés à la main (variants.ts) :
 * l'IA ne fait plus que réécrire les textes variables, une version par
 * variante, en gardant sens, langue, ton et longueur. */
const CAPTION_SYSTEM = `Tu réécris des captions courtes posées sur des vidéos verticales (TikTok / Reels). Pour chaque variante demandée, propose une reformulation différente de chaque texte : même sens, même langue, même ton, longueur proche, même usage des majuscules et des emojis (n'en ajoute pas s'il n'y en a pas). Naturel, comme écrit par le créateur : pas de formules publicitaires, pas de hashtags ajoutés.`;

export async function rewriteCaptions(captions: Record<string, string>, count: number, allowAi = true): Promise<{ sets: Record<string, string>[]; usage: VariantsUsage | null; error?: string }> {
  const entries = Object.entries(captions).filter(([, t]) => t.trim());
  const n = Math.max(1, Math.min(MAX_VARIANTS, Math.floor(count)));
  if (!entries.length) return { sets: [], usage: null };
  if (!allowAi) return { sets: [], usage: null, error: "tokens épuisés" };
  if (!process.env.ANTHROPIC_API_KEY) return { sets: [], usage: null, error: "ANTHROPIC_API_KEY absente" };
  const sch = {
    type: "object", additionalProperties: false, required: ["variants"],
    properties: { variants: { type: "array", items: { type: "object", additionalProperties: false, required: ["captions"], properties: {
      captions: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "text"], properties: { id: { type: "string" }, text: { type: "string" } } } },
    } } } },
  };
  const client = new Anthropic();
  try {
    const res = await client.beta.messages.create({
      model: VARIANTS_MODEL, max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default", // refus de sécurité → l'API relance sur un autre modèle
      output_config: { effort: "low", format: { type: "json_schema", schema: sch } },
      system: [{ type: "text", text: CAPTION_SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: `Écris ${n} variante(s). Textes d'origine (mêmes id) :\n${JSON.stringify(entries.map(([id, text]) => ({ id, text })))}` }],
    });
    const u = res.usage;
    const base = { input: u.input_tokens, output: u.output_tokens, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 };
    const usage: VariantsUsage = { model: res.model, ...base, usd: Math.round(usdOf(VARIANTS_MODEL, base) * 1e6) / 1e6 };
    console.log(`[fast-edit/captions] ${res.model} · ${n} version(s) · in=${usage.input} out=${usage.output} · $${usage.usd}`);
    if (res.stop_reason !== "end_turn") return { sets: [], usage, error: `arrêt ${res.stop_reason}` };
    const text = res.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text").map((b) => b.text).join("");
    const raw = (JSON.parse(text) as { variants?: { captions?: { id?: string; text?: string }[] }[] }).variants ?? [];
    const ids = new Set(entries.map(([id]) => id));
    const sets = raw.slice(0, n).map((v) => Object.fromEntries((v.captions ?? [])
      .filter((c) => c.id && ids.has(c.id) && typeof c.text === "string" && c.text.trim())
      .map((c) => [c.id!, c.text!.trim().slice(0, 200)])));
    return { sets, usage };
  } catch (e) {
    const msg = e instanceof Anthropic.APIError ? `API Claude ${e.status}` : (e as Error).message.slice(0, 120);
    console.error(`[fast-edit/captions] ${msg}`);
    return { sets: [], usage: null, error: msg };
  }
}
