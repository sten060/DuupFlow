"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { Button, Card, buttonClasses } from "@/components/ui";

/* Connexion Google Drive du compte — pour que Claude (MCP) exporte les variantes
   dans le dossier « DuupFlow variantes » du Drive du propriétaire, sans page
   ouverte. Un invité voit l'état mais ne peut ni connecter ni déconnecter. */

type Status = {
  configured: boolean;
  connected: boolean;
  isGuest: boolean;
  email: string | null;
  folderName: string;
  folderUrl: string | null;
};

export default function GoogleDriveCard() {
  const { t } = useTranslation();
  const [s, setS] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/google/drive", { cache: "no-store" }).then((r) => r.json()).then(setS).catch(() => setS(null));
    // Retour de la fenêtre Google : ?drive=connected|denied|error|…
    const q = new URLSearchParams(window.location.search).get("drive");
    if (q) {
      const ok = q === "connected";
      const key = ok ? "connected" : q === "denied" ? "denied" : q === "scope" ? "scope" : q === "guest" ? "guest" : q === "not_configured" ? "notConfigured" : "error";
      setNotice({ ok, text: t(`dashboard.drive.${key}`) });
      const url = new URL(window.location.href);
      url.searchParams.delete("drive");
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    }
  }, [t]);

  async function disconnect() {
    setBusy(true);
    await fetch("/api/google/drive", { method: "DELETE" }).catch(() => {});
    setS((x) => (x ? { ...x, connected: false, email: null, folderUrl: null } : x));
    setNotice({ ok: true, text: t("dashboard.drive.disconnected") });
    setBusy(false);
  }

  return (
    <div id="google-drive" className="scroll-mt-24">
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-muted mb-3">{t("dashboard.drive.section")}</p>
      <Card padding="none" className="p-5">
        <div className="flex flex-wrap items-start gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/app/icons8-google-drive-96.png" alt="" className="h-10 w-10 object-contain shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-base font-bold text-ink">
              {s?.connected ? t("dashboard.drive.titleConnected") : t("dashboard.drive.title")}
            </p>
            <p className="mt-1 text-sm font-medium text-ink-muted leading-relaxed">
              {s?.connected
                ? t("dashboard.drive.leadConnected", { email: s.email ?? "Google", folder: s.folderName })
                : t("dashboard.drive.lead", { folder: s?.folderName ?? "DuupFlow variantes" })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {s?.connected && s.folderUrl && (
              <Button variant="secondary" href={s.folderUrl}>
                {t("dashboard.drive.openFolder")} ↗
              </Button>
            )}
            {s && !s.isGuest && (s.connected ? (
              <Button variant="secondary" onClick={disconnect} loading={busy}>
                {t("dashboard.drive.disconnect")}
              </Button>
            ) : (
              <a href="/api/google/drive/connect"
                aria-disabled={!s.configured || undefined}
                className={buttonClasses({ variant: "primary" })}>
                {t("dashboard.drive.connect")}
              </a>
            ))}
          </div>
        </div>
        {s && !s.connected && s.isGuest && (
          <p className="mt-3 text-sm font-medium text-ink-muted">{t("dashboard.drive.guestHint")}</p>
        )}
        {s && !s.configured && !s.isGuest && (
          <p className="mt-3 text-sm font-medium text-ink-muted">{t("dashboard.drive.notConfigured")}</p>
        )}
        {notice && (
          <p className={`mt-3 text-sm font-semibold ${notice.ok ? "text-success" : "text-danger"}`}>{notice.text}</p>
        )}
      </Card>
    </div>
  );
}
