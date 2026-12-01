"use client";

/**
 * The right-hand column on wide screens.
 *
 * A screen can hand detail — the route guide for the trip you picked, say — to
 * the column beside the map instead of stacking it under the list. The column
 * only exists when something has been put in it, and only on screens wide
 * enough for three columns; everywhere else the screen keeps the detail inline.
 */
import {
  createContext,
  useContext,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

const WIDE = "(min-width: 64rem)";

type SlotValue = {
  el: HTMLElement | null;
  setEl: (el: HTMLElement | null) => void;
};

const SlotContext = createContext<SlotValue>({ el: null, setEl: () => {} });

export function DetailSlotProvider({ children }: { children: React.ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  return <SlotContext.Provider value={{ el, setEl }}>{children}</SlotContext.Provider>;
}

function subscribe(onChange: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function useWide(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}

function subscribePhone(onChange: () => void) {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const PHONE = "(max-width: 47.99rem)";

/** True below the desktop breakpoint, where screens are full-page on a phone. */
export function usePhone(): boolean {
  return useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
}

/** True when detail handed to `DetailPortal` will actually be shown beside the map. */
export function useDetailColumn(): boolean {
  const { el } = useContext(SlotContext);
  const wide = useWide();
  return wide && !!el;
}

/** The column itself. Hidden until something is portalled into it. */
export function DetailSlot({ className }: { className?: string }) {
  const { setEl } = useContext(SlotContext);
  return (
    <aside
      ref={setEl}
      aria-label="Route details"
      className={cn(
        "surface panel-scrollbar hidden w-[22rem] shrink-0 flex-col overflow-y-auto xl:w-[24rem]",
        "lg:has-[>*]:flex",
        className,
      )}
    />
  );
}

export function DetailPortal({ children }: { children: React.ReactNode }) {
  const { el } = useContext(SlotContext);
  const wide = useWide();
  if (!el || !wide) return null;
  return createPortal(children, el);
}
