"use client";

// Templates de la duplication Simple — même LOGIQUE que le duplicateur Avancé
// (templates nommés, enregistrés dans le compte via Supabase, un clic charge,
// × supprime, Reset remet l'état d'ouverture), dans le design actuel de la
// page (Card du design system, Button, templates en cartes cliquables).
// Un template = le formulaire complet (packs, intensités, options, captions,
// sous-titres).

import { useEffect, useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { getSimpleTemplates, saveSimpleTemplate, deleteSimpleTemplate, type SimpleTemplate } from "./templateActions";
import { Button, Card, Input } from "@/components/ui";

export default function SimpleTemplates<S extends Record<string, unknown>>({
  apply, snapshot, onReset,
}: {
  apply: (s: S) => void;
  snapshot: () => S;
  /** Remet le formulaire dans son état d'ouverture. */
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const [templates, setTemplates] = useState<SimpleTemplate[]>([]);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [current, setCurrent] = useState<string | null>(null);

  // Réponse inattendue (action serveur en échec, recompilation…) = liste vide.
  const refresh = async () => {
    const list = await getSimpleTemplates().catch(() => null);
    setTemplates(Array.isArray(list) ? list : []);
  };
  useEffect(() => { void refresh(); }, []);
  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(null), 2500);
    return () => clearTimeout(id);
  }, [flash]);

  const onSave = async () => {
    const n = name.trim();
    if (!n || saving) return;
    setSaving(true);
    try {
      await saveSimpleTemplate(n, snapshot());
      await refresh();
      setName("");
      setCurrent(n);
      setFlash(t("textOverlay.tplSaved", { name: n }));
    } finally {
      setSaving(false);
    }
  };
  const onLoad = (tpl: SimpleTemplate) => {
    apply(tpl.settings as S);
    setCurrent(tpl.name);
    setFlash(t("textOverlay.tplApplied", { name: tpl.name }));
  };
  const onDelete = async (n: string) => {
    setTemplates((l) => l.filter((x) => x.name !== n)); // optimiste
    if (current === n) setCurrent(null);
    await deleteSimpleTemplate(n).catch(() => {});
    await refresh();
  };

  return (
    <Card as="section" data-tour-id="simple-templates" padding="none" className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-control bg-primary/15 text-primary" aria-hidden>
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></svg>
          </span>
          <div>
            <h3 className="text-sm font-semibold text-ink">{t("dashboard.videosAdvanced.templatesTitle")}</h3>
            <p className="mt-0.5 text-xs leading-snug text-ink-muted">
              {flash ? <span className="font-semibold text-success">{flash}</span> : t("textOverlay.tplDesc")}
            </p>
          </div>
        </div>
        <Button variant="secondary" className="shrink-0" onClick={() => { onReset(); setCurrent(null); setFlash(t("textOverlay.tplReset")); }}
          leftIcon={<svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>}>
          {t("textOverlay.tplReset")}
        </Button>
      </div>

      {/* Enregistrer les réglages actuels */}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void onSave(); } }}
          placeholder={t("textOverlay.tplPlaceholder")}
          maxLength={60}
          className="min-w-0 flex-1"
        />
        <Button onClick={() => void onSave()} disabled={!name.trim()} loading={saving}
          leftIcon={<svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>}>
          {saving ? "…" : t("textOverlay.tplSave")}
        </Button>
      </div>

      {/* Mes templates */}
      {templates.length === 0 ? (
        <p className="mt-4 rounded-card border border-dashed border-line-strong px-4 py-3 text-center text-xs text-ink-muted">
          {t("textOverlay.tplEmpty")}
        </p>
      ) : (
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((tpl) => {
            const on = current === tpl.name;
            return (
              <div key={tpl.name}
                className={`group relative flex items-center gap-2.5 rounded-control border px-3 py-2.5 transition ${on ? "border-primary bg-primary/10" : "border-line bg-surface hover:border-line-strong"}`}>
                <button type="button" onClick={() => onLoad(tpl)} title={t("vid.tpl.load")} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-field text-xs font-bold ${on ? "bg-primary text-white" : "bg-subtle text-ink-muted"}`}>
                    {tpl.name.trim().charAt(0).toUpperCase() || "T"}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink">{tpl.name}</span>
                    <span className="block text-xs text-ink-muted">{on ? t("textOverlay.tplActive") : t("textOverlay.tplClick")}</span>
                  </span>
                </button>
                <Button variant="secondary" iconOnly onClick={() => void onDelete(tpl.name)} title={t("vid.tpl.delete")} aria-label={t("vid.tpl.delete")}
                  className="shrink-0 opacity-0 hover:text-danger focus:opacity-100 group-hover:opacity-100">
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
