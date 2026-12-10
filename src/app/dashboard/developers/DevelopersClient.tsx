"use client";

// Developer / API-keys screen. Pro-only key management; non-Pro users see an
// in-page upgrade gate. Fully bilingual via the dashboard.developers namespace.

import { useEffect, useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { createKeyAction, deleteKeyAction } from "./actions";
import { ExternalDocLink } from "../components/ModuleHelp";
import ApiParamsReference from "./ApiParamsReference";
import { Button, Card, Input } from "@/components/ui";

// Local type (structurally matches lib/api-keys ApiKeyRow) so this client file
// never imports the service-role module — belt-and-suspenders, not a fix.
type ApiKeyRow = {
  id: string;
  name: string;
  key_prefix: string;
  last4: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
};

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return "—";
  }
}

export default function DevelopersClient({ isPro, initialKeys }: { isPro: boolean; initialKeys: ApiKeyRow[] }) {
  const { t } = useTranslation();
  const [keys, setKeys] = useState<ApiKeyRow[]>(initialKeys);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("https://duupflow.com");
  const [showDemo, setShowDemo] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") setOrigin(window.location.origin);
  }, []);

  async function handleCreate() {
    if (creating) return;
    setCreating(true);
    setError(null);
    setFreshKey(null);
    try {
      const { key } = await createKeyAction(name);
      setFreshKey(key);
      setName("");
      // Optimistic: prepend a display row (server revalidates the real list).
      setKeys((prev) => [
        {
          id: `tmp_${Date.now()}`,
          name: name.trim() || "API key",
          key_prefix: key.slice(0, 14),
          last4: key.slice(-4),
          created_at: new Date().toISOString(),
          last_used_at: null,
          revoked_at: null,
        },
        ...prev,
      ]);
    } catch (e: any) {
      setError(e?.message || t("dashboard.developers.errCreate"));
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(keyId: string) {
    if (!confirm(t("dashboard.developers.confirmDelete"))) return;
    try {
      await deleteKeyAction(keyId);
      // Hard delete → the key is gone for good; remove it from the list entirely.
      setKeys((prev) => prev.filter((k) => k.id !== keyId));
    } catch (e: any) {
      setError(e?.message || t("dashboard.developers.errDelete"));
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("dashboard.developers.title")}</h1>
          <p className="text-sm text-ink-muted mt-1">
            {t("dashboard.developers.subtitle")}
          </p>
        </div>
        <ExternalDocLink path="/docs/api" />
      </header>

      <div className="h-px bg-line" />

      {!isPro ? (
        <>
        <Card variant="featured">
          <h2 className="text-base font-bold text-ink">{t("dashboard.developers.proOnlyTitle")}</h2>
          <p className="text-sm text-ink-muted mt-1.5">
            {t("dashboard.developers.proOnlyDesc")}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button variant="special" href="/dashboard/abonnement?upgrade=1">
              {t("dashboard.developers.proOnlyCta")}
            </Button>
          </div>

          {/* Big "request a demo" CTA — let unsure users book a personalized demo
              before paying. */}
          <Button
            variant="secondary"
            fullWidth
            onClick={() => setShowDemo(true)}
            className="mt-4"
            leftIcon={
              <svg viewBox="0 0 24 24" className="h-5 w-5 text-primary" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M23 7l-7 5 7 5V7z" />
                <rect x="1" y="5" width="15" height="14" rx="2" />
              </svg>
            }
          >
            {t("dashboard.developers.demoCta")}
          </Button>
        </Card>

        {/* Demo modal */}
        {showDemo && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={() => setShowDemo(false)}
          >
            <div
              className="w-full max-w-xl rounded-card border border-line bg-surface p-8 space-y-4 shadow-2"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4">
                <h2 className="text-lg font-semibold text-ink">{t("dashboard.developers.demoTitle")}</h2>
                <Button
                  variant="secondary"
                  iconOnly
                  onClick={() => setShowDemo(false)}
                  className="shrink-0"
                  aria-label={t("dashboard.developers.demoClose")}
                >
                  <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M4 4l8 8M12 4l-8 8" />
                  </svg>
                </Button>
              </div>
              <p className="text-sm text-ink-muted leading-relaxed">{t("dashboard.developers.demoDesc")}</p>
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <Button
                  href="https://t.me/DuupFlow_Support"
                  className="flex-1"
                  leftIcon={
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                      <path d="M21.9 4.3 2.8 11.6c-1 .4-1 1.4-.2 1.6l4.9 1.5 1.9 5.7c.2.6.4.7 1 .4l2.7-2 5 3.7c.5.3 1 .1 1.1-.5l3-14.5c.2-.9-.4-1.3-1.3-1.2z" />
                    </svg>
                  }
                >
                  {t("dashboard.developers.demoTelegram")}
                </Button>
                <Button variant="secondary" onClick={() => setShowDemo(false)}>
                  {t("dashboard.developers.demoClose")}
                </Button>
              </div>
            </div>
          </div>
        )}
        </>
      ) : (
        <>
          {/* Create */}
          <Card as="section" padding="sm" className="space-y-3">
            <h2 className="text-sm font-semibold text-ink">{t("dashboard.developers.createTitle")}</h2>
            <div className="flex flex-wrap items-center gap-3">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("dashboard.developers.namePlaceholder")}
                maxLength={60}
                className="flex-1 min-w-[220px] w-auto"
              />
              <Button onClick={handleCreate} loading={creating}>
                {creating ? t("dashboard.developers.creating") : t("dashboard.developers.createBtn")}
              </Button>
            </div>

            {/* One-time reveal */}
            {freshKey && (
              <div className="rounded-card border border-success/25 bg-success/[0.06] p-3 space-y-2">
                <p className="text-xs text-success font-semibold">
                  {t("dashboard.developers.revealWarn")}
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 rounded-field border border-line bg-subtle px-3 py-2 text-xs text-ink font-mono break-all">{freshKey}</code>
                  <Button
                    variant="secondary"
                    onClick={() => { navigator.clipboard.writeText(freshKey); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
                    className="shrink-0"
                  >
                    {copied ? t("dashboard.developers.copied") : t("dashboard.developers.copy")}
                  </Button>
                </div>
              </div>
            )}

            {error && <div className="text-sm rounded-control border border-danger/20 px-4 py-2 bg-danger/10 text-danger">{error}</div>}
          </Card>

          {/* Keys list */}
          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-ink">{t("dashboard.developers.keysTitle")}</h2>
            {keys.length === 0 ? (
              <p className="text-sm text-ink-muted">{t("dashboard.developers.noKeys")}</p>
            ) : (
              <div className="rounded-card border border-line bg-surface shadow-1 divide-y divide-line">
                {keys.map((k) => (
                  <div key={k.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-ink truncate">{k.name}</p>
                      <p className="text-xs text-ink-muted font-mono">{k.key_prefix}…{k.last4}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs text-ink-muted">{t("dashboard.developers.createdOn", { date: fmtDate(k.created_at) })}</p>
                      <p className="text-xs text-ink-muted">
                        {k.last_used_at ? t("dashboard.developers.usedOn", { date: fmtDate(k.last_used_at) }) : t("dashboard.developers.neverUsed")}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      onClick={() => handleDelete(k.id)}
                      className="shrink-0"
                    >
                      {t("dashboard.developers.deleteBtn")}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Quick test */}
          <Card as="section" padding="sm" className="space-y-2">
            <h2 className="text-sm font-semibold text-ink">{t("dashboard.developers.testTitle")}</h2>
            <p className="text-xs text-ink-muted">{t("dashboard.developers.testDesc")} <code className="text-ink-muted">/api/v1/me</code></p>
            <code className="block rounded-field border border-line bg-subtle px-3 py-2 text-xs text-ink font-mono break-all">
              curl -H &quot;Authorization: Bearer dflw_live_…&quot; {origin}/api/v1/me
            </code>
          </Card>

          {/* API reference */}
          <Card as="section" padding="sm" className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-ink">{t("dashboard.developers.docsTitle")}</h2>
              <p className="text-xs text-ink-muted mt-1">
                {t("dashboard.developers.docsBaseLabel")} <code className="text-ink-muted">{origin}/api/v1</code> ·{" "}
                {t("dashboard.developers.docsAuthLabel")}{" "}
                <code className="text-ink-muted">Authorization: Bearer dflw_live_…</code> · {t("dashboard.developers.docsLimit")}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-ink-muted text-left">
                    <th className="py-1.5 pr-3 font-medium">{t("dashboard.developers.thMethod")}</th>
                    <th className="py-1.5 pr-3 font-medium">{t("dashboard.developers.thEndpoint")}</th>
                    <th className="py-1.5 font-medium">{t("dashboard.developers.thDesc")}</th>
                  </tr>
                </thead>
                <tbody className="text-ink-muted divide-y divide-line">
                  {[
                    ["GET", "/me", t("dashboard.developers.descMe")],
                    ["POST", "/images/duplicate", t("dashboard.developers.descImages")],
                    ["POST", "/compress", t("dashboard.developers.descCompress")],
                    ["POST", "/ai-detection", t("dashboard.developers.descAiDetection")],
                    ["POST", "/videos/duplicate", t("dashboard.developers.descVideos")],
                    ["GET", "/jobs/:id", t("dashboard.developers.descJobs")],
                    ["GET", "/jobs/:id/files/:name", t("dashboard.developers.descFiles")],
                  ].map(([m, p, d]) => (
                    <tr key={p}>
                      <td className="py-1.5 pr-3 font-mono text-success">{m}</td>
                      <td className="py-1.5 pr-3 font-mono text-ink">{p}</td>
                      <td className="py-1.5 text-ink-muted">{d}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-semibold text-ink-muted">{t("dashboard.developers.exImagesTitle")}</p>
              <code className="block rounded-field border border-line bg-subtle px-3 py-2 text-xs text-ink font-mono break-all whitespace-pre-wrap">
{`curl -X POST ${origin}/api/v1/images/duplicate \\
  -H "Authorization: Bearer dflw_live_…" \\
  -F "file=@photo.jpg" -F "count=3" -o copies.zip`}
              </code>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-semibold text-ink-muted">{t("dashboard.developers.exCompressTitle")}</p>
              <code className="block rounded-field border border-line bg-subtle px-3 py-2 text-xs text-ink font-mono break-all whitespace-pre-wrap">
{`curl -X POST ${origin}/api/v1/compress \\
  -H "Authorization: Bearer dflw_live_…" \\
  -F "file=@photo.jpg" -F "level=strong" -o compressed.jpg`}
              </code>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-semibold text-ink-muted">{t("dashboard.developers.exVideoTitle")}</p>
              <p className="text-xs text-ink-muted">{t("dashboard.developers.exVideoSteps")}</p>
              <code className="block rounded-field border border-line bg-subtle px-3 py-2 text-xs text-ink font-mono break-all whitespace-pre-wrap">
{`# 1) start
curl -X POST ${origin}/api/v1/videos/duplicate \\
  -H "Authorization: Bearer dflw_live_…" \\
  -F "file=@clip.mp4" -F "count=3"
# → { "job_id": "…", "status": "queued" }

# 2) poll
curl -H "Authorization: Bearer dflw_live_…" \\
  ${origin}/api/v1/jobs/JOB_ID
# → { "status": "completed", "result": { "files": [{ "url": "…" }] } }`}
              </code>
            </div>

            <ApiParamsReference />
          </Card>
        </>
      )}
    </div>
  );
}
