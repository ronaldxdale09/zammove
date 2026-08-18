/**
 * The navigation trace.
 *
 * One continuous stroke that runs the length of the bar and sweeps up over the
 * active destination. Everything is a cubic Bézier — the rise out of the rule
 * and the shoulders of the arch alike — so the line never shows a corner.
 *
 * The path is generated once for a tab at the origin and then translated, which
 * is what makes the animation a single GPU transform instead of a path morph.
 */

type TraceOptions = {
  /** Width (horizontal) or height (vertical) of one tab, in pixels. */
  column: number;
  /** Distance from the rule to the far edge of the bar, in pixels. */
  depth: number;
  vertical?: boolean;
};

/** How much of a tab the arch spans. */
const ARCH = 0.44;
/** Radius of the arch's shoulders. */
const SHOULDER = 13;
/** How far the rule eases outward before it starts to climb. */
const FLARE = 20;
/** Rule inset from the bar's edge. */
const INSET = 3;
/** How far the line runs past the bar in both directions before clipping. */
const RUN = 4000;

export function tracePath({ column, depth, vertical = false }: TraceOptions): string {
  if (column <= 0 || depth <= 0) return "";

  const base = depth - INSET; // the rule
  const crest = INSET; // the top of the arch
  const centre = column / 2;
  const half = Math.min(column * ARCH, centre - 2);
  const rise = base - crest;

  const left = centre - half;
  const right = centre + half;
  // Where the climb stops being a curve out of the rule and becomes the arch.
  const knee = base - rise * 0.45;

  // Written along a (u, v) axis: u runs with the bar, v across it.
  const p = (u: number, v: number) => (vertical ? `${v} ${u}` : `${u} ${v}`);

  return [
    `M ${p(-RUN, base)}`,
    `L ${p(left - FLARE, base)}`,
    // Ease off the rule and climb.
    `C ${p(left - FLARE * 0.45, base)} ${p(left, base - 2)} ${p(left, knee)}`,
    // Shoulder into the crest.
    `C ${p(left, crest + SHOULDER * 0.55)} ${p(left + SHOULDER * 0.45, crest)} ${p(left + SHOULDER, crest)}`,
    `L ${p(right - SHOULDER, crest)}`,
    // Shoulder back down.
    `C ${p(right - SHOULDER * 0.45, crest)} ${p(right, crest + SHOULDER * 0.55)} ${p(right, knee)}`,
    // Ease back onto the rule.
    `C ${p(right, base - 2)} ${p(right + FLARE * 0.45, base)} ${p(right + FLARE, base)}`,
    `L ${p(RUN, base)}`,
  ].join(" ");
}
