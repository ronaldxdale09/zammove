"use client";

/**
 * Navigation.
 *
 * Phone: a header across the top — the brand on Home, a back arrow and the
 * screen's name everywhere else — and a plain four-tab bar along the bottom.
 * The menu behind the header's hamburger holds the things that are not places:
 * your account, the assistant, the dashboard, the theme.
 *
 * Desktop: one header with the ribbon, the lockup and the tabs in a row.
 */
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import {
  HomeIcon,
  RoutesIcon,
  MapIcon,
  CommunityIcon,
  UserIcon,
  ChatIcon,
  DashboardIcon,
  BellIcon,
  MoonIcon,
  SunIcon,
  ChevronRightIcon,
} from "@/components/icons/animated-icons";
import { ZamMoveBrand } from "@/components/brand/vinta";
import { useMapScene } from "./scene";
import { useAuth } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const noop = () => () => {};

/**
 * The theme switch's state. The saved theme is only known in the browser, so
 * the server render (and the first client render) assume light; reading it
 * any earlier makes the two disagree and React throws the page away.
 */
function useThemeSwitch() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const dark = mounted && resolvedTheme === "dark";
  return { dark, toggle: () => setTheme(resolvedTheme === "dark" ? "light" : "dark") };
}

const ITEMS = [
  { href: "/", label: "Home", icon: HomeIcon, match: (p: string) => p === "/" },
  { href: "/routes", label: "Routes", icon: RoutesIcon, match: (p: string) => p.startsWith("/routes") },
  { href: "/map", label: "Map", icon: MapIcon, match: (p: string) => p.startsWith("/map") },
  { href: "/community", label: "Community", icon: CommunityIcon, match: (p: string) => p.startsWith("/community") },
];

/** What each screen is called in the phone header. */
function titleFor(pathname: string): string {
  if (pathname.startsWith("/map")) return "Live Map";
  if (pathname.startsWith("/routes/")) return "Route Details";
  if (pathname.startsWith("/routes")) return "Jeepney Routes";
  if (pathname.startsWith("/community")) return "Community";
  if (pathname.startsWith("/account")) return "Account";
  if (pathname.startsWith("/assistant")) return "Ask ZamMove";
  return "ZamMove";
}

export function navLabelFor(pathname: string): string {
  return ITEMS.find((item) => item.match(pathname))?.label ?? titleFor(pathname);
}

/** Pins waiting on the community — the one thing worth a dot. */
function usePendingCount(): number {
  const stats = useQuery(api.network.networkStats, {});
  return stats?.proposedStops ?? 0;
}

/* ---------------------------------------------------------------- phone -- */

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      className="bg-card border-border fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom,0px)] md:hidden"
      aria-label="Main"
    >
      <ul className="grid h-(--nav-h) grid-cols-4">
        {ITEMS.map((item) => {
          const active = item.match(pathname);
          return (
            <li key={item.href} className="min-w-0">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group focus-visible:ring-primary flex h-full flex-col items-center justify-center gap-1 focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <item.icon size={24} strokeWidth={active ? 2.4 : 1.8} />
                <span className={cn("text-[0.75rem] leading-none", active ? "font-bold" : "font-medium")}>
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

export function MobileHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { header } = useMapScene();
  const pending = usePendingCount();
  const [menuOpen, setMenuOpen] = useState(false);

  const home = pathname === "/" && !header;
  const title = header?.title ?? titleFor(pathname);
  const back = () => {
    if (header) header.onBack();
    else if (window.history.length > 1) router.back();
    else router.push("/");
  };

  return (
    <>
      <header className="bg-card border-border relative z-40 flex h-(--mhead-total) shrink-0 items-center gap-2 overflow-hidden border-b px-2 pt-[env(safe-area-inset-top,0px)] md:hidden">
        {home ? (
          <>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              aria-expanded={menuOpen}
              className="text-foreground/80 hover:bg-muted focus-visible:ring-ring grid size-11 shrink-0 place-items-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
            >
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
            <Link href="/" aria-label="ZamMove home" className="mx-auto min-w-0">
              <ZamMoveBrand className="[&_.jeepney-mark]:h-8 [&_.jeepney-mark]:w-11 [&_.wordmark]:text-[1.5rem] gap-2 [&>span>span:last-child]:text-[0.625rem]" />
            </Link>
            <Link
              href="/community"
              aria-label={pending > 0 ? `${pending} pinned stops waiting for review` : "Community"}
              className="group text-foreground/80 hover:bg-muted focus-visible:ring-ring relative grid size-11 shrink-0 place-items-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
            >
              <BellIcon size={23} />
              {pending > 0 && (
                <span className="bg-pin-destination ring-card absolute top-2 right-2.5 size-2.5 rounded-full ring-2" />
              )}
            </Link>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={back}
              aria-label="Back"
              className="text-foreground/80 hover:bg-muted focus-visible:ring-ring grid size-11 shrink-0 place-items-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
            >
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M19 12H5m6-6-6 6 6 6" />
              </svg>
            </button>
            <h1 className="section-title truncate text-[1.375rem]">{title}</h1>
          </>
        )}
      </header>

      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
    </>
  );
}

/** The hamburger's drawer: the things that are not places on the map. */
function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const theme = useThemeSwitch();

  // Close on navigation and on Escape.
  useEffect(() => {
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the route matters
  }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const rows = [
    { href: "/account", label: user ? user.name : "Sign in", icon: UserIcon },
    { href: "/assistant", label: "Ask Assistant", icon: ChatIcon },
    ...(user?.role === "admin"
      ? [{ href: "/dashboard", label: "Dashboard", icon: DashboardIcon }]
      : []),
  ];

  return (
    <div
      className={cn("fixed inset-0 z-[60] md:hidden", open ? "visible" : "invisible")}
      aria-hidden={!open}
    >
      <button
        type="button"
        aria-label="Close menu"
        tabIndex={open ? 0 : -1}
        onClick={onClose}
        className={cn(
          "absolute inset-0 bg-black/35 transition-opacity duration-300",
          open ? "opacity-100" : "opacity-0",
        )}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        className={cn(
          "bg-card absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col pt-[env(safe-area-inset-top,0px)] shadow-xl transition-transform duration-300 ease-out",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="relative px-5 pt-7 pb-5">
          <span className="brand-ribbon origin-top-left scale-[0.6]" aria-hidden />
          <ZamMoveBrand className="pl-8" />
        </div>
        <ul className="border-border space-y-1 border-t p-3">
          {rows.map((row) => (
            <li key={row.href}>
              <Link
                href={row.href}
                onClick={onClose}
                tabIndex={open ? 0 : -1}
                className="group hover:bg-maroon-soft focus-visible:ring-ring flex h-13 items-center gap-3.5 rounded-xl px-3 text-[0.9375rem] font-semibold focus-visible:ring-2 focus-visible:outline-none"
              >
                <row.icon size={22} className="text-primary" />
                <span className="flex-1 truncate">{row.label}</span>
                <ChevronRightIcon size={18} className="text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
        <div className="border-border mt-auto border-t p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
          <button
            type="button"
            tabIndex={open ? 0 : -1}
            onClick={theme.toggle}
            className="group hover:bg-muted focus-visible:ring-ring flex h-12 w-full items-center gap-3.5 rounded-xl px-3 text-[0.9375rem] font-semibold focus-visible:ring-2 focus-visible:outline-none"
          >
            <SunIcon size={22} className="text-primary hidden dark:block" />
            <MoonIcon size={22} className="text-primary block dark:hidden" />
            {theme.dark ? "Light mode" : "Dark mode"}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* -------------------------------------------------------------- desktop -- */

const TOP_ITEMS = [
  { href: "/", label: "Home", icon: HomeIcon, match: (p: string) => p === "/" },
  { href: "/routes", label: "Routes", icon: RoutesIcon, match: (p: string) => p.startsWith("/routes") },
  { href: "/map", label: "Map", icon: MapIcon, match: (p: string) => p.startsWith("/map") },
  { href: "/community", label: "Community", icon: CommunityIcon, match: (p: string) => p.startsWith("/community") },
  { href: "/assistant", label: "Ask AI", icon: ChatIcon, match: (p: string) => p.startsWith("/assistant") },
];

/**
 * The desktop header: the corner ribbon, the lockup, the places in the app as
 * a row of tabs, and the commuter's own things on the right.
 */
export function TopNav() {
  const pathname = usePathname();
  const pending = usePendingCount();
  const { user } = useAuth();
  const theme = useThemeSwitch();

  const items =
    user?.role === "admin"
      ? [
          ...TOP_ITEMS,
          { href: "/dashboard", label: "Dashboard", icon: DashboardIcon, match: (p: string) => p.startsWith("/dashboard") },
        ]
      : TOP_ITEMS;

  return (
    <header
      className="bg-card/90 border-border relative z-40 hidden h-(--header-h) shrink-0 items-center gap-6 border-b pr-6 pl-24 backdrop-blur md:flex"
      aria-label="ZamMove"
    >
      <span className="brand-ribbon" aria-hidden />
      {/* The waterfront, drawn faintly behind the bar: vintas, Fort Pilar, City
          Hall, the Paseo lamps. Behind the content, faded in from the left so
          it never sits under the wordmark or the tabs' labels. */}
      <span className="nav-skyline" aria-hidden />

      <Link
        href="/"
        aria-label="ZamMove home"
        className="focus-visible:ring-primary -ml-6 shrink-0 rounded-xl focus-visible:ring-2 focus-visible:outline-none"
      >
        <ZamMoveBrand subtitle={null} className="lg:hidden" />
        <ZamMoveBrand className="hidden lg:inline-flex" />
      </Link>

      <span className="bg-border h-10 w-px shrink-0" aria-hidden />

      <nav aria-label="Main" className="min-w-0">
        <ul className="flex items-center gap-1">
          {items.map((item) => {
            const active = item.match(pathname);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group focus-visible:ring-primary flex h-11 items-center gap-2.5 rounded-xl px-4 text-[0.9375rem] font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:outline-none",
                    active
                      ? "bg-maroon-soft text-primary"
                      : "text-foreground/80 hover:bg-muted hover:text-primary",
                  )}
                >
                  <item.icon size={22} strokeWidth={active ? 2.3 : 2} />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={theme.toggle}
          aria-label={theme.dark ? "Switch to light mode" : "Switch to dark mode"}
          title={theme.dark ? "Light map" : "Dark map"}
          className="group text-foreground/75 hover:bg-muted hover:text-primary focus-visible:ring-ring grid size-11 place-items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:outline-none"
        >
          <SunIcon size={20} className="hidden dark:block" />
          <MoonIcon size={20} className="block dark:hidden" />
        </button>

        <Link
          href="/community"
          aria-label={pending > 0 ? `${pending} pinned stops waiting for review` : "Community"}
          className="group text-foreground/75 hover:bg-muted hover:text-primary focus-visible:ring-ring relative grid size-11 place-items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:outline-none"
        >
          <BellIcon size={22} />
          {pending > 0 && (
            <span className="bg-pin-destination ring-card absolute top-2 right-2.5 size-2.5 rounded-full ring-2" />
          )}
        </Link>

        <Link
          href="/account"
          aria-label={user ? `Account: ${user.name}` : "Sign in"}
          className="group hover:bg-muted focus-visible:ring-ring flex items-center gap-2 rounded-full py-1 pr-2.5 pl-1 transition-colors focus-visible:ring-2 focus-visible:outline-none"
        >
          <span className="bg-muted text-foreground/80 grid size-11 place-items-center rounded-full">
            {user ? (
              <span className="text-primary text-sm font-extrabold">
                {user.name
                  .split(" ")
                  .map((part) => part[0])
                  .slice(0, 2)
                  .join("")}
              </span>
            ) : (
              <UserIcon size={22} />
            )}
          </span>
          <svg viewBox="0 0 24 24" className="text-foreground/70 size-4" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m6 9 6 6 6-6" />
          </svg>
        </Link>
      </div>
    </header>
  );
}
