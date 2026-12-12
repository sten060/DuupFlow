import os from "os";
import { requirePaidPlan } from "@/lib/plan-gate";
import path from "path";
import fs from "fs/promises";
import { NextResponse } from "next/server";
import { getServerT } from "@/lib/i18n/server";
import { processVideos, VideoInputError } from "@/app/dashboard/videos/processVideos";
import { getOutDirForCurrentUser, cleanupOldFiles } from "@/app/dashboard/utils";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkUsage, reserveUsage, releaseUsage, logUsageEvent } from "@/lib/usage";
import { openJob } from "@/lib/job-journal";
import { hasProFeatures, maxVideoHeightForPlan } from "@/lib/plans";
import { jobRegistry, type JobEntry } from "./jobRegistry";
import { enqueueCopy, closeBatch } from "@/lib/uniqueness/queue";

const INPUT_BUCKET = "video-uploads";
const OUTPUT_BUCKET = "video-outputs";

export const maxDuration = 300;

const SSE_HEADERS = {
  "Content-Type": "text/event-stream",
  "Cache-Control": "no-cache, no-transform",
  "Connection": "keep-alive",
  "X-Accel-Buffering": "no",
};

// Job registry + explicit-stop signalling live in ./jobRegistry (shared with the
// /stop route). On reconnect with the same jobId we replay buffered events —
// NO FFmpeg restart, NO temp re-read, NO duplicate outputs.

export async function POST(req: Request) {
  const t = await getServerT();

  void cleanupOldFiles(1 * 60 * 60 * 1000);

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch (e: any) {
    const msg = e?.message || String(e) || t("errors.video.formReadError");
    console.error("[duplicate-video] formData error:", msg);
    return NextResponse.json({ error: msg, code: "VID-001" }, { status: 400 });
  }

  const jobId = (formData.get("jobId") as string | null) || null;
  const encoder = new TextEncoder();

  // ── Reconnect path ────────────────────────────────────────────────────────
  // Client re-POSTed after a transient network drop with the same jobId.
  // The original processing continues uninterrupted on Railway.
  // We just replay buffered events + forward live events to the new SSE stream.
  if (jobId && jobRegistry.has(jobId)) {
    const job = jobRegistry.get(jobId)!;

    return new Response(
      new ReadableStream({
        async start(controller) {
          let i = 0;
          const fwd = (data: object) => {
            try {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
            } catch {}
          };

          // Replay all past events, then poll for new ones until job completes
          while (true) {
            while (i < job.events.length) fwd(job.events[i++]);
            if (job.done) break;
            await new Promise(r => setTimeout(r, 50));
          }
          // Flush any final events emitted between last poll and done = true
          while (i < job.events.length) fwd(job.events[i++]);

          try { controller.close(); } catch {}
        },
      }),
      { headers: SSE_HEADERS }
    );
  }

  // ── Reattach miss ─────────────────────────────────────────────────────────
  // A reload/leave re-POSTs with reconnectOnly=1. If the job were still live it
  // was handled by the reconnect path above; reaching here means it's gone
  // (finished + aged out of the registry, or the process restarted). Tell the
  // client it's stale so it shows the library instead of starting a new
  // (file-less) job — which would wrongly fail with "Aucune vidéo valide".
  const reconnectOnly = formData.get("reconnectOnly") === "1";
  if (reconnectOnly) {
    return new Response(
      encoder.encode(`data: ${JSON.stringify({ done: true, stale: true, msg: "Terminé" })}\n\n`),
      { headers: SSE_HEADERS },
    );
  }

  // ── New job path ──────────────────────────────────────────────────────────
  const storagePaths    = formData.getAll("storagePaths") as string[];
  const directUploadIds = formData.getAll("directUploadIds") as string[];
  // Demande SANS vidéo (formulaire envoyé avec une sélection vide — page
  // rechargée pendant un envoi, par exemple) : refus explicite, AVANT de
  // réserver le moindre quota. Sans ce garde, l'entrée vide partait à l'encodeur
  // et revenait en « fichier corrompu / illisible » (VID-004) : faux diagnostic.
  const inlineFiles = (formData.getAll("files") as unknown[]).filter((f): f is File => f instanceof File && f.size > 0);
  if (!directUploadIds.length && !storagePaths.length && !inlineFiles.length) {
    console.warn("[duplicate-video] demande sans aucune vidéo — refusée (sélection vide côté client)");
    return NextResponse.json({ error: t("errors.upload.emptyFile"), code: "VID-NOFILE" }, { status: 400 });
  }
  // Total videos that will be generated:
  //   sourceCount      = number of source files uploaded
  //   copiesPerSource  = "Nombre de copies" slider chosen by the user
  //   requestedCount   = sourceCount × copiesPerSource
  // Without this multiplication, one click counted as 1 against the quota
  // regardless of how many videos actually got generated.
  const sourceCount     = directUploadIds.length || storagePaths.length || 1;
  const copiesPerSource = Math.max(1, Number(formData.get("count") ?? 1));
  const requestedCount  = Math.max(1, sourceCount * copiesPerSource);

  // Contrôle d'accès + identité du user (le cookie de session vit ici).
  const usageCheck = await checkUsage("videos", requestedCount);
  // Plan gratuit : aucune duplication (src/lib/free-plan.ts).
  if (usageCheck.userId) {
    const locked = await requirePaidPlan(usageCheck.userId, "video_duplication");
    if (locked) return locked;
  }
  // Captions & sous-titres (mode Simple) : réservés aux plans Pro et Agence.
  // L'interface les verrouille déjà ; ici on refuse AVANT de réserver le quota
  // une demande qui les contiendrait quand même (ancien onglet, requête forgée).
  if (usageCheck.userId && !hasProFeatures(usageCheck.plan) && demandeTextes(formData)) {
    return NextResponse.json({ error: t("errors.video.textsProOnly"), code: "VID-TEXT-PRO" }, { status: 403 });
  }
  if (!usageCheck.allowed || !usageCheck.userId) {
    return NextResponse.json(
      {
        error: usageCheck.message ?? t("errors.video.limitReached"),
        code: "VID-LIMIT",
        limitReached: true,
        plan: usageCheck.plan,
        current: usageCheck.current,
        limit: usageCheck.limit,
      },
      { status: 429 }
    );
  }

  // RÉSERVATION du quota AVANT d'encoder quoi que ce soit. Le contrôle ci-dessus
  // ne suffit pas : il lit le compteur, et l'incrément n'arrivait qu'à la fin du
  // job (des minutes plus tard) — deux duplications lancées en parallèle
  // passaient donc toutes les deux avec le même compteur. Ici le contrôle et
  // l'incrément sont un seul UPDATE conditionnel (migration 055).
  // Le surplus non produit est rendu en fin de job (releaseUsage).
  const reservation = await reserveUsage(usageCheck.userId, "videos", requestedCount);
  if (!reservation.allowed) {
    return NextResponse.json(
      {
        error: reservation.message ?? t("errors.video.limitReached"),
        code: "VID-LIMIT",
        limitReached: true,
        plan: reservation.plan,
        current: reservation.current,
        limit: reservation.limit,
      },
      { status: 429 }
    );
  }

  // Per-plan output resolution cap (Starter → 1080p). processVideos reads this
  // from the FormData; Infinity (no cap) is passed as 0.
  const planCap = maxVideoHeightForPlan(usageCheck.plan);
  formData.set("maxShortEdge", String(Number.isFinite(planCap) ? planCap : 0));

  let dir: string;
  let userId: string;
  try {
    ({ dir, userId } = await getOutDirForCurrentUser());
  } catch (e: any) {
    const msg = e?.message || String(e) || t("errors.video.authError");
    console.error("[duplicate-video] getOutDir error:", msg);
    // Rien ne sera encodé → on rend le quota réservé à l'instant.
    await releaseUsage(usageCheck.userId, "videos", requestedCount, reservation.trialCredit).catch(() => {});
    return NextResponse.json({ error: msg, code: "VID-002" }, { status: 500 });
  }

  const fileNames        = formData.getAll("fileNames") as string[];
  const hasStoragePaths  = storagePaths.length > 0;
  const hasDirectUploads = directUploadIds.length > 0;

  const usageUserId = usageCheck.userId;
  // Carnet des tâches : si le serveur s'éteint en plein travail (mise à jour),
  // le quota non livré est rendu et le client prévenu (lib/job-journal).
  const job = await openJob({
    kind: "video_dup",
    userId: usageUserId,
    label: fileNames.length > 1 ? `${fileNames[0]} +${fileNames.length - 1}` : fileNames[0] ?? null,
    quota: { type: "videos", count: requestedCount, trialCredit: reservation.trialCredit === true },
  });

  // Register job — reconnects will find it here. jobAbort is fired by the /stop
  // route to actually halt server-side encoding (which otherwise survives a
  // client disconnect by design).
  const jobAbort = new AbortController();
  const jobEntry: JobEntry = { events: [], done: false, tmpPaths: [], abort: jobAbort };
  if (jobId) jobRegistry.set(jobId, jobEntry);

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => {
        // Buffer every data event for reconnect replay
        jobEntry.events.push(data);
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        } catch {}
      };

      // Keepalives keep the TCP connection alive but are NOT buffered —
      // a reconnect client doesn't need to replay them.
      const keepalive = setInterval(() => {
        try { controller.enqueue(encoder.encode(": keepalive\n\n")); } catch {}
      }, 20_000);

      let errorCode = "VID-004";
      let generationSucceeded = false;
      let failReason: string | null = null; // raison technique, pour l'espace admin
      let stopped = false;
      let deliveredCount = 0;
      const uniqEnqueued: Promise<void>[] = [];
      let uniqBatchId: string | null = null;

      try {
        type PreDownloaded = { name: string; tmpPath: string };
        let preDownloadedFiles: PreDownloaded[] | undefined;
        const tFetch = Date.now();

        if (hasDirectUploads) {
          errorCode = "VID-003";
          const VALID_PREFIX = path.join(os.tmpdir(), "duup_direct_");
          preDownloadedFiles = directUploadIds.map((uploadId, i) => {
            if (!/^duup_direct_[\w.-]+$/.test(uploadId)) {
              throw new Error(`ID d'upload invalide : ${uploadId}`);
            }
            const tmpPath = path.join(os.tmpdir(), uploadId);
            if (!tmpPath.startsWith(VALID_PREFIX)) {
              throw new Error(`Chemin d'upload invalide`);
            }
            // Track in jobEntry.tmpPaths — deleted only when job.done = true
            jobEntry.tmpPaths.push(tmpPath);
            const name = fileNames[i] || path.basename(uploadId);
            return { name, tmpPath };
          });
          send({ percent: 5, msg: "Fichiers reçus, traitement en cours…" });

        } else if (hasStoragePaths) {
          errorCode = "VID-003";
          const supabase = createAdminClient();
          preDownloadedFiles = new Array(storagePaths.length);
          send({ percent: 0, msg: `Récupération ${storagePaths.length} fichier${storagePaths.length > 1 ? "s" : ""}…` });

          let doneDl = 0;
          await Promise.all(storagePaths.map(async (storagePath, i) => {
            const fileName = fileNames[i] || path.basename(storagePath);
            // Uniquement les fichiers de CE compte : sans ce contrôle, n'importe
            // quel utilisateur connecté pouvait faire traiter (et récupérer) le
            // fichier d'un autre en donnant son chemin.
            if (!storagePath.startsWith(`${usageUserId}/`) || storagePath.includes("..")) {
              throw new Error("Fichier introuvable dans ton espace.");
            }
            const { data, error } = await supabase.storage.from(INPUT_BUCKET).download(storagePath);
            if (error || !data) {
              throw new Error(`Récupération storage échouée : ${error?.message ?? "inconnu"}`);
            }
            const ext     = path.extname(fileName) || ".mp4";
            const tmpPath = path.join(os.tmpdir(), `duup_in_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 8)}${ext}`);
            await fs.writeFile(tmpPath, Buffer.from(await data.arrayBuffer()));
            jobEntry.tmpPaths.push(tmpPath);
            preDownloadedFiles![i] = { name: fileName, tmpPath };
            doneDl++;
            send({ percent: Math.round((doneDl / storagePaths.length) * 8), msg: `Récupération ${doneDl}/${storagePaths.length}…` });
          }));

          await supabase.storage.from(INPUT_BUCKET).remove(storagePaths).catch(() => {});
        }
        const msFetch = Date.now() - tFetch;

        errorCode = "VID-004";
        const hasVolume = !!process.env.OUT_BASE;
        // Chronos par phase — une duplication lente peut l'être à quatre endroits
        // (récupération des sources, ffmpeg, sauvegarde storage, téléchargement
        // navigateur). Sans ces mesures, les logs ne permettent pas de trancher.
        const tProcess = Date.now();
        // Score d'unicité : programmé copie par copie, calculé EN TÂCHE DE FOND
        // (lib/uniqueness). Seulement avec le volume : sans lui, les copies
        // partent dans Supabase et sont effacées du disque avant le calcul.
        const uniqBatch = `dup_${job.id}`;
        const uniqMode = (formData.get("channel") as string) === "advanced" ? "advanced" : "simple";
        const onCopyDone = hasVolume
          ? (c: { sourcePath: string; outPath: string; tempPath: string }) => {
              uniqEnqueued.push(enqueueCopy({
                batchId: uniqBatch, scope: userId, userId: usageUserId, mode: uniqMode,
                sourcePath: c.sourcePath, fileName: path.basename(c.outPath), copyPaths: [c.outPath, c.tempPath],
              }));
            }
          : undefined;
        uniqBatchId = uniqBatch;
        const { channel, outputPaths, skippedCount, rejectedFiles, stopped: jobStopped } = await processVideos(
          formData,
          async (pct, msg) => { send({ percent: 8 + Math.round(pct * 0.91), msg }); },
          dir,
          preDownloadedFiles,
          hasVolume
            ? async (outPath) => {
                job.setDelivered(job.delivered + 1); // déjà chez le client : jamais rendu
                const name = path.basename(outPath);
                send({ fileReady: { name, url: `/api/out/${userId}/${name}` } });
              }
            : undefined,
          jobAbort.signal,
          onCopyDone,
        );
        stopped = jobStopped;
        deliveredCount = outputPaths.length;
        const msProcess = Date.now() - tProcess;

        errorCode = "VID-005";
        const tSave = Date.now();
        if (!hasVolume && (hasStoragePaths || hasDirectUploads) && outputPaths.length > 0) {
          const supabase = createAdminClient();
          await supabase.storage.createBucket(OUTPUT_BUCKET, { public: false, fileSizeLimit: 524288000 }).catch(() => {});
          await supabase.storage.updateBucket(OUTPUT_BUCKET, { public: false, fileSizeLimit: 524288000 }).catch(() => {});

          send({ percent: 99, msg: "Sauvegarde…" });
          await Promise.all(outputPaths.map(async (outPath) => {
            const outName    = path.basename(outPath);
            const storageKey = `${userId}/${outName}`;
            const fileBuffer = await fs.readFile(outPath);
            const { error: uploadError } = await supabase.storage
              .from(OUTPUT_BUCKET)
              .upload(storageKey, fileBuffer, { contentType: "video/mp4", upsert: true });
            if (uploadError) {
              console.error("[duplicate-video] upload error:", uploadError.message, "file:", outName);
              throw new Error(`Sauvegarde échouée — contactez le support. [VID-005]`);
            }
            await fs.unlink(outPath).catch(() => {});
          }));
        }

        console.log(
          `[duplicate-video] job ${jobId ?? "-"} — sources=${msFetch}ms traitement=${msProcess}ms ` +
          `sauvegarde=${Date.now() - tSave}ms copies=${deliveredCount} volume=${hasVolume}`,
        );

        generationSucceeded = true;
        if (stopped) {
          // Explicit Stop: deliver whatever finished before the halt.
          console.log(`[duplicate-video] stopped by user — ${deliveredCount} copy(ies) delivered`);
          send({
            percent: 100,
            msg: deliveredCount > 0 ? `Arrêté — ${deliveredCount} fichier(s) prêt(s)` : "Arrêté",
            done: true,
            stopped: true,
            userId,
            channel,
          });
        } else {
          // Build a single warning combining (a) files rejected at probe stage
          // (corrupted / too long) and (b) per-copy FFmpeg failures during
          // encoding. The user sees one clear message with filenames instead of
          // having to wonder what happened.
          const warningParts: string[] = [];
          if (rejectedFiles.length > 0) {
            warningParts.push(
              `⚠ ${rejectedFiles.length} fichier(s) rejeté(s) avant traitement : ${rejectedFiles.join(", ")}.`
            );
          }
          if (skippedCount > 0) {
            warningParts.push(
              `⚠ ${skippedCount} duplication(s) ont échoué (erreur FFmpeg) — ${outputPaths.length} générée(s) sur ${outputPaths.length + skippedCount} demandée(s).`
            );
          }
          const warning = warningParts.length > 0 ? warningParts.join(" ") : undefined;
          // Gentle 80% heads-up (plans à quota : free/starter/solo) une fois dans la zone 80–99 %.
          const _lim = usageCheck.limit;
          const _newCount = (usageCheck.current ?? 0) + deliveredCount;
          const usageWarning =
            (usageCheck.plan === "free" || usageCheck.plan === "starter" || usageCheck.plan === "solo") &&
            Number.isFinite(_lim) && _lim > 0 && _newCount >= _lim * 0.8 && _newCount < _lim
              ? { current: _newCount, limit: _lim, plan: usageCheck.plan }
              : undefined;
          send({ percent: 100, msg: warning ?? "Terminé ✔", done: true, userId, channel, warning, usageWarning });
        }

      } catch (e: any) {
        // For VID-004 we prefer the specific message from processVideos
        // (which now includes the rejected filename(s)) over the generic
        // "Contactez le support" — the user can act on it directly.
        const rawMsg: string = e?.message ?? "";
        const inputReason = e instanceof VideoInputError ? e.reason : null;
        const specificVid004 =
          errorCode === "VID-004" && rawMsg.startsWith("Aucune vidéo valide");
        // Serveur saturé / source perdue : le fichier n'est PAS en cause, on ne
        // doit surtout pas lui dire « corrompu ».
        const userMsg = inputReason === "busy"
          ? t("errors.video.serverBusy")
          : inputReason === "missing"
          ? t("errors.video.sourceMissing")
          : specificVid004
          ? t("errors.video.noValidVideo")
          : errorCode === "VID-004"
          ? t("errors.video.vid004")
          : errorCode === "VID-005"
          ? t("errors.video.vid005")
          : errorCode === "VID-003"
          ? t("errors.video.vid003")
          : t("errors.video.unexpected");
        console.error(`[duplicate-video] ${errorCode}:`, rawMsg);
        failReason = `[${errorCode}] ${rawMsg || userMsg}`;
        send({ percent: -1, msg: `[${errorCode}] ${userMsg}`, error: true, code: errorCode });
      } finally {
        clearInterval(keepalive);
        // Mark job done BEFORE deleting temp files so any active reconnect
        // streams can flush their remaining buffered events first.
        jobEntry.done = true;
        // Le score d'unicité garde un lien vers chaque source : on attend que
        // ces liens soient posés (quelques ms) avant d'effacer les sources.
        await Promise.allSettled(uniqEnqueued);
        if (uniqBatchId) closeBatch(uniqBatchId);
        // Now safe to delete source temp files
        for (const p of jobEntry.tmpPaths) {
          await fs.unlink(p).catch(() => {});
        }
        // Keep entry in registry for 2 min to handle late reconnects gracefully
        if (jobId) setTimeout(() => jobRegistry.delete(jobId), 120_000);

        // Le quota a été RÉSERVÉ en entier au démarrage : on rend maintenant ce
        // qui n'a pas été produit (fichier rejeté à la sonde, copie en échec,
        // arrêt manuel, ou job entièrement raté). Le user ne paie que le livré.
        if (usageUserId) {
          // Rend (réservé − livré) — une seule fois, même si l'arrêt du serveur
          // a interrompu la tâche entre-temps (le carnet arbitre).
          await job.settle(generationSucceeded ? (stopped ? "stopped" : "done") : "failed", deliveredCount, failReason).catch(console.error);
          // Journal analytique : la quantité LIVRÉE (la réservation, elle, n'écrit
          // rien — sinon un job à moitié raté serait sur-compté dans les stats).
          if (deliveredCount > 0) void logUsageEvent(usageUserId, "videos", deliveredCount, {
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

/** La demande contient-elle des captions / sous-titres (commun ou par vidéo) ? */
function demandeTextes(formData: FormData): boolean {
  if (String(formData.get("textOverlay") || "").trim()) return true;
  try {
    const v = JSON.parse(String(formData.get("textOverlayPerFile") || "[]"));
    return Array.isArray(v) && v.some((x) => x != null);
  } catch { return false; }
}
