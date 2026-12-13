"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useTranslation } from "@/lib/i18n/context";
import { createClient } from "@/lib/supabase/client";
import JSZip from "jszip";
import { Badge, Button } from "@/components/ui";
import {
  subscribe as subscribeJobs,
  snapshot as jobsSnapshot,
  removeJob,
  type Job,
} from "../videos/jobStore";
import {
  subscribeNotifications,
  notificationsSnapshot,
  pushNotification,
  dismissNotification,
  clearNotifications,
  markAllNotificationsRead,
  bindNotificationsUser,
  SESSION_START,
  type AppNotification,
} from "./notificationStore";

async function downloadAllAsZip(files: { name: string; url: string }[], label: string) {
  const zip = new JSZip();
  await Promise.all(
    files.map(async (f) => {
      const res = await fetch(f.url);
      zip.file(f.name, await res.blob());
    }),
  );
  const content = await zip.generateAsync({ type: "blob" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(content);
  a.download = `DuupFlow_${label}_${Date.now()}.zip`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function NotifCard({ n }: { n: AppNotification }) {
  const { t } = useTranslation();
  const [zipping, setZipping] = useState(false);
  const tone =
    n.kind === "success"
      ? "border-success/25 bg-success/[0.07]"
      : n.kind === "error"
      ? "border-danger/25 bg-danger/[0.07]"
      : "border-line bg-surface";
  const icon = n.kind === "success" ? "✓" : n.kind === "error" ? "✗" : "•";

  if (n.source === "fastEdit") return <FastEditCard n={n} />;

  const head = (
    <>
      {/* Corps en 13 px, comme le reste du dashboard. À 11 px sur une police
          déjà fine, une notification se devine plus qu'elle ne se lit. */}
      <p className="text-sm font-semibold leading-snug text-ink">
        <span className="mr-1">{icon}</span>
        {n.title}
      </p>
      {n.body && <p className="mt-1 whitespace-pre-line text-sm font-normal leading-relaxed text-ink-muted">{n.body}</p>}
      {n.href && (
        <span className="mt-2 inline-block text-xs font-semibold text-primary group-hover:underline">
          {t("dashboard.notif.discover")}
        </span>
      )}
    </>
  );

  return (
    <div className={`rounded-card border px-3.5 py-3 ${tone}`}>
      <div className="flex items-start justify-between gap-2">
        {n.href ? (
          <a href={n.href} className="group min-w-0 flex-1 block">
            {head}
          </a>
        ) : (
          <div className="min-w-0 flex-1">{head}</div>
        )}
        <Button
          variant="secondary"
          iconOnly
          onClick={() => dismissNotification(n.id)}
          className="shrink-0"
          title={t("dashboard.videosCommon.close")}
          aria-label={t("dashboard.videosCommon.close")}
        >
          ✕
        </Button>
      </div>
      {n.files && n.files.length > 0 && (
        <Button
          fullWidth
          loading={zipping}
          onClick={async () => {
            setZipping(true);
            try { await downloadAllAsZip(n.files!, "videos"); } finally { setZipping(false); }
          }}
          className="mt-2.5"
        >
          {zipping ? t("dashboard.videosCommon.preparingZip") : <>↓ {t("dashboard.videosCommon.downloadAll", { count: n.files.length })}</>}
        </Button>
      )}
    </div>
  );
}

/** Éclair de Fast Edit (le même que la barre latérale). */
const Bolt = ({ className = "h-5 w-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />
  </svg>
);

/** « Il y a 5 min » — assez précis pour une cloche. */
function since(t: (k: string, v?: Record<string, string | number>) => string, at: number) {
  const m = Math.max(0, Math.round((Date.now() - at) / 60000));
  if (m < 1) return t("dashboard.notif.justNow");
  if (m < 60) return t("dashboard.notif.minAgo", { n: m });
  const h = Math.round(m / 60);
  return h < 24 ? t("dashboard.notif.hourAgo", { n: h }) : t("dashboard.notif.dayAgo", { n: Math.round(h / 24) });
}

/** Carte Fast Edit (nouveau template public) : pastille + icône + bouton, pour
 *  ne pas se confondre avec les fins de duplication. */
function FastEditCard({ n }: { n: AppNotification }) {
  const { t } = useTranslation();
  return (
    <div className={`relative overflow-hidden rounded-card border border-primary/25 bg-primary/5 ${n.read ? "" : "shadow-1"}`}>
      <span className="absolute inset-y-0 left-0 w-1 bg-primary" aria-hidden />
      <div className="flex items-start gap-3 py-3 pl-4 pr-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-control bg-primary text-white shadow-1"><Bolt /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="primary">Fast Edit</Badge>
            <span className="text-xs text-ink-muted">· {since(t, n.createdAt)}</span>
          </div>
          <p className="mt-1.5 truncate text-sm font-semibold text-ink" title={n.title}>{n.title}</p>
          {n.body && <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">{n.body}</p>}
          {n.href && <Button href={n.href} variant="secondary" className="mt-2.5">{t("dashboard.notif.seeTemplate")}</Button>}
        </div>
        <Button variant="secondary" iconOnly onClick={() => dismissNotification(n.id)} className="shrink-0"
          title={t("dashboard.videosCommon.close")} aria-label={t("dashboard.videosCommon.close")}>✕</Button>
      </div>
    </div>
  );
}

const DEFAULT_TOAST_MS = 5000;

// A transient toast that pops out near the bell, then hides itself after its
// duration. The underlying notification still lives in the panel if persistent.
function ToastItem({ n, onOpen }: { n: AppNotification; onOpen: () => void }) {
  // Notifications restored from a previous session live only in the panel — they
  // must not re-pop as toasts on every reload.
  const isFresh = n.createdAt >= SESSION_START;
  const [visible, setVisible] = useState(isFresh);
  useEffect(() => {
    if (!isFresh) return;
    const t = setTimeout(() => setVisible(false), n.duration ?? DEFAULT_TOAST_MS);
    return () => clearTimeout(t);
  }, [isFresh, n.duration]);
  if (!visible) return null;
  if (n.source === "fastEdit") {
    // Toast Fast Edit : carte claire à pastille, pas le bandeau bleu générique.
    const body = (
      <span className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-control bg-primary text-white"><Bolt className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5"><Badge variant="primary">Fast Edit</Badge></span>
          <span className="mt-1 block truncate text-sm font-semibold text-ink">{n.title}</span>
          {n.body && <span className="mt-0.5 block text-xs leading-snug text-ink-muted">{n.body}</span>}
        </span>
      </span>
    );
    const cls = "pointer-events-auto block w-full overflow-hidden rounded-card border border-primary/30 border-l-4 border-l-primary bg-surface px-3 py-2.5 text-left shadow-2 transition hover:bg-subtle";
    return n.href ? <a href={n.href} className={cls}>{body}</a> : <button type="button" onClick={onOpen} className={cls}>{body}</button>;
  }
  const tone =
    n.kind === "success" ? "border-success/30 bg-success/90"
    : n.kind === "error" ? "border-danger/30 bg-danger/90"
    : "border-primary/30 bg-primary/90";
  const icon = n.kind === "success" ? "✓" : n.kind === "error" ? "✗" : "↪";
  const inner = (
    <>
      <p className="text-sm font-semibold leading-snug"><span className="mr-1">{icon}</span>{n.title}</p>
      {n.body && <p className="mt-1 text-sm font-normal leading-relaxed text-white/85">{n.body}</p>}
    </>
  );
  const cls = `pointer-events-auto block w-full text-left rounded-card border px-3 py-2 text-white shadow-2 backdrop-blur-md transition ${tone}`;
  // href toasts navigate on click (full nav so it can't be cancelled); the rest
  // just open the bell panel.
  return n.href ? (
    <a href={n.href} className={cls}>{inner}</a>
  ) : (
    <button type="button" onClick={onOpen} className={cls}>{inner}</button>
  );
}

export default function NotificationBell() {
  const notifs = useSyncExternalStore(subscribeNotifications, notificationsSnapshot, () => []);
  const jobs = useSyncExternalStore(subscribeJobs, jobsSnapshot, () => []);
  const [open, setOpen] = useState(false);
  const { t } = useTranslation();
  const router = useRouter();

  // Scope the notification store to the signed-in user so a fresh account on
  // this browser never inherits a previous user's notifications.
  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      if (!cancelled) bindNotificationsUser(data.user?.id ?? null);
    });
    return () => { cancelled = true; };
  }, []);

  // ── Bridge: turn finished/failed/stopped jobs into bell notifications ───────
  // Live RUNNING progress stays on the page (GlobalVideoProgress); only the
  // terminal transitions become notifications here, then the job is dropped.
  const seenRef = useRef<Map<string, Job["status"]>>(new Map());
  useEffect(() => {
    let needsRefresh = false;
    for (const job of jobs) {
      const prev = seenRef.current.get(job.id);
      if (job.status === prev) continue;
      seenRef.current.set(job.id, job.status);
      if (job.status === "done") {
        const n = job.completedFiles.length;
        // Body is derived from STATUS, never from job.msg — that field can carry
        // a raw French SSE message from the server (evt.warning / evt.msg), which
        // would leak to English users. We show the localized file-count instead,
        // or the generic "done" line when no count is available.
        pushNotification({
          kind: "success",
          title: t("dashboard.videosCommon.doneTitle"),
          body: n > 0 ? t("dashboard.videosCommon.filesReady", { count: n }) : t("dashboard.notif.doneGeneric"),
          files: job.completedFiles.length ? job.completedFiles : undefined,
        });
        removeJob(job.id);
        needsRefresh = true;
      } else if (job.status === "error") {
        // Do NOT surface job.errorMsg / job.msg — those are raw server SSE
        // strings (French). Show a localized, status-derived error body instead.
        pushNotification({ kind: "error", title: t("dashboard.videosCommon.failTitle"), body: t("dashboard.notif.errorBody") });
        removeJob(job.id);
        needsRefresh = true;
      } else if (job.status === "stopped") {
        pushNotification({
          kind: "info",
          title: t("dashboard.videosCommon.stoppedTitle"),
          body: job.completedFiles.length ? t("dashboard.videosCommon.alreadyReadyShort", { count: job.completedFiles.length }) : undefined,
          files: job.completedFiles.length ? job.completedFiles : undefined,
        });
        removeJob(job.id);
        needsRefresh = true;
      }
    }
    const ids = new Set(jobs.map((j) => j.id));
    for (const id of Array.from(seenRef.current.keys())) if (!ids.has(id)) seenRef.current.delete(id);
    // A finished job just renamed its outputs into place — refresh the page's
    // server-rendered "Videos générées" list (esp. after a resume, where the
    // form's own refresh never runs).
    if (needsRefresh) router.refresh();
  }, [jobs, router, t]);

  const anyRunning = jobs.some((j) => j.status === "running");
  const unread = notifs.filter((n) => !n.read).length;

  const toggle = () => {
    setOpen((o) => {
      if (!o) markAllNotificationsRead();
      return !o;
    });
  };

  return (
    <>
      {/* Bell — just above the chat bubble (which sits at bottom-5 right-5) */}
      <div className="duup-floating fixed bottom-20 right-5 z-50">
      <Button
        variant="secondary"
        iconOnly
        onClick={toggle}
        aria-label={t("dashboard.videosCommon.notifTitle")}
        className={`rounded-full shadow-2 ${anyRunning ? "ring-2 ring-primary/50 animate-pulse" : ""}`}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      </Button>
      {/* Pastille HORS du bouton : le bouton coupe ce qui dépasse (overflow-hidden),
          elle était rognée à droite. */}
      {unread > 0 && (
        <span className="pointer-events-none absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-pill bg-danger px-1 text-xs font-bold leading-none text-white ring-2 ring-surface">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
      </div>

      {/* Transient toasts popping out of the bell (hidden while the panel is open) */}
      {!open && (
        <div className="fixed bottom-36 right-5 z-50 w-72 flex flex-col-reverse gap-2 pointer-events-none">
          {notifs.map((n) => <ToastItem key={n.id} n={n} onOpen={() => setOpen(true)} />)}
        </div>
      )}

      {open && (
        <div className="duup-floating fixed bottom-36 right-5 z-50 w-80 max-h-[28rem] rounded-card bg-surface backdrop-blur-2xl border border-line flex flex-col overflow-hidden shadow-2">
          <div className="flex items-center justify-between px-4 py-3 border-b border-line">
            <span className="text-sm font-medium text-ink-muted">{t("dashboard.videosCommon.notifTitle")}</span>
            <div className="flex items-center gap-2">
              {notifs.length > 0 && (
                <button onClick={clearNotifications} className="text-xs text-ink-muted hover:text-ink transition">{t("dashboard.videosCommon.clearAll")}</button>
              )}
              <Button variant="secondary" iconOnly onClick={() => setOpen(false)} title={t("dashboard.videosCommon.close")} aria-label={t("dashboard.videosCommon.close")}>✕</Button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {notifs.length === 0 && (
              <p className="px-2 py-8 text-center text-sm text-ink-muted">{t("dashboard.videosCommon.noNotifs")}</p>
            )}
            {notifs.map((n) => <NotifCard key={n.id} n={n} />)}
          </div>
        </div>
      )}
    </>
  );
}
