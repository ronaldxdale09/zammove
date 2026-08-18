"use client";

import { useEffect, useState } from "react";

/**
 * A ticking clock for durations that must stay honest on screen.
 *
 * Reading `Date.now()` while rendering makes a component impure — it produces a
 * different tree on every render with no state change to justify it. This makes
 * the passage of time an explicit input instead.
 */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);

  return now;
}
