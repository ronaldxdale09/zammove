"use client";

import { cn } from "@/lib/utils";
import { OCCUPANCY } from "@/lib/format";

/** A route code set the way it is painted on a jeepney's windshield board. */
export function RouteBadge({
  code,
  color,
  size = "md",
  className,
}: {
  code: string;
  color: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "signboard inline-flex shrink-0 items-center justify-center text-white",
        size === "sm" && "min-w-8 px-1.5 py-0.5 text-[10px]",
        size === "md" && "min-w-10 px-2 py-1 text-xs",
        size === "lg" && "min-w-14 px-2.5 py-1.5 text-base",
        className,
      )}
      style={{ background: color }}
    >
      {code}
    </span>
  );
}

/** Live means a vehicle is broadcasting right now — say so, and show it. */
export function LiveDot({ className, label }: { className?: string; label?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <span className="relative flex size-2">
        <span className="bg-live absolute inline-flex size-full animate-ping rounded-full opacity-60" />
        <span className="bg-live relative inline-flex size-2 rounded-full" />
      </span>
      {label && <span className="text-live text-[11px] font-semibold">{label}</span>}
    </span>
  );
}

export function OccupancyPill({ occupancy }: { occupancy: string }) {
  const entry = OCCUPANCY[occupancy as keyof typeof OCCUPANCY] ?? OCCUPANCY.seats;
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium">
      <span className="size-2 rounded-full" style={{ background: entry.tone }} />
      {entry.label}
    </span>
  );
}

/** A labelled figure. Used wherever three numbers need to be read at a glance. */
export function Stat({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <p className="eyebrow mb-0.5 truncate">{label}</p>
      <p className="display-wide text-[1.0625rem] leading-none" data-numeric>
        {value}
      </p>
      {hint && <p className="text-muted-foreground mt-1 truncate text-[11px]">{hint}</p>}
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="px-5 py-10 text-center">
      <p className="display-wide text-base">{title}</p>
      {children && (
        <p className="text-muted-foreground mx-auto mt-2 max-w-xs text-sm leading-relaxed">
          {children}
        </p>
      )}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
