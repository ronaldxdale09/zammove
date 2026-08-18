"use client";

import { useCallback, useRef, useSyncExternalStore } from "react";

/**
 * The measured size of an element, as a subscription rather than an effect.
 *
 * Geometry that has to be exact — an SVG path drawn in real pixels — cannot be
 * expressed in percentages, so it has to be measured. Reading it through
 * useSyncExternalStore keeps the measurement outside of render and avoids the
 * setState-in-effect cascade a ResizeObserver otherwise invites.
 */
export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const size = useRef({ width: 0, height: 0 });

  const subscribe = useCallback((onChange: () => void) => {
    const element = ref.current;
    if (!element) return () => {};

    const observer = new ResizeObserver(([entry]) => {
      const box = entry.contentRect;
      if (box.width !== size.current.width || box.height !== size.current.height) {
        size.current = { width: box.width, height: box.height };
        onChange();
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const getSnapshot = useCallback(() => size.current, []);
  // Nothing is measurable on the server; the client measures on hydration.
  const getServerSnapshot = useCallback(() => size.current, []);

  const measured = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return [ref, measured] as const;
}
