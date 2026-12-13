"use client";

// Fast Edit lancé, mais le plan du compte n'est ni Pro ni Agence : on montre
// ce que fait le module (même pitch que le popup d'annonce) et le bouton pour
// passer Pro. Le vrai verrou est côté serveur (lib/fast-edit/access).
import { useTranslation } from "@/lib/i18n/context";
import { publicPath } from "@/lib/i18n/routes";
import { Badge, Button, Card } from "@/components/ui";
import { FastEditBeforeAfter, FastEditSteps } from "./FastEditPitch";

export default function FastEditProGate() {
  const { t, locale } = useTranslation();
  const lang = locale === "fr" ? "fr" : "en";
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <Card padding="lg">
        <div className="text-center">
          <div className="flex items-center justify-center gap-2">
            <h1 className="text-2xl font-bold text-ink">⚡️ Fast Edit</h1>
            <Badge variant="accent">{t("dashboard.fastEditAnnounce.plans")}</Badge>
          </div>
          <p className="mx-auto mt-3 max-w-xl text-xl font-bold leading-snug text-ink">{t("dashboard.fastEditAnnounce.title")}</p>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-ink-muted">{t("dashboard.fastEditAnnounce.lead")}</p>
        </div>
        <div className="mx-auto mt-7 max-w-2xl rounded-card border border-line bg-canvas p-4 sm:p-5">
          <FastEditBeforeAfter />
        </div>
        <div className="mt-6">
          <FastEditSteps />
        </div>
        <p className="mx-auto mt-6 max-w-xl rounded-control bg-success/10 px-4 py-3 text-center text-sm font-semibold text-ink">
          {t("dashboard.fastEditAnnounce.value")}
        </p>
        <p className="mx-auto mt-5 max-w-xl text-center text-sm text-ink-muted">{t("dashboard.fastEditAnnounce.notIncluded")}</p>
        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button variant="special" href="/dashboard/abonnement?upgrade=1">{t("dashboard.fastEditAnnounce.ctaUpgrade")}</Button>
          <Button variant="secondary" href={publicPath(lang, "/docs/fast-edit")} external>{t("dashboard.fastEditAnnounce.docs")}</Button>
        </div>
      </Card>
    </div>
  );
}
