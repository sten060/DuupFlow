"use client";

/**
 * Fenêtre « Amélioration » (sidebar) : le user écrit ce qu'il aimerait voir de
 * nouveau sur DuupFlow → POST /api/feature-requests (table + email à l'équipe).
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { useTranslation } from "@/lib/i18n/context";
import { Button, Textarea } from "@/components/ui";

const MAX_CHARS = 3000;

/** Événement window qui ouvre cette fenêtre depuis n'importe où (ex. l'annonce). */
export const OPEN_IDEA_EVENT = "duup:open-feature-request";

export default function FeatureRequestModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const pathname = usePathname();
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    setState((s) => (s === "sent" ? "idle" : s));
    const id = setTimeout(() => inputRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { clearTimeout(id); window.removeEventListener("keydown", onKey); };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  async function submit() {
    const message = text.trim();
    if (message.length < 3 || state === "sending") return;
    setState("sending");
    const r = await fetch("/api/feature-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, page: pathname }),
    }).catch(() => null);
    if (r?.ok) { setText(""); setState("sent"); } else setState("error");
  }

  const examples = ["ex1", "ex2", "ex3"] as const;

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-card border border-line bg-surface shadow-2">
        <div className="absolute right-4 top-4">
          <Button
            variant="secondary"
            iconOnly
            onClick={onClose}
            aria-label={t("dashboard.featureRequest.close")}
          >
            ✕
          </Button>
        </div>

        {state === "sent" ? (
          <div className="flex flex-col items-center px-6 py-14 text-center sm:px-12">
            <span className="text-4xl">🙌</span>
            <h2 className="mt-5 text-2xl font-bold tracking-tight text-ink">{t("dashboard.featureRequest.sentTitle")}</h2>
            <p className="mt-2 max-w-md text-base leading-relaxed text-ink-muted">{t("dashboard.featureRequest.sentLead")}</p>
            <div className="mt-8 flex gap-3">
              <Button variant="secondary" onClick={() => setState("idle")}>
                {t("dashboard.featureRequest.another")}
              </Button>
              <Button onClick={onClose}>
                {t("dashboard.featureRequest.close")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="px-6 pb-8 pt-10 sm:px-10">
            <span className="text-3xl">💡</span>
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-ink sm:text-3xl">{t("dashboard.featureRequest.title")}</h2>
            <p className="mt-2 text-base leading-relaxed text-ink-muted">{t("dashboard.featureRequest.lead")}</p>

            <Textarea
              ref={inputRef}
              value={text}
              onChange={(e) => { setText(e.target.value.slice(0, MAX_CHARS)); if (state === "error") setState("idle"); }}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void submit(); }}
              rows={6}
              placeholder={t("dashboard.featureRequest.placeholder")}
              className="mt-6 resize-y"
            />

            <div className="mt-3 flex flex-wrap gap-2">
              {examples.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => { setText(t(`dashboard.featureRequest.${k}`)); inputRef.current?.focus(); }}
                  className="rounded-control border border-line bg-surface px-3 py-1.5 text-xs text-ink-muted transition hover:border-line-strong hover:bg-subtle hover:text-ink"
                >
                  {t(`dashboard.featureRequest.${k}`)}
                </button>
              ))}
            </div>

            {state === "error" && (
              <p className="mt-4 rounded-control border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">{t("dashboard.featureRequest.error")}</p>
            )}

            <div className="mt-7 flex items-center justify-between gap-4">
              <span className="text-xs text-ink-muted">{t("dashboard.featureRequest.hint")}</span>
              <Button
                onClick={() => void submit()}
                disabled={text.trim().length < 3}
                loading={state === "sending"}
                className="shrink-0"
              >
                {state === "sending" ? t("dashboard.featureRequest.sending") : t("dashboard.featureRequest.send")}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
