"use client";

/**
 * The panel that carries every commuter screen.
 *
 * On a phone it is a bottom sheet you drag between three heights — a peek that
 * leaves the map readable, a working height, and full screen. On a desktop it
 * becomes a fixed rail beside the map, because a stretched phone layout is not
 * a desktop design.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { VintaHandle } from "@/components/brand/vinta";
import { cn } from "@/lib/utils";
import type { SheetHeight } from "./scene";

/** Fractions of the viewport height each detent occupies. */
export const DETENT: Record<SheetHeight, number> = { peek: 0.22, half: 0.55, full: 0.92 };
const ORDER: SheetHeight[] = ["peek", "half", "full"];

export function SheetPanel({
  children,
  height,
  onHeightChange,
  className,
}: {
  children: React.ReactNode;
  height: SheetHeight;
  onHeightChange: (height: SheetHeight) => void;
  className?: string;
}) {
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragging = useRef<{ startY: number; startFraction: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const settle = useCallback(
    (fraction: number) => {
      // Snap to whichever detent the drag ended nearest.
      const nearest = ORDER.reduce((best, key) =>
        Math.abs(DETENT[key] - fraction) < Math.abs(DETENT[best] - fraction) ? key : best,
      );
      onHeightChange(nearest);
      setDragOffset(0);
    },
    [onHeightChange],
  );

  const onPointerDown = (event: React.PointerEvent) => {
    dragging.current = { startY: event.clientY, startFraction: DETENT[height] };
    setIsDragging(true);
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React.PointerEvent) => {
    if (!dragging.current) return;
    setDragOffset(event.clientY - dragging.current.startY);
  };

  const onPointerUp = () => {
    setIsDragging(false);
    if (!dragging.current) return;
    const viewport = window.innerHeight || 1;
    settle(dragging.current.startFraction - dragOffset / viewport);
    dragging.current = null;
  };

  // Keyboard parity for the drag handle.
  const onKeyDown = (event: React.KeyboardEvent) => {
    const index = ORDER.indexOf(height);
    if (event.key === "ArrowUp" && index < ORDER.length - 1) {
      event.preventDefault();
      onHeightChange(ORDER[index + 1]);
    } else if (event.key === "ArrowDown" && index > 0) {
      event.preventDefault();
      onHeightChange(ORDER[index - 1]);
    }
  };

  useEffect(() => {
    if (height === "full") panelRef.current?.scrollTo({ top: 0 });
  }, [height]);

  return (
    <section
      className={cn(
        // Phone: a sheet pinned to the bottom edge.
        "bg-card border-border pointer-events-auto fixed inset-x-0 bottom-[var(--nav-h)] z-30 flex flex-col rounded-t-[1.75rem] border-t shadow-[var(--shadow-sheet)]",
        // Desktop: a rail on the left, full height, no dragging.
        "md:static md:inset-auto md:h-full md:w-[26rem] md:shrink-0 md:rounded-none md:border-t-0 md:border-r md:shadow-none lg:w-[29rem]",
        // The detent drives height through a custom property so the desktop
        // rule can still win — an inline `height` would beat any class.
        "h-(--sheet-h) md:h-full",
        !isDragging && "transition-[height] duration-300 ease-out",
        className,
      )}
      style={
        {
          "--sheet-h": `calc(${DETENT[height] * 100}dvh - ${dragOffset}px)`,
        } as React.CSSProperties
      }
    >
      {/* Drag handle — phone only, and the sheet's one piece of sail. */}
      <button
        type="button"
        aria-label={`Resize panel (currently ${height})`}
        className="group grid h-8 w-full shrink-0 cursor-grab touch-none place-items-center active:cursor-grabbing md:hidden"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
      >
        <VintaHandle className="group-hover:opacity-100 group-active:opacity-100" />
      </button>

      <div className="relative min-h-0 flex-1">
        <div
          ref={panelRef}
          className="no-scrollbar h-full overflow-y-auto overscroll-contain"
        >
          {children}
          {/* Clear the nav so the last row is never hidden behind it. */}
          <div className="h-4 md:h-6" />
        </div>

        {/* A fade tells you the list continues; a hard cut looks like a bug. */}
        <div
          className="from-card pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t to-transparent"
          aria-hidden
        />
      </div>
    </section>
  );
}

/** Desktop rail styling for the panel's own header block. */
export function PanelHeader({
  eyebrow,
  title,
  action,
  className,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex items-start justify-between gap-3 px-5 pt-1 pb-3", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h1 className="display-wide truncate text-[1.375rem] leading-tight">{title}</h1>
      </div>
      {action}
    </header>
  );
}
