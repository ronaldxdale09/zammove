"use client";

/**
 * Navigation.
 *
 * The active destination lifts out of the bar into a disc, and the bar itself
 * is cut away around it. Both the cut-out and the disc are positioned from one
 * animatable custom property, so switching tabs slides the notch along the bar
 * rather than snapping it.
 *
 * The disc takes the destination's own band from the vinta sail, which is the
 * same colour system the routes and the dashboard use — so the chrome tells you
 * where you are by colour as well as by position.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Map as MapIcon, Users, CircleUser } from "lucide-react";
import { BANDS, ZamMoveLogo } from "@/components/brand/vinta";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/", label: "Ride", icon: Compass, band: BANDS[1], match: (p: string) => p === "/" },
  { href: "/routes", label: "Routes", icon: MapIcon, band: BANDS[2], match: (p: string) => p.startsWith("/routes") },
  { href: "/community", label: "Community", icon: Users, band: BANDS[3], match: (p: string) => p.startsWith("/community") },
  { href: "/account", label: "Account", icon: CircleUser, band: BANDS[4], match: (p: string) => p.startsWith("/account") },
];

/** The notch and the disc must move as one, so they share an easing. Written
 *  as a style rather than a utility: Tailwind reads `transition-[--notch-x]` as
 *  a variable reference, not as a property name. */
const SLIDE = "350ms cubic-bezier(0.34, 1.12, 0.64, 1)";

/** Disc radius, and the slightly wider bite taken out of the bar behind it. */
const DISC = 22;
const NOTCH = 28;

/** Rail geometry, in pixels — fixed so the notch can be placed without
 *  measuring the DOM. Kept beside the classes that produce it.
 *  `iconCenter` is where the disc sits within a cell: level with the icon
 *  rather than the cell's middle, so a long label like "Community" is not
 *  swallowed by the disc bulging in from the edge. */
const RAIL = { header: 72, item: 66, gap: 2, iconCenter: 18 };

const activeIndex = (pathname: string) => {
  const index = ITEMS.findIndex((item) => item.match(pathname));
  return index === -1 ? 0 : index;
};

/** A half-disc bitten out of one edge, with a hairline of anti-aliasing. */
function notchMask(at: string) {
  return `radial-gradient(circle ${NOTCH}px at ${at}, transparent ${NOTCH - 1}px, #000 ${NOTCH}px)`;
}

/* ---------------------------------------------------------------- phone -- */

export function BottomNav() {
  const pathname = usePathname();
  const index = activeIndex(pathname);
  const active = ITEMS[index];
  const ActiveIcon = active.icon;
  const mask = notchMask("var(--notch-x) 0px");

  return (
    <nav
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 pb-safe md:hidden"
      aria-label="Main"
    >
      <div
        className="pointer-events-auto relative mx-3 mb-2 h-16"
        style={
          {
            "--notch-x": `${(index + 0.5) * 25}%`,
            transition: `--notch-x ${SLIDE}`,
          } as React.CSSProperties
        }
      >
        {/* The bar. A mask can't carry a border or a box-shadow, so the
            elevation is a drop-shadow on the wrapper, which follows the
            cut-out edge exactly. */}
        <div
          className="absolute inset-0"
          style={{
            filter:
              "drop-shadow(0 1px 1px rgb(7 42 51 / 0.07)) drop-shadow(0 8px 22px rgb(7 42 51 / 0.16))",
          }}
          aria-hidden
        >
          <div
            className="bg-card size-full rounded-[1.375rem]"
            style={{ maskImage: mask, WebkitMaskImage: mask }}
          />
        </div>

        {/* The raised destination. */}
        <span
          className="pointer-events-none absolute top-0 z-10 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full shadow-md"
          style={{
            left: "var(--notch-x)",
            width: DISC * 2,
            height: DISC * 2,
            background: active.band,
            transition: `background-color 300ms ease`,
          }}
          aria-hidden
        >
          <ActiveIcon className="size-[1.35rem] text-white" strokeWidth={2.2} />
        </span>

        <ul className="relative grid h-full grid-cols-4">
          {ITEMS.map((item) => {
            const isActive = item.href === active.href;
            return (
              <li key={item.href} className="min-w-0">
                <Link
                  href={item.href}
                  aria-label={item.label}
                  aria-current={isActive ? "page" : undefined}
                  className="focus-visible:ring-ring flex h-full flex-col items-center justify-end gap-1 rounded-2xl pb-2.5 focus-visible:ring-2 focus-visible:outline-none"
                >
                  {/* The active item's icon is up in the disc; hold its space
                      so every label sits on the same line. */}
                  <span className="grid h-5 place-items-center">
                    {!isActive && (
                      <item.icon
                        className="text-muted-foreground size-[1.15rem]"
                        strokeWidth={1.9}
                      />
                    )}
                  </span>
                  <span
                    className={cn(
                      "text-[10.5px] leading-none font-semibold transition-colors",
                      isActive ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {item.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

/* -------------------------------------------------------------- desktop -- */

export function NavRail() {
  const pathname = usePathname();
  const index = activeIndex(pathname);
  const active = ITEMS[index];
  const ActiveIcon = active.icon;
  const mask = notchMask("100% var(--notch-y)");
  const notchY = RAIL.header + index * (RAIL.item + RAIL.gap) + RAIL.iconCenter;

  return (
    <nav
      // Above the panel beside it, so the raised disc is not clipped by it.
      className="relative z-20 hidden h-full w-[4.75rem] shrink-0 md:block"
      aria-label="Main"
      style={
        {
          "--notch-y": `${notchY}px`,
          transition: `--notch-y ${SLIDE}`,
        } as React.CSSProperties
      }
    >
      {/* Same idea turned on its side: the disc leaves the rail's right edge. */}
      <div
        className="absolute inset-0"
        style={{ filter: "drop-shadow(1px 0 0 var(--border))" }}
        aria-hidden
      >
        <div
          className="bg-background size-full"
          style={{ maskImage: mask, WebkitMaskImage: mask }}
        />
      </div>

      <span
        className="pointer-events-none absolute right-0 z-10 grid translate-x-1/2 -translate-y-1/2 place-items-center rounded-full shadow-md"
        style={{
          top: "var(--notch-y)",
          width: DISC * 2,
          height: DISC * 2,
          background: active.band,
          transition: `top ${SLIDE}, background-color 300ms ease`,
        }}
        aria-hidden
      >
        <ActiveIcon className="size-[1.35rem] text-white" strokeWidth={2.2} />
      </span>

      <div className="relative flex h-full flex-col items-center">
        <Link
          href="/"
          className="grid w-full place-items-center"
          style={{ height: RAIL.header }}
          aria-label="ZamMove home"
        >
          <ZamMoveLogo compact className="text-foreground" />
        </Link>

        <ul
          className="flex w-full flex-col items-center"
          style={{ gap: RAIL.gap }}
        >
          {ITEMS.map((item) => {
            const isActive = item.href === active.href;
            return (
              <li key={item.href} className="w-full" style={{ height: RAIL.item }}>
                <Link
                  href={item.href}
                  aria-label={item.label}
                  aria-current={isActive ? "page" : undefined}
                  className="focus-visible:ring-ring flex h-full flex-col items-center justify-between rounded-xl py-2 focus-visible:ring-2 focus-visible:outline-none"
                >
                  <span className="grid h-5 place-items-center">
                    {!isActive && (
                      <item.icon className="text-muted-foreground size-5" strokeWidth={1.9} />
                    )}
                  </span>
                  <span
                    className={cn(
                      "text-[9.5px] leading-none font-semibold transition-colors",
                      isActive ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {item.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
