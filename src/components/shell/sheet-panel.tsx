"use client";

/**
 * The panel that carries every commuter screen.
 *
 * On a phone it is a bottom sheet you drag between four heights, the lowest of
 * which gets out of the way entirely and leaves a lip you can pull back up —
 * a sheet you cannot put away is a sheet that has taken your map. On a desktop
 * it becomes a fixed rail beside the map, because a stretched phone layout is
 * not a desktop design.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ChevronDown, ChevronUp } from "lucide-react";
import { VintaHandle } from "@/components/brand/vinta";
import { navLabelFor } from "./nav";
import { cn } from "@/lib/utils";
import type { SheetHeight } from "./scene";

/** The lip left behind when the sheet is put away, in pixels. */
export const CLOSED_PX = 52;

/** Fractions of the viewport the open detents occupy. */
const OPEN_FRACTION: Record<Exclude<SheetHeight, "closed">, number> = {
  peek: 0.26,
  half: 0.56,
  full: 0.92,
};

export const ORDER: SheetHeight[] = ["closed", "peek", "half", "full"];

/** The detent as a CSS length, so anything floating above the sheet can sit on
 *  its top edge without measuring it. */
export function detentCss(height: SheetHeight): string {
  return height === "closed"
    ? `${CLOSED_PX}px`
    : `${OPEN_FRACTION[height] * 100}dvh`;
}

/** How tall a detent is right now. Shared with the map, which has to know how
 *  much of itself the sheet is covering before it frames anything. */
export function detentPx(height: SheetHeight, viewportHeight: number): number {
  return height === "closed" ? CLOSED_PX : OPEN_FRACTION[height] * viewportHeight;
}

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
  const [liveHeight, setLiveHeight] = useState<number | null>(null);
  const drag = useRef<{ startY: number; startHeight: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  const settle = useCallback(
    (px: number) => {
      const viewport = window.innerHeight || 1;
      const nearest = ORDER.reduce((best, key) =>
        Math.abs(detentPx(key, viewport) - px) < Math.abs(detentPx(best, viewport) - px)
          ? key
          : best,
      );
      onHeightChange(nearest);
      setLiveHeight(null);
    },
    [onHeightChange],
  );

  const onPointerDown = (event: React.PointerEvent) => {
    drag.current = {
      startY: event.clientY,
      startHeight: panelRef.current?.offsetHeight ?? 0,
    };
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React.PointerEvent) => {
    if (!drag.current) return;
    const next = drag.current.startHeight - (event.clientY - drag.current.startY);
    setLiveHeight(
      Math.max(CLOSED_PX, Math.min(next, OPEN_FRACTION.full * window.innerHeight)),
    );
  };

  const onPointerUp = () => {
    if (!drag.current) return;
    settle(liveHeight ?? drag.current.startHeight);
    drag.current = null;
  };

  const step = (direction: 1 | -1) => {
    const index = ORDER.indexOf(height);
    const next = ORDER[Math.max(0, Math.min(ORDER.length - 1, index + direction))];
    onHeightChange(next);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      step(1);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      step(-1);
    }
  };

  // Coming back from closed should start at the top of the screen's content,
  // not wherever it was scrolled to before.
  useEffect(() => {
    if (height === "closed") scrollRef.current?.scrollTo({ top: 0 });
  }, [height]);

  const closed = height === "closed";
  const dragging = liveHeight !== null;
  const label = navLabelFor(pathname);
  const chat = pathname.startsWith("/assistant");

  return (
    <section
      ref={panelRef}
      className={cn(
        "bg-card border-border pointer-events-auto fixed inset-x-0 bottom-(--nav-total) z-30 flex flex-col rounded-t-2xl border-t",
        "shadow-[0_-1px_0_0_rgb(7_42_51/0.06),0_-16px_36px_-18px_rgb(7_42_51/0.3)]",
        // Desktop: a rail on the left, full height, no dragging.
        "md:static md:inset-auto md:h-full md:w-[22rem] md:shrink-0 md:rounded-none md:border-t-0 md:border-r md:shadow-none lg:w-[25rem]",
        "h-(--sheet-h) md:h-full",
        !dragging && "transition-[height] duration-300 ease-out",
        className,
      )}
      style={
        {
          // While dragging, the live pixel height wins over the shell's detent.
          "--sheet-h": dragging ? `${liveHeight}px` : detentCss(height),
        } as React.CSSProperties
      }
    >
      {/* Grab rail — phone only. Drag it, or use the button to put the sheet
          away and bring it back. */}
      <div className="relative flex h-13 shrink-0 items-center md:hidden">
        <button
          type="button"
          aria-label={closed ? "Open panel" : `Resize panel (currently ${height})`}
          className="group absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
          onClick={() => closed && onHeightChange("half")}
        >
          <span
            className={cn(
              "absolute left-1/2 -translate-x-1/2 transition-all",
              closed ? "top-2.5" : "top-3",
            )}
          >
            <VintaHandle className="group-hover:opacity-100 group-active:opacity-100" />
          </span>

          {/* A blank strip says nothing; name what pulling it up would show. */}
          {closed && (
            <span className="text-muted-foreground absolute bottom-2 left-5 text-xs font-semibold">
              {label}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onHeightChange(closed ? "half" : "closed")}
          aria-label={closed ? "Show panel" : "Hide panel"}
          aria-expanded={!closed}
          className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring absolute top-1.5 right-2 z-10 grid size-9 place-items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:outline-none"
        >
          {closed ? <ChevronUp className="size-5" /> : <ChevronDown className="size-5" />}
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          className={cn(
            "no-scrollbar h-full",
            // The assistant owns its own scroll so the composer can stay put.
            chat ? "overflow-hidden" : "overflow-y-auto overscroll-contain",
            // Nothing to read in a 52px lip; don't let it flash past.
            closed && "invisible md:visible",
          )}
        >
          {children}
          {!chat && <div className="h-4 md:h-6" />}
        </div>

        {/* A fade says the list continues; a hard cut reads as a bug. */}
        {!chat && (
          <div
            className="from-card pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t to-transparent"
            aria-hidden
          />
        )}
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
