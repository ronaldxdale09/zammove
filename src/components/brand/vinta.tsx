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
  const total = WEIGHTS.reduce((a, b) => a + b, 0);
  return (
    <span
      className={cn(
        "flex h-1.5 w-10 overflow-hidden rounded-full opacity-80 transition-opacity",
        className,
      )}
      aria-hidden
    >
      {BANDS.map((color, i) => (
        <i
          key={color}
          className="block h-full"
          style={{ background: color, width: `${(WEIGHTS[i] / total) * 100}%` }}
        />
      ))}
    </span>
  );
}

/** The signature edge: a sail's worth of bands, four pixels tall. */
export function VintaEdge({ className }: { className?: string }) {
  const total = WEIGHTS.reduce((a, b) => a + b, 0);
  return (
    <div className={cn("vinta-edge", className)} aria-hidden>
      {BANDS.map((color, i) => (
        <i key={color} style={{ background: color, width: `${(WEIGHTS[i] / total) * 100}%` }} />
      ))}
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

export function ZamMoveLogo({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <VintaMark className="size-7 shrink-0" />
      {!compact && (
        <span className="display-wide text-[1.0625rem] leading-none tracking-tight">
          Zam<span className="text-primary">Move</span>
        </span>
      )}
    </span>
  );
}
