"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { formatTokens, formatEur, imageCostCents, imagesAffordable } from "@/lib/tokens";
import DriveImportButton from "../components/DriveImportButton";
import { usePlanGate } from "../components/PlanGate";
import { Badge, Button, Card, Textarea } from "@/components/ui";

import { ModuleHelp } from "../components/ModuleHelp";
type Mode = "variation" | "prompt";

// ── Persistent results across reloads ──────────────────────────────────────
// Variations live in localStorage with a per-entry timestamp. On every load
// we drop entries older than 24 h — which also matches the Supabase signed
// URL TTL set server-side, so we never display dead links.
const STORAGE_KEY = "duupflow_ai_variations_v1";
const TTL_MS = 24 * 60 * 60 * 1000;

type StoredVariation = { url: string; createdAt: number };

function loadFreshVariations(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const items: StoredVariation[] = JSON.parse(raw);
    const now = Date.now();
    const fresh = items.filter((it) => now - it.createdAt < TTL_MS);
    if (fresh.length !== items.length) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    }
    return fresh.map((it) => it.url);
  } catch {
    return [];
  }
}

function syncVariationsToStorage(urls: string[]) {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const existing: StoredVariation[] = raw ? JSON.parse(raw) : [];
    const byUrl = new Map(existing.map((it) => [it.url, it.createdAt]));
    const now = Date.now();
    // Preserve original createdAt for known URLs; stamp new ones now.
    const next: StoredVariation[] = urls.map((url) => ({
      url,
      createdAt: byUrl.get(url) ?? now,
    }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {}
}

export default function AiLabPage() {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>("variation");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [variants, setVariants] = useState(1);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [results, setResults] = useState<string[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [balanceCents, setBalanceCents] = useState<number | null>(null);
  const [plan, setPlan] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);

  // Fetch balance + plan on mount (and after each generation).
  async function refreshBalance() {
    try {
      const r = await fetch("/api/tokens", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      setBalanceCents(j.balanceCents ?? 0);
      setPlan(j.plan ?? null);
    } catch {}
  }
  useEffect(() => { refreshBalance(); }, []);

  // Load fresh (<24 h) variations from localStorage on mount.
  // Initial state is [] to avoid SSR/hydration mismatch.
  useEffect(() => {
    const stored = loadFreshVariations();
    if (stored.length > 0) setResults(stored);
  }, []);

  // Persist results to localStorage on every change (additions, deletions).
  useEffect(() => {
    syncVariationsToStorage(results);
  }, [results]);

  function setPicked(f: File | null) {
    setFile(f);
    setPreview(f ? URL.createObjectURL(f) : null);
    // Don't wipe results — they're persisted across reloads and the user
    // should be able to swap input image without losing previous variations.
    setErr("");
  }

  const { guard: planGuard } = usePlanGate();
  async function handleLaunch() {
    setErr("");
    // Plan gratuit : fenêtre « ce module nécessite un plan » (src/lib/free-plan.ts).
    if (!planGuard("generate")) return;
    // Keep previous results — new ones are appended (newest first) and they
    // all auto-expire after 24 h. User can prune individually via the × button.
    if (!file) return setErr(t("dashboard.aiLab.errAddImage"));
    if (mode === "prompt" && !prompt.trim()) {
      return setErr(t("dashboard.aiLab.errPromptRequired"));
    }

    const fd = new FormData();
    fd.append("image", file);
    fd.append("mode", mode);
    fd.append("variants", String(variants));
    if (mode === "prompt") fd.append("prompt", prompt.trim());

    setBusy(true);
    try {
      const res = await fetch("/api/generate", { method: "POST", body: fd });
      const j = await res.json();
      // Refresh balance from response payload (or refetch on missing field).
      if (typeof j?.balanceCents === "number") setBalanceCents(j.balanceCents);
      else void refreshBalance();
      if (!res.ok || !j.ok) throw new Error(j?.error || `HTTP ${res.status}`);
      const incoming: string[] = j.urls || [];
      setResults((prev) => [...incoming, ...prev]);
    } catch (e: any) {
      setErr(e?.message || t("dashboard.aiLab.errNetwork"));
    } finally {
      setBusy(false);
    }
  }

  async function downloadOne(url: string, idx: number) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(res.statusText);
      const blob = await res.blob();
      const ext = blob.type.includes("webp") ? "webp" : blob.type.includes("jpeg") ? "jpg" : "png";
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = `duupflow_ai_${idx}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
    } catch (e: any) {
      setErr(e?.message || t("dashboard.aiLab.errDownload"));
    }
  }

  async function downloadZip() {
    if (!results.length) return;
    try {
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();
      let i = 1;
      for (const url of results) {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) continue;
        const blob = await res.blob();
        const ext = blob.type.includes("webp") ? "webp" : blob.type.includes("jpeg") ? "jpg" : "png";
        zip.file(`duupflow_ai_${i}.${ext}`, blob);
        i++;
      }
      const content = await zip.generateAsync({ type: "blob" });
      const dlUrl = URL.createObjectURL(content);
      const a = document.createElement("a");
      a.href = dlUrl;
      a.download = "duupflow_ai_variations.zip";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(dlUrl);
    } catch (e: any) {
      setErr(e?.message || t("dashboard.aiLab.errZipDownload"));
    }
  }

  return (
    <div className="p-8 w-full">
      {/* Header */}
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-ink-muted tracking-[0.14em] uppercase mb-2">
            {t("dashboard.aiLab.labBadge")}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            <span className="bg-brand-gradient bg-clip-text text-transparent">
              {t("dashboard.aiLab.title")}
            </span>
          </h1>
          <p className="text-sm text-ink-muted mt-1.5">
            {t("dashboard.aiLab.subtitle")}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <ModuleHelp slug="variation-ia" />
          {/* Balance pill */}
          {balanceCents !== null && (
            <Badge
              variant="success"
              data-tour-id="gen-balance"
              title={`Solde : ${formatEur(balanceCents)} · ${imagesAffordable(balanceCents, plan)} image(s) possible(s)`}
              icon={<span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-success text-xs font-bold text-white">€</span>}
            >
              {formatTokens(balanceCents)} tokens
            </Badge>
          )}

          {/* Info button — opens an explanatory modal */}
          <Button
            variant="secondary"
            onClick={() => setShowInfo(true)}
            leftIcon={
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-primary/40 text-xs font-bold text-primary">
                i
              </span>
            }
          >
            {t("dashboard.aiLab.infoButton")}
          </Button>
        </div>
      </div>

      {showInfo && <InfoModal onClose={() => setShowInfo(false)} />}

      {/* Mode toggle */}
      <div data-tour-id="gen-mode-toggle" className="mb-6 inline-flex gap-1 rounded-control border border-line bg-subtle p-1">
        <button
          type="button"
          onClick={() => setMode("variation")}
          className={[
            "rounded-control px-4 py-2 text-sm font-medium transition",
            mode === "variation"
              ? "bg-surface text-ink shadow-1"
              : "text-ink-muted hover:text-ink",
          ].join(" ")}
        >
          {t("dashboard.aiLab.modeVariation")}
        </button>
        <button
          type="button"
          onClick={() => setMode("prompt")}
          className={[
            "rounded-control px-4 py-2 text-sm font-medium transition",
            mode === "prompt"
              ? "bg-surface text-ink shadow-1"
              : "text-ink-muted hover:text-ink",
          ].join(" ")}
        >
          {t("dashboard.aiLab.modePrompt")}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left — input */}
        <div className="space-y-4">
          {/* Import depuis Google Drive (image de référence unique) */}
          <DriveImportButton accept="image" onFiles={(fs) => fs[0] && setPicked(fs[0])} onError={setErr} disabled={busy} single />

          {/* Dropzone */}
          <div
            data-tour-id="gen-dropzone"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f && f.type.startsWith("image/")) setPicked(f);
            }}
            className={[
              "rounded-card border bg-surface p-4 cursor-pointer transition",
              isDragOver
                ? "border-primary shadow-2"
                : "border-line shadow-1 hover:border-line-strong",
            ].join(" ")}
          >
            <p className="text-sm text-ink-muted mb-3">
              {file ? t("dashboard.aiLab.referenceImage") : t("dashboard.aiLab.dropOrPick")}
            </p>

            {!preview ? (
              <div className="flex flex-col items-center justify-center h-48 rounded-card border border-dashed border-line bg-subtle">
                <svg viewBox="0 0 24 24" className="h-8 w-8 text-ink-muted mb-2" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M4 4h16v16H4zM12 8v8M8 12h8" />
                </svg>
                <p className="text-xs text-ink-muted">{t("dashboard.aiLab.supportedFormats")}</p>
              </div>
            ) : (
              <div className="relative">
                <img
                  src={preview}
                  alt={t("dashboard.aiLab.referenceImage")}
                  className="rounded-field border border-line max-h-80 object-contain w-full bg-subtle"
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPicked(null);
                    if (inputRef.current) inputRef.current.value = "";
                  }}
                  className="absolute top-2 right-2 h-8 w-8 flex items-center justify-center rounded-full bg-black/60 hover:bg-black/80 border border-line-strong text-white"
                  aria-label={t("dashboard.aiLab.removeImage")}
                >
                  ×
                </button>
                {file && (
                  <p className="mt-2 text-xs text-ink-muted">
                    {file.name} — {(file.size / 1024 / 1024).toFixed(2)} Mo
                  </p>
                )}
              </div>
            )}

            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => setPicked(e.target.files?.[0] || null)}
            />
          </div>

          {/* Prompt textarea (only in prompt mode) */}
          {mode === "prompt" && (
            <Card padding="sm">
              <label className="block text-sm font-medium text-ink mb-2">
                {t("dashboard.aiLab.promptLabel")}
              </label>
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={5}
                placeholder={t("dashboard.aiLab.promptPlaceholder")}
                className="resize-none"
              />
              <p className="mt-2 text-xs text-ink-muted">
                {t("dashboard.aiLab.promptHint")}
              </p>
            </Card>
          )}
        </div>

        {/* Right — controls + results. Right gap on wide screens so the results
            grid / ZIP button clear the floating notif/chatbot buttons. */}
        <div className="space-y-4 xl:mr-24">
          {/* Controls */}
          <Card padding="none" className="p-5">
            <label className="block text-sm font-medium text-ink mb-3">
              {t("dashboard.aiLab.variantsLabel")}
            </label>
            <div className="flex gap-1 rounded-control bg-subtle p-1">
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setVariants(n)}
                  className={[
                    "flex-1 rounded-control py-2 text-sm font-semibold transition",
                    variants === n
                      ? "bg-surface text-ink shadow-1"
                      : "text-ink-muted hover:text-ink",
                  ].join(" ")}
                >
                  {n}
                </button>
              ))}
            </div>

            <div className="mt-5 flex items-center gap-3">
              <Button
                data-tour-id="gen-submit"
                onClick={handleLaunch}
                disabled={busy || !file}
                loading={busy}
                className="flex-1"
              >
                {busy ? t("dashboard.aiLab.generating") : t("dashboard.aiLab.launchButton")}
              </Button>
              {results.length > 0 && (
                <Button
                  variant="secondary"
                  onClick={downloadZip}
                  title={t("dashboard.aiLab.downloadAllZip")}
                >
                  ZIP
                </Button>
              )}
            </div>

            {/* Cost estimate */}
            {balanceCents !== null && (
              <p className="mt-3 text-xs text-ink-muted">
                Coût estimé&nbsp;:&nbsp;
                <span className="text-ink-muted font-medium">
                  {formatTokens(imageCostCents(plan) * variants)} tokens
                </span>
                &nbsp;·&nbsp;Solde après&nbsp;:&nbsp;
                <span className={
                  balanceCents - imageCostCents(plan) * variants < 0
                    ? "text-danger font-medium"
                    : "text-ink-muted"
                }>
                  {formatTokens(Math.max(0, balanceCents - imageCostCents(plan) * variants))} tokens
                </span>
              </p>
            )}

            {err && (
              <div className="mt-4 rounded-card border border-danger/30 bg-danger/[0.08] px-3 py-2 text-xs text-danger">
                {err}
              </div>
            )}
          </Card>

          {/* Results */}
          <Card padding="none" className="p-5">
            <p className="text-sm font-medium text-ink mb-3">
              {t("dashboard.aiLab.resultsTitle")} {results.length > 0 && <span className="text-ink-muted">({results.length})</span>}
            </p>

            {results.length === 0 ? (
              <div className="flex items-center justify-center h-48 rounded-card border border-dashed border-line bg-subtle">
                <p className="text-xs text-ink-muted">
                  {busy ? t("dashboard.aiLab.modelWorking") : t("dashboard.aiLab.noResultsYet")}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {results.map((url, i) => (
                  <div
                    key={url + i}
                    className="relative overflow-hidden rounded-card border border-line hover:border-line-strong bg-surface transition"
                  >
                    <button
                      type="button"
                      onClick={() => setResults((r) => r.filter((u) => u !== url))}
                      className="absolute top-2 right-2 z-10 h-7 w-7 flex items-center justify-center rounded-full bg-black/65 hover:bg-black/85 border border-line-strong text-white"
                      aria-label={t("dashboard.aiLab.deleteVariantAria", { n: String(i + 1) })}
                      title={t("dashboard.aiLab.deleteVariant")}
                    >
                      ×
                    </button>
                    <img src={url} alt={t("dashboard.aiLab.variantLabel", { n: String(i + 1) })} className="w-full h-auto" />
                    <div className="flex items-center justify-between px-3 py-2">
                      <span className="text-xs text-ink-muted">
                        {t("dashboard.aiLab.variantLabel", { n: String(i + 1) })}
                      </span>
                      <Button variant="secondary" onClick={() => downloadOne(url, i + 1)}>
                        {t("dashboard.aiLab.downloadOne")}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

// ── Info modal ─────────────────────────────────────────────────────────────
function InfoModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 py-10 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl rounded-card border border-line bg-surface p-8 shadow-2"
      >
        <Button
          variant="secondary"
          iconOnly
          onClick={onClose}
          className="absolute top-3 right-3"
          aria-label={t("dashboard.aiLab.modalClose")}
        >
          ×
        </Button>

        <div className="mb-5">
          <Badge variant="accent" className="mb-2">
            {t("dashboard.aiLab.modalEyebrow")}
          </Badge>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            {t("dashboard.aiLab.title")}
          </h2>
        </div>

        <div className="space-y-5 text-sm leading-relaxed">
          <section>
            <h3 className="text-ink font-semibold mb-1.5">
              {t("dashboard.aiLab.modalSection1Title")}
            </h3>
            <p className="text-ink-muted">{t("dashboard.aiLab.modalSection1Body")}</p>
          </section>

          <section>
            <h3 className="text-ink font-semibold mb-1.5">
              {t("dashboard.aiLab.modalSection2Title")}
            </h3>
            <ol className="space-y-1 text-ink-muted list-decimal list-inside">
              <li>{t("dashboard.aiLab.modalSection2Step1")}</li>
              <li>{t("dashboard.aiLab.modalSection2Step2")}</li>
              <li>{t("dashboard.aiLab.modalSection2Step3")}</li>
              <li>{t("dashboard.aiLab.modalSection2Step4")}</li>
            </ol>
          </section>

          <section>
            <h3 className="text-ink font-semibold mb-1.5">
              {t("dashboard.aiLab.modalSection3Title")}
            </h3>
            <ul className="space-y-1 text-ink-muted list-disc list-inside">
              <li>{t("dashboard.aiLab.modalSection3Pure")}</li>
              <li>{t("dashboard.aiLab.modalSection3Prompt")}</li>
            </ul>
          </section>

          <section>
            <h3 className="text-ink font-semibold mb-1.5">
              {t("dashboard.aiLab.modalSection4Title")}
            </h3>
            <ul className="space-y-1 text-ink-muted list-disc list-inside">
              <li>{t("dashboard.aiLab.modalSection4Tip1")}</li>
              <li>{t("dashboard.aiLab.modalSection4Tip2")}</li>
              <li>{t("dashboard.aiLab.modalSection4Tip3")}</li>
              <li>{t("dashboard.aiLab.modalSection4Tip4")}</li>
            </ul>
          </section>
        </div>

        <div className="mt-6 flex justify-end">
          <Button onClick={onClose}>
            {t("dashboard.aiLab.modalCta")}
          </Button>
        </div>
      </div>
    </div>
  );
}
