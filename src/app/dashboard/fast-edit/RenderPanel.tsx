"use client";

// Fast Edit — barre d'action + rendu du MONTAGE EN SÉRIE.
// Envoie les rushes + la liste des montages (vidéo × template + textes
// variables) à /api/fast-edit/render, puis suit chaque rendu jusqu'à la vidéo
// finie (lecture + téléchargement).

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { Badge, Button, Card } from "@/components/ui";
import { usePlanGate } from "../components/PlanGate";
import { FAST_EDIT_LIMITS } from "@/lib/fast-edit/templates";

/** Envoie UN rush au serveur PAR MORCEAUX (8 Mo) : la mémoire du serveur
 *  ne dépend jamais du poids de la vidéo. Rejette avec le message du serveur. */
async function uploadOne(file: File, onPct: (pct: number) => void): Promise<string> {
  const err = async (r: Response | null) => new Error((r ? (await r.json().catch(() => null))?.error : null) || "");
  const init = await fetch(`/api/fast-edit/upload?name=${encodeURIComponent(file.name)}&size=${file.size}`, { method: "POST" }).catch(() => null);
  if (!init?.ok) throw await err(init);
  const { uploadId, chunk } = (await init.json()) as { uploadId: string; chunk: number };
  let offset = 0;
  while (offset < file.size) {
    const part = file.slice(offset, offset + chunk);
    let r: Response | null = null;
    // 3 essais par morceau (coupure réseau passagère).
    for (let attempt = 0; attempt < 3 && !r?.ok; attempt++) {
      r = await fetch(`/api/fast-edit/upload?id=${uploadId}&offset=${offset}`, { method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: part }).catch(() => null);
      if (r?.status === 409) { // déjà reçu (réponse perdue) : on reprend où le serveur en est
        const b = await r.json().catch(() => null);
        if (typeof b?.received === "number") { offset = b.received; r = new Response("{}"); }
        break;
      }
      if (r && !r.ok && r.status < 500) break; // refus définitif (trop lourde…)
    }
    if (!r?.ok) throw await err(r);
    if (r.status === 200 && r.headers.get("content-type")?.includes("json")) {
      const b = await r.json().catch(() => null);
      offset = typeof b?.received === "number" ? b.received : offset + part.size;
    }
    onPct(Math.min(100, Math.round((offset / file.size) * 100)));
  }
  return uploadId;
}
/** Rushes déjà envoyés (même fichier choisi) : pas renvoyés si on relance. */
const sentFiles = new WeakMap<File, string>();

export type LaunchJob = { video: number; videoName: string; templateId: string; templateName: string; base: boolean; values: Record<string, string> };
type Row = LaunchJob & { variant: number; jobId: string | null; status: string; variantId?: string | null; durationSec?: number | null; error?: string | null; position?: number | null };

type Dup = { id: string; status: string; progress: number; requested: number; message?: string | null; files: { name: string; url: string }[] };

/** Durée d'une vidéo lue dans le navigateur (0 si illisible : le serveur tranchera). */
function videoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    const done = (sec: number) => { clearTimeout(timer); URL.revokeObjectURL(url); v.removeAttribute("src"); resolve(Number.isFinite(sec) ? sec : 0); };
    const timer = setTimeout(() => done(0), 8000);
    v.preload = "metadata";
    v.onloadedmetadata = () => done(v.duration);
    v.onerror = () => done(0);
    v.src = url;
  });
}

export function RenderPanel({ edits, outputs, variants, varyCaption, blocked, buildJobs }: {
  edits: number; outputs: number; variants: number; varyCaption: boolean; blocked: boolean;
  buildJobs: () => { files: File[]; jobs: LaunchJob[] };
}) {
  const { t } = useTranslation();
  const planGate = usePlanGate();
  const [sending, setSending] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [batch, setBatch] = useState<{ projectId: string; rows: Row[] } | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  // Relance le suivi à chaque passage, même si rien n'a changé entre-temps.
  const [tick, setTick] = useState(0);
  // Duplication des montages finis (compteur « Variantes »).
  const [dup, setDup] = useState<Dup | null>(null);
  const [dupSending, setDupSending] = useState(false);
  const dupRef = useRef<HTMLDivElement>(null);

  const launch = async () => {
    setErr(null); setNotes([]); setDup(null);
    const { files, jobs } = buildJobs();
    if (!jobs.length) return;
    // Plan gratuit : fenêtre « ce module nécessite un plan » AVANT tout envoi.
    if (!planGate.guard("ai_editor")) return;
    // Trop lourde : refusée AVANT l'envoi (le serveur coupe net à 2 Go).
    const heavy = files.find((f) => f.size > FAST_EDIT_LIMITS.uploadBytes);
    if (heavy) { setErr(t("fastEdit.run.tooBig", { name: heavy.name })); return; }
    // Trop longue : le moteur monte 90 s max — on le dit AVANT d'envoyer 1 Go pour rien.
    for (const f of files) {
      const sec = await videoDuration(f);
      if (sec > FAST_EDIT_LIMITS.maxSec + 2) { setErr(t("fastEdit.run.tooLong", { name: f.name, max: FAST_EDIT_LIMITS.maxSec })); return; }
    }
    // 1) Les rushes, UN PAR UN (le serveur les écrit directement sur disque).
    const uploads: string[] = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        let id = sentFiles.get(f);
        if (!id) {
          setSending(t("fastEdit.run.uploading", { i: i + 1, n: files.length, pct: 0 }));
          id = await uploadOne(f, (pct) => setSending(t("fastEdit.run.uploading", { i: i + 1, n: files.length, pct })));
          sentFiles.set(f, id);
        }
        uploads.push(id);
      }
    } catch (e) {
      setSending(null);
      setErr((e as Error).message || t("fastEdit.run.sendErr"));
      return;
    }
    // 2) Le lancement : juste la liste des montages (JSON léger).
    setSending(t("fastEdit.run.launching"));
    const r = await fetch("/api/fast-edit/render", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        uploads, names: files.map((f) => f.name), variants, varyCaption,
        jobs: jobs.map((j) => ({ video: j.video, templateId: j.templateId, base: j.base, values: j.values, label: `${j.templateName} · ${j.videoName.replace(/\.[a-z0-9]+$/i, "")}` })),
      }),
    }).catch(() => null);
    setSending(null);
    // Rush introuvable côté serveur (balayé, autre appareil…) : on le renverra.
    if (r?.status === 400) files.forEach((f) => sentFiles.delete(f));
    const body = r ? await r.json().catch(() => null) : null;
    if (!r?.ok || !body?.projectId) { setErr(body?.error ?? t("fastEdit.run.sendErr")); return; }
    setNotes(body.notes ?? []);
    // Un rendu par montage ET par variante (V1 = le template tel quel).
    const rendered = (body.jobs ?? []) as { jobId: string | null; job: number; variant: number; error?: string }[];
    setBatch({ projectId: body.projectId, rows: rendered.map((r) => ({ ...jobs[r.job], variant: r.variant, jobId: r.jobId ?? null, status: r.jobId ? "running" : "failed", error: r.error })) });
    setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
  };

  // Suivi des rendus (toutes les 3 s tant qu'il en reste en cours).
  const pending = batch?.rows.filter((r) => r.jobId && r.status === "running").map((r) => r.jobId!) ?? [];
  useEffect(() => {
    if (!pending.length) return;
    const id = window.setTimeout(async () => {
      const r = await fetch(`/api/fast-edit/render?ids=${pending.join(",")}`).then((x) => x.json()).catch(() => null);
      setTick((n) => n + 1);
      if (!r?.jobs) return;
      const by = new Map<string, Partial<Row>>(r.jobs.map((j: Partial<Row> & { id: string }) => [j.id, j]));
      setBatch((b) => b && { ...b, rows: b.rows.map((row) => {
        const u = row.jobId ? by.get(row.jobId) : undefined;
        if (!u) return row;
        return { ...row, status: u.status === "unknown" ? "failed" : (u.status ?? row.status), variantId: u.variantId, durationSec: u.durationSec, error: u.status === "unknown" ? t("fastEdit.run.lost") : u.error, position: u.position };
      }) });
    }, 3000);
    return () => window.clearTimeout(id);
  }, [pending.join(","), tick, t]); // eslint-disable-line react-hooks/exhaustive-deps

  // Suivi de la duplication (toutes les 3 s tant qu'elle tourne).
  useEffect(() => {
    if (!dup || dup.status !== "running") return;
    const id = window.setTimeout(async () => {
      const r = await fetch(`/api/fast-edit/duplicate?id=${dup.id}`).then((x) => x.json()).catch(() => null);
      if (!r) { setDup((d) => d && { ...d }); return; }
      setDup((d) => d && (r.status === "unknown"
        ? { ...d, status: "failed", message: t("fastEdit.run.lost") }
        : { ...d, status: r.status, progress: r.progress ?? d.progress, files: r.files ?? d.files, message: r.message }));
    }, 3000);
    return () => window.clearTimeout(id);
  }, [dup, t]);

  const doneIds = batch?.rows.filter((r) => r.status === "done" && r.variantId).map((r) => r.variantId!) ?? [];
  const duplicate = async () => {
    if (!batch || !doneIds.length) return;
    if (!planGate.guard("ai_editor")) return;
    setErr(null); setDupSending(true);
    const r = await fetch("/api/fast-edit/duplicate", {
      method: "POST", headers: { "Content-Type": "application/json" },
      // Duplication = étape séparée : 1 copie unique par vidéo produite.
      body: JSON.stringify({ projectId: batch.projectId, variantIds: doneIds, count: 1 }),
    }).catch(() => null);
    setDupSending(false);
    const body = r ? await r.json().catch(() => null) : null;
    if (!r?.ok || !body?.id) { setErr(body?.error ?? t("fastEdit.dup.err")); return; }
    setDup({ id: body.id, status: "running", progress: 0, requested: body.requested ?? doneIds.length, files: [] });
    setTimeout(() => dupRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
  };
  const dupRunning = dupSending || dup?.status === "running";

  const done = batch?.rows.filter((r) => r.status === "done").length ?? 0;
  const failed = batch?.rows.filter((r) => r.status === "failed").length ?? 0;
  const total = batch?.rows.length ?? 0;
  const url = (r: Row, dl = false) => `/api/ai-editor/variant?projectId=${batch!.projectId}&id=${r.variantId}${dl ? "&dl=1" : ""}`;

  return (
    <>
      {batch && (
        <div ref={resultsRef}>
          <Card padding="lg">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-ink">🎬 {t("fastEdit.run.title")}</h2>
                <p className="mt-0.5 text-xs text-ink-muted">{t("fastEdit.run.progress", { done, total })}{failed ? ` · ${t("fastEdit.run.failedN", { n: failed })}` : ""}</p>
              </div>
              {done === total && <Badge variant="success">✓ {t("fastEdit.run.allDone")}</Badge>}
            </div>
            {notes.map((n) => <p key={n} className="mb-3 rounded-field bg-warning/10 px-3 py-2 text-xs font-medium text-warning">⚠️ {n}</p>)}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {batch.rows.map((r, i) => (
                <div key={i} className="overflow-hidden rounded-card border border-line bg-surface">
                  <div className="relative grid place-items-center bg-black" style={{ aspectRatio: "9 / 16" }}>
                    {r.status === "done" && r.variantId ? (
                      <video src={url(r)} controls playsInline preload="metadata" className="h-full w-full object-cover" />
                    ) : r.status === "failed" ? (
                      <p className="px-3 text-center text-xs text-white/80">❌ {r.error || t("fastEdit.run.failed")}</p>
                    ) : (
                      <p className="px-3 text-center text-xs text-white/80">⏳ {r.position ? t("fastEdit.run.queued", { n: r.position }) : t("fastEdit.run.rendering")}</p>
                    )}
                  </div>
                  <div className="space-y-1 px-2.5 py-2">
                    <p className="truncate text-xs font-semibold text-ink">{r.templateName}{variants > 1 || r.variant > 1 ? ` · V${r.variant}` : ""}</p>
                    <p className="truncate text-xs text-ink-muted">{r.videoName}{r.durationSec ? ` · ${r.durationSec.toFixed(1)} s` : ""}</p>
                    {r.status === "done" && r.variantId && (
                      <a href={url(r, true)} className="block rounded-field border border-line px-2 py-1 text-center text-xs font-medium text-ink-muted hover:text-ink">⬇ {t("fastEdit.run.download")}</a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {dup && (
        <div ref={dupRef}>
          <Card padding="lg">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-ink">🧬 {t("fastEdit.dup.title")}</h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {dup.status === "running" ? t("fastEdit.dup.running", { pct: dup.progress })
                    : dup.status === "done" ? t("fastEdit.dup.done", { n: dup.files.length, total: dup.requested })
                    : (dup.message || t("fastEdit.dup.err"))}
                </p>
              </div>
              {dup.status === "done" && <Badge variant="success">✓ {t("fastEdit.run.allDone")}</Badge>}
            </div>
            {dup.status === "running" && (
              <div className="h-2 overflow-hidden rounded-pill bg-subtle">
                <div className="h-full rounded-pill bg-primary transition-all" style={{ width: `${Math.max(3, dup.progress)}%` }} />
              </div>
            )}
            {dup.files.length > 0 && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {dup.files.map((f) => (
                  <a key={f.name} href={f.url} download={f.name} className="flex items-center justify-between gap-2 rounded-field border border-line px-3 py-2 text-xs font-medium text-ink-muted hover:text-ink">
                    <span className="truncate">{f.name}</span><span>⬇</span>
                  </a>
                ))}
              </div>
            )}
            {dup.status === "done" && <p className="mt-3 text-xs text-ink-muted">{t("fastEdit.dup.alsoInLibrary")}</p>}
          </Card>
        </div>
      )}

      <div className="sticky bottom-4 z-20">
        <Card padding="md" className="flex flex-wrap items-center justify-between gap-3 shadow-2">
          <div>
            <p className="text-sm font-semibold text-ink">{outputs ? t("fastEdit.summary", { edits, variants, outputs }) : t("fastEdit.summaryEmpty")}</p>
            <p className="text-xs text-ink-muted">{err ? <span className="text-danger">{err}</span> : blocked ? `⚠️ ${t("fastEdit.run.blocked")}` : t("fastEdit.run.hint")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={duplicate}
              disabled={!doneIds.length || pending.length > 0 || dupRunning || !!sending}
              title={!doneIds.length ? t("fastEdit.dup.needEdits") : undefined}>
              {dupRunning ? t("fastEdit.dup.runningShort") : doneIds.length ? t("fastEdit.dup.cta", { n: doneIds.length }) : t("fastEdit.toDuplication")}
            </Button>
            <Button onClick={launch} disabled={!edits || blocked || !!sending || pending.length > 0}>
              {sending ?? (pending.length ? t("fastEdit.run.rendering") : t("fastEdit.launch"))}
            </Button>
          </div>
        </Card>
      </div>
    </>
  );
}
