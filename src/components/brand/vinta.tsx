/**
 * The vinta — Zamboanga's outrigger sailboat, and this product's mark.
 *
 * Its sail is a stack of hard-edged coloured bands, never a gradient. The same
 * six bands colour the routes on the map, the legs of an itinerary and the
 * series in the dashboard, so the identity and the data are the same system.
 */
import { cn } from "@/lib/utils";

/** The sail, in order from head to foot. */
export const BANDS = [
  "var(--band-1)",
  "var(--band-2)",
  "var(--band-3)",
  "var(--band-4)",
  "var(--band-5)",
  "var(--band-6)",
] as const;

/** Deliberately unequal, the way a real sail is sewn. */
const WEIGHTS = [1.15, 0.8, 1.35, 0.7, 1.1, 0.9];

/**
 * The grab handle on the bottom sheet, woven as a sail.
 *
 * The sheet is the thing you pull up over the map, so its handle is where the
 * sail belongs — one small, deliberate mark rather than a rainbow rule running
 * the full width of the screen.
 */
export function VintaHandle({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex h-1.5 w-10 overflow-hidden rounded-full opacity-80 transition-opacity",
        className,
      )}
      aria-hidden
    >
      <i className="bg-maroon block h-full w-[70%]" />
      <i className="bg-gold block h-full w-[30%]" />
    </span>
  );
}

/** The signature edge: a sail's worth of bands, four pixels tall. */
export function VintaEdge({ className }: { className?: string }) {
  return (
    <div className={cn("vinta-edge", className)} aria-hidden>
      <i className="bg-maroon" style={{ width: "78%" }} />
      <i className="bg-gold" style={{ width: "22%" }} />
    </div>
  );
}

/** Sail geometry: apex at the masthead, foot along the bottom, leech vertical. */
const SAIL = { apexY: 4.5, footY: 25.5, tackX: 7.5, leechX: 25 };

/** Where the luff sits at a given height — used to cut each band to the sail. */
function luffX(y: number): number {
  const t = (y - SAIL.apexY) / (SAIL.footY - SAIL.apexY);
  return SAIL.leechX + (SAIL.tackX - SAIL.leechX) * t;
}

/** Band boundaries down the sail, precomputed so rendering stays pure. */
const BAND_EDGES: [number, number][] = (() => {
  const span = SAIL.footY - SAIL.apexY;
  const total = WEIGHTS.reduce((a, b) => a + b, 0);
  let cursor = SAIL.apexY;
  return WEIGHTS.map((weight) => {
    const top = cursor;
    cursor = top + (weight / total) * span;
    return [top, cursor] as [number, number];
  });
})();

export function VintaMark({
  className,
  title = "ZamMove",
}: {
  className?: string;
  title?: string;
}) {
  return (
    <svg viewBox="0 0 32 32" className={className} role="img" aria-label={title}>
      {BAND_EDGES.map(([top, bottom], i) => (
        // Each band is cut to the sail directly, so the mark needs no clip path
        // and stays renderable anywhere, including on the server.
        <polygon
          key={BANDS[i]}
          fill={BANDS[i]}
          points={`${luffX(top)},${top} ${SAIL.leechX},${top} ${SAIL.leechX},${bottom} ${luffX(bottom)},${bottom}`}
        />
      ))}

      {/* Mast along the leech, and the hull below. */}
      <path d="M25 3.2 V26" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" fill="none" />
      <path
        d="M3 26.6 Q16 31.4 29 26.6"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

/**
 * The jeepney mark, generated for the brand (public/brand/jeepney-mark.png).
 * On hover of the mark or any `group` around it, it bounces on its suspension.
 */
export function JeepneyMark({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a fixed-size brand mark; no responsive sizes to optimise
    <img
      src="/brand/jeepney-mark.png"
      alt=""
      aria-hidden
      draggable={false}
      className={cn("jeepney-mark object-contain select-none dark:brightness-[1.6] dark:saturate-50", className)}
    />
  );
}

/** Header lockup: jeepney mark, two-tone wordmark, and the line under it. */
export function ZamMoveBrand({
  className,
  subtitle = "Zamboanga City Jeepney Guide",
}: {
  className?: string;
  subtitle?: string | null;
}) {
  return (
    <span className={cn("group inline-flex items-center gap-3", className)}>
      <JeepneyMark className="h-11 w-14 shrink-0" />
      <span className="flex flex-col">
        <span className="wordmark text-[2rem]">
          Zam<b>Move</b>
        </span>
        {subtitle && (
          <span className="text-foreground/80 mt-1 text-[0.8125rem] leading-none font-medium">
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}

export function ZamMoveLogo({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <JeepneyMark className="h-7 w-9 shrink-0" />
      {!compact && (
        <span className="wordmark text-[1.25rem]">
          Zam<b>Move</b>
        </span>
      )}
    </span>
  );
}
