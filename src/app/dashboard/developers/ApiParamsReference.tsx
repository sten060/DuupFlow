"use client";

/**
 * Référence des paramètres de l'API v1 — UNE seule source pour la page
 * Développeurs et le tiroir de documentation, pour qu'elles ne puissent plus
 * diverger. À tenir à jour avec src/app/api/v1/** (limites, champs, codes).
 * La version publique détaillée vit sur /docs/api (landing).
 */

import Link from "next/link";
import { useTranslation } from "@/lib/i18n/context";
import { publicPath } from "@/lib/i18n/routes";

export default function ApiParamsReference() {
  const { t, locale } = useTranslation();
  const rows: [string, string][] = [
    ["POST /images/duplicate", t("dashboard.developers.pImages")],
    ["POST /videos/duplicate", t("dashboard.developers.pVideos")],
    ["GET /jobs/:id", t("dashboard.developers.pJobs")],
    ["POST /compress", t("dashboard.developers.pCompress")],
    ["POST /ai-detection", t("dashboard.developers.pAiDetection")],
  ];
  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-ink-muted">{t("dashboard.developers.paramsTitle")}</p>
      <ul className="space-y-2.5">
        {rows.map(([ep, desc]) => (
          <li key={ep} className="text-xs leading-relaxed text-ink-muted">
            <code className="mr-1.5 font-mono text-ink">{ep}</code>
            {desc}
          </li>
        ))}
      </ul>
      <p className="text-xs text-ink-muted">{t("dashboard.developers.pBools")}</p>
      <p className="text-xs text-ink-muted">{t("dashboard.developers.pErrors")}</p>
      <Link href={publicPath(locale, "/docs/api")} target="_blank" className="inline-flex text-xs font-semibold text-primary hover:underline">
        {t("dashboard.developers.publicDocs")}
      </Link>
    </div>
  );
}
