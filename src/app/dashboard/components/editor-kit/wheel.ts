"use client";

// Éditeur — molette / pincement.
// · L'onWheel de React est PASSIF : preventDefault y est ignoré (et la page
//   entière zoome au pincement). D'où un vrai listener { passive: false }.
// · Un pincement trackpad arrive comme un `wheel` avec ctrlKey = true ; Safari
//   envoie en plus gesturestart / gesturechange, à bloquer aussi.

import { useEffect, useRef, type RefObject } from "react";

export function useWheel(ref: RefObject<HTMLElement | null>, onWheel: (e: WheelEvent) => void) {
  const h = useRef(onWheel);
  useEffect(() => { h.current = onWheel; });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const l = (e: WheelEvent) => h.current(e);
    el.addEventListener("wheel", l, { passive: false });
    return () => el.removeEventListener("wheel", l);
  }, [ref]);
}

/** Tant que l'éditeur est monté, un pincement ne zoome jamais toute la page. */
export function useNoPageZoom() {
  useEffect(() => {
    const wheel = (e: WheelEvent) => { if (e.ctrlKey || e.metaKey) e.preventDefault(); };
    const gesture = (e: Event) => e.preventDefault();
    window.addEventListener("wheel", wheel, { passive: false });
    document.addEventListener("gesturestart", gesture);
    document.addEventListener("gesturechange", gesture);
    return () => {
      window.removeEventListener("wheel", wheel);
      document.removeEventListener("gesturestart", gesture);
      document.removeEventListener("gesturechange", gesture);
    };
  }, []);
}
