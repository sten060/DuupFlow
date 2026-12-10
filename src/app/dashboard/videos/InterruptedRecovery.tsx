"use client";

import { useSyncExternalStore } from "react";
import { subscribe, snapshot, removeJob } from "./jobStore";
import { removeActiveJob } from "./videoJobResume";
import { useTranslation } from "@/lib/i18n/context";
import { Button } from "@/components/ui";

/**
 * Shown when a duplication's live connection drops and the 3 auto-reconnects all
 * fail. The encode keeps running on the server, so this is recoverable: the copies
 * already finished are downloadable here, and "Reprendre" reconnects (via reload →
 * the existing auto-resume) to finish the rest. "Annuler" just dismisses.
 */
export default function InterruptedRecovery({
  jobId,
  onDismiss,
}: {
  jobId: string;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();
  const jobs = useSyncExternalStore(subscribe, snapshot, () => []);
  const job = jobs.find((j) => j.id === jobId);
  const files = job?.completedFiles ?? [];

  return (
    <div className="mt-3 rounded-card border border-warning/30 bg-warning/[0.06] p-4 space-y-3">
      <div>
        <p className="text-sm font-semibold text-warning">{t("dashboard.videosCommon.interruptedTitle")}</p>
        <p className="mt-0.5 text-xs text-ink-muted">{t("dashboard.videosCommon.interruptedBody")}</p>
      </div>

      {files.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs text-success/90">✓ {t("dashboard.videosCommon.alreadyReady", { count: files.length })}</p>
          <div className="max-h-32 overflow-y-auto rounded-field border border-line bg-surface p-1 space-y-1">
            {files.map((f, i) => (
              <a
                key={i}
                href={f.url}
                download={f.name}
                className="flex items-center gap-1.5 rounded-field px-2 py-1 text-xs bg-subtle hover:bg-line text-ink-muted transition"
              >
                <span className="shrink-0 text-success">↓</span>
                <span className="truncate">{f.name}</span>
              </a>
            ))}
          </div>
        </div>
      )}

      <div className="flex gap-2">
        <Button
          className="flex-1"
          onClick={() => window.location.reload()}
        >
          {t("dashboard.videosCommon.resumeRest")}
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            removeActiveJob(jobId);
            removeJob(jobId);
            onDismiss();
          }}
        >
          {t("dashboard.videosCommon.cancel")}
        </Button>
      </div>
    </div>
  );
}
