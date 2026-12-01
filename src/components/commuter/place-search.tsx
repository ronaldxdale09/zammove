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
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { X, Loader2 } from "lucide-react";
import { PinIcon as MapPin, SearchIcon as Search } from "@/components/icons/animated-icons";
import { LocateIcon } from "@/components/icons/animated-icons";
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
  allowLocation = tone === "origin",
  embedded = false,
}: {
  label: string;
  value: Place | null;
  onChange: (place: Place | null) => void;
  placeholder: string;
  autoFocus?: boolean;
  tone?: "origin" | "destination";
  allowLocation?: boolean;
  /** Render borderless inside a unified From/To card. */
  embedded?: boolean;
}) {
  const index = useQuery(api.network.searchIndex, {});
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [osmResults, setOsmResults] = useState<{ query: string; items: Suggestion[] }>({
    query: "",
    items: [],
  });
  const [searchingOsm, setSearchingOsm] = useState(false);
  const [locating, setLocating] = useState(false);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const inputId = useId();

  const trimmed = query.trim();

  // Popular terminals & landmarks shown immediately when focused and empty.
  const popular = useMemo<Suggestion[]>(() => {
    if (!index) return [];
    return index.places
      .filter((p) => !p.proposed && (p.kind === "terminal" || p.kind === "official"))
      .slice(0, 6)
      .map((place) => ({
        id: place.id,
        name: place.name,
        lat: place.lat,
        lon: place.lon,
        detail: `${STOP_KIND[place.kind as keyof typeof STOP_KIND] ?? "Stop"}${
          place.routeCodes.length ? ` · ${place.routeCodes.slice(0, 3).join(", ")}` : ""
        }`,
        source: "network" as const,
      }));
  }, [index]);

  const local = useMemo<Suggestion[]>(() => {
    if (!index || trimmed.length < 2) return [];
    return index.places
      .map((place) => ({ place, score: rank(place.name, trimmed) }))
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
  }, [index, trimmed]);

  // Only reach for OpenStreetMap when our own network comes up short.
  useEffect(() => {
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
  }, [trimmed, local.length]);

  const useMyLocation = useCallback(() => {
    if (!("geolocation" in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        onChange({
          name: "My location",
          lat: position.coords.latitude,
          lon: position.coords.longitude,
        });
        setQuery("My location");
        setOpen(false);
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }, [onChange]);

  const osmForThisQuery =
    osmResults.query === trimmed && local.length < 3 ? osmResults.items : [];
  const isShowingPopular = trimmed.length < 2;
  const suggestions = isShowingPopular ? popular : [...local, ...osmForThisQuery];
  const showList = open && (suggestions.length > 0 || trimmed.length >= 2 || allowLocation);

  // Measure anchor for the portalled dropdown so it never clips inside SheetPanel
  // or slides behind BottomNav on mobile.
  useLayoutEffect(() => {
    if (!showList) return;
    const update = () => {
      if (wrapperRef.current) {
        setAnchorRect(wrapperRef.current.getBoundingClientRect());
      }
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [showList]);

  const selectSuggestion = useCallback(
    (suggestion: Suggestion) => {
      onChange(suggestion);
      setQuery(suggestion.name);
      setOpen(false);
      setActiveIndex(-1);
      inputRef.current?.blur();
    },
    [onChange],
  );

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showList) {
      if (event.key === "ArrowDown") {
        setOpen(true);
        setActiveIndex(0);
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
      }
    } else if (event.key === "Enter") {
      if (activeIndex >= 0 && suggestions[activeIndex]) {
        event.preventDefault();
        selectSuggestion(suggestions[activeIndex]);
      } else if (suggestions.length === 1) {
        event.preventDefault();
        selectSuggestion(suggestions[0]);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      setActiveIndex(-1);
      inputRef.current?.blur();
    }
  };

  const displayValue = open ? query : (value?.name ?? "");

  const dropdown =
    showList && anchorRect && typeof document !== "undefined"
      ? createPortal(
          <ul
            id={listboxId}
            role="listbox"
            aria-label={`${label} suggestions`}
            style={{
              position: "fixed",
              top: Math.min(anchorRect.bottom + 6, window.innerHeight - 240),
              left: anchorRect.left,
              width: anchorRect.width,
            }}
            className="border-border bg-popover text-popover-foreground z-[70] max-h-64 overflow-y-auto rounded-xl border py-1 shadow-xl"
          >
            {allowLocation && isShowingPopular && (
              <li role="presentation">
                <button
                  type="button"
                  className="hover:bg-muted text-primary flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm font-semibold transition-colors"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={useMyLocation}
                >
                  {locating ? (
                    <Loader2 className="size-4 shrink-0 animate-spin" />
                  ) : (
                    <LocateIcon size={16} className="shrink-0" />
                  )}
                  <span>Use my current location</span>
                </button>
              </li>
            )}

            {isShowingPopular && suggestions.length > 0 && (
              <li
                role="presentation"
                className="eyebrow border-border/60 border-t px-3 pt-2 pb-1 text-[10px]"
              >
                Popular stops &amp; landmarks
              </li>
            )}

            {suggestions.map((suggestion, idx) => {
              const active = idx === activeIndex;
              return (
                <li
                  key={suggestion.id}
                  id={`${listboxId}-opt-${idx}`}
                  role="option"
                  aria-selected={active}
                >
                  <button
                    type="button"
                    className={cn(
                      "flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors",
                      active ? "bg-muted" : "hover:bg-muted/70",
                    )}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => selectSuggestion(suggestion)}
                  >
                    <span className="text-muted-foreground mt-0.5 shrink-0">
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
              );
            })}

            {searchingOsm && (
              <li className="text-muted-foreground flex items-center gap-2 px-3 py-2.5 text-xs">
                <Loader2 className="size-3.5 animate-spin" /> Searching OpenStreetMap…
              </li>
            )}

            {!suggestions.length && !searchingOsm && trimmed.length >= 2 && (
              <li className="text-muted-foreground px-3 py-3 text-xs">
                Nothing matched “{trimmed}”. Try a barangay, terminal or landmark.
              </li>
            )}
          </ul>,
          document.body,
        )
      : null;

  return (
    <div ref={wrapperRef} className="relative">
      {!embedded && (
        <label className="eyebrow mb-1.5 block" htmlFor={inputId}>
          {label}
        </label>
      )}

      <div className="relative flex items-center">
        {!embedded && (
          <span
            className={cn(
              "pointer-events-none absolute top-1/2 left-3 z-10 -translate-y-1/2",
              tone === "origin" ? "text-primary" : "text-foreground",
            )}
          >
            {tone === "origin" ? (
              <span className="border-primary block size-3 rounded-full border-[3px]" />
            ) : (
              <MapPin className="size-4" />
            )}
          </span>
        )}

        <input
          id={inputId}
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label={label}
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={showList ? listboxId : undefined}
          aria-activedescendant={
            showList && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined
          }
          autoFocus={autoFocus}
          autoComplete="off"
          value={displayValue}
          placeholder={placeholder}
          className={cn(
            "text-foreground placeholder:text-muted-foreground w-full min-w-0 bg-transparent text-sm font-medium outline-none md:text-sm",
            embedded
              ? cn("h-8 py-0 text-[1.0625rem] md:text-[1.0625rem]", allowLocation ? "pr-16" : "pr-9")
              : cn(
                  "border-input focus-visible:border-ring focus-visible:ring-ring/50 h-12 rounded-xl border pl-9 text-base transition-colors focus-visible:ring-3",
                  allowLocation ? "pr-20" : "pr-11",
                ),
          )}
          onFocus={(event) => {
            setOpen(true);
            setActiveIndex(-1);
            setQuery(value?.name ?? "");
            // Select existing text so typing replaces it without wiping it on click.
            const target = event.currentTarget;
            requestAnimationFrame(() => target.select());
          }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(-1);
            setOpen(true);
          }}
        />

        <div className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center gap-0.5">
          {(value || (open && query)) && (
            <button
              type="button"
              aria-label={`Clear ${label.toLowerCase()}`}
              className="text-muted-foreground hover:bg-muted hover:text-foreground grid size-7 place-items-center rounded-lg transition-colors"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange(null);
                setQuery("");
                setActiveIndex(-1);
                inputRef.current?.focus();
              }}
            >
              <X className="size-3.5" />
            </button>
          )}
          {allowLocation && (
            <button
              type="button"
              aria-label="Use my location"
              title="Use my current location"
              className="group text-muted-foreground hover:bg-muted hover:text-primary grid size-8 place-items-center rounded-lg transition-colors"
              onMouseDown={(e) => e.preventDefault()}
              onClick={useMyLocation}
            >
              {locating ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <LocateIcon size={17} />
              )}
            </button>
          )}
        </div>
      </div>

      {dropdown}
    </div>
  );
}
