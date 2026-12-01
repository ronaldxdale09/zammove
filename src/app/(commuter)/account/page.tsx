"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { useTheme } from "next-themes";
import { api } from "@convex/_generated/api";
import { ChevronRightIcon as ChevronRight, DashboardIcon as LayoutDashboard, JeepneyIcon as Bus, LogOutIcon as LogOut, MoonIcon as Moon, SunIcon as Sun } from "@/components/icons/animated-icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Stat } from "@/components/commuter/bits";
import { ZamMoveLogo, VintaEdge } from "@/components/brand/vinta";
import { useMapScene } from "@/components/shell/scene";
import { useAuth } from "@/lib/auth-client";
import { STOP_KIND } from "@/lib/format";

export default function AccountPage() {
  const { user, token, signOut, status } = useAuth();
  const contributions = useQuery(api.contributions.myContributions, { token });
  const { resetScene } = useMapScene();
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => resetScene(), [resetScene]);

  return (
    <div className="px-5 pb-6">
      <header className="pt-1 pb-4 md:pt-3">
        <p className="eyebrow max-md:hidden">Mi cuenta</p>
        <h1 className="section-title mt-1 text-[1.75rem] max-md:hidden">Account</h1>
      </header>

      {status === "loading" ? (
        <div className="space-y-3" aria-label="Loading account">
          <Skeleton className="h-24 w-full rounded-xl" />
          <div className="grid grid-cols-3 gap-3">
            <Skeleton className="h-14 rounded-lg" />
            <Skeleton className="h-14 rounded-lg" />
            <Skeleton className="h-14 rounded-lg" />
          </div>
        </div>
      ) : user ? (
        <>
          <div className="border-border bg-card overflow-hidden rounded-xl border">
            <VintaEdge />
            <div className="p-4">
              <p className="display-wide text-lg leading-tight">{user.name}</p>
              <p className="text-muted-foreground text-xs">{user.email}</p>
              <p className="text-muted-foreground mt-1 text-xs capitalize">
                {user.role === "admin" ? "City transport office" : user.role}
              </p>
            </div>
          </div>

          {contributions && (
            <dl className="mt-4 grid grid-cols-3 gap-3">
              <Stat label="Points" value={contributions.points} />
              <Stat label="Pins added" value={contributions.published} />
              <Stat label="Confirmed" value={contributions.confirmations} />
            </dl>
          )}

          {contributions && contributions.pinned.length > 0 && (
            <section className="mt-6">
              <h2 className="eyebrow mb-2">Your pins</h2>
              <ul className="divide-border divide-y">
                {contributions.pinned.slice(0, 8).map((stop) => (
                  <li key={stop._id} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{stop.name}</p>
                      <p className="text-muted-foreground text-xs">
                        {STOP_KIND[stop.kind]}
                      </p>
                    </div>
                    <span
                      className={
                        stop.status === "published"
                          ? "text-live text-xs font-semibold"
                          : stop.status === "rejected"
                            ? "text-destructive text-xs font-semibold"
                            : "text-muted-foreground text-xs"
                      }
                    >
                      {stop.status === "published"
                        ? "On the map"
                        : stop.status === "rejected"
                          ? "Not there"
                          : `${stop.approvals}/3`}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="mt-6 space-y-2">
            {(user.role === "driver" || user.role === "admin") && (
              <AccountLink href="/drive" icon={Bus} label="Driver mode" hint="Share your GPS while in service" />
            )}
            {user.role === "admin" && (
              <AccountLink
                href="/dashboard"
                icon={LayoutDashboard}
                label="Mobility dashboard"
                hint="Fleet, corridors and service gaps"
              />
            )}
          </section>

          <div className="mt-6">
            <Button variant="ghost" className="w-full justify-start" onClick={() => signOut()}>
              <LogOut className="size-4" /> Sign out
            </Button>
          </div>
        </>
      ) : (
        <div className="border-border rounded-xl border p-5 text-center">
          <ZamMoveLogo className="mx-auto" />
          <p className="mt-3 text-sm leading-relaxed">
            Sign in to pin loading points, confirm other commuters&apos; pins, and —
            if you drive — share your route.
          </p>
          <div className="mt-4 flex gap-2">
            <Button asChild className="flex-1">
              <Link href="/sign-in">Sign in</Link>
            </Button>
            <Button asChild variant="outline" className="flex-1">
              <Link href="/sign-up">Create account</Link>
            </Button>
          </div>
        </div>
      )}

      {/* Map appearance is available to every commuter — signed in or not. */}
      <section className="mt-6">
        <h2 className="eyebrow mb-2">Map appearance</h2>
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full justify-between rounded-xl px-3.5"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        >
          <span className="flex items-center gap-2 text-sm font-medium">
            <Sun className="hidden size-4 dark:block" />
            <Moon className="block size-4 dark:hidden" />
            <span className="hidden dark:inline">Switch to daylight map</span>
            <span className="inline dark:hidden">Switch to night map</span>
          </span>
          <span className="text-muted-foreground text-xs">
            <span className="hidden dark:inline">Dark</span>
            <span className="inline dark:hidden">Light</span>
          </span>
        </Button>
      </section>

      <p className="text-muted-foreground mt-8 text-xs leading-relaxed">
        Map data © OpenStreetMap contributors. Route alignments are community
        contributions and are not an official publication of the City Government
        of Zamboanga.
      </p>
    </div>
  );
}

function AccountLink({
  href,
  icon: Icon,
  label,
  hint,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  hint: string;
}) {
  return (
    <Link
      href={href}
      className="border-border bg-card hover:border-foreground/25 flex items-center gap-3 rounded-xl border p-3 transition-colors"
    >
      <span className="bg-ink text-ink-foreground grid size-9 shrink-0 place-items-center rounded-lg">
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="text-muted-foreground block truncate text-xs">{hint}</span>
      </span>
      <ChevronRight className="text-muted-foreground size-4" />
    </Link>
  );
}
