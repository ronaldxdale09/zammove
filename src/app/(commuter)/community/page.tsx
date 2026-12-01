"use client";

/**
 * Community mapping.
 *
 * Zamboanga's real loading points are known by the people standing at them, not
 * by any published document. This screen is where that knowledge gets added —
 * and where it gets checked before it becomes part of the network.
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { toast } from "sonner";
import { Check, MapPinPlus, X, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { RouteBadge, EmptyState } from "@/components/commuter/bits";
import { useMapScene } from "@/components/shell/scene";
import { useAuth } from "@/lib/auth-client";
import { STOP_KIND } from "@/lib/format";
import Link from "next/link";

export default function CommunityPage() {
  const { user, token } = useAuth();
  const { scene, setScene, resetScene, setSheetHeight } = useMapScene();
  const pending = useQuery(api.contributions.pendingStops, { token });
  const routes = useQuery(api.network.listRoutes, {});
  const leaders = useQuery(api.contributions.leaderboard, {});
  const propose = useMutation(api.contributions.proposeStop);
  const vote = useMutation(api.contributions.voteOnStop);

  const [name, setName] = useState("");
  const [kind, setKind] = useState<"terminal" | "official" | "loading">("loading");
  const [routeCode, setRouteCode] = useState<string>("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setScene({ dimRoutes: false, highlightRoutes: [], legs: [], showStops: true });
    return () => {
      resetScene();
    };
  }, [setScene, resetScene]);

  const startPinning = () => {
    setScene({ pinMode: true });
    setSheetHeight("peek");
    toast.info("Tap the spot on the map where jeepneys load.");
  };

  const cancelPinning = () => setScene({ pinMode: false, pendingPin: null });

  const submit = async () => {
    if (!scene.pendingPin || !token) return;
    setSaving(true);
    try {
      await propose({
        token,
        name: name.trim(),
        kind,
        lat: scene.pendingPin.lat,
        lon: scene.pendingPin.lon,
        routeCodes: routeCode ? [routeCode] : [],
        note: note.trim() || undefined,
      });
      toast.success("Pinned. Three commuters need to confirm it.");
      setName("");
      setNote("");
      setRouteCode("");
      cancelPinning();
    } catch (error) {
      toast.error((error as Error).message.replace(/^\[.*?\]\s*/, ""));
    } finally {
      setSaving(false);
    }
  };

  const castVote = async (stopId: string, approve: boolean) => {
    try {
      const result = await vote({ token: token!, stopId: stopId as Id<"stops">, approve });
      toast.success(
        result.status === "published"
          ? "That stop is now part of the network."
          : approve
            ? "Confirmed."
            : "Marked as not there.",
      );
    } catch (error) {
      toast.error((error as Error).message.replace(/^\[.*?\]\s*/, ""));
    }
  };

  return (
    <div className="px-5 pb-6">
      <header className="pt-1 pb-4 md:pt-3">
        <p className="eyebrow max-md:hidden">Mapa de nosotros</p>
        <h1 className="section-title mt-1 text-[1.75rem] max-md:hidden">Community map</h1>
        <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
          Add the loading points you actually use, and confirm the ones other
          commuters have pinned.
        </p>
      </header>

      {!user ? (
        <div className="border-border rounded-xl border border-dashed p-4">
          <p className="text-sm font-semibold">Sign in to map your city</p>
          <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
            Pins are tied to an account so the network can tell a real correction
            from noise.
          </p>
          <Button asChild size="sm" className="mt-3">
            <Link href="/sign-in?next=/community">Sign in</Link>
          </Button>
        </div>
      ) : scene.pinMode ? (
        /* -- placing a pin ------------------------------------------------ */
        <section className="border-primary bg-card rounded-xl border-2 border-dashed p-4">
          {!scene.pendingPin ? (
            <>
              <p className="text-sm font-semibold">Tap the map</p>
              <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                Put the pin exactly where jeepneys pull over. You can drag it
                afterwards to get it right.
              </p>
              <Button variant="ghost" size="sm" className="mt-3" onClick={cancelPinning}>
                Cancel
              </Button>
            </>
          ) : (
            <div className="space-y-3">
              <div>
                <Label htmlFor="pin-name" className="eyebrow mb-1.5 block">
                  What do people call this spot?
                </Label>
                <Input
                  id="pin-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Guiwan public market waiting shed"
                  className="h-11 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="eyebrow mb-1.5 block">Type</Label>
                  <Select value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
                    <SelectTrigger className="h-11 w-full rounded-lg">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="loading">{STOP_KIND.loading}</SelectItem>
                      <SelectItem value="official">{STOP_KIND.official}</SelectItem>
                      <SelectItem value="terminal">{STOP_KIND.terminal}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="eyebrow mb-1.5 block">Route</Label>
                  <Select value={routeCode} onValueChange={setRouteCode}>
                    <SelectTrigger className="h-11 w-full rounded-lg">
                      <SelectValue placeholder="Which jeepney?" />
                    </SelectTrigger>
                    <SelectContent>
                      {(routes ?? []).map((route) => (
                        <SelectItem key={route.code} value={route.code}>
                          {route.code} · {route.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label htmlFor="pin-note" className="eyebrow mb-1.5 block">
                  Anything worth knowing? (optional)
                </Label>
                <Textarea
                  id="pin-note"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Morning only, or in front of the bakery…"
                  className="min-h-16 rounded-lg text-sm"
                />
              </div>

              <div className="flex gap-2">
                <Button
                  className="flex-1"
                  disabled={name.trim().length < 3 || saving}
                  onClick={submit}
                >
                  {saving ? "Pinning…" : "Pin this stop"}
                </Button>
                <Button variant="outline" onClick={cancelPinning}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </section>
      ) : (
        <Button className="h-12 w-full rounded-xl text-base" onClick={startPinning}>
          <MapPinPlus className="size-4" /> Pin a loading point
        </Button>
      )}

      {/* -- review queue -------------------------------------------------- */}
      <section className="mt-7">
        <h2 className="eyebrow mb-2">
          Waiting for confirmation {pending ? `(${pending.length})` : ""}
        </h2>

        {pending && pending.length === 0 && (
          <EmptyState title="Nothing to review">
            Every pinned stop has been decided. Add one you know about.
          </EmptyState>
        )}

        <ul className="space-y-2">
          {(pending ?? []).map((stop) => (
            <li key={stop._id} className="border-border bg-card rounded-xl border p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{stop.name}</p>
                  <p className="text-muted-foreground mt-0.5 text-[11px]">
                    {STOP_KIND[stop.kind]} · pinned by {stop.proposerName}
                  </p>
                </div>
                <span className="text-muted-foreground shrink-0 text-[11px]" data-numeric>
                  {stop.approvals}/3 confirmed
                </span>
              </div>

              {stop.note && (
                <p className="text-muted-foreground mt-2 text-xs italic">“{stop.note}”</p>
              )}

              {stop.routeCodes.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {stop.routeCodes.map((code) => (
                    <RouteBadge key={code} code={code} color="var(--ink-soft)" size="sm" />
                  ))}
                </div>
              )}

              {user && !stop.isMine && (
                <div className="mt-3 flex gap-2">
                  <Button
                    size="sm"
                    variant={stop.myVote === "approve" ? "default" : "outline"}
                    className="flex-1"
                    onClick={() => castVote(stop._id, true)}
                  >
                    <Check className="size-3.5" /> It&apos;s there
                  </Button>
                  <Button
                    size="sm"
                    variant={stop.myVote === "reject" ? "destructive" : "outline"}
                    className="flex-1"
                    onClick={() => castVote(stop._id, false)}
                  >
                    <X className="size-3.5" /> Not there
                  </Button>
                </div>
              )}
              {stop.isMine && (
                <p className="text-muted-foreground mt-2 text-xs">
                  Your pin — someone else has to confirm it.
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* -- contributors -------------------------------------------------- */}
      {leaders && leaders.length > 0 && (
        <section className="mt-7">
          <h2 className="eyebrow mb-2 flex items-center gap-1.5">
            <Trophy className="size-3.5" /> Top mappers
          </h2>
          <ul className="divide-border divide-y">
            {leaders.map((leader, i) => (
              <li key={leader.name} className="flex items-center gap-3 py-2">
                <span className="display-wide text-muted-foreground w-5 text-sm" data-numeric>
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm">{leader.name}</span>
                <span className="display-wide text-sm" data-numeric>
                  {leader.points}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
