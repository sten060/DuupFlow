"use client";

// Fast Edit — aperçu d'un template sur une carte de bibliothèque.
// Fond : la vignette enregistrée (image de la vidéo d'exemple + images posées)
// ou un dégradé ; par-dessus, les textes RASTERISÉS PAR LE MOTEUR (mêmes PNG
// que l'éditeur, donc fidèles au rendu) avec le texte saisi par le user pour
// les textes variables, et le hook qui se rejoue en boucle.
// Les PNG ne sont demandés que quand la carte devient visible.

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import type { EditCaption } from "@/lib/ai-editor/plan-types";
import type { TemplateDoc } from "@/lib/fast-edit/template-doc";
import { useCaptionPngs } from "../components/editor-kit/core";
import { HookLayer, hookShake } from "../videos/simple/TextOverlaySection";

export function TemplateCardPreview({ doc, values, clock }: { doc: TemplateDoc; values: Record<string, string>; clock: number }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);

  const sample = t("fastEdit.studio.sampleSub").split(/\s+/);
  const caps: EditCaption[] = !seen ? [] : doc.elements.flatMap((e): EditCaption[] => {
    if (e.kind === "image") return [];
    if (e.kind === "text") {
      const text = e.variable ? (values[e.id]?.trim() || e.style.text) : e.style.text;
      return text.trim() ? [{ ...e.style, text, startSec: 0, endSec: 1 }] : [];
    }
    const words = sample.slice(0, Math.max(1, e.maxWords));
    if (e.mode === "karaoke") return [{ ...e.style, text: words.join(" "), spans: words.map((w, i) => ({ text: w, color: i === 0 ? (e.style.highlightColor ?? "#facc15") : undefined })), startSec: 0, endSec: 1 }];
    return [{ ...e.style, text: words.join(" "), startSec: 0, endSec: 1 }];
  });
  const pngs = useCaptionPngs(caps, "9:16");

  return (
    <div ref={ref} className="relative overflow-hidden bg-black" style={{ aspectRatio: "9 / 16" }}>
      <div className="absolute inset-0" style={hookShake(doc.hook, clock)}>
        {doc.thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={doc.thumb} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-primary/70 via-accent/40 to-ink" />
        )}
      </div>
      {/* Sans vignette (styles DuupFlow, anciens templates) : images posées en direct. */}
      {!doc.thumb && doc.elements.map((e) => e.kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={e.id} src={e.src} alt="" className="absolute" style={{ left: `${e.x}%`, top: `${e.y}%`, width: `${e.width}%`, opacity: e.opacity ?? 1 }} />
      ) : null)}
      {pngs.map((p, i) => p.url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={i} src={p.url} alt="" className="pointer-events-none absolute inset-0 h-full w-full" />
      ) : null)}
      {doc.hook && <HookLayer effect={doc.hook} time={clock} />}
    </div>
  );
}
