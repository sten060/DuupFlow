// SSE-based image duplication — mirrors duplicate-video/route.ts pattern.
// Processes each image/copy server-side and emits fileReady events so the
// client can show files as they finish and the stop button works correctly.
import { requirePaidPlan } from "@/lib/plan-gate";
import os from "os";
import path from "path";
import fs from "fs/promises";
import { getServerT } from "@/lib/i18n/server";
import { getOutDirForCurrentUser, cleanupOldFiles } from "@/app/dashboard/utils";
import { checkUsage, reserveUsage, releaseUsage, logUsageEvent } from "@/lib/usage";
import { openJob } from "@/lib/job-journal";
import { runImageOp } from "@/lib/imageProcessingLimiter";
import { imageJobRegistry } from "./jobRegistry";
import { processImage, randHex, type Flags } from "@/lib/image-pipeline";
import { maskAiImage } from "@/lib/ai-detection-pipeline";

export const maxDuration = 300;

const SSE_HEADERS = {
  "Content-Type": "text/event-stream",
  "Cache-Control": "no-cache, no-transform",
  "Connection": "keep-alive",
  "X-Accel-Buffering": "no",
};

/* ============== helpers ============== */
const toBool = (v: FormDataEntryValue | null) =>
  v !== null && String(v) !== "false" && String(v) !== "0";



/* ============== SSE handler ============== */
export async function POST(req: Request) {
  const t = await getServerT();

  void cleanupOldFiles(1 * 60 * 60 * 1000);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: t("errors.image.invalidForm") }, { status: 400 });
  }

  const jobId = (form.get("jobId") as string | null) || null;
  const encoder = new TextEncoder();

  // ── Reconnect path ──────────────────────────────────────────────────────────
  // Client re-POSTed with the same jobId after a reload / leaving the page. The
  // original processing keeps running server-side; replay buffered events + live.
  if (jobId && imageJobRegistry.has(jobId)) {
    const job = imageJobRegistry.get(jobId)!;
    return new Response(
      new ReadableStream({
        async start(controller) {
          let i = 0;
          const fwd = (d: object) => { try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(d)}\n\n`)); } catch {} };
          while (true) {
            while (i < job.events.length) fwd(job.events[i++]);
            if (job.done) break;
            await new Promise((r) => setTimeout(r, 50));
          }
          while (i < job.events.length) fwd(job.events[i++]);
          try { controller.close(); } catch {}
        },
      }),
      { headers: SSE_HEADERS },
    );
  }

  // Reattach miss — finished + aged out, or the process restarted. Tell the client
  // it's stale so it shows the library instead of starting a new (file-less) job.
  if (form.get("reconnectOnly") === "1") {
    return new Response(
      encoder.encode(`data: ${JSON.stringify({ done: true, stale: true })}\n\n`),
      { headers: SSE_HEADERS },
    );
  }

  const directUploadIds = form.getAll("directUploadIds") as string[];
  const fileNames       = form.getAll("fileNames")       as string[];
  const count           = Math.max(1, Number(form.get("count") ?? 1));
  const flags: Flags    = {
    fundamentals: toBool(form.get("fundamentals")),
    visuals:      toBool(form.get("visuals")),
    semi:         toBool(form.get("semivisuals")) || toBool(form.get("semi")),
    reverse:      toBool(form.get("reverse")),
  };
  const userCountry  = (form.get("country") as string) || "";
  const useIphoneMeta = toBool(form.get("iphoneMeta"));
  // « Retirer la détection IA » (ex-module Détection IA) : chaque copie passe
  // d'abord par le pipeline anti-empreinte (flou d'objectif, bruit de capteur,
  // modulation couleur, ré-encodage), PUIS par la duplication — qui écrit
  // l'identité finale (1 fichier = 1 appareil, cf. metadata-coherence).
  const removeAiDetection = toBool(form.get("removeAiDetection"));

  if (directUploadIds.length === 0) {
    return Response.json({ error: t("errors.image.noImage") }, { status: 400 });
  }

  // Contrôle d'accès + identité du user — AVANT le ReadableStream, seul endroit
  // où les cookies sont encore lisibles.
  const totalImages = directUploadIds.length * count;
  const usageCheck = await checkUsage("images", totalImages);
  // Plan gratuit : aucune duplication (src/lib/free-plan.ts).
  if (usageCheck.userId) {
    const locked = await requirePaidPlan(usageCheck.userId, "image_duplication");
    if (locked) return locked;
  }
  if (!usageCheck.allowed || !usageCheck.userId) {
    return Response.json(
      {
        error: usageCheck.message ?? t("errors.image.limitReached"),
        code: "IMG-LIMIT",
        limitReached: true,
        plan: usageCheck.plan,
        current: usageCheck.current,
        limit: usageCheck.limit,
      },
      { status: 429 }
    );
  }

  // RÉSERVATION du quota avant de produire quoi que ce soit (même raison que
  // pour la vidéo : le contrôle ci-dessus lit le compteur, et l'incrément
  // n'arrivait qu'en fin de job — deux lots lancés en parallèle passaient donc
  // tous les deux). Le surplus non produit est rendu en fin de job.
  const reservation = await reserveUsage(usageCheck.userId, "images", totalImages);
  if (!reservation.allowed) {
    return Response.json(
      {
        error: reservation.message ?? t("errors.image.limitReached"),
        code: "IMG-LIMIT",
        limitReached: true,
        plan: reservation.plan,
        current: reservation.current,
        limit: reservation.limit,
      },
      { status: 429 }
    );
  }

  // Resolve user dir before creating ReadableStream (cookies still readable here)
  let dir: string;
  let userId: string;
  try {
    ({ dir, userId } = await getOutDirForCurrentUser());
  } catch (e: any) {
    // Rien ne sera produit → on rend le quota réservé à l'instant.
    // ⚠️ `reservation.trialCredit` est OBLIGATOIRE : quand le lot a été payé par
    // les crédits d'essai, le compteur de quota n'a PAS été incrémenté. Rendre
    // sans le drapeau décrémentait ce compteur intact → quota offert en prime,
    // et les crédits perdus.
    await releaseUsage(usageCheck.userId, "images", totalImages, reservation.trialCredit).catch(() => {});
    return Response.json({ error: e?.message || t("errors.image.authError") }, { status: 500 });
  }

  const VALID_PREFIX = path.join(os.tmpdir(), "duup_direct_");

  // Carnet des tâches : interruption par une mise à jour → quota non livré rendu (lib/job-journal).
  const job = await openJob({
    kind: "image_dup",
    userId: usageCheck.userId,
    label: fileNames.length > 1 ? `${fileNames[0]} +${fileNames.length - 1}` : fileNames[0] ?? null,
    quota: { type: "images", count: totalImages, trialCredit: reservation.trialCredit === true },
  });

  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;

  let processedOk = 0;
  let imgFailReason: string | null = null; // raison technique, pour l'espace admin
  const jobEntry: { events: object[]; done: boolean } = { events: [], done: false };
  if (jobId) imageJobRegistry.set(jobId, jobEntry);

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => {
        jobEntry.events.push(data);
        try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`)); } catch {}
      };

      const keepalive = setInterval(() => {
        try { controller.enqueue(encoder.encode(": keepalive\n\n")); } catch {}
      }, 20_000);

      try {
        const totalTasks = directUploadIds.length * count;
        let done = 0;

        for (let i = 0; i < directUploadIds.length; i++) {
          const uploadId = directUploadIds[i];

          // Security: validate ID format to prevent path traversal
          if (!/^duup_direct_[\w.-]+$/.test(uploadId)) {
            send({ error: true, msg: t("errors.image.invalidId", { id: uploadId }) });
            continue;
          }
          const tmpPath = path.join(os.tmpdir(), uploadId);
          if (!tmpPath.startsWith(VALID_PREFIX)) {
            send({ error: true, msg: t("errors.image.invalidPath") });
            continue;
          }

          const fileName = fileNames[i] ?? uploadId;
          const ext = path.extname(fileName).toLowerCase() || ".jpg";

          let buf: Buffer;
          try {
            buf = await fs.readFile(tmpPath);
          } catch {
            send({ error: true, msg: t("errors.image.readFailed", { name: fileName }) });
            continue;
          }

          for (let c = 0; c < count; c++) {
            try {
              const rand = randHex(4);
              // runImageOp caps how many sharp pipelines run at once across ALL
              // requests → prevents a burst of image jobs from OOM-ing the box.
              const { data, outExt } = await runImageOp(async () => {
                const src = removeAiDetection ? (await maskAiImage(buf, ext)).data : buf;
                return processImage(src, ext, flags, { country: userCountry || undefined, iphoneMeta: useIphoneMeta });
              });
              // ⚠️ Pas de nom de produit dans le nom de fichier : il part tel quel
              // sur le réseau social à l'upload et regroupe tous nos utilisateurs.
              // (Même correction que côté vidéo — cf. videoOutName.)
              const outName = `IMG_${stamp}_${i + 1}_c${c + 1}_${Date.now()}${rand}${outExt}`;
              const outPath = path.join(dir, outName);

              await fs.mkdir(dir, { recursive: true }).catch(() => {});
              await fs.writeFile(outPath, data);

              done++;
              processedOk++;
              job.setDelivered(processedOk);
              const pct = Math.round((done / totalTasks) * 100);
              const url = `/api/out/${userId}/${outName}`;

              send({
                percent: pct,
                msg: `${done}/${totalTasks} image(s) traitée(s)…`,
                fileReady: { name: outName, url },
              });
            } catch (e: any) {
              // Per-copy isolation: one bad image/copy must not abort the whole
              // batch (and the copies that DID succeed are still billed below).
              console.error(`[duplicate-image] copy failed (${fileName}):`, e?.message);
              send({ error: true, msg: t("errors.image.copyFailed", { name: fileName }) });
            }
          }

          // Clean up temp input file after all copies of this image are done
          await fs.unlink(tmpPath).catch(() => {});
        }

        const _lim = usageCheck.limit;
        const _newCount = (usageCheck.current ?? 0) + processedOk;
        const usageWarning =
          (usageCheck.plan === "free" || usageCheck.plan === "starter" || usageCheck.plan === "solo") &&
          Number.isFinite(_lim) && _lim > 0 && _newCount >= _lim * 0.8 && _newCount < _lim
            ? { current: _newCount, limit: _lim, plan: usageCheck.plan }
            : undefined;
        send({ percent: 100, msg: "Terminé ✔", done: true, processedOk, usageWarning });
      } catch (e: any) {
        console.error("[duplicate-image] error:", e?.message);
        imgFailReason = `[IMG-002] ${e?.message ?? "erreur inconnue"}`;
        send({ error: true, msg: t("errors.image.processingFailed"), code: "IMG-002" });
      } finally {
        clearInterval(keepalive);
        // Mark done so an active reconnect flushes remaining buffered events, then
        // keep the entry ~2 min for late reconnects before dropping it.
        jobEntry.done = true;
        if (jobId) setTimeout(() => imageJobRegistry.delete(jobId), 120_000);
        // Le quota a été RÉSERVÉ en entier au démarrage : on rend ce qui n'a pas
        // été produit (lot interrompu, image en échec), et on ne trace dans le
        // journal analytique que ce qui a réellement été livré.
        if (usageCheck.userId) {
          // Rend (réservé − livré), une seule fois même si l'arrêt du serveur s'en est déjà chargé.
          void job.settle(processedOk > 0 ? "done" : "failed", processedOk, imgFailReason ?? (processedOk ? null : "Aucune image produite")).catch(console.error);
          if (processedOk > 0) void logUsageEvent(usageCheck.userId, "images", processedOk, {
            storeKey: userId, // clé du dossier = créateur affiché
            origin: "dashboard",
            label: fileNames.length > 1 ? `${fileNames[0]} +${fileNames.length - 1}` : fileNames[0] ?? null,
          });
        }
        try { controller.close(); } catch {}
      }
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}
