"use client";

/**
 * Cloche : « nouveau template public » dans Fast Edit.
 *
 * Quand un AUTRE user rend un template public, on le signale dans la cloche
 * des comptes qui ont accès au module. Pas de table de notifications : la
 * cloche vit dans le navigateur. On demande donc au serveur, au chargement puis
 * toutes les 10 min, les templates publiés depuis la dernière vérification
 * (date gardée par compte dans localStorage).
 *
 * Première fois sur ce navigateur : on pose juste le repère, sans rien
 * afficher — sinon tout l'historique de la bibliothèque tomberait d'un coup.
 */

import { useEffect } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { pushNotification } from "./notificationStore";

const EVERY_MS = 10 * 60 * 1000;
const HREF = "/dashboard/fast-edit?tab=public&sort=recent";

export default function FastEditTemplateWatcher({ userId }: { userId: string }) {
  const { t } = useTranslation();

  useEffect(() => {
    const key = `duup_fe_tpl_since:${userId}`;
    let stop = false;
    let last = 0;

    const check = async () => {
      if (stop || document.visibilityState === "hidden") return;
      if (Date.now() - last < 60_000) return; // retour d'onglet répété : pas plus d'1 fois / min
      last = Date.now();
      let since: string | null = null;
      try { since = localStorage.getItem(key); } catch { return; }
      if (!since) { try { localStorage.setItem(key, new Date().toISOString()); } catch { /* rien */ } return; }

      const r = await fetch(`/api/fast-edit/templates?scope=new&since=${encodeURIComponent(since)}`)
        .then((x) => (x.ok ? x.json() : null)).catch(() => null);
      const items = (r?.items ?? []) as { id: string; name: string; publishedAt: string }[];
      if (stop || !items.length) return;

      try { localStorage.setItem(key, items[0].publishedAt); } catch { /* rien */ }
      if (items.length > 3) {
        // Plusieurs d'un coup : une seule notification, pas une rafale.
        pushNotification({
          id: `fe-tpl-many-${items[0].id}`, kind: "info", href: HREF, source: "fastEdit",
          title: t("fastEdit.notif.manyTitle", { n: items.length }),
          body: t("fastEdit.notif.manyBody"),
        });
      } else {
        for (const x of items.slice().reverse()) {
          pushNotification({
            id: `fe-tpl-${x.id}`, kind: "info", href: HREF, source: "fastEdit",
            // Le nom du template EST le titre : c'est ce qu'on veut lire en premier.
            title: x.name,
            body: t("fastEdit.notif.oneBody"),
          });
        }
      }
    };

    void check();
    const id = window.setInterval(() => void check(), EVERY_MS);
    const onShow = () => { if (document.visibilityState === "visible") void check(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { stop = true; window.clearInterval(id); document.removeEventListener("visibilitychange", onShow); };
    // t change à chaque langue : inutile de relancer la surveillance pour ça.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  return null;
}
