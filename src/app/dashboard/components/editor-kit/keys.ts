"use client";

// Éditeur — RACCOURCIS CLAVIER partagés (guide « éditeur manuel », §4.8).
// Ignorés quand on tape dans un champ texte / une liste / un contenu éditable
// (sinon Retour arrière supprimerait un bloc). Gardés sur les sliders, cases et
// couleurs — sauf les flèches sur un slider (elles le bougent).

import { useEffect, useRef } from "react";

export type EditorKeyActions = {
  playPause: () => void;
  undo: () => void;
  redo: () => void;
  remove?: () => void;
  split?: () => void;
  selectAll?: () => void;
  clear?: () => void;
  /** Flèches : décale la sélection de `sec` secondes ; renvoie false s'il n'y a
   *  rien de déplaçable (→ on déplace alors la tête de lecture). */
  nudge?: (sec: number) => boolean;
  seekBy?: (sec: number) => void;
};

export function useEditorKeys(actions: EditorKeyActions, fps = 30) {
  const a = useRef(actions);
  useEffect(() => { a.current = actions; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      const type = (el as HTMLInputElement | null)?.type;
      const textual = tag === "TEXTAREA" || tag === "SELECT" || el?.isContentEditable
        || (tag === "INPUT" && !["range", "checkbox", "radio", "color", "button"].includes(type ?? ""));
      if (textual) return;
      // Fenêtre ouverte (export…) : les raccourcis de l'éditeur dorment.
      if (document.querySelector('[aria-modal="true"], [role="dialog"]')) return;
      // Pastille de couleur focalisée : Espace et Retour arrière lui
      // appartiennent (ouvrir le sélecteur, cliquer) — pas de lecture ni de suppression.
      const ownKeys = tag === "INPUT" && type === "color";
      if (ownKeys && (e.key === " " || e.key === "Backspace" || e.key === "Delete")) return;
      const cmd = e.metaKey || e.ctrlKey;
      const k = e.key;
      const act = a.current;
      const isArrow = k === "ArrowLeft" || k === "ArrowRight";
      if (isArrow && tag === "INPUT" && type === "range") return;
      if (k === " " || e.code === "Space") { e.preventDefault(); if (!e.repeat) act.playPause(); }
      else if (cmd && k.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) act.redo(); else act.undo(); }
      else if (cmd && k.toLowerCase() === "y") { e.preventDefault(); act.redo(); }
      else if (cmd && k.toLowerCase() === "a" && act.selectAll) { e.preventDefault(); act.selectAll(); }
      else if ((cmd && (k.toLowerCase() === "b" || k.toLowerCase() === "k")) || (!cmd && k.toLowerCase() === "s")) { if (act.split) { e.preventDefault(); act.split(); } }
      else if ((k === "Backspace" || k === "Delete") && act.remove) { e.preventDefault(); act.remove(); }
      else if (k === "Escape" && act.clear) { e.preventDefault(); act.clear(); }
      else if (isArrow) {
        e.preventDefault();
        const sec = (k === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 1 : 1 / fps);
        if (!act.nudge?.(sec)) act.seekBy?.(sec);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fps]);
}
