// POST /api/fast-edit/render  (multipart)
//   video_<i>  : les rushes (dans l'ordre de manifest.jobs[].video)
//   manifest   : JSON { jobs: [{ video, templateId, base, values, label }] }
//   → { projectId, jobs: [{ jobId | null, error? }] }
// GET  /api/fast-edit/render?ids=<jobId,…>  → état de chaque montage
//
// MONTAGE EN SÉRIE : chaque case cochée (vidéo × template) = un rendu par le
// MOTEUR de l'Éditeur IA (render.ts), le même que l'éditeur manuel et les
// variantes IA. Le template (JSON) est traduit en EditPlan par buildPlan() en
// résolvant ses ancrages sur la durée RÉELLE de chaque rush.
//
// Les rushes vont dans un projet CACHÉ (origin "fastedit") : jamais listé dans
// l'Éditeur IA. Pas d'analyse lourde (Gemini, rythme…) : on mesure la durée et
// le format, et on transcrit la voix SEULEMENT si un template a des sous-titres.
//
// VARIANTES : « l'IA décide, le moteur exécute » — un appel Claude (Sonnet 5.5) par
// template écrit N fiches de style (lib/fast-edit/variants*), le moteur les
// applique à toutes les vidéos ; la lisibilité est contrôlée sans IA
// (lib/fast-edit/legibility). Quota : 1 vidéo produite = 1 vidéo.

import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { fastEditGate } from "@/lib/fast-edit/access";
import { createProject, addMaterial, removeMaterial } from "@/lib/ai-editor/store";
import { editorScopeForUser } from "@/lib/ai-editor/scope";
import { startRenderJob, getRenderJob, isQueued, queuePosition, runningJobsFor, waitForJob, type RenderJob } from "@/lib/ai-editor/render-jobs";
import { resolveUpload } from "@/lib/fast-edit/uploads";
import { fastEditPlanError } from "@/lib/fast-edit/quota";
import { reserveUsage, logUsageEvent, logAiEditorRender } from "@/lib/usage";
import { openJob } from "@/lib/job-journal";
import { transcribeViaDeepgram, isDeepgramAvailable } from "@/lib/ai-editor/transcribe-deepgram";
import { ffmpegBinPath } from "@/lib/studio/pipeline";
import { probeInfo, parseDuration } from "@/lib/ffmpeg-probe";
import { FAST_EDIT_TEMPLATES, FAST_EDIT_LIMITS } from "@/lib/fast-edit/templates";
import { getUsableTemplate, recordUses } from "@/lib/fast-edit/store";
import { buildPlan, type TemplateDoc, type Word } from "@/lib/fast-edit/template-doc";
import { VARIANT_MAX_SEC } from "@/lib/ai-editor/render";
import { applySheet, MAX_VARIANTS } from "@/lib/fast-edit/variants";
import { resolveSheets, type ResolvedSheets } from "@/lib/fast-edit/variant-store";
import { sampleFrames, ensureLegible, type Frames } from "@/lib/fast-edit/legibility";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_JOBS = 60;
/** Rendus max par lancement (montages × variantes). */
const MAX_RENDERS = 100;

async function gate() {
  const g = await fastEditGate();
  if (g.error) return g;
  // Plan gratuit : on explore tout, on ne produit rien (comme les autres modules).
  const planErr = await fastEditPlanError(g.user.id);
  return planErr ? { error: planErr } : g;
}
/** Texte variable : même plafond que les textes enregistrés dans un template. */
const MAX_VALUE_CHARS = 200;

type JobIn = { video: number; templateId: string; base: boolean; values: Record<string, string>; label: string };

/** Valide le manifeste envoyé par le navigateur AVANT de créer quoi que ce
 *  soit : une case mal formée ne doit jamais lancer la moitié des rendus. */
function parseJobs(raw: unknown): JobIn[] | string {
  const list = (raw as { jobs?: unknown })?.jobs;
  if (!Array.isArray(list) || !list.length) return "Aucun montage demandé.";
  if (list.length > MAX_JOBS) return `${MAX_JOBS} montages maximum par lancement (${list.length} demandés) : décoche quelques cases.`;
  const out: JobIn[] = [];
  for (const j of list as Record<string, unknown>[]) {
    const video = j?.video;
    if (typeof video !== "number" || !Number.isInteger(video) || video < 0 || video >= FAST_EDIT_LIMITS.videos) return "Manifeste invalide (vidéo).";
    if (typeof j.templateId !== "string" || !j.templateId || j.templateId.length > 80) return "Manifeste invalide (template).";
    const values: Record<string, string> = {};
    if (j.values && typeof j.values === "object") {
      for (const [k, v] of Object.entries(j.values as Record<string, unknown>)) {
        if (typeof v === "string" && k.length <= 80) values[k] = v.slice(0, MAX_VALUE_CHARS);
      }
    }
    out.push({ video, templateId: j.templateId, base: j.base === true, values, label: String(j.label ?? "").slice(0, 80) });
  }
  return out;
}

/** Durée + orientation d'un rush (rotation iPhone comprise) — sonde partagée
 *  avec retries (lib/ffmpeg-probe) : sous charge, pas de faux « illisible ». */
async function probeVideo(p: string): Promise<{ dur: number; portrait: boolean }> {
  const { stderr } = await probeInfo(p, ffmpegBinPath(), "fast-edit").catch(() => ({ stderr: "" }));
  const dur = parseDuration(stderr);
  const m = stderr.match(/Video:[^\n]*?\b(\d{2,5})x(\d{2,5})\b/);
  const w = m ? +m[1] : 1080, h = m ? +m[2] : 1920;
  const rot = /rotat(e|ion)[^\n]*?-?90/i.test(stderr);
  return { dur, portrait: rot ? w > h : h > w };
}

export async function POST(req: NextRequest) {
  const g = await gate();
  if ("error" in g) return g.error;
  const user = g.user!;
  const { storeKey } = await editorScopeForUser(user.id, req);

  // Un seul lancement à la fois par compte : une série monopolise sinon la
  // file de rendu partagée (Éditeur IA, MCP…) de tout le monde.
  if (runningJobsFor(storeKey).length) {
    return NextResponse.json({ error: "Une série est déjà en cours de montage : attends qu'elle se termine." }, { status: 429 });
  }
  // Corps = JSON léger (les rushes sont DÉJÀ sur disque via /api/fast-edit/upload).
  const raw = await req.json().catch(() => null) as { jobs?: unknown; uploads?: unknown } | null;
  if (!raw) return NextResponse.json({ error: "Envoi illisible." }, { status: 400 });
  const parsed = parseJobs(raw);
  if (typeof parsed === "string") return NextResponse.json({ error: parsed }, { status: 400 });
  const jobs = parsed;
  // Variantes VISUELLES (fiches IA) : n°1 = le template tel quel.
  const nVariants = Math.max(1, Math.min(MAX_VARIANTS, Math.floor(Number((raw as { variants?: unknown }).variants) || 1)));
  const fresh = new Set(Array.isArray((raw as { fresh?: unknown }).fresh) ? ((raw as { fresh: unknown[] }).fresh.filter((x) => typeof x === "string") as string[]) : []);
  const varyCaption = (raw as { varyCaption?: unknown }).varyCaption === true;
  const nRenders = jobs.length * nVariants;
  if (nRenders > MAX_RENDERS) {
    return NextResponse.json({ error: `${MAX_RENDERS} vidéos maximum par lancement (${jobs.length} montages × ${nVariants} variantes = ${nRenders}) : baisse les variantes ou décoche des cases.` }, { status: 400 });
  }

  // ── Templates (styles DuupFlow ou templates perso / publics) ──
  const docs = new Map<string, TemplateDoc>();
  for (const j of jobs) {
    if (docs.has(j.templateId)) continue;
    const doc = j.base ? FAST_EDIT_TEMPLATES.find((x) => x.id === j.templateId)?.doc : (await getUsableTemplate(user.id, j.templateId))?.overlay;
    if (!doc) return NextResponse.json({ error: `Template introuvable (${j.templateId}).` }, { status: 404 });
    docs.set(j.templateId, doc);
  }

  // Toutes les vidéos référencées doivent avoir été envoyées PAR CE COMPTE.
  const nVideos = Math.max(...jobs.map((j) => j.video)) + 1;
  const ids = Array.isArray(raw.uploads) ? raw.uploads : [];
  const files: string[] = [];
  for (let i = 0; i < nVideos; i++) {
    const abs = await resolveUpload(storeKey, ids[i]);
    if (!abs) return NextResponse.json({ error: `Vidéo ${i + 1} introuvable : renvoie-la.` }, { status: 400 });
    files.push(abs);
  }
  const names = Array.isArray((raw as { names?: unknown }).names) ? (raw as { names: unknown[] }).names : [];

  // ── QUOTA : 1 montage = 1 vidéo (même compteur que la duplication et
  // l'Éditeur IA ; Pro = illimité). RÉSERVÉ avant de produire, et chaque
  // montage qui échoue est RENDU à la fin (carnet des tâches : rendu aussi si
  // le serveur redémarre en route).
  const usage = await reserveUsage(user.id, "videos", nRenders);
  if (!usage.allowed) return NextResponse.json({ error: usage.message || "Quota atteint.", quota: true }, { status: 402 });
  const ledger = await openJob({ kind: "ai_editor_render", userId: user.id, label: `fast-edit ×${nRenders}`, quota: { type: "videos", count: nRenders, trialCredit: usage.trialCredit === true } });

  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "duup_fe_"));
  // Matières déjà copiées : supprimées si le lancement échoue en route.
  const added: string[] = [];
  let projectId: string | null = null;
  let launched = false;
  try {
    const project = await createProject(storeKey, { origin: "fastedit" });
    projectId = project.id;

    // ── Rushes : copiés dans le projet + durée / format (+ voix si besoin) ──
    const needWords = new Set(jobs.filter((j) => docs.get(j.templateId)!.elements.some((e) => e.kind === "subtitles")).map((j) => j.video));
    const vids: { materialId: string; dur: number; portrait: boolean; words: Word[] | null; frames: Frames }[] = [];
    for (let i = 0; i < nVideos; i++) {
      const p = files[i];
      const ext = path.extname(p).toLowerCase() || ".mp4";
      const { dur, portrait } = await probeVideo(p);
      if (!(dur > 0.3)) return NextResponse.json({ error: `Vidéo ${i + 1} illisible.` }, { status: 422 });
      // Le moteur refuse au-delà de VARIANT_MAX_SEC — mais seulement APRÈS la
      // conversion (2 min pour une vidéo HDR) : on prévient tout de suite.
      if (dur > VARIANT_MAX_SEC + 2) {
        const mmss = `${Math.floor(dur / 60)} min ${String(Math.round(dur % 60)).padStart(2, "0")}`;
        return NextResponse.json({ error: `Vidéo ${i + 1} trop longue (${mmss}) : Fast Edit monte des vidéos de ${VARIANT_MAX_SEC} s maximum. Coupe-la puis réessaie.` }, { status: 422 });
      }
      let words: Word[] | null = null;
      if (needWords.has(i) && isDeepgramAvailable()) {
        const tr = await transcribeViaDeepgram(p).catch(() => null);
        words = tr?.words?.map((w) => ({ text: w.text, startSec: w.startSec, endSec: w.endSec })) ?? null;
      }
      const name = typeof names[i] === "string" ? String(names[i]).slice(0, 200) : `video-${i + 1}${ext}`;
      const mat = await addMaterial(storeKey, project.id, { srcPath: p, ext, name, kind: "video", desc: "", analysis: null, status: "ready" });
      if (!mat) return NextResponse.json({ error: "Copie de la vidéo impossible." }, { status: 500 });
      added.push(mat.id);
      // 3 miniatures pour la lisibilité (contraste texte / image, sans IA).
      const frames = await sampleFrames(ffmpegBinPath(), p, dur).catch(() => [] as Frames);
      vids.push({ materialId: mat.id, dur, portrait, words, frames });
    }

    // ── Images des templates (logos, stickers) → matières image ──
    const imageMats = new Map<string, Record<string, string>>();
    for (const [tid, doc] of docs) {
      const map: Record<string, string> = {};
      for (const el of doc.elements) {
        if (el.kind !== "image") continue;
        const m = el.src.match(/^data:image\/(png|jpeg|webp|gif);base64,(.+)$/);
        if (!m) continue;
        // Ré-encodée en PNG : tout ce qui n'est pas une vraie image est écarté
        // (ffmpeg ne reçoit jamais d'octets arbitraires envoyés par un client).
        const p = path.join(tmp, `img_${el.id}.png`);
        const sharp = (await import("sharp")).default;
        const ok = await sharp(Buffer.from(m[2], "base64"), { animated: false, limitInputPixels: 40_000_000 }).png().toFile(p).then(() => true, () => false);
        if (!ok) continue;
        const mat = await addMaterial(storeKey, project.id, { srcPath: p, ext: ".png", name: `image-${el.id}`, kind: "image", desc: "", analysis: null, status: "ready" });
        if (mat) { map[el.id] = mat.id; added.push(mat.id); }
      }
      imageMats.set(tid, map);
    }

    // ── Fiches de variantes : UN appel IA par template (ou zéro si déjà
    // enregistrées), appliquées ensuite à TOUTES les vidéos du lot. ──
    const sheetsOf = new Map<string, ResolvedSheets>();
    const notes: string[] = [];
    if (nVariants > 1) {
      for (const [tid, doc] of docs) {
        const first = jobs.find((j) => j.templateId === tid);
        const captions = varyCaption && first ? first.values : undefined;
        const r = await resolveSheets({ userId: user.id, storeKey, templateId: tid, doc, count: nVariants, fresh: fresh.has(tid), captions });
        sheetsOf.set(tid, r);
        if (r.by === "random") notes.push("L'IA n'a pas répondu : variantes tirées au hasard dans les mêmes règles.");
      }
    }

    // ── Un rendu par case cochée ET par variante ──
    const out: { jobId: string | null; job: number; variant: number; error?: string }[] = [];
    const started: RenderJob[] = [];
    const tplOf = new Map<RenderJob, string>(); // montage → template perso / public
    let fixed = 0;
    for (const [ji, j] of jobs.entries()) {
      const v = vids[j.video];
      const base = docs.get(j.templateId)!;
      const sheets = sheetsOf.get(j.templateId)?.sheets ?? [];
      for (let k = 0; k < nVariants; k++) {
        const sheet = k > 0 ? sheets[k - 1] : undefined;
        const doc = sheet ? applySheet(base, sheet) : base;
        const values = sheet?.captions ? { ...j.values, ...sheet.captions } : j.values;
        const plan = buildPlan(doc, {
          materialId: v.materialId, durationSec: v.dur, portrait: v.portrait, words: v.words,
          imageMaterials: imageMats.get(j.templateId) ?? {}, values,
          label: (j.label || undefined) && (nVariants > 1 ? `${j.label} · V${k + 1}` : j.label),
        });
        fixed += ensureLegible(plan, v.frames).length;
        const job = startRenderJob(storeKey, project.id, plan);
        launched = true;
        started.push(job);
        out.push({ jobId: job.id, job: ji, variant: k + 1 });
        if (!j.base) tplOf.set(job, j.templateId);
      }
    }
    if (fixed) notes.push(`Lisibilité : contour ajouté sur ${fixed} texte(s) peu contrasté(s) avec l'image.`);
    // Facturation à la LIVRAISON : on attend la fin de chaque rendu (en tâche
    // de fond) et on rend le quota des montages ratés.
    // Le compteur « utilisé X fois » des templates suit la même règle : seuls
    // les montages LIVRÉS comptent, et c'est le serveur qui compte (incomptable
    // depuis le navigateur).
    void settleWhenDone(started, ledger, user.id, storeKey, tplOf);

    const subsWithoutVoice = [...needWords].filter((i) => !vids[i].words?.length).length;
    if (subsWithoutVoice) notes.push(`${subsWithoutVoice} vidéo(s) sans voix détectée : pas de sous-titres dessus.`);
    const ai = [...sheetsOf.entries()].map(([templateId, r]) => ({ templateId, by: r.by, called: r.called, usage: r.usage }));
    return NextResponse.json({ projectId: project.id, jobs: out, notes: [...new Set(notes)], variants: ai });
  } finally {
    await fs.rm(tmp, { recursive: true, force: true }).catch(() => {});
    if (launched) {
      // Les rushes sont dans le projet : les envois d'origine ne servent plus.
      for (const f of files) await fs.rm(f, { force: true }).catch(() => {});
    } else {
      // Échec avant le 1er rendu : rien n'est facturé, rien ne reste sur le disque
      // (les envois, eux, restent : l'utilisateur peut relancer sans tout renvoyer).
      await ledger.settle("failed", 0, "lancement Fast Edit interrompu");
      if (projectId) for (const id of added) await removeMaterial(storeKey, projectId, id).catch(() => {});
    }
  }
}

/** Attend la fin de tous les rendus d'une série, puis facture ce qui est livré. */
async function settleWhenDone(started: RenderJob[], ledger: Awaited<ReturnType<typeof openJob>>, userId: string, storeKey: string, tplOf: Map<RenderJob, string>) {
  try {
    for (const job of started) while (job.status === "running") await waitForJob(job, 60_000);
    const delivered = started.filter((j) => j.status === "done").length;
    await ledger.settle(delivered ? "done" : "failed", delivered);
    const uses: Record<string, number> = {};
    for (const j of started) {
      const tid = tplOf.get(j);
      if (tid && j.status === "done") uses[tid] = (uses[tid] ?? 0) + 1;
    }
    if (Object.keys(uses).length) await recordUses(uses).catch(() => {});
    if (delivered) {
      void logUsageEvent(userId, "videos", delivered, { storeKey, origin: "ai_editor" });
      void logAiEditorRender(userId, { storeKey, qty: delivered });
    }
  } catch (e) {
    await ledger.settle("failed", 0, (e as Error)?.message).catch(() => {});
  }
}

export async function GET(req: NextRequest) {
  const g = await gate();
  if ("error" in g) return g.error;
  const { storeKey } = await editorScopeForUser(g.user!.id, req);
  const ids = (req.nextUrl.searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, MAX_JOBS);
  return NextResponse.json({
    jobs: ids.map((id) => {
      const j = getRenderJob(id);
      if (!j || j.userId !== storeKey) return { id, status: "unknown" };
      return {
        id, status: j.status, queued: isQueued(j), position: queuePosition(j),
        variantId: j.result?.variant.id ?? null, durationSec: j.result?.durationSec ?? null,
        poster: j.result?.variant.poster ?? null, error: j.error,
      };
    }),
  });
}
