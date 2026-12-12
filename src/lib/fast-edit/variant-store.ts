// src/lib/fast-edit/variant-store.ts
// 🤖 Rôle IA : voir src/lib/ai-registry.ts → fast-edit.art-director, fast-edit.captions (page admin /admin/ia).
//
// Fiches des variantes d'un lot : le directeur artistique (IA, art-director.ts)
// choisit les styles dans le catalogue fermé en regardant la vidéo, le code
// vérifie les règles (variants.ts → curatedSheets) ; l'IA des captions ne
// fait que reformuler les textes.
// loadVariants / saveVariants : anciennes fiches IA enregistrées avec les
// templates — plus lues depuis le 12/12 (elles donnaient des variantes
// criardes), gardées pour ne rien casser dans les templates existants.

import fs from "fs/promises";
import os from "os";
import path from "path";
import crypto from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import type { TemplateDoc } from "./template-doc";
import { cleanStoredVariants, curatedSheets, structureSig, type StoredVariants, type VariantSheet } from "./variants";

const OUT_BASE = process.env.OUT_BASE
  ?? (process.env.VERCEL ? path.join(os.tmpdir(), "duupflow") : path.join(process.cwd(), "public", "out"));
const fileOf = (storeKey: string, templateId: string) =>
  path.join(OUT_BASE, storeKey, ".fe-variants", `${crypto.createHash("sha1").update(templateId).digest("hex").slice(0, 20)}.json`);
const isDbId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

async function readFileStore(storeKey: string, templateId: string): Promise<unknown> {
  try { return JSON.parse(await fs.readFile(fileOf(storeKey, templateId), "utf8")); } catch { return null; }
}

/** Ligne brute d'un template en base (pour lire / écrire overlay.variants). */
async function dbRow(templateId: string): Promise<{ owner_id: string; overlay: Record<string, unknown> } | null> {
  if (!isDbId(templateId)) return null;
  const { data } = await createAdminClient().from("fast_edit_templates").select("owner_id, overlay").eq("id", templateId).maybeSingle();
  return (data as { owner_id: string; overlay: Record<string, unknown> } | null) ?? null;
}

/** Fiches réutilisables pour ce template (compte d'abord, puis celles du template). */
export async function loadVariants(userId: string, storeKey: string, templateId: string, doc: TemplateDoc): Promise<StoredVariants | null> {
  const own = cleanStoredVariants(doc, await readFileStore(storeKey, templateId));
  const row = await dbRow(templateId);
  const tpl = row ? cleanStoredVariants(doc, row.overlay?.variants) : null;
  // Le propriétaire : ses fiches sont dans le template lui-même.
  if (row && row.owner_id === userId) return tpl ?? own;
  if (own && tpl) return own.sheets.length >= tpl.sheets.length ? own : tpl;
  return own ?? tpl;
}

export async function saveVariants(userId: string, storeKey: string, templateId: string, doc: TemplateDoc, sheets: VariantSheet[], by: "ai" | "random"): Promise<void> {
  // Les captions reformulées ne sont JAMAIS enregistrées (texte propre à un lot).
  const stored: StoredVariants = { sig: structureSig(doc), sheets: sheets.map((s) => ({ els: s.els })), at: new Date().toISOString(), by };
  const row = await dbRow(templateId);
  if (row && row.owner_id === userId) {
    const { error } = await createAdminClient().from("fast_edit_templates")
      .update({ overlay: { ...row.overlay, variants: stored } }).eq("id", templateId).eq("owner_id", userId);
    if (!error) return;
  }
  const f = fileOf(storeKey, templateId);
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, JSON.stringify(stored), "utf8");
}

export type ResolvedSheets = {
  /** Fiches des variantes 2…N (la n°1 est le template tel quel). */
  sheets: VariantSheet[];
  /** true = un appel IA a eu lieu pour ce lot. */
  called: boolean;
  by: "looks";
  usage: import("./variants-ai").VariantsUsage | null;
  error?: string;
};

/**
 * Les fiches d'un template pour un lot de `count` variantes :
 *   · le STYLE vient des looks dessinés à la main (curatedSheets) — aucun
 *     directeur artistique (1 appel IA qui regarde la vidéo et choisit dans le
 *     catalogue), vérifié par le code ; sans tokens : tirage au hasard ;
 *   · « Varier la caption » : UN appel IA qui reformule les textes variables
 *     (une version par variante). Sans tokens : textes d'origine gardés.
 */
type Usage = import("./variants-ai").VariantsUsage;
function sumUsage(a: Usage | null, b: Usage | null): Usage | null {
  if (!a || !b) return a ?? b;
  return { model: a.model, input: a.input + b.input, output: a.output + b.output, cacheRead: a.cacheRead + b.cacheRead, cacheWrite: a.cacheWrite + b.cacheWrite, usd: Math.round((a.usd + b.usd) * 1e6) / 1e6 };
}

export async function resolveSheets(opts: {
  userId: string; storeKey: string; templateId: string; doc: TemplateDoc; count: number;
  captions?: Record<string, string>;
  /** Graine du tirage : change à chaque lancement (sinon mêmes designs). */
  seed?: string;
  /** Image de la vidéo pour le directeur artistique. undefined = pas d'appel
   *  directeur (styles tirés au hasard dans les règles). */
  frame?: Buffer | null;
  /** false = plus de tokens : aucun appel IA. */
  allowAi?: boolean;
}): Promise<ResolvedSheets> {
  const need = Math.max(0, Math.floor(opts.count) - 1);
  if (!need) return { sheets: [], called: false, by: "looks", usage: null };
  const seed = `${opts.templateId}:${opts.seed ?? Date.now()}`;
  // 1) Directeur artistique : choisit les styles en regardant la vidéo.
  let art: Awaited<ReturnType<typeof import("./art-director").directArt>> | null = null;
  if (opts.frame !== undefined && opts.allowAi !== false) {
    const { directArt } = await import("./art-director");
    art = await directArt(opts.doc, need, opts.frame, seed);
  }
  const sheets = curatedSheets(opts.doc, need, seed, art?.picks);
  const wantCaptions = !!opts.captions && Object.values(opts.captions).some((t) => t.trim());
  if (!wantCaptions) return { sheets, called: !!art?.usage, by: "looks", usage: art?.usage ?? null, error: art?.error };
  // 2) Captions reformulées.
  const { rewriteCaptions } = await import("./variants-ai");
  const c = await rewriteCaptions(opts.captions!, need, opts.allowAi !== false);
  const usage = sumUsage(art?.usage ?? null, c.usage);
  return {
    sheets: sheets.map((s, i) => (c.sets[i] && Object.keys(c.sets[i]).length ? { ...s, captions: c.sets[i] } : s)),
    called: !!usage, by: "looks", usage, error: c.error ?? art?.error,
  };
}
