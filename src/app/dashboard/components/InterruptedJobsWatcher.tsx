"use client";

/**
 * Prévient le user quand une de ses tâches (duplication, rendu, export…) a été
 * coupée par une mise à jour du serveur. Le serveur a déjà rendu le quota non
 * livré (carnet server_jobs, lib/job-journal) ; ici on le DIT, dans la cloche,
 * une seule fois par tâche.
 *
 * Relevé à l'ouverture du dashboard puis toutes les 2 min tant que l'onglet
 * est visible (une mise à jour peut tomber pendant que le user attend).
 */

import { useEffect } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { pushNotification } from "./notificationStore";

type Interrupted = {
  id: string;
  kind: string;
  label: string | null;
  quota_type: string | null;
  reserved: number;
  delivered: number;
  refunded: number;
};

const KIND_FR: Record<string, string> = {
  video_dup: "Ta duplication vidéo", image_dup: "Ta duplication d'images", ai_detection: "Ton masquage IA",
  compress: "Ta compression", ai_editor_generate: "Ta génération de variantes", ai_editor_render: "Ton rendu de l'Éditeur IA",
  ai_auto: "Ta duplication IA", mcp_dup: "La duplication lancée par Claude", drive_export: "Ton export Google Drive",
  account_import: "Ton import de compte",
};
/** Noms masculins côté FR (« Ton rendu … a été interrompu »). */
const MASC_FR = new Set(["ai_detection", "ai_editor_render", "drive_export", "account_import"]);
const KIND_EN: Record<string, string> = {
  video_dup: "Your video duplication", image_dup: "Your image duplication", ai_detection: "Your AI masking",
  compress: "Your compression", ai_editor_generate: "Your variant generation", ai_editor_render: "Your AI Editor render",
  ai_auto: "Your AI duplication", mcp_dup: "The duplication started by Claude", drive_export: "Your Google Drive export",
  account_import: "Your account import",
};

function unitWord(type: string | null, n: number, en: boolean): string {
  if (type === "images") return en ? (n > 1 ? "images" : "image") : (n > 1 ? "images" : "image");
  if (type === "ai_signatures") return en ? (n > 1 ? "AI maskings" : "AI masking") : (n > 1 ? "masquages IA" : "masquage IA");
  return en ? (n > 1 ? "videos" : "video") : (n > 1 ? "vidéos" : "vidéo");
}

export default function InterruptedJobsWatcher({ userId }: { userId: string | null }) {
  const { locale } = useTranslation();

  useEffect(() => {
    if (!userId) return;
    const en = locale === "en";
    let stopped = false;

    const check = async () => {
      if (document.visibilityState !== "visible") return;
      let jobs: Interrupted[] = [];
      try {
        jobs = ((await (await fetch("/api/jobs/interrupted", { cache: "no-store" })).json()) as { jobs?: Interrupted[] }).jobs ?? [];
      } catch { return; }
      if (stopped || !jobs.length) return;
      for (const j of jobs) {
        const what = (en ? KIND_EN : KIND_FR)[j.kind] ?? (en ? "One of your tasks" : "Une de tes tâches");
        const parts: string[] = [];
        if (j.delivered > 0) {
          parts.push(en
            ? `${j.delivered} ${unitWord(j.quota_type, j.delivered, en)} finished before the cut and stay available.`
            : `${j.delivered} ${unitWord(j.quota_type, j.delivered, en)} terminée(s) avant la coupure : elles restent disponibles.`);
        }
        if (j.refunded > 0) {
          parts.push(en
            ? `The ${j.refunded} unfinished ${unitWord(j.quota_type, j.refunded, en)} were refunded to your quota.`
            : `Les ${j.refunded} ${unitWord(j.quota_type, j.refunded, en)} non terminée(s) t'ont été rendue(s) sur ton quota.`);
        }
        parts.push(en ? "You can start it again." : "Tu peux la relancer.");
        pushNotification({
          id: `interrupted_${j.id}`,
          kind: "info",
          title: en
            ? `${what}${j.label ? ` (${j.label})` : ""} was interrupted by a DuupFlow update`
            : `${what}${j.label ? ` (${j.label})` : ""} a été ${MASC_FR.has(j.kind) ? "interrompu" : "interrompue"} par une mise à jour de DuupFlow`,
          body: parts.join(" "),
        });
      }
      fetch("/api/jobs/interrupted", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: jobs.map((j) => j.id) }),
      }).catch(() => {});
    };

    void check();
    const timer = setInterval(() => { void check(); }, 2 * 60_000);
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { stopped = true; clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [userId, locale]);

  return null;
}
