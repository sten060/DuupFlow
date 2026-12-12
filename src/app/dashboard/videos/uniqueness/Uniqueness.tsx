"use client";

// Score d'unicité (estimation) côté dashboard :
//   • useUniqueness(urls)   → scores des copies affichées, rafraîchis tant qu'un calcul est en cours
//   • <UniquenessBadge>     → pastille sur la vignette (couleur du seuil)
//   • <UniquenessDetail>    → détail Image / Audio / Métadonnées + alertes (panneau latéral)
//   • <UniquenessSummary>   → score moyen du lot + copies sous le seuil
// Calcul et seuils : src/lib/uniqueness/ (README.md).

import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, buttonClasses } from "@/components/ui";
import { useTranslation } from "@/lib/i18n/context";
import type { UniquenessPublic } from "@/lib/uniqueness/store";
import { THRESHOLDS, levelOf } from "@/lib/uniqueness/thresholds";

export type { UniquenessPublic };

const POLL_MS = 4000;
/** Arrête de rafraîchir après ~10 min de « calcul en cours » (serveur redémarré…). */
const MAX_POLLS = 150;

/** /api/out/<key>/<name> → { key, name } */
export function parseOutUrl(u: string): { key: string; name: string } | null {
  const m = u.split("?")[0].match(/\/api\/out\/([^/]+)\/([^/]+)$/);
  return m ? { key: decodeURIComponent(m[1]), name: decodeURIComponent(m[2]) } : null;
}

export function useUniqueness(urls: string[]): Record<string, UniquenessPublic> {
  const [scores, setScores] = useState<Record<string, UniquenessPublic>>({});
  const polls = useRef(0);
  const sig = urls.join("|");

  useEffect(() => {
    polls.current = 0;
    const items = urls.map(parseOutUrl).filter((x): x is { key: string; name: string } => !!x);
    if (!items.length) { setScores({}); return; }
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const r = await fetch("/api/uniqueness", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items }),
          cache: "no-store",
        });
        if (!r.ok) return;
        const { scores: raw } = (await r.json()) as { scores: Record<string, UniquenessPublic> };
        if (stop) return;
        const byUrl: Record<string, UniquenessPublic> = {};
        for (const u of urls) {
          const p = parseOutUrl(u);
          const s = p && raw[`${p.key}/${p.name}`];
          if (s) byUrl[u] = s;
        }
        setScores(byUrl);
        const pending = Object.values(byUrl).some((s) => s.status === "pending");
        if (pending && ++polls.current < MAX_POLLS) timer = setTimeout(load, POLL_MS);
      } catch { /* réseau : on réessaiera au prochain rendu de liste */ }
    };
    void load();
    return () => { stop = true; if (timer) clearTimeout(timer); };
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps

  return scores;
}

const VARIANT = { green: "success", orange: "warning", red: "danger" } as const;

/** Numéro de copie lisible tiré du nom (…_vid1_c03_… → « 1·3 »), sinon le nom. */
export function copyLabel(name: string): string {
  const m = name.match(/_vid(\d+)_c(\d+)_/);
  return m ? `${Number(m[1])}·${Number(m[2])}` : name;
}

export function UniquenessBadge({ score, className }: { score: UniquenessPublic | undefined; className?: string }) {
  const { t } = useTranslation();
  if (!score || score.status === "failed") return null;
  if (score.status === "pending") {
    return <Badge variant="neutral" className={className} title={t("dashboard.uniqueness.computingLong")}>{t("dashboard.uniqueness.computing")}</Badge>;
  }
  return (
    <Badge variant={score.level ? VARIANT[score.level] : "neutral"} dot className={className} title={t("dashboard.uniqueness.title")}>
      {score.global} %
    </Badge>
  );
}

function Check({ ok, label, absent }: { ok: boolean | null; label: string; absent: string }) {
  return (
    <li className="flex items-center justify-between gap-3 text-sm">
      <span className="text-ink-muted">{label}</span>
      <span className="font-medium text-ink">{ok === null ? `— ${absent}` : ok ? "✅" : "❌"}</span>
    </li>
  );
}

function Bar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="text-ink-muted">{label}</span>
        <span className="font-semibold text-ink">{value} %</span>
      </div>
      <div className="h-2 overflow-hidden rounded-pill bg-subtle">
        <div className={`h-full rounded-pill ${{ green: "bg-success", orange: "bg-warning", red: "bg-danger" }[levelOf(value) ?? "red"]}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

// Le conseil dépend du mode qui a produit la copie : on ne propose jamais de
// « relancer en Variations » à quelqu'un qui y est déjà, ni d'« intensité »
// là où ce réglage n'existe pas (duplication IA).
const RELAUNCH = {
  simple: { href: "/dashboard/videos/simple?intensite=strong", cta: "relaunch", hint: "relaunchHint" },
  advanced: { href: "/dashboard/videos/advanced", cta: "relaunch", hint: "relaunchHintAdvanced" },
  ai: { href: "/dashboard/videos/ai", cta: "relaunchAi", hint: "relaunchHintAi" },
  aiVariations: { href: "/dashboard/videos/simple?intensite=strong", cta: "relaunchAiVariations", hint: "relaunchHintAiVariations" },
} as const;

export function UniquenessDetail({ score, mode = "simple" }: { score: UniquenessPublic | undefined; mode?: keyof typeof RELAUNCH }) {
  const { t } = useTranslation();
  if (!score) return null;
  return (
    <section className="rounded-card border border-line bg-subtle p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold text-ink">{t("dashboard.uniqueness.title")}</h3>
        <UniquenessBadge score={score} />
      </div>

      {score.status === "pending" && <p className="text-sm text-ink-muted">{t("dashboard.uniqueness.computingLong")}</p>}
      {score.status === "failed" && <p className="text-sm text-ink-muted">{t("dashboard.uniqueness.failed")}</p>}

      {score.status === "done" && score.global !== null && (
        <div className="flex flex-col gap-4">
          <p className={`text-sm font-medium ${score.level === "green" ? "text-success" : score.level === "orange" ? "text-warning" : "text-danger"}`}>
            {t(`dashboard.uniqueness.level${score.level === "green" ? "Green" : score.level === "orange" ? "Orange" : "Red"}`)}
          </p>
          <div className="flex flex-col gap-3">
            <Bar label={t("dashboard.uniqueness.image")} value={score.image ?? 0} />
            {score.audio_applicable && score.audio !== null
              ? <Bar label={t("dashboard.uniqueness.audio")} value={score.audio} />
              : <p className="text-sm text-ink-muted">{t("dashboard.uniqueness.noAudio")}</p>}
          </div>

          {score.metadata && (
            <div>
              <div className="text-sm font-semibold text-ink">{t("dashboard.uniqueness.meta")}</div>
              <p className="mb-2 text-xs text-ink-muted">{t("dashboard.uniqueness.metaHint")}</p>
              <ul className="flex flex-col gap-1.5">
                <Check ok={score.metadata.device} label={t("dashboard.uniqueness.device")} absent={t("dashboard.uniqueness.gpsAbsent")} />
                <Check ok={score.metadata.date} label={t("dashboard.uniqueness.date")} absent={t("dashboard.uniqueness.gpsAbsent")} />
                <Check ok={score.metadata.gps} label={t("dashboard.uniqueness.gps")} absent={t("dashboard.uniqueness.gpsAbsent")} />
                <Check ok={score.metadata.encoding} label={t("dashboard.uniqueness.encoding")} absent={t("dashboard.uniqueness.gpsAbsent")} />
              </ul>
            </div>
          )}

          {score.alerts.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {score.alerts.map((a) => (
                <li key={a.with} className="text-sm text-warning">
                  ⚠ {t("dashboard.uniqueness.pairAlert", { name: copyLabel(a.with), score: String(a.score) })}
                </li>
              ))}
            </ul>
          )}

          {score.level === "red" && (
            <div className="flex flex-col gap-1.5">
              <a href={RELAUNCH[mode].href} className={buttonClasses({ fullWidth: true })}>
                {t(`dashboard.uniqueness.${RELAUNCH[mode].cta}`)}
              </a>
              <p className="text-xs text-ink-muted">{t(`dashboard.uniqueness.${RELAUNCH[mode].hint}`)}</p>
            </div>
          )}
        </div>
      )}
      <p className="mt-4 text-xs text-ink-muted">{t("dashboard.uniqueness.disclaimer")}</p>
    </section>
  );
}

export function UniquenessSummary({ scores }: { scores: UniquenessPublic[] }) {
  const { t } = useTranslation();
  const stats = useMemo(() => {
    const done = scores.filter((s) => s.status === "done" && s.global !== null);
    if (!done.length) return null;
    const avg = Math.round(done.reduce((a, s) => a + (s.global ?? 0), 0) / done.length);
    const below = done.filter((s) => (s.global ?? 0) < THRESHOLDS.orange).length;
    const pairs = done.filter((s) => s.alerts.length > 0).length;
    const pending = scores.filter((s) => s.status === "pending").length;
    return { avg, below, pairs, pending, level: levelOf(avg) ?? "red" } as const;
  }, [scores]);
  if (!stats) {
    return scores.some((s) => s.status === "pending")
      ? <span className="text-xs text-ink-muted">{t("dashboard.uniqueness.computingLong")}</span>
      : null;
  }
  return (
    <div className="flex flex-wrap items-center gap-2" title={t("dashboard.uniqueness.disclaimer")}>
      <Badge variant={VARIANT[stats.level]} dot>{t("dashboard.uniqueness.summary", { avg: String(stats.avg) })}</Badge>
      {stats.below > 0 && <Badge variant="danger">{t("dashboard.uniqueness.below", { n: String(stats.below), min: String(THRESHOLDS.orange) })}</Badge>}
      {stats.pairs > 0 && <Badge variant="warning">{t("dashboard.uniqueness.pairs", { n: String(stats.pairs) })}</Badge>}
      {stats.pending > 0 && <span className="text-xs text-ink-muted">{t("dashboard.uniqueness.computing")}</span>}
    </div>
  );
}
