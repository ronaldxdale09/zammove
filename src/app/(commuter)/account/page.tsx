"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { useTheme } from "next-themes";
import { api } from "@convex/_generated/api";
import { Bus, LayoutDashboard, LogOut, Moon, Sun, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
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
        <p className="eyebrow">Mi cuenta</p>
        <h1 className="display-wide mt-1 text-[1.5rem] leading-none">Account</h1>
      </header>

      {status === "loading" ? (
        <p className="text-muted-foreground text-sm">Checking your session…</p>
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
                      <p className="text-muted-foreground text-[11px]">
                        {STOP_KIND[stop.kind]}
                      </p>
                    </div>
                    <span
                      className={
                        stop.status === "published"
                          ? "text-live text-[11px] font-semibold"
                          : stop.status === "rejected"
                            ? "text-destructive text-[11px] font-semibold"
                            : "text-muted-foreground text-[11px]"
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

          <div className="mt-6 flex gap-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            >
              {resolvedTheme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
              {resolvedTheme === "dark" ? "Light map" : "Dark map"}
            </Button>
            <Button variant="ghost" onClick={() => signOut()}>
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

      <p className="text-muted-foreground mt-8 text-[11px] leading-relaxed">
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
