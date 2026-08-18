"use client";

/**
 * Navigation.
 *
 * A floating pill over the map, with the brand mark set apart in its own disc
 * at the head of it. A single stroke runs the length of the bar and detours up
 * and over whichever destination you are on — so the active tab is drawn by a
 * line that belongs to the bar itself, rather than by a block of colour dropped
 * behind it.
 *
 * The stroke is positioned entirely in percentages of the item row, so it
 * follows the active tab without measuring anything, and animates by
 * transitioning those percentages.
 */
import Link from "next/link";
import { useId } from "react";
import { usePathname } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { Compass, Map as MapIcon, Sparkles, Users, CircleUser } from "lucide-react";
import { VintaMark } from "@/components/brand/vinta";
import { useElementSize } from "@/lib/use-element-size";
import { tracePath } from "./nav-trace";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/", label: "Ride", icon: Compass, match: (p: string) => p === "/" },
  { href: "/assistant", label: "Ask", icon: Sparkles, match: (p: string) => p.startsWith("/assistant") },
  { href: "/routes", label: "Routes", icon: MapIcon, match: (p: string) => p.startsWith("/routes") },
  { href: "/community", label: "Community", icon: Users, match: (p: string) => p.startsWith("/community") },
  { href: "/account", label: "Account", icon: CircleUser, match: (p: string) => p.startsWith("/account") },
];

const TRACE = "380ms cubic-bezier(0.32, 0.72, 0.24, 1)";

export function navLabelFor(pathname: string): string {
  return ITEMS.find((item) => item.match(pathname))?.label ?? "ZamMove";
}

function useActiveIndex(): number {
  const pathname = usePathname();
  const index = ITEMS.findIndex((item) => item.match(pathname));
  return index === -1 ? 0 : index;
}

/** Pins waiting on the community — the one thing worth a dot on the bar. */
function usePendingCount(): number {
  const stats = useQuery(api.network.networkStats, {});
  return stats?.proposedStops ?? 0;
}

function ItemContent({
  item,
  active,
  pending,
}: {
  item: (typeof ITEMS)[number];
  active: boolean;
  pending: number;
}) {
  const showDot = item.href === "/community" && pending > 0;
  return (
    <>
      <span className="relative">
        <item.icon
          className={cn("size-[1.2rem] transition-colors", active && "text-primary")}
          strokeWidth={active ? 2.4 : 1.8}
        />
        {showDot && (
          <span
            className="bg-primary ring-card absolute -top-0.5 -right-1 size-2 rounded-full ring-2"
            aria-label={`${pending} awaiting review`}
          />
        )}
      </span>
      <span
        className={cn(
          "text-[10px] leading-none font-semibold transition-colors",
          active ? "text-primary" : "text-muted-foreground",
        )}
      >
        {item.label}
      </span>
    </>
  );
}

/**
 * The stroke, drawn once and slid into place.
 *
 * The arch is generated for a tab sitting at the origin, then the whole group
 * is translated by one tab width per index. Sliding a transform is smooth and
 * cheap; morphing a path between shapes is neither.
 */
/** How far in from each end the line fades up to full strength. Short, because
 *  the outermost cradles start only a few pixels in. */
const FADE_PX = 8;

/** Height of one tab on the desktop rail. The rail is slim and long: it has the
 *  whole side of the screen to work with, and width it does not need only
 *  crowds the panel beside it. */
const RAIL_TAB = 88;

function Trace({
  index,
  size,
  vertical = false,
}: {
  index: number;
  size: { width: number; height: number };
  vertical?: boolean;
}) {
  const span = vertical ? size.height : size.width;
  const depth = vertical ? size.width : size.height;
  const column = span / ITEMS.length;
  // The rule always hugs the edge facing the map, and the cradle opens away
  // from it — downward on the phone bar below the map, leftward on the rail
  // beside it. In (u, v) terms those are opposite flips.
  const d = tracePath({ column, depth, vertical, flip: !vertical });
  const id = useId().replace(/:/g, "");
  if (!d) return null;

  const offset = index * column;
  const stop = Math.min(0.3, FADE_PX / span);
  const width = size.width;
  const height = size.height;

  return (
    <svg
      className="pointer-events-none absolute inset-0 overflow-hidden"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden
    >
      <defs>
        <linearGradient
          id={`${id}-fade`}
          gradientUnits="userSpaceOnUse"
          x1={0}
          y1={0}
          x2={vertical ? 0 : span}
          y2={vertical ? span : 0}
        >
          <stop offset="0" stopColor="white" stopOpacity="0" />
          <stop offset={stop} stopColor="white" stopOpacity="1" />
          <stop offset={1 - stop} stopColor="white" stopOpacity="1" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id={`${id}-mask`}>
          <rect width={width} height={height} fill={`url(#${id}-fade)`} />
        </mask>
      </defs>

      {/* The mask sits on a still group so the line fades into the ends of the
          bar rather than stopping at them — the stroke reads as part of the
          surface instead of something laid across it. The moving group is
          nested inside, so the fade stays put while the cradle travels. */}
      <g mask={`url(#${id}-mask)`}>
        <g
          style={{
            transform: vertical ? `translateY(${offset}px)` : `translateX(${offset}px)`,
            transition: `transform ${TRACE}`,
          }}
        >
          {/* A soft echo underneath gives the line the glow the flame deserves
              without lighting up the whole bar. */}
          <path
            d={d}
            stroke="var(--primary)"
            strokeWidth={5}
            strokeLinecap="round"
            opacity={0.14}
            style={{ filter: "blur(3px)" }}
          />
          <path d={d} stroke="var(--primary)" strokeWidth={2} strokeLinecap="round" />
        </g>
      </g>
    </svg>
  );
}

/* ---------------------------------------------------------------- phone -- */

export function BottomNav() {
  const pathname = usePathname();
  const index = useActiveIndex();
  const pending = usePendingCount();
  const [rowRef, size] = useElementSize<HTMLDivElement>();

  return (
    <nav
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] md:hidden"
      aria-label="Main"
    >
      {/* No vertical padding on the bar: the stroke needs the full height to
          clear the labels, and the mark centres itself. */}
      <div className="border-border bg-card pointer-events-auto flex h-16 items-center gap-1.5 rounded-[2rem] border pr-3 pl-2 shadow-[0_2px_4px_-2px_rgb(7_42_51/0.12),0_12px_28px_-12px_rgb(7_42_51/0.35)]">
        {/* The mark, set apart the way a wordmark sits at the head of a bar. */}
        <Link
          href="/"
          aria-label="ZamMove home"
          className="bg-ink focus-visible:ring-primary grid size-11 shrink-0 place-items-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
        >
          <VintaMark className="text-ink-foreground size-6" />
        </Link>

        <div ref={rowRef} className="relative h-full min-w-0 flex-1">
          <Trace index={index} size={size} />
          {/* Above the stroke, so the line runs through the bar rather than
              across the icons. */}
          <ul className="relative z-10 grid h-full grid-cols-4">
            {ITEMS.map((item) => {
              const active = item.match(pathname);
              return (
                <li key={item.href} className="min-w-0">
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className="focus-visible:ring-primary flex h-full flex-col items-center justify-center gap-1 rounded-2xl focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <ItemContent item={item} active={active} pending={pending} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </nav>
  );
}

/* -------------------------------------------------------------- desktop -- */

export function NavRail() {
  const pathname = usePathname();
  const index = useActiveIndex();
  const pending = usePendingCount();
  const [columnRef, size] = useElementSize<HTMLDivElement>();

  return (
    <nav className="hidden h-full shrink-0 py-4 pr-3 pl-4 md:block" aria-label="Main">
      <div className="border-border bg-card flex w-[5.25rem] flex-col items-center rounded-[2rem] border py-5 shadow-[0_2px_4px_-2px_rgb(7_42_51/0.1),0_12px_28px_-14px_rgb(7_42_51/0.3)]">
        <Link
          href="/"
          aria-label="ZamMove home"
          className="bg-ink focus-visible:ring-primary grid size-11 shrink-0 place-items-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
        >
          <VintaMark className="text-ink-foreground size-6" />
        </Link>

        {/* A fixed row height, not the full column: stretched over 600px the
            arch stops reading as a stroke and becomes a bracket. */}
        <div
          ref={columnRef}
          className="relative mt-5 w-full shrink-0"
          style={{ height: ITEMS.length * RAIL_TAB }}
        >
          <Trace index={index} size={size} vertical />
          {/* The stroke keeps the rightmost strip to itself; the items stay
              clear of it so the line never runs through a label. */}
          <ul
            className="relative z-10 grid h-full w-full pr-3"
            style={{ gridTemplateRows: `repeat(${ITEMS.length}, minmax(0, 1fr))` }}
          >
            {ITEMS.map((item) => {
              const active = item.match(pathname);
              return (
                <li key={item.href} className="min-h-0">
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className="focus-visible:ring-primary flex h-full flex-col items-center justify-center gap-1.5 rounded-2xl focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <ItemContent item={item} active={active} pending={pending} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </nav>
  );
}
