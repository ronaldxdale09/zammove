"use client";

/**
 * Dashboard charts, built in plain SVG/CSS against the app's own tokens.
 *
 * Two measures share one axis because they share a unit (counts per hour):
 * vehicles the city put on the road, and trips commuters asked for. The gap
 * between the two lines is the whole point of the screen.
 */
import { useState } from "react";
import { cn } from "@/lib/utils";

export const SERIES = {
  supply: { label: "Trips run", color: "var(--series-supply)" },
  demand: { label: "Trips requested", color: "var(--series-demand)" },
} as const;

export function ChartLegend({ className }: { className?: string }) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-4", className)}>
      {Object.entries(SERIES).map(([key, series]) => (
        <li key={key} className="text-muted-foreground flex items-center gap-1.5 text-[11px]">
          <span
            className="size-2.5 rounded-[2px]"
            style={{ background: series.color }}
            aria-hidden
          />
          {series.label}
        </li>
      ))}
    </ul>
  );
}

/** Grouped bars, one pair per hour. Hover gives the exact figures. */
/** Hour buckets arrive as timestamps and are labelled in the viewer's zone. */
const hourLabel = (start: number) =>
  new Date(start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });

export function HourlyBars({
  hours,
}: {
  hours: { start: number; trips: number; searches: number }[];
}) {
  const [selectedStart, setSelectedStart] = useState<number | null>(null);
  const max = Math.max(1, ...hours.flatMap((h) => [h.trips, h.searches]));

  return (
    <figure className="mt-1">
      <div
        className="flex h-40 items-end gap-[3px]"
        role="img"
        aria-label={`Trips run and trips requested, by hour. Peak ${max}.`}
      >
        {hours.map((hour, index) => {
          const isSelected = selectedStart === hour.start;
          const nearLeft = index < 2;
          const nearRight = index >= hours.length - 2;
          return (
            <button
              key={hour.start}
              type="button"
              onClick={() => setSelectedStart((prev) => (prev === hour.start ? null : hour.start))}
              aria-label={`${hourLabel(hour.start)}: ${hour.trips} run, ${hour.searches} requested`}
              className="group focus-visible:ring-ring relative flex h-full flex-1 items-end justify-center gap-[2px] rounded-t focus-visible:ring-2 focus-visible:outline-none"
            >
              {/* 2px surface gap between the paired bars keeps them separable. */}
              <Bar value={hour.trips} max={max} color={SERIES.supply.color} />
              <Bar value={hour.searches} max={max} color={SERIES.demand.color} />

              <div
                role="tooltip"
                className={cn(
                  "bg-ink text-ink-foreground pointer-events-none absolute bottom-full z-20 mb-1.5 rounded-md px-2.5 py-1.5 text-left text-xs whitespace-nowrap shadow-lg",
                  isSelected ? "block" : "hidden group-hover:block group-focus-visible:block",
                  nearLeft
                    ? "left-0"
                    : nearRight
                      ? "right-0"
                      : "left-1/2 -translate-x-1/2",
                )}
              >
                <p className="font-semibold" data-numeric>
                  {hourLabel(hour.start)}
                </p>
                <p data-numeric>{hour.trips} run</p>
                <p data-numeric>{hour.searches} requested</p>
              </div>
            </button>
          );
        })}
      </div>

      <div className="text-muted-foreground mt-1.5 flex justify-between text-xs" data-numeric>
        <span>{hours[0] ? hourLabel(hours[0].start) : ""}</span>
        <span>{hours.at(-1) ? hourLabel(hours.at(-1)!.start) : ""}</span>
      </div>
    </figure>
  );
}

function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  return (
    <span
      className="w-full rounded-t-[4px] transition-[height]"
      style={{
        height: `${Math.max(value > 0 ? 3 : 0, (value / max) * 100)}%`,
        background: color,
      }}
    />
  );
}

/**
 * Planned wait versus the wait commuters actually get. Above 1.0 means the
 * corridor is thinner than the route plan promises.
 */
export function ServiceGapBar({ gap }: { gap: number | null }) {
  if (gap === null) {
    return <span className="text-muted-foreground text-[11px]">No service</span>;
  }
  const status =
    gap <= 1.15
      ? { tone: "var(--status-good)", label: "On plan" }
      : gap <= 1.6
        ? { tone: "var(--status-warn)", label: "Thin" }
        : { tone: "var(--status-critical)", label: "Short" };

  return (
    <span className="flex items-center justify-end gap-2">
      <span className="bg-muted relative h-1.5 w-14 overflow-hidden rounded-full">
        <span
          className="absolute inset-y-0 left-0 rounded-full"
          style={{
            width: `${Math.min(100, (gap / 2.5) * 100)}%`,
            background: status.tone,
          }}
        />
      </span>
      {/* Never colour alone: the label and the ratio both carry the state. */}
      <span className="w-16 text-right text-[11px] font-semibold" style={{ color: status.tone }}>
        {status.label} ×<span data-numeric>{gap.toFixed(1)}</span>
      </span>
    </span>
  );
}

export function StatTile({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: string;
}) {
  return (
    <div className="border-border bg-card rounded-xl border p-4">
      <p className="eyebrow">{label}</p>
      <p
        className="display-wide mt-1.5 text-3xl leading-none"
        data-numeric
        style={tone ? { color: tone } : undefined}
      >
        {value}
      </p>
      {hint && <p className="text-muted-foreground mt-1.5 text-xs">{hint}</p>}
    </div>
  );
}
