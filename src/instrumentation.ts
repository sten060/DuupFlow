// Next.js instrumentation hook — runs once when the Node.js server starts.
// We use it to pre-warm the FFmpeg binary so the first video request never
// has to wait for binary resolution or download.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getFFmpegBin } = await import(
      "@/app/dashboard/videos/processVideos"
    );
    getFFmpegBin().catch((err: unknown) => {
      // Non-fatal: the route handler will retry and surface any error to the user.
      console.warn("[instrumentation] FFmpeg pre-warm failed:", err);
    });

    // Start the API job worker — polls api_jobs for queued async jobs (video).
    // ⚠️ PRODUCTION UNIQUEMENT. Un `next dev` local pointe sur la MÊME base : son
    // worker volait les jobs vidéo des vrais clients et les faisait échouer (le
    // fichier source est sur le serveur de prod, pas sur le Mac). Pour tester le
    // worker en local, contre une base de test : API_WORKER=1.
    if (process.env.NODE_ENV === "production" || process.env.API_WORKER === "1") {
      const { startApiWorker } = await import("@/lib/api-worker");
      startApiWorker();
    } else {
      console.log("[api-worker] désactivé hors production (API_WORKER=1 pour forcer)");
    }

    liftRequestTimeout();

    // Carnet des tâches longues (lib/job-journal) : arrêt propre sur SIGTERM
    // (mise à jour Railway) + reprise des tâches orphelines (quota non livré
    // rendu, client prévenu). Production uniquement — un `next dev` local
    // partage la même base (JOB_JOURNAL=1 pour forcer en local).
    if (process.env.NODE_ENV === "production" || process.env.JOB_JOURNAL === "1") {
      const { startJobJournal } = await import("@/lib/job-journal");
      startJobJournal({ sweep: true });
    }

    // Ménage du disque (toutes les 6 h) + veilleur qui envoie un email quand
    // ça va mal (échecs en rafale, disque plein, file saturée). Prod uniquement.
    if (process.env.NODE_ENV === "production" || process.env.JANITOR === "1") {
      const { startJanitor } = await import("@/lib/janitor");
      startJanitor();
    }
    if (process.env.NODE_ENV === "production" || process.env.ALERTS === "1") {
      const { startAlerts } = await import("@/lib/alerts");
      startAlerts();
    }

    // Plafond des fils de sharp (libvips) pour TOUT le serveur, dès le boot.
    // Avant, il n'était posé qu'au premier import du limiteur d'images : les
    // modules qui importaient sharp directement ouvraient un fil par cœur vu.
    await import("@/lib/imageProcessingLimiter").catch((err: unknown) => {
      console.warn("[instrumentation] plafond sharp non appliqué :", err);
    });

    // One-off ffmpeg speed self-test (logs `[ffmpeg][selftest] …`), delayed so it
    // never competes with the boot itself. FFMPEG_SELFTEST=0 disables it.
    const delay = parseInt(process.env.FFMPEG_SELFTEST_DELAY_MS ?? "60000", 10);
    setTimeout(() => {
      import("@/lib/ffmpeg-selftest").then((m) => m.runFFmpegSelfTest()).catch(() => {});
    }, delay);

    // IndexNow : après chaque mise en ligne, signale à Bing les pages dont le
    // contenu a changé. Prod uniquement (un `next dev` ne doit rien envoyer),
    // 2 min après le boot pour ne pas le ralentir. INDEXNOW=0 désactive.
    if (process.env.NODE_ENV === "production" && process.env.INDEXNOW !== "0") {
      setTimeout(() => {
        import("@/lib/indexnow-sync")
          .then((m) => m.syncIndexNow())
          .catch((err: unknown) => console.warn("[indexnow] échec :", err));
      }, 120_000);
    }
  }
}

// Node's http server gives a request 5 min (requestTimeout = 300 000 ms) to be
// received IN FULL, and `next start` never changes it. A multi-GB upload on an
// ordinary connection takes longer → Node drops the socket mid-upload, Railway's
// proxy answers 502 and the app logs nothing. Raise it above Railway's own
// 15-min edge cap so the platform limit is the only one left. `next start` gives
// no hook on its server, so we find it among the process's listening handles
// (retried: the server may not be listening yet when register() runs).
const REQUEST_TIMEOUT_MS = 20 * 60 * 1000;
function liftRequestTimeout(attempt = 0) {
  const handles: unknown[] = (process as any)._getActiveHandles?.() ?? [];
  let patched = 0;
  for (const h of handles) {
    const s = h as { requestTimeout?: number; listening?: boolean };
    if (s && typeof s.requestTimeout === "number" && s.listening && s.requestTimeout !== REQUEST_TIMEOUT_MS) {
      s.requestTimeout = REQUEST_TIMEOUT_MS;
      patched++;
    }
  }
  if (patched) console.log(`[instrumentation] http requestTimeout → ${REQUEST_TIMEOUT_MS / 60000} min (${patched} server(s))`);
  else if (attempt < 10) setTimeout(() => liftRequestTimeout(attempt + 1), 1000);
  else console.warn("[instrumentation] http server not found — uploads stay capped at 5 min by Node");
}
