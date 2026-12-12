"use client";

// Fenêtre « Fast Edit est en cours de construction », ouverte par l'entrée
// Fast Edit de la sidebar (événement window, comme la fenêtre d'idées).
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "@/lib/i18n/context";
import { Badge, Button } from "@/components/ui";

export const OPEN_FAST_EDIT_SOON = "duupflow:fast-edit-soon";

export default function FastEditSoonModal() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(OPEN_FAST_EDIT_SOON, on);
    return () => window.removeEventListener(OPEN_FAST_EDIT_SOON, on);
  }, []);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);
  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="fast-edit-soon-title">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
      <div className="relative w-full max-w-2xl rounded-card border border-line bg-surface p-8 shadow-2 sm:p-10">
        <div className="grid h-14 w-14 place-items-center rounded-card bg-primary/10 text-2xl">🚧</div>
        <div className="mt-5 flex items-center gap-2">
          <h2 id="fast-edit-soon-title" className="text-2xl font-bold text-ink">Fast Edit</h2>
          <Badge variant="accent">{t("fastEdit.newBadge")}</Badge>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">{t("fastEdit.soonBody")}</p>
        <ul className="mt-5 space-y-2 text-sm text-ink">
          <li>🧩 {t("fastEdit.soonP1")}</li>
          <li>🔗 {t("fastEdit.soonP2")}</li>
          <li>🎲 {t("fastEdit.soonP3")}</li>
          <li>🚀 {t("fastEdit.soonP4")}</li>
        </ul>
        <div className="mt-8 flex justify-end">
          <Button onClick={() => setOpen(false)}>{t("fastEdit.soonOk")}</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
