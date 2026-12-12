// src/lib/uniqueness/clip.ts
//
// « Empreinte de sens » d'une image : le modèle CLIP (ViT-B/32, version
// quantifiée 8 bits ≈ 90 Mo) transforme chaque capture en un vecteur. Deux
// captures qui montrent la même scène ont des vecteurs proches, même si on a
// recadré, changé les couleurs ou ajouté du grain — c'est ce que pHash rate.
//
// Le modèle est téléchargé UNE fois depuis Hugging Face au premier calcul, et
// rangé sur le volume persistant (OUT_BASE/.models) pour survivre aux
// redéploiements. Tourne sur CPU, borné à UNIQ_THREADS fils (défaut 2).

import path from "path";
import os from "os";

export const CLIP_SIDE = 224;
const MODEL_ID = "Xenova/clip-vit-base-patch32";
const BATCH = 16;

type ClipModel = {
  proc: (imgs: unknown[]) => Promise<Record<string, unknown>>;
  model: (inputs: Record<string, unknown>) => Promise<{ image_embeds: { dims: number[]; data: Float32Array } }>;
  RawImage: new (data: Uint8ClampedArray, w: number, h: number, c: number) => unknown;
};

const g = globalThis as unknown as { __uniqClip?: Promise<ClipModel> };

function modelDir(): string {
  const base = process.env.OUT_BASE ?? path.join(os.tmpdir(), "duupflow");
  return path.join(base, ".models");
}

async function load(): Promise<ClipModel> {
  // Import dynamique : le paquet (et onnxruntime) n'est chargé que si un score
  // est réellement calculé, jamais au démarrage du serveur.
  // webpackIgnore : chargé par Node à l'exécution, jamais empaqueté par Next
  // (onnxruntime embarque des binaires natifs et des .wasm introuvables pour webpack).
  const t: typeof import("@huggingface/transformers") = await import(/* webpackIgnore: true */ "@huggingface/transformers");
  t.env.cacheDir = modelDir();
  t.env.allowLocalModels = true;
  const threads = Math.max(1, Number(process.env.UNIQ_THREADS || 2));
  const proc = await t.AutoProcessor.from_pretrained(MODEL_ID);
  const model = await t.CLIPVisionModelWithProjection.from_pretrained(MODEL_ID, {
    dtype: "q8",
    session_options: { intraOpNumThreads: threads, interOpNumThreads: 1 },
  });
  return {
    proc: proc as unknown as ClipModel["proc"],
    model: model as unknown as ClipModel["model"],
    RawImage: t.RawImage as unknown as ClipModel["RawImage"],
  };
}

function getModel(): Promise<ClipModel> {
  if (!g.__uniqClip) {
    g.__uniqClip = load().catch((e) => {
      g.__uniqClip = undefined; // réessaiera au prochain calcul
      throw e;
    });
  }
  return g.__uniqClip;
}

/** Vecteurs normalisés (longueur 1) des captures RGB 224×224. */
export async function embedFrames(frames: Uint8Array[]): Promise<Float32Array[]> {
  if (frames.length === 0) return [];
  const m = await getModel();
  const out: Float32Array[] = [];
  for (let i = 0; i < frames.length; i += BATCH) {
    const imgs = frames.slice(i, i + BATCH).map((f) => new m.RawImage(new Uint8ClampedArray(f), CLIP_SIDE, CLIP_SIDE, 3));
    const inputs = await m.proc(imgs);
    const { image_embeds } = await m.model(inputs);
    const d = image_embeds.dims[1];
    for (let j = 0; j < imgs.length; j++) {
      const v = image_embeds.data.slice(j * d, (j + 1) * d);
      let n = 0;
      for (let k = 0; k < v.length; k++) n += v[k] * v[k];
      n = Math.sqrt(n) || 1;
      for (let k = 0; k < v.length; k++) v[k] /= n;
      out.push(v);
    }
  }
  return out;
}
