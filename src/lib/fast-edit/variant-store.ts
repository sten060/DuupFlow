// src/lib/fast-edit/variant-store.ts
//
// Fiches de variantes ENREGISTRÉES AVEC LE TEMPLATE : relancer un template avec
// le même nombre de variantes (ou moins) les réutilise → zéro appel IA.
//
//   · template perso (le sien)  → dans le JSON du template (overlay.variants),
//     donc elles le suivent aussi dans la bibliothèque publique ;
//   · template DuupFlow ou public d'un autre → fichier du compte
//     (OUT_BASE/<clé>/.fe-variants/<template>.json) : on ne réécrit jamais le
//     template de quelqu'un d'autre.
// Chaque lot est signé par la STRUCTURE du template (structureSig) : si un
// texte est ajouté ou retiré, les anciennes fiches ne servent plus.

import fs from "fs/promises";
import os from "os";
import path from "path";
import crypto from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import type { TemplateDoc } from "./template-doc";
import { cleanStoredVariants, structureSig, type StoredVariants, type VariantSheet } from "./variants";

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
  by: "ai" | "random" | "saved";
  usage: import("./variants-ai").VariantsUsage | null;
  error?: string;
};

/**
 * Les fiches d'un template pour un lot de `count` variantes.
 *   · fiches enregistrées suffisantes (et pas « Nouvelles variantes ») → réutilisées, 0 appel ;
 *   · sinon UN appel IA (toutes les fiches d'un coup), enregistré pour la suite ;
 *   · « Varier la caption » : les reformulations viennent du même appel unique
 *     (les fiches enregistrées, elles, restent celles du template).
 */
export async function resolveSheets(opts: {
  userId: string; storeKey: string; templateId: string; doc: TemplateDoc; count: number;
  fresh?: boolean; captions?: Record<string, string>;
}): Promise<ResolvedSheets> {
  const need = Math.max(0, Math.floor(opts.count) - 1);
  if (!need) return { sheets: [], called: false, by: "saved", usage: null };
  const { generateSheets } = await import("./variants-ai");
  const saved = opts.fresh ? null : await loadVariants(opts.userId, opts.storeKey, opts.templateId, opts.doc);
  const wantCaptions = !!opts.captions && Object.values(opts.captions).some((t) => t.trim());
  if (saved && saved.by !== "random" && saved.sheets.length >= need) { // un secours sans IA ne sert pas deux fois
    const sheets = saved.sheets.slice(0, need);
    if (!wantCaptions) return { sheets, called: false, by: "saved", usage: null };
    const g = await generateSheets(opts.doc, need, opts.captions);
    return { sheets: sheets.map((s, i) => ({ ...s, ...(g.sheets[i]?.captions ? { captions: g.sheets[i].captions } : {}) })), called: true, by: "saved", usage: g.usage, error: g.error };
  }
  // « Nouvelles variantes » : on montre à l'IA les anciennes pour qu'elle s'en écarte.
  const previous = opts.fresh ? await loadVariants(opts.userId, opts.storeKey, opts.templateId, opts.doc) : null;
  const g = await generateSheets(opts.doc, need, wantCaptions ? opts.captions : undefined, previous?.sheets);
  await saveVariants(opts.userId, opts.storeKey, opts.templateId, opts.doc, g.sheets, g.by).catch(() => {});
  return { sheets: g.sheets, called: true, by: g.by, usage: g.usage, error: g.error };
}
