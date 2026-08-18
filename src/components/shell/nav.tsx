"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Map as MapIcon, Users, CircleUser } from "lucide-react";
import { ZamMoveLogo } from "@/components/brand/vinta";
import { BANDS } from "@/components/brand/vinta";
import { cn } from "@/lib/utils";

/** Each destination carries one band of the sail, so the active tab is
 *  identifiable by colour as well as by weight. */
const ITEMS = [
  { href: "/", label: "Ride", icon: Compass, band: BANDS[1], match: (p: string) => p === "/" },
  { href: "/routes", label: "Routes", icon: MapIcon, band: BANDS[2], match: (p: string) => p.startsWith("/routes") },
  { href: "/community", label: "Community", icon: Users, band: BANDS[3], match: (p: string) => p.startsWith("/community") },
  { href: "/account", label: "Account", icon: CircleUser, band: BANDS[4], match: (p: string) => p.startsWith("/account") },
];

/** Phone: a bar at the thumb's reach. */
export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      className="bg-ink border-ink-line fixed inset-x-0 bottom-0 z-40 border-t md:hidden"
      style={{ height: "calc(var(--nav-h) + env(safe-area-inset-bottom, 0px))" }}
      aria-label="Main"
    >
      <ul className="grid h-(--nav-h) grid-cols-4 px-1.5 pt-1.5">
        {ITEMS.map((item) => {
          const active = item.match(pathname);
          return (
            <li key={item.href} className="min-w-0">
              <Link
                href={item.href}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-full flex-col items-center justify-center gap-1 rounded-xl transition-colors",
                  active ? "bg-ink-soft" : "hover:bg-ink-soft/50",
                )}
              >
                {/* The active band — a single stripe of the sail. */}
                <span
                  className={cn(
                    "absolute top-0 h-[3px] w-7 rounded-full transition-opacity",
                    active ? "opacity-100" : "opacity-0",
                  )}
                  style={{ background: item.band }}
                  aria-hidden
                />
                <item.icon
                  className={cn(
                    "size-[1.15rem] transition-colors",
                    active ? "text-ink-foreground" : "text-ink-foreground/55",
                  )}
                  strokeWidth={active ? 2.3 : 1.8}
                />
                <span
                  className={cn(
                    "text-[10.5px] leading-none font-semibold transition-colors",
                    active ? "text-ink-foreground" : "text-ink-foreground/55",
                  )}
                >
                  {item.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Desktop: a narrow rail, so the map keeps the width. */
export function NavRail() {
  const pathname = usePathname();

  return (
    <nav
      className="bg-ink text-ink-foreground hidden h-full w-[4.75rem] shrink-0 flex-col items-center md:flex"
      aria-label="Main"
    >
      <Link
        href="/"
        className="grid h-16 w-full place-items-center"
        aria-label="ZamMove home"
      >
        <ZamMoveLogo compact className="text-ink-foreground" />
      </Link>

      <ul className="mt-2 flex w-full flex-col items-center gap-1 px-2">
        {ITEMS.map((item) => {
          const active = item.match(pathname);
          return (
            <li key={item.href} className="w-full">
              <Link
                href={item.href}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex w-full flex-col items-center gap-1 rounded-xl py-2.5 text-[10px] font-semibold transition-colors",
                  active
                    ? "bg-ink-soft text-ink-foreground"
                    : "text-ink-foreground/55 hover:bg-ink-soft/60 hover:text-ink-foreground",
                )}
              >
                <span
                  className={cn(
                    "absolute top-1 bottom-1 left-0 w-[3px] rounded-full transition-opacity",
                    active ? "opacity-100" : "opacity-0",
                  )}
                  style={{ background: item.band }}
                  aria-hidden
                />
                <item.icon className="size-5" strokeWidth={active ? 2.3 : 1.8} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
