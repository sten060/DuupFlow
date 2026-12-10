"use client";

// Importateur de compte — UI complète :
//   1. coller le lien du compte + fenêtre → lancer le scan
//   2. poll du scan → grille classée des meilleures vidéos
//   3. cocher → télécharger (voie 2) → poll → résultats
//
// Aucune logique métier ici : tout passe par /api/account/*. Les types viennent
// de lib/account/types (sans import Node → sûrs côté client).

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useDrivePicker } from "../components/useDrivePicker";
import { putHandoff } from "@/lib/account/handoff";
import { clearScrape, loadScrape, remainingMs, saveScrape } from "@/lib/account/persist";
import { parseAccountUrl } from "@/lib/account/types";
import { scrapeCostCents, formatTokens } from "@/lib/tokens";
import type {
  AccountDownloadSnapshot,
  AccountScanSnapshot,
  ScoredVideo,
} from "@/lib/account/types";
import { usePlanGate } from "../components/PlanGate";
import { useTranslation } from "@/lib/i18n/context";

import { ModuleHelp } from "../components/ModuleHelp";
import { Badge, Button, Input, Select, buttonClasses, cardClasses } from "@/components/ui";
// label = clé i18n (dashboard.importer.win*)
const WINDOWS = [
  { days: 7, label: "win7" },
  { days: 30, label: "win30" },
  { days: 90, label: "win90" },
  { days: 365, label: "win365" },
];

// Combien de vidéos l'utilisateur veut récupérer. Choix OBLIGATOIRE : il définit
// la pré-sélection et plafonne le téléchargement (chaque vidéo TikTok = 1 run
// Apify facturé). N'influence PAS le coût du scan — c'est la fenêtre qui le pilote.
const COUNTS = [1, 2, 3, 5, 10];

// 92_100_000 → "92,1 M"
function fmtCount(n: number | null): string {
  if (n === null || n === undefined) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(".0", "").replace(".", ",")} M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(".0", "").replace(".", ",")} k`;
  return String(n);
}

async function postJSON<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Erreur ${res.status}`);
  return data as T;
}

export default function ImportClient() {
  const { t } = useTranslation();
  const [url, setUrl] = useState("");
  const [windowDays, setWindowDays] = useState(30);
  const [topCount, setTopCount] = useState(2);
  const [showAll, setShowAll] = useState(false);

  const [scan, setScan] = useState<AccountScanSnapshot | null>(null);
  const [scanErr, setScanErr] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const [download, setDownload] = useState<AccountDownloadSnapshot | null>(null);
  const [downloadErr, setDownloadErr] = useState<string | null>(null);

  // Choix simple/avancé avant l'envoi vers la duplication.
  const [askDuplicate, setAskDuplicate] = useState(false);
  // Déroulé d'une action "récupérer + envoyer" : l'utilisateur ne clique plus
  // sur « Télécharger » — le téléchargement est déclenché par la destination.
  const [action, setAction] = useState<{
    phase: "downloading" | "sending" | "done" | "error";
    target: "drive" | "duplication";
    message: string;
  } | null>(null);
  const { saveToDrive, configured: driveReady } = useDrivePicker();
  // Fraîcheur du scrape restauré (compte à rebours avant expiration à 1 h).
  const [expiresInMin, setExpiresInMin] = useState<number | null>(null);

  // Solde de tokens (affiché en haut à droite), rafraîchi après chaque débit.
  const [balanceCents, setBalanceCents] = useState<number | null>(null);
  const refreshBalance = useCallback(async () => {
    try {
      const r = await fetch("/api/tokens", { cache: "no-store" });
      if (r.ok) setBalanceCents((await r.json()).balanceCents ?? 0);
    } catch { /* transitoire */ }
  }, []);
  useEffect(() => { void refreshBalance(); }, [refreshBalance]);

  const router = useRouter();
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const dlPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Suivi d'un scan en cours ────────────────────────────────────────────────
  // Extrait pour être réutilisé À LA FOIS au lancement ET à la reconnexion après
  // une actualisation : le scan tourne côté serveur, on ne fait que le suivre.
  const startPolling = useCallback((jobId: string) => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/account/scan/${jobId}`);
        // 404 = le job n'existe plus (serveur redémarré / purgé après 1 h) : on
        // arrête proprement plutôt que de poller dans le vide indéfiniment.
        if (res.status === 404) {
          if (pollRef.current) clearInterval(pollRef.current);
          clearScrape();
          setScan(null);
          setScanErr(t("dashboard.importer.expired"));
          return;
        }
        const s = (await res.json()) as AccountScanSnapshot;
        setScan(s);
        if (s.status === "ready" || s.status === "error") {
          if (pollRef.current) clearInterval(pollRef.current);
          void refreshBalance(); // un scan raté/vide se rembourse → le solde bouge
          if (s.status === "error") setScanErr(s.error || t("dashboard.importer.scanFailed"));
          if (s.status === "ready") {
            // Pré-sélection automatique des N meilleures : l'user a déjà dit ce
            // qu'il voulait, il n'a plus qu'à choisir la destination.
            setSelected(new Set(s.videos.slice(0, s.topCount).map((v) => v.id)));
          }
        }
      } catch {
        /* transitoire — on retentera au prochain tick */
      }
    }, 2500);
  }, [refreshBalance]);

  // ── Restauration au montage (scan en cours OU abouti, < 1 h) ─────────────────
  // Actualiser/quitter ne perd plus le scan : le jobId est persisté DÈS le
  // lancement, on s'y raccroche ici. Au-delà d'1 h, le job serveur est purgé.
  useEffect(() => {
    const saved = loadScrape();
    if (!saved) return;
    setScan(saved.scan);
    setUrl(saved.scan.target.profileUrl);
    setWindowDays(saved.scan.windowDays);
    setTopCount(saved.scan.topCount);
    if (saved.scan.status === "scraping") {
      // Scan encore en cours côté serveur → on se raccroche au même job.
      startPolling(saved.scan.jobId);
    } else {
      // Scan abouti → on restaure vidéos + sélection + téléchargements.
      setSelected(new Set(saved.selected));
      setDownload(saved.download);
      setExpiresInMin(Math.ceil(remainingMs(saved.savedAt) / 60000));
    }
  }, [startPolling]);

  // Persiste dès que le scan est LANCÉ (scraping → survit à un refresh) et à
  // chaque évolution utile ensuite (prêt, sélection, téléchargements).
  useEffect(() => {
    if (scan?.status === "scraping" || scan?.status === "ready") {
      saveScrape(scan, Array.from(selected), download);
    }
  }, [scan, selected, download]);

  const clearPolls = useCallback(() => {
    if (pollRef.current) clearInterval(pollRef.current);
    if (dlPollRef.current) clearInterval(dlPollRef.current);
  }, []);
  useEffect(() => () => clearPolls(), [clearPolls]);

  // Prix annoncé AVANT le clic — calculé avec la même fonction que le serveur,
  // donc jamais d'écart entre ce qui est affiché et ce qui est débité.
  // La plateforme se déduit du lien collé (Instagram par défaut).
  const priceCents = scrapeCostCents({
    windowDays,
    count: topCount,
    platform: parseAccountUrl(url)?.platform ?? "instagram",
  });

  const scanning = scan?.status === "scraping";
  const ready = scan?.status === "ready";
  // Une action est en cours (téléchargement ou envoi) → on verrouille les boutons.
  const busy = action?.phase === "downloading" || action?.phase === "sending";

  // ── Lancer un scan ──────────────────────────────────────────────────────────
  const { guard: planGuard } = usePlanGate();
  const startScan = useCallback(async () => {
    if (!url.trim() || scanning) return;
    // Plan gratuit : fenêtre « ce module nécessite un plan » (src/lib/free-plan.ts).
    if (!planGuard("import")) return;
    clearPolls();
    setScanErr(null);
    setDownload(null);
    setDownloadErr(null);
    setSelected(new Set());
    setShowAll(false);
    setExpiresInMin(null);
    clearScrape(); // un nouveau scan remplace le précédent
    try {
      const snap = await postJSON<AccountScanSnapshot>("/api/account/scan", {
        url: url.trim(),
        windowDays,
        topCount,
      });
      setScan(snap);            // persisté (status "scraping") → survit à un refresh
      void refreshBalance();    // le scan vient d'être débité
      startPolling(snap.jobId); // suit le job jusqu'à ready/error
    } catch (e) {
      const msg = e instanceof Error ? e.message : t("dashboard.importer.scanImpossible");
      // 402 → solde insuffisant : on oriente vers la recharge plutôt que de
      // laisser un message d'erreur brut.
      setScanErr(
        /insuffisant/i.test(msg)
          ? t("dashboard.importer.needTokens", { tokens: formatTokens(priceCents) })
          : msg,
      );
    }
  }, [url, windowDays, topCount, scanning, clearPolls, priceCents, refreshBalance, startPolling, planGuard]);

  // ── Sélection ───────────────────────────────────────────────────────────────
  // L'utilisateur peut ajuster son choix, mais jamais dépasser le nombre demandé
  // (le serveur applique le même plafond — c'est lui qui protège le coût).
  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else {
        if (scan && next.size >= scan.topCount) return prev; // plafond atteint
        next.add(id);
      }
      return next;
    });
  }, [scan]);

  const resetToTop = useCallback(() => {
    if (!scan) return;
    setSelected(new Set(scan.videos.slice(0, scan.topCount).map((v) => v.id)));
  }, [scan]);

  // ── Télécharger la sélection (voie 2) ────────────────────────────────────────
  // Récupère les vidéos cochées et REND la main seulement quand elles sont
  // toutes sur le serveur — les deux destinations enchaînent dessus.
  const downloadSelected = useCallback(async (): Promise<
    { url: string; name: string }[]
  > => {
    if (!scan || selected.size === 0) return [];
    const snap = await postJSON<AccountDownloadSnapshot>("/api/account/download", {
      scanJobId: scan.jobId,
      ids: Array.from(selected),
    });
    setDownload(snap);

    // Poll jusqu'à `done` (pas d'setInterval : on veut pouvoir attendre le résultat).
    let cur = snap;
    while (!cur.done) {
      await new Promise((r) => setTimeout(r, 2500));
      try {
        const res = await fetch(`/api/account/download/${snap.jobId}`);
        cur = (await res.json()) as AccountDownloadSnapshot;
        setDownload(cur);
      } catch {
        /* transitoire — on retente au tour suivant */
      }
    }

    const ok = cur.results.filter((r) => r.ok && r.uploadedId);
    if (ok.length === 0) throw new Error(t("dashboard.importer.noneFetched"));
    return ok.map((r) => ({
      url: `/api/studio/media/${r.uploadedId}`,
      name: r.name || "video.mp4",
    }));
  }, [scan, selected]);

  // ── Destination 1 : duplication vidéos ──────────────────────────────────────
  // Télécharge d'abord, PUIS bascule. L'utilisateur voit un message d'attente
  // explicite lui demandant de ne pas quitter la page pendant le transfert.
  const sendToDuplication = useCallback(
    async (mode: "simple" | "advanced") => {
      setAskDuplicate(false);
      setDownloadErr(null);
      setAction({
        phase: "downloading",
        target: "duplication",
        message: t("dashboard.importer.dlStay"),
      });
      try {
        const files = await downloadSelected();
        setAction({
          phase: "sending",
          target: "duplication",
          message: t("dashboard.importer.readyRedirect"),
        });
        putHandoff(files);
        router.push(`/dashboard/videos/${mode}`);
      } catch (e) {
        setAction({
          phase: "error",
          target: "duplication",
          message: e instanceof Error ? e.message : t("dashboard.importer.transferFailed"),
        });
      }
    },
    [downloadSelected, router, t]
  );

  // ── Destination 2 : Google Drive ────────────────────────────────────────────
  // Même principe : téléchargement, puis envoi, puis message de confirmation.
  const sendToDrive = useCallback(async () => {
    setDownloadErr(null);
    setAction({
      phase: "downloading",
      target: "drive",
      message: t("dashboard.importer.downloading"),
    });
    try {
      const files = await downloadSelected();
      setAction({ phase: "sending", target: "drive", message: t("dashboard.importer.sendingDrive") });
      const res = await saveToDrive(files, (done, total) =>
        setAction({
          phase: "sending",
          target: "drive",
          message: `${t("dashboard.importer.sendingDrive")} ${done}/${total}`,
        })
      );
      // Dossier non choisi → l'utilisateur a annulé le sélecteur Drive.
      if (!res.folderName && res.ok === 0 && res.failed === 0) {
        setAction(null);
        return;
      }
      setAction({
        phase: res.failed > 0 ? "error" : "done",
        target: "drive",
        message:
          res.failed > 0
            ? t("dashboard.importer.drivePartial", { ok: String(res.ok), failed: String(res.failed), folder: res.folderName ?? "" })
            : t("dashboard.importer.driveDone", { ok: String(res.ok), folder: res.folderName ?? "" }),
      });
    } catch (e) {
      setAction({
        phase: "error",
        target: "drive",
        message: e instanceof Error ? e.message : t("dashboard.importer.driveFailed"),
      });
    }
  }, [downloadSelected, saveToDrive, t]);

  return (
    <div className="relative max-w-6xl mx-auto space-y-6">
      {/* En-tête + solde de tokens */}
      <header className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-ink">{t("dashboard.importer.title")}</h1>
          <p className="text-base leading-relaxed text-ink-muted">
            {t("dashboard.importer.lead")}
          </p>
        </div>
        <div className="flex shrink-0 items-start gap-2">
          <ModuleHelp slug="scraper" />
        <a
          href="/dashboard/abonnement"
          title={t("dashboard.importer.balanceTitle")}
          className={cardClasses({ padding: "none", interactive: true, className: "shrink-0 px-4 py-2.5 text-right" })}
        >
          <div className="text-lg font-semibold text-ink leading-none">
            {balanceCents === null ? "—" : formatTokens(balanceCents)}
          </div>
          <div className="text-xs uppercase tracking-wide text-ink-muted mt-1">{t("dashboard.importer.tokens")}</div>
        </a>
        </div>
      </header>

      {/* Barre de saisie */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch">
        <Input
          data-tour-id="scrape-url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && startScan()}
          placeholder="https://instagram.com/toncompte  ·  https://tiktok.com/@toncompte  ·  @pseudo"
          className="flex-1 h-12"
        />
        <div data-tour-id="scrape-filters" className="flex gap-3">
        <Select
          value={topCount}
          onChange={(e) => setTopCount(Number(e.target.value))}
          title={t("dashboard.importer.countTitle")}
          className="h-12 w-auto"
        >
          {COUNTS.map((n) => (
            <option key={n} value={n} className="bg-surface">
              {n === 1 ? t("dashboard.importer.best1") : t("dashboard.importer.bestN", { n: String(n) })}
            </option>
          ))}
        </Select>
        <Select
          value={windowDays}
          onChange={(e) => setWindowDays(Number(e.target.value))}
          title={t("dashboard.importer.windowTitle")}
          className="h-12 w-auto"
        >
          {WINDOWS.map((w) => (
            <option key={w.days} value={w.days} className="bg-surface">
              {t("dashboard.importer.over", { w: t(`dashboard.importer.${w.label}`) })}
            </option>
          ))}
        </Select>
        </div>
        <Button
          onClick={startScan}
          disabled={!url.trim() || scanning}
          loading={scanning}
        >
          {scanning ? t("dashboard.importer.analyzing") : t("dashboard.importer.analyze")}
        </Button>
      </div>

      {/* Prix annoncé avant le clic — un seul débit, téléchargement inclus. */}
      {!scanning && (
        <p data-tour-id="scrape-price" className="-mt-3 text-sm text-ink-muted">
          {t("dashboard.importer.costBefore")}{" "}
          <span className="text-ink font-medium">{formatTokens(priceCents)} {t("dashboard.importer.tokens")}</span>{" "}
          {t("dashboard.importer.costAfter", { n: String(topCount) })}
        </p>
      )}

      {/* Scrape restauré depuis la dernière visite */}
      {expiresInMin !== null && ready && (
        <div className="flex flex-wrap items-center gap-3 rounded-card border border-line bg-surface shadow-1 px-4 py-3 text-sm">
          <span className="text-ink-muted">
            {t("dashboard.importer.restored", { handle: scan?.target.handle ?? "", min: String(expiresInMin) })}
          </span>
          <Button
            variant="secondary"
            onClick={() => {
              clearScrape();
              setScan(null);
              setDownload(null);
              setSelected(new Set());
              setExpiresInMin(null);
            }}
            className="ml-auto"
          >
            {t("dashboard.importer.clear")}
          </Button>
        </div>
      )}

      {/* Erreur de scan */}
      {scanErr && (
        (() => {
          // Panne d'infrastructure → carte SUPPORT + bouton Telegram. Aucun
          // détail technique n'est jamais montré (message serveur déjà générique).
          if (scan?.errorKind === "platform") {
            return (
              <div className="rounded-card border border-danger/30 bg-danger/10 px-4 py-4 space-y-3">
                <div className="text-sm text-danger">
                  <span className="font-medium">{t("dashboard.importer.platformTitle")}</span> {t("dashboard.importer.platformBody")}
                </div>
                <div className="text-sm text-ink-muted">
                  {t("dashboard.importer.contactLead")}
                </div>
                <Button
                  href="https://t.me/DuupFlow_Support"
                  leftIcon={
                    /* logo Telegram */
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                      <path d="M21.94 4.66a1.2 1.2 0 0 0-1.63-1.06L2.9 10.3c-1.1.43-1.09 2 .02 2.4l4.37 1.53 1.7 5.16c.2.63 1 .82 1.48.35l2.4-2.36 4.5 3.3c.6.45 1.47.12 1.63-.63l3-15.4-.06.01Z" />
                    </svg>
                  }
                >
                  {t("dashboard.importer.contact")}
                </Button>
              </div>
            );
          }

          // "Aucun reel sur la période" = BÉNIN, actionnable (élargir la fenêtre)
          // → ambre. Autres erreurs user (privé, restreint…) → rouge. Solde
          // remboursé dans les deux cas.
          const benign = /aucun reel|élargis la fenêtre|no reel|widen the window/i.test(scanErr);
          return (
            <div
              className={`rounded-card border px-4 py-3 text-sm ${
                benign
                  ? "border-warning/30 bg-warning/10 text-warning"
                  : "border-danger/30 bg-danger/10 text-danger"
              }`}
            >
              {benign && <span className="mr-1">ℹ️</span>}
              {scanErr}
              {benign && <span className="block text-warning/70 text-xs mt-1">{t("dashboard.importer.noCharge")}</span>}
            </div>
          );
        })()
      )}

      {/* État scan en cours */}
      {scanning && (
        <div className="flex items-center gap-3 text-ink-muted text-sm">
          <span className="h-4 w-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          {t("dashboard.importer.scanning", { handle: scan?.target.handle ?? "" })}
        </div>
      )}

      {/* Résultats */}
      {ready && scan && (
        <section className="space-y-4">
          {/* Avertissement heuristique : contenu récent probablement age-restreint */}
          {scan.notice && (
            <div className="flex items-start gap-2 rounded-card border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
              <span className="mt-0.5">⚠️</span>
              <span>{scan.notice}</span>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-muted">
              <span className="text-ink font-medium">{scan.topCount}</span>{" "}
              {t("dashboard.importer.resultsBest", { days: String(scan.windowDays) })}
              <span className="text-ink-muted"> · {t("dashboard.importer.analyzedTotal", { n: String(scan.videos.length) })}</span>
            </p>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={resetToTop}>
                {t("dashboard.importer.resetTop", { n: String(scan.topCount) })}
              </Button>
              {scan.videos.length > scan.topCount && (
                <Button variant="secondary" onClick={() => setShowAll((s) => !s)}>
                  {showAll ? t("dashboard.importer.showLess") : t("dashboard.importer.showAll", { n: String(scan.videos.length) })}
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {(showAll ? scan.videos : scan.videos.slice(0, scan.topCount)).map((v) => (
              <VideoCard key={v.id} v={v} selected={selected.has(v.id)} onToggle={() => toggle(v.id)} />
            ))}
          </div>

          {showAll && (
            <p className="text-xs text-ink-muted">
              {t("dashboard.importer.swapHint", { n: String(scan.topCount) })}
            </p>
          )}

          {scan.videos.length === 0 && (
            <p className="text-ink-muted text-sm">{t("dashboard.importer.noneFound")}</p>
          )}
        </section>
      )}

      {/* Barre d'action téléchargement (collée en bas quand sélection) */}
      {ready && selected.size > 0 && (
        <div className="sticky bottom-4 z-10 flex items-center justify-between gap-4 rounded-card border border-line bg-surface backdrop-blur px-5 py-4 shadow-2">
          <span className="text-sm text-ink-muted">
            {selected.size}/{scan.topCount} {t("dashboard.importer.readyPick")}
          </span>
          <div className="flex items-center gap-3">
            <Button onClick={() => setAskDuplicate(true)} disabled={busy}>
              {t("dashboard.importer.toDuplication")}
            </Button>
            {driveReady && (
              <Button
                variant="secondary"
                onClick={sendToDrive}
                disabled={busy}
                leftIcon={<img src="/app/icons8-google-drive-96.png" alt="" className="h-4 w-4" />}
              >
                {t("dashboard.importer.toDrive")}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Déroulé de l'action en cours / confirmation */}
      {action && (
        <div
          className={`rounded-card border px-4 py-3 text-sm flex items-center gap-3 ${
            action.phase === "error"
              ? "border-danger/30 bg-danger/10 text-danger"
              : action.phase === "done"
                ? "border-success/30 bg-success/10 text-success"
                : "border-primary/30 bg-primary/10 text-primary"
          }`}
        >
          {busy && (
            <span className="h-4 w-4 shrink-0 rounded-full border-2 border-current border-t-transparent animate-spin" />
          )}
          <span>{action.message}</span>
          {busy && download && download.total > 0 && (
            <span className="ml-auto text-ink-muted">
              {download.results.length}/{download.total}
            </span>
          )}
          {!busy && (
            <Button variant="secondary" onClick={() => setAction(null)} className="ml-auto">
              {t("dashboard.importer.close")}
            </Button>
          )}
        </div>
      )}

      {downloadErr && (
        <div className="rounded-card border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {downloadErr}
        </div>
      )}

      {/* Résultats de téléchargement */}
      {download && download.done && (
        <section className={cardClasses({ padding: "none", className: "p-5 space-y-2" })}>
          <h2 className="text-ink font-medium">
            {t("dashboard.importer.dlDone", { ok: String(download.results.filter((r) => r.ok).length), total: String(download.total) })}
          </h2>
          <ul className="text-sm divide-y divide-line">
            {download.results.map((r) => (
              <li key={r.sourceId} className="py-2 flex items-center justify-between gap-3">
                <span className={r.ok ? "text-ink-muted" : "text-danger"}>
                  {r.ok ? `✓ ${r.name} · ${r.durationLabel} · ${r.sizeMo} Mo` : `✕ ${r.error}`}
                </span>
                {r.ok && (
                  <a
                    href={`/api/studio/media/${r.uploadedId}`}
                    download={r.name}
                    className={buttonClasses({ variant: "secondary" })}
                  >
                    {t("dashboard.importer.downloadFile")}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Choix du module de duplication avant bascule */}
      {askDuplicate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm"
          onClick={() => setAskDuplicate(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-card overflow-hidden border border-line bg-surface shadow-2"
          >
            {/* En-tête */}
            <div className="px-7 pt-7 pb-5">
              <Badge variant="primary" className="mb-4">
                ♻️ Duplication
              </Badge>
              <h3 className="text-2xl leading-tight font-semibold tracking-tight text-ink">
                {t("dashboard.importer.howDup")}
              </h3>
              <p className="text-sm text-ink-muted mt-2 leading-relaxed">
                {t("dashboard.importer.dupLead", { n: String(selected.size) })}
              </p>
            </div>

            {/* Deux choix, cartes riches */}
            <div className="px-7 pb-6 pt-1 space-y-3">
              {[
                {
                  mode: "simple" as const, icon: "⚡", title: t("dashboard.importer.simpleTitle"),
                  sub: t("dashboard.importer.simpleSub"),
                  tags: [t("dashboard.importer.simpleTag1"), t("dashboard.importer.simpleTag2")],
                },
                {
                  mode: "advanced" as const, icon: "🎛️", title: t("dashboard.importer.advTitle"),
                  sub: t("dashboard.importer.advSub"),
                  tags: [t("dashboard.importer.advTag1"), t("dashboard.importer.advTag2")],
                },
              ].map((o) => (
                <button
                  key={o.mode}
                  onClick={() => sendToDuplication(o.mode)}
                  className="group w-full text-left rounded-control border border-line bg-surface px-4 py-3.5 flex items-center gap-4 transition hover:border-primary hover:bg-primary/5"
                >
                  <span className="h-11 w-11 shrink-0 rounded-control grid place-items-center text-xl border border-primary/20 bg-primary/10">
                    {o.icon}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-base font-semibold text-ink">{o.title}</span>
                    <span className="block text-sm text-ink-muted leading-snug">{o.sub}</span>
                    <span className="flex flex-wrap gap-1.5 mt-1.5">
                      {o.tags.map((tag) => (
                        <Badge key={tag} variant="primary">
                          {tag}
                        </Badge>
                      ))}
                    </span>
                  </span>
                  <span className="text-ink-muted group-hover:text-primary transition text-lg">→</span>
                </button>
              ))}

              <Button variant="secondary" fullWidth onClick={() => setAskDuplicate(false)}>
                {t("dashboard.importer.cancel")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Carte vidéo ────────────────────────────────────────────────────────────────
function VideoCard({ v, selected, onToggle }: { v: ScoredVideo; selected: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  const [imgOk, setImgOk] = useState(true);
  return (
    <button
      onClick={onToggle}
      className={`group text-left rounded-card overflow-hidden border shadow-1 transition ${
        selected ? "border-primary ring-2 ring-primary/40" : "border-line hover:border-line-strong"
      }`}
    >
      <div className="relative aspect-[9/16] bg-subtle">
        {v.thumbnailUrl && imgOk ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/account/thumb?u=${encodeURIComponent(v.thumbnailUrl)}`}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
            onError={() => setImgOk(false)}
          />
        ) : (
          <div className="h-full w-full grid place-items-center text-ink-muted text-xs">{t("dashboard.importer.noPreview")}</div>
        )}
        {/* Badge rang + score */}
        <div className="absolute top-2 left-2 rounded-field bg-black/70 px-2 py-0.5 text-xs font-medium text-white">
          #{v.rank}
        </div>
        <div className="absolute top-2 right-2 rounded-field bg-primary/90 px-2 py-0.5 text-xs font-semibold text-white">
          {v.score}
        </div>
        {/* Case de sélection */}
        <div className={`absolute bottom-2 right-2 h-6 w-6 rounded-field grid place-items-center border ${
          selected ? "bg-primary border-primary text-white" : "bg-black/40 border-white/40 text-transparent"
        }`}>
          ✓
        </div>
      </div>
      <div className="p-2.5 space-y-1 bg-surface">
        <div className="flex items-center gap-3 text-sm text-ink-muted">
          <span title={t("dashboard.importer.views")}>▶ {fmtCount(v.views)}</span>
          <span title="likes">♥ {fmtCount(v.likes)}</span>
          {v.engagementRate !== null && (
            <span className="ml-auto text-ink-muted" title={t("dashboard.importer.engagement")}>
              {(v.engagementRate * 100).toFixed(1)}%
            </span>
          )}
        </div>
        {v.caption && <p className="text-xs text-ink-muted line-clamp-1">{v.caption}</p>}
      </div>
    </button>
  );
}
