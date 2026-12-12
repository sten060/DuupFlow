// src/lib/uniqueness/queue.ts
//
// File d'attente EN TÂCHE DE FOND du score d'unicité.
//
// Règle n°1 : ne jamais ralentir la livraison des copies. Les appelants font
// `enqueueCopy(...)` sans attendre le calcul (seul le lien vers la source est
// posé tout de suite). Un seul calcul à la fois (UNIQ_CONCURRENCY), ffmpeg en
// priorité basse, CLIP limité à 2 fils : le calcul passe après les encodages.
//
// Un LOT = toutes les copies d'une même duplication. La signature de chaque
// source est calculée une fois par lot ; les signatures des copies restent en
// mémoire le temps du lot pour les comparer ENTRE ELLES (alerte « copies 3 et
// 7 trop similaires »).

import fs from "fs/promises";
import path from "path";
import os from "os";
import { signature, compareSignatures, metaChecklist, PAIR_MIN, type Signature } from "./engine";
import { markPending, saveResult, addPairAlert, uniquenessTableReady } from "./store";

export type UniqMode = "simple" | "advanced" | "ai" | "mcp" | "api";

type SourceEntry = { path: string; owned: boolean; sig?: Promise<Signature> };
type CopyDone = { fileName: string; sourceKey: string; sig: Signature };
type Batch = {
  id: string;
  scope: string;
  userId: string | null;
  mode: UniqMode;
  sources: Map<string, SourceEntry>;
  done: CopyDone[];
  pending: number;
  closed: boolean;
  touchedAt: number;
};
type Task = { batch: Batch; sourceKey: string; fileName: string; copyPaths: string[]; copyLink: string | null };

const g = globalThis as unknown as {
  __uniq?: { batches: Map<string, Batch>; tasks: Task[]; running: number; seq: number };
};
const Q = (g.__uniq ??= { batches: new Map<string, Batch>(), tasks: [] as Task[], running: 0, seq: 0 });

const ENABLED = process.env.UNIQ_DISABLED !== "1";
const CONCURRENCY = Math.max(1, Number(process.env.UNIQ_CONCURRENCY || 1));
const IDLE_TTL_MS = 2 * 3600_000;

function linkDir(): string {
  return path.join(process.env.OUT_BASE ?? path.join(os.tmpdir(), "duupflow"), ".uniq-src");
}

/**
 * Garde la source en vie le temps du calcul : les routes de duplication
 * suppriment leurs fichiers d'entrée à la fin du lot. Lien physique (instantané,
 * zéro octet copié) ; copie seulement si les deux dossiers sont sur des disques
 * différents.
 */
async function keepSource(src: string, batchId: string): Promise<string> {
  await fs.mkdir(linkDir(), { recursive: true });
  const dest = path.join(linkDir(), `${batchId}_${++Q.seq}${path.extname(src) || ".mp4"}`);
  try {
    await fs.link(src, dest);
  } catch {
    await fs.copyFile(src, dest);
  }
  return dest;
}

/**
 * Programme le score d'une copie. Rend la main dès que la source est protégée
 * (lien posé) — le calcul lui-même se fait plus tard.
 * `copyPaths` : chemins possibles de la copie, dans l'ordre (ex. le nom final,
 * puis le nom provisoire __progress_… tant que le lot n'est pas fini).
 * `sourcePersistent` : la source ne sera pas supprimée (matière de l'Éditeur IA)
 * → pas besoin de lien.
 */
export async function enqueueCopy(p: {
  batchId: string;
  scope: string;
  userId: string | null;
  mode: UniqMode;
  sourcePath: string;
  sourcePersistent?: boolean;
  fileName: string;
  copyPaths: string[];
}): Promise<void> {
  if (!ENABLED) return;
  if (!(await uniquenessTableReady())) return; // migration 067 pas encore appliquée
  try {
    let batch = Q.batches.get(p.batchId);
    if (!batch) {
      batch = { id: p.batchId, scope: p.scope, userId: p.userId, mode: p.mode, sources: new Map(), done: [], pending: 0, closed: false, touchedAt: Date.now() };
      Q.batches.set(p.batchId, batch);
    }
    batch.touchedAt = Date.now();
    if (!batch.sources.has(p.sourcePath)) {
      const kept = p.sourcePersistent ? p.sourcePath : await keepSource(p.sourcePath, p.batchId);
      batch.sources.set(p.sourcePath, { path: kept, owned: !p.sourcePersistent });
    }
    batch.pending++;
    void markPending({ scope: p.scope, fileName: p.fileName, userId: p.userId, batchId: p.batchId, mode: p.mode });
    // La copie aussi est « épinglée » par un lien dur : elle peut être renommée
    // (provisoire → final, en fin de lot) ou supprimée par l'utilisateur pendant
    // la lecture — le lien garde le contenu lisible jusqu'à la fin du calcul.
    let copyLink: string | null = null;
    await fs.mkdir(linkDir(), { recursive: true }).catch(() => {});
    for (const cp of p.copyPaths) {
      const dest = path.join(linkDir(), `${p.batchId}_${++Q.seq}_copy${path.extname(cp) || ".mp4"}`);
      try { await fs.link(cp, dest); copyLink = dest; break; } catch { /* chemin suivant */ }
    }
    Q.tasks.push({ batch, sourceKey: p.sourcePath, fileName: p.fileName, copyPaths: p.copyPaths, copyLink });
    pump();
  } catch (e) {
    console.warn("[uniqueness] enqueue impossible :", e instanceof Error ? e.message : e);
  }
}

/** Plus aucune copie n'arrivera pour ce lot : libère la mémoire et les liens une fois la file vidée. */
export function closeBatch(batchId: string): void {
  const b = Q.batches.get(batchId);
  if (!b) return;
  b.closed = true;
  if (b.pending === 0) void finalize(b);
}

async function finalize(b: Batch) {
  Q.batches.delete(b.id);
  for (const s of b.sources.values()) if (s.owned) await fs.unlink(s.path).catch(() => {});
}

function pump() {
  // Lots jamais fermés (serveur interrompu, appelant planté) : ménage.
  const now = Date.now();
  for (const b of Q.batches.values()) if (b.pending === 0 && now - b.touchedAt > IDLE_TTL_MS) void finalize(b);

  while (Q.running < CONCURRENCY && Q.tasks.length) {
    const t = Q.tasks.shift()!;
    Q.running++;
    void runTask(t).finally(() => {
      Q.running--;
      t.batch.pending--;
      t.batch.touchedAt = Date.now();
      if (t.batch.closed && t.batch.pending === 0) void finalize(t.batch);
      pump();
    });
  }
}

async function firstExisting(paths: string[]): Promise<string | null> {
  // La copie peut changer de nom (provisoire → final) pendant qu'on attend :
  // on retente quelques fois.
  for (let attempt = 0; attempt < 5; attempt++) {
    for (const p of paths) {
      try { await fs.access(p); return p; } catch { /* suivant */ }
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return null;
}

async function runTask(t: Task) {
  const { batch, fileName } = t;
  const t0 = Date.now();
  try {
    const src = batch.sources.get(t.sourceKey)!;
    src.sig ??= signature(src.path);
    const copyPath = t.copyLink ?? (await firstExisting(t.copyPaths));
    if (!copyPath) throw new Error("copie introuvable");
    const [orig, copy] = await Promise.all([src.sig, signature(copyPath)]);
    const r = compareSignatures(orig, copy);
    await saveResult(batch.scope, fileName, {
      status: "done",
      score_global: r.global,
      score_image: r.image,
      score_audio: r.audio,
      audio_applicable: r.audio !== null,
      metadata: metaChecklist(orig.meta, copy.meta),
      details: r.raw,
      compute_ms: Date.now() - t0,
    });

    // Copies du même lot ET de la même source : trop proches entre elles ?
    for (const other of batch.done) {
      if (other.sourceKey !== t.sourceKey) continue;
      const pair = compareSignatures(other.sig, copy);
      if (pair.global < PAIR_MIN) {
        await addPairAlert(batch.scope, fileName, { type: "pair", with: other.fileName, score: pair.global });
        await addPairAlert(batch.scope, other.fileName, { type: "pair", with: fileName, score: pair.global });
      }
    }
    batch.done.push({ fileName, sourceKey: t.sourceKey, sig: copy });
    console.log(`[uniqueness] ${fileName} → ${r.global} % (image ${r.image}, audio ${r.audio ?? "—"}) en ${Date.now() - t0} ms`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.warn(`[uniqueness] échec ${fileName} :`, msg);
    await saveResult(batch.scope, fileName, { status: "failed", error: msg.slice(0, 300), compute_ms: Date.now() - t0 });
  } finally {
    if (t.copyLink) await fs.unlink(t.copyLink).catch(() => {});
  }
}

/** Pour les tests / le diagnostic. */
export function uniqStats() {
  return { batches: Q.batches.size, queued: Q.tasks.length, running: Q.running };
}
