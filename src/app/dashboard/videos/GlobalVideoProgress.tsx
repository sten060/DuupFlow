"use client";

import { useSyncExternalStore, useState, useEffect } from "react";
import { subscribe, snapshot, removeJob, stopJob, Job } from "./jobStore";
import { loadActiveJobs, reattachJob } from "./videoJobResume";
import { loadActiveImageJobs, reattachImageJob } from "../images/imageJobResume";
import { useTranslation } from "@/lib/i18n/context";
import JSZip from "jszip";
import { Button } from "@/components/ui";

async function downloadAllAsZip(files: { name: string; url: string }[], label: string) {
  const zip = new JSZip();
  await Promise.all(
    files.map(async (f) => {
      const res = await fetch(f.url);
      const blob = await res.blob();
      zip.file(f.name, blob);
    })
  );
  const content = await zip.generateAsync({ type: "blob" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(content);
  a.download = `DuupFlow_${label}_${Date.now()}.zip`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function JobBadge({ job }: { job: Job }) {
  const { t } = useTranslation();
  const isError   = job.status === "error";
  const isDone    = job.status === "done";
  const isStopped = job.status === "stopped";
  const isRunning = job.status === "running";
  const hasFiles  = job.completedFiles.length > 0;
  const [zipping, setZipping] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [exiting, setExiting] = useState(false);
  const [paused, setPaused] = useState(false);
  const terminal = isDone || isError || isStopped;
  // An error badge that carries partial results must NOT auto-vanish — the user
  // needs time to download the copies that succeeded and see which ones to redo.
  const keepOpen = isError && hasFiles;

  // Auto-dismiss terminal badges (done / error / stopped) after 6s with a
  // smooth fade. Running jobs stay until they finish. Hovering pauses the
  // timer so the download buttons stay reachable.
  useEffect(() => {
    if (!terminal || paused || exiting || keepOpen) return;
    const tmr = setTimeout(() => setExiting(true), 5000);
    return () => clearTimeout(tmr);
  }, [terminal, paused, exiting, keepOpen]);

  // Once fading out, drop the job from the store after the transition ends.
  useEffect(() => {
    if (!exiting) return;
    const tmr = setTimeout(() => removeJob(job.id), 320);
    return () => clearTimeout(tmr);
  }, [exiting, job.id]);

  const typeLabel =
    job.type === "image"
      ? t("vid.badge.images")
      : job.channel === "simple"
      ? t("vid.badge.videoSimple")
      : t("vid.badge.videoAdvanced");

  const statusIcon = isDone ? " ✓" : isError ? " ✗" : isStopped ? " ■" : "";

  const toggleOne = (url: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });
  };

  const allSelected =
    hasFiles && selected.size === job.completedFiles.length;

  const toggleAll = () => {
    setSelected((prev) =>
      prev.size === job.completedFiles.length
        ? new Set()
        : new Set(job.completedFiles.map((f) => f.url)),
    );
  };

  const handleDownloadAll = async () => {
    setZipping(true);
    try {
      await downloadAllAsZip(job.completedFiles, typeLabel.replace(/\s/g, "_"));
    } finally {
      setZipping(false);
    }
  };

  const handleDownloadSelection = async () => {
    setZipping(true);
    try {
      const list = job.completedFiles.filter((f) => selected.has(f.url));
      await downloadAllAsZip(list, typeLabel.replace(/\s/g, "_") + "_selection");
    } finally {
      setZipping(false);
    }
  };

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={[
        "rounded-card border px-3 py-2 text-xs",
        "bg-surface shadow-2",
        "min-w-[220px] max-w-[300px] transition-all duration-300 ease-out",
        exiting ? "opacity-0 translate-x-3" : "opacity-100 translate-x-0",
        isError
          ? "border-danger/40"
          : isDone
          ? "border-success/40"
          : isStopped
          ? "border-warning/40"
          : "border-primary/30",
      ].join(" ")}
    >
      {/* Header row */}
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="font-semibold text-ink">
          {typeLabel}{statusIcon}
        </span>
        <div className="flex items-center gap-1">
          {isRunning && (
            <Button
              variant="secondary"
              onClick={() => stopJob(job.id)}
              className="text-danger"
              title={t("vid.badge.stopTitle")}
            >
              ■ {t("vid.badge.stop")}
            </Button>
          )}
          <Button
            variant="secondary"
            iconOnly
            onClick={() => setExiting(true)}
            title={t("vid.badge.close")}
            aria-label={t("vid.badge.close")}
          >
            ×
          </Button>
        </div>
      </div>

      {/* Progress bar — only while running */}
      {isRunning && (
        <div className="mb-1 h-1.5 w-full overflow-hidden rounded-full bg-subtle">
          <div
            className="h-1.5 rounded-full bg-primary transition-[width] duration-200"
            style={{ width: `${Math.max(0, Math.min(100, job.progress))}%` }}
          />
        </div>
      )}

      {/* Status message */}
      <p
        className={[
          "truncate text-xs",
          isError   ? "text-danger"
          : isDone  ? "text-success"
          : isStopped ? "text-warning"
          : "text-ink-muted",
        ].join(" ")}
      >
        {isError
          ? job.errorMsg || t("vid.badge.error")
          : isDone
          ? t("vid.badge.done", { count: job.completedFiles.length })
          : isStopped
          ? job.msg
          : job.msg || `${job.progress}%`}
      </p>

      {/* Completed files list — shown when stopped, done, OR errored with partial results */}
      {hasFiles && (isStopped || isDone || isError) && (
        <div className="mt-2 space-y-1">
          {isError && (
            <p className="text-xs leading-snug text-success/90">
              ✓ {t("vid.badge.partialSuccess", { count: job.completedFiles.length })}
            </p>
          )}
          {/* Download selection (visible only when something is selected) */}
          {selected.size > 0 && (
            <Button
              variant="secondary"
              fullWidth
              onClick={handleDownloadSelection}
              loading={zipping}
            >
              {zipping ? (
                t("vid.zip.preparing")
              ) : (
                <>↓ {t("common.downloadSelection", { count: String(selected.size) })}</>
              )}
            </Button>
          )}

          {/* Download all as ZIP */}
          <Button
            fullWidth
            onClick={handleDownloadAll}
            loading={zipping}
          >
            {zipping ? (
              t("vid.zip.preparing")
            ) : (
              <>↓ {t("vid.zip.downloadAll", { count: job.completedFiles.length })}</>
            )}
          </Button>

          {/* Individual file rows with selection */}
          <div className="space-y-1 max-h-36 overflow-y-auto rounded-field border border-line bg-surface p-1">
            <label className="flex items-center gap-1.5 px-2 py-1 text-xs text-ink-muted hover:bg-subtle cursor-pointer rounded-field">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleAll}
                className="h-3 w-3 accent-primary"
              />
              <span>{allSelected ? t("common.deselectAll") : t("common.selectAll")}</span>
            </label>
            {job.completedFiles.map((f, i) => (
              <div
                key={i}
                className="flex items-center gap-1.5 rounded-field px-2 py-1 text-xs bg-subtle hover:bg-line text-ink-muted transition"
              >
                <input
                  type="checkbox"
                  checked={selected.has(f.url)}
                  onChange={() => toggleOne(f.url)}
                  onClick={(e) => e.stopPropagation()}
                  className="h-3 w-3 accent-primary shrink-0"
                  aria-label={f.name}
                />
                <a
                  href={f.url}
                  download={f.name}
                  className="flex items-center gap-1.5 flex-1 min-w-0 truncate"
                >
                  <span className="shrink-0 text-success">↓</span>
                  <span className="truncate">{f.name}</span>
                </a>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Floating overlay showing all active/recent video and image processing jobs.
 * Lives in the dashboard layout so it persists across page navigation.
 */
export default function GlobalVideoProgress() {
  const { t } = useTranslation();
  const jobs = useSyncExternalStore(subscribe, snapshot, () => []);

  // On (re)load, resume tracking any video job that was in flight — its encode
  // kept running on the server even if the user reloaded or fully left the page.
  useEffect(() => {
    const strings = {
      resuming: t("dashboard.videosCommon.resuming"),
      finished: t("dashboard.videosCommon.finished"),
      errorGeneric: t("dashboard.videosCommon.errorGeneric"),
    };
    for (const j of loadActiveJobs()) void reattachJob(j.jobId, j.channel, strings);
    for (const j of loadActiveImageJobs()) void reattachImageJob(j.jobId, strings);
  }, [t]);

  // Only LIVE progress stays on the page (bottom-right, left of the chat bubble).
  // Terminal states (done / error / stopped) become entries in the notification
  // bell instead — see NotificationBell + its job→notification bridge.
  const running = jobs.filter((j) => j.status === "running");
  if (running.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-24 z-50 flex flex-col gap-2">
      {running.map((job) => (
        <JobBadge key={job.id} job={job} />
      ))}
    </div>
  );
}
