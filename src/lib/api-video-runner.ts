// Background runner for API video jobs. Reuses the dashboard's processVideos
// pipeline, then uploads the outputs to durable storage and marks the job done.
//
// Runs in-process (not awaited by the request) — fine on Railway, which keeps a
// long-lived Node process alive after the HTTP response is sent. If the process
// restarts mid-job, reapStaleJobs() (in api-jobs.ts) requeues it — and fails it
// only after MAX_JOB_ATTEMPTS — so it never hangs forever.

import fs from "fs/promises";
import os from "os";
import path from "path";
import { processVideos, VideoInputError, type PreDownloadedFile } from "@/app/dashboard/videos/processVideos";
import { updateJob, requeueJob, MAX_JOB_ATTEMPTS } from "@/lib/api-jobs";
import { saveJobOutput, jobOutputPath } from "@/lib/api-storage";
import { enqueueCopy, closeBatch } from "@/lib/uniqueness/queue";
import { logUsageEvent } from "@/lib/usage";
import type { AdvancedRanges } from "@/lib/api-video-jobs";

export type VideoJobOpts = {
  jobId: string;
  jobParams: Record<string, unknown>;
  userId: string;
  srcName: string;
  srcTmpPath: string;
  count: number;
  packs: string;
  country?: string;
  iphoneMeta?: boolean;
  removeAiDetection?: boolean;
  mode?: "simple" | "advanced";
  advancedRanges?: AdvancedRanges;
};

export async function runVideoDuplicateJob(opts: VideoJobOpts): Promise<void> {
  const { jobId, jobParams, userId, srcName, srcTmpPath, count, packs, country, iphoneMeta, removeAiDetection } = opts;
  const mode = opts.mode === "advanced" ? "advanced" : "simple";
  const workDir = path.join(os.tmpdir(), `api_job_${jobId}`);
  // Garde la source tant que le job peut encore être réessayé.
  let keepSource = false;
  // Battement de cœur : un job qui ATTEND son créneau d'encodage n'écrit aucune
  // progression. Sans ce signe de vie, reapStaleJobs (20 min sans nouvelles) le
  // prendrait pour un job mort et le relancerait en double.
  const heartbeat = setInterval(() => { updateJob(jobId, {}).catch(() => {}); }, 60_000);

  try {
    await updateJob(jobId, { status: "processing", progress: 1, message: "Starting…" });
    await fs.mkdir(workDir, { recursive: true });

    // Drive processVideos via a synthetic FormData (same fields as the dashboard
    // page, simple or advanced). The source is passed as a pre-downloaded file
    // so no session/upload step is needed.
    const fd = new FormData();
    fd.append("channel", mode);
    fd.append("mode", mode);
    fd.append("count", String(count));
    if (mode === "advanced") fd.append("advancedRanges", JSON.stringify(opts.advancedRanges ?? {}));
    else fd.append("packs", packs);
    fd.append("singles", "{}");
    if (country) fd.append("country", country);
    if (iphoneMeta) fd.append("iphoneMeta", "1");
    if (removeAiDetection) fd.append("removeAiDetection", "1");

    let lastPct = 0;
    const onProgress = async (pct: number, msg: string) => {
      // Throttle DB writes: only on a ≥5% jump. Cap at 99 until upload is done.
      if (pct - lastPct >= 5) {
        lastPct = pct;
        await updateJob(jobId, { progress: Math.min(99, pct), message: msg }).catch(() => {});
      }
    };

    const pre: PreDownloadedFile[] = [{ name: srcName, tmpPath: srcTmpPath }];
    const res = await processVideos(fd, onProgress, workDir, pre);

    if (!res.outputPaths.length) {
      throw new Error(res.rejectedFiles.length ? res.rejectedFiles.join("; ") : "No valid output was produced.");
    }

    await updateJob(jobId, { progress: 99, message: "Saving results…" });
    const files: { name: string; bytes: number }[] = [];
    for (const p of res.outputPaths) {
      const buf = await fs.readFile(p);
      const saved = await saveJobOutput(userId, jobId, path.basename(p), buf);
      files.push(saved);
      // Score d'unicité en tâche de fond : la copie est relue depuis son
      // emplacement définitif ; la source est liée avant d'être effacée.
      await enqueueCopy({
        batchId: `api_${jobId}`, scope: `api:${jobId}`, userId, mode: "api",
        sourcePath: srcTmpPath, fileName: saved.name, copyPaths: [jobOutputPath(userId, jobId, saved.name)],
      });
    }
    closeBatch(`api_${jobId}`);

    // Store filenames only — the poll endpoint builds the download URLs (so they
    // always carry the correct request origin).
    await updateJob(jobId, { status: "completed", progress: 100, message: "Done", result: { files } });
    // Journal d'usage (dashboard, analytics) : les duplications API n'y
    // apparaissaient pas du tout.
    void logUsageEvent(userId, "videos", files.length, { origin: "api", label: srcName });
  } catch (e: any) {
    // Serveur saturé : le fichier est valide, seul le moment est mauvais. On
    // remet le job en file avec un délai croissant (1, 3, 6 min) au lieu de
    // renvoyer une erreur au client.
    const attempts = Number(jobParams.attempts ?? 0) + 1;
    if (e instanceof VideoInputError && e.reason === "busy" && attempts < MAX_JOB_ATTEMPTS) {
      const delayMs = [60_000, 180_000, 360_000][attempts - 1] ?? 360_000;
      console.warn(`[api-video-runner] job ${jobId}: server busy, requeued (attempt ${attempts}/${MAX_JOB_ATTEMPTS - 1}) in ${delayMs / 1000}s`);
      keepSource = true;
      await requeueJob({ id: jobId, params: jobParams }, delayMs, "Server busy — retrying automatically shortly.").catch(() => {
        keepSource = false;
      });
      if (keepSource) return;
    }
    console.error(`[api-video-runner] job ${jobId} failed:`, e?.message);
    await updateJob(jobId, { status: "failed", error: (e?.message || "Processing failed.").slice(0, 500) }).catch(() => {});
  } finally {
    clearInterval(heartbeat);
    if (!keepSource) await fs.unlink(srcTmpPath).catch(() => {});
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}
