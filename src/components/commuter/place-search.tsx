"use client";

/**
 * Origin and destination entry.
 *
 * Commuters name places the way the network does — "KCC", "Sevilla terminal",
 * "Pasonanca" — so ZamMove's own stops and terminals are matched instantly on
 * the device. Anything it doesn't recognise falls through to an OpenStreetMap
 * address lookup, and "Use my location" covers the common case of standing
 * somewhere and wanting to leave.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { LocateFixed, MapPin, Search, X, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { STOP_KIND } from "@/lib/format";
import { cn } from "@/lib/utils";

export type Place = { name: string; lat: number; lon: number; id?: string };

type Suggestion = Place & {
  id: string;
  detail: string;
  source: "network" | "osm" | "device";
};

function rank(name: string, query: string): number {
  const haystack = name.toLowerCase();
  const needle = query.toLowerCase();
  if (haystack === needle) return 0;
  if (haystack.startsWith(needle)) return 1;
  const index = haystack.indexOf(needle);
  if (index >= 0) return 2 + index / 100;
  // Match on any word start, so "sevilla terminal" finds "Sevilla St. Jeep Terminal".
  const words = haystack.split(/[\s,.]+/);
  if (words.some((w) => w.startsWith(needle))) return 3;
  return Infinity;
}

export function PlaceSearch({
  label,
  value,
  onChange,
  placeholder,
  autoFocus,
  tone = "origin",
}: {
  label: string;
  value: Place | null;
  onChange: (place: Place | null) => void;
  placeholder: string;
  autoFocus?: boolean;
  tone?: "origin" | "destination";
}) {
  const index = useQuery(api.network.searchIndex, {});
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [osmResults, setOsmResults] = useState<{ query: string; items: Suggestion[] }>({
    query: "",
    items: [],
  });
  const [searchingOsm, setSearchingOsm] = useState(false);
  const [locating, setLocating] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const local = useMemo<Suggestion[]>(() => {
    if (!index || query.trim().length < 2) return [];
    return index.places
      .map((place) => ({ place, score: rank(place.name, query.trim()) }))
      .filter((row) => Number.isFinite(row.score))
      .sort((a, b) => a.score - b.score)
      .slice(0, 7)
      .map(({ place }) => ({
        id: place.id,
        name: place.name,
        lat: place.lat,
        lon: place.lon,
        detail: place.proposed
          ? "Pinned by a commuter · awaiting confirmation"
          : `${STOP_KIND[place.kind as keyof typeof STOP_KIND] ?? "Stop"}${
              place.routeCodes.length ? ` · ${place.routeCodes.slice(0, 3).join(", ")}` : ""
            }`,
        source: "network" as const,
      }));
  }, [index, query]);

  // Only reach for OpenStreetMap when our own network comes up short. Results
  // are tagged with the query they answered, so a stale response can never be
  // shown against a newer one — and the effect never has to clear them.
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3 || local.length >= 3) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (cancelled) return;
      setSearchingOsm(true);
      try {
        const response = await fetch(`/api/geocode?q=${encodeURIComponent(trimmed)}`);
        const data = await response.json();
        if (cancelled) return;
        setOsmResults({
          query: trimmed,
          items: (data.results ?? []).map((r: Place & { id: string }) => ({
            ...r,
            detail: "Address on OpenStreetMap",
            source: "osm" as const,
          })),
        });
      } catch {
        if (!cancelled) setOsmResults({ query: trimmed, items: [] });
      } finally {
        if (!cancelled) setSearchingOsm(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, local.length]);

  const useMyLocation = () => {
    if (!("geolocation" in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        onChange({
          name: "My location",
          lat: position.coords.latitude,
          lon: position.coords.longitude,
        });
        setQuery("");
        setOpen(false);
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const osmForThisQuery =
    osmResults.query === query.trim() && local.length < 3 ? osmResults.items : [];
  const suggestions = [...local, ...osmForThisQuery];
  const showList = open && (suggestions.length > 0 || query.trim().length >= 2);

  return (
    <div className="relative">
      <label className="eyebrow mb-1.5 block" htmlFor={`place-${label}`}>
        {label}
      </label>

      <div className="relative">
        <span
          className={cn(
            "absolute top-1/2 left-3 z-10 -translate-y-1/2",
            tone === "origin" ? "text-primary" : "text-foreground",
          )}
        >
          {tone === "origin" ? (
            <span className="border-primary block size-3 rounded-full border-[3px]" />
          ) : (
            <MapPin className="size-4" />
          )}
        </span>

        <Input
          id={`place-${label}`}
          ref={inputRef}
          autoFocus={autoFocus}
          value={value && !open ? value.name : query}
          placeholder={placeholder}
          className="h-12 rounded-xl pr-20 pl-9 text-base"
          onFocus={() => {
            setOpen(true);
            setQuery("");
          }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
        />

        <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-0.5">
          {value && (
            <button
              type="button"
              aria-label={`Clear ${label.toLowerCase()}`}
              className="text-muted-foreground hover:text-foreground grid size-8 place-items-center rounded-lg"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange(null);
                setQuery("");
                inputRef.current?.focus();
              }}
            >
              <X className="size-4" />
            </button>
          )}
          <button
            type="button"
            aria-label="Use my location"
            className="text-muted-foreground hover:text-primary grid size-8 place-items-center rounded-lg"
            onMouseDown={(e) => e.preventDefault()}
            onClick={useMyLocation}
          >
            {locating ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <LocateFixed className="size-4" />
            )}
          </button>
        </div>
      </div>

      {showList && (
        <ul
          className="border-border bg-popover absolute inset-x-0 top-full z-50 mt-1 max-h-72 overflow-y-auto rounded-xl border shadow-lg"
          role="listbox"
        >
          {suggestions.map((suggestion) => (
            <li key={suggestion.id}>
              <button
                type="button"
                className="hover:bg-muted flex w-full items-start gap-2.5 px-3 py-2.5 text-left"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(suggestion);
                  setQuery("");
                  setOpen(false);
                }}
              >
                <span className="text-muted-foreground mt-0.5">
                  {suggestion.source === "osm" ? (
                    <Search className="size-4" />
                  ) : (
                    <MapPin className="size-4" />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{suggestion.name}</span>
                  <span className="text-muted-foreground block truncate text-xs">
                    {suggestion.detail}
                  </span>
                </span>
              </button>
            </li>
          ))}

          {searchingOsm && (
            <li className="text-muted-foreground flex items-center gap-2 px-3 py-2.5 text-xs">
              <Loader2 className="size-3.5 animate-spin" /> Searching OpenStreetMap…
            </li>
          )}

          {!suggestions.length && !searchingOsm && query.trim().length >= 2 && (
            <li className="text-muted-foreground px-3 py-3 text-xs">
              Nothing matched “{query.trim()}”. Try a barangay, terminal or landmark.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
