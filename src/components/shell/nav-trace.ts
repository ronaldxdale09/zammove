/**
 * The navigation trace.
 *
 * One continuous stroke that runs the length of the bar and dips around the
 * active destination, cradling it. Everything is a cubic Bézier — the departure
 * from the rule and the shoulders of the cradle alike — so the line never shows
 * a corner, and the flare is long enough that you cannot see where the curve
 * begins.
 *
 * The path is generated once for a tab at the origin and then translated, which
 * is what makes the animation a single GPU transform instead of a path morph.
 */

type TraceOptions = {
  /** Width (horizontal) or height (vertical) of one tab, in pixels. */
  column: number;
  /** The bar's extent across the stroke, in pixels. */
  depth: number;
  vertical?: boolean;
  /** Mirror the stroke: the rule moves to the opposite edge and the cradle
   *  opens the other way. */
  flip?: boolean;
};

/**
 * How much of a tab the cradle spans.
 *
 * Wide enough to clear the label it is holding, narrow enough to leave bar
 * either side — a cradle that fills its tab reaches the ends of the bar, where
 * there is no room left to fade the line out and the first tab comes out
 * lopsided. The phone bar needs the wider figure because its labels sit across
 * the cradle's mouth; on the rail they sit along its length instead.
 */
const ARCH = { horizontal: 0.42, vertical: 0.34 };
/** Radius of the cradle's shoulders. Generous, so the turn reads as a curve. */
const SHOULDER = 17;
/** How far the rule eases outward before it commits to the turn. The longer
 *  this is, the less the curve looks bolted on. */
const FLARE = 32;
/**
 * How deep the cradle goes.
 *
 * Near enough the full bar in both orientations, because that is what makes the
 * curve read as holding the tab rather than nudging it. The cradle's two long
 * runs sit outside the tab — in the gaps between tabs — and only its far edge
 * crosses, which is why it has to reach past the label rather than stop short
 * of it. A cradle that stops halfway is the worst of both: it crosses the words
 * and never gets around them.
 */
const DEPTH = { horizontal: { ofTab: 0.62, ofBar: 0.72 }, vertical: { ofBar: 0.84 } };
/** Rule inset from the bar's edge — the line sits inside the bar, not on it. */
const INSET = 7;
/** How far the line runs past the bar in both directions before clipping. */
const RUN = 4000;

export function tracePath({
  column,
  depth,
  vertical = false,
  flip = false,
}: TraceOptions): string {
  if (column <= 0 || depth <= 0) return "";

  const base = depth - INSET; // the rule
  const maxRise = vertical
    ? depth * DEPTH.vertical.ofBar
    : Math.min(column * DEPTH.horizontal.ofTab, depth * DEPTH.horizontal.ofBar);
  const rise = Math.min(base - INSET, maxRise);
  const crest = base - rise; // the far side of the cradle
  const centre = column / 2;
  const half = Math.min(column * (vertical ? ARCH.vertical : ARCH.horizontal), centre - 2);
  const flare = Math.min(FLARE, column * 0.42);
  // A shoulder bigger than the turn it is rounding just flattens the cradle.
  const shoulder = Math.min(SHOULDER, rise * 0.8, half * 0.6);

  const left = centre - half;
  const right = centre + half;
  // Where leaving the rule stops being an ease and becomes the turn.
  const knee = base - rise * 0.42;

  // (u, v): u runs with the bar, v across it. `flip` mirrors v.
  const p = (u: number, v: number) => {
    const w = flip ? depth - v : v;
    return vertical ? `${w} ${u}` : `${u} ${w}`;
  };

  return [
    `M ${p(-RUN, base)}`,
    `L ${p(left - flare, base)}`,
    // Ease away from the rule.
    `C ${p(left - flare * 0.5, base)} ${p(left, base - 1)} ${p(left, knee)}`,
    // Shoulder into the cradle.
    `C ${p(left, crest + shoulder * 0.6)} ${p(left + shoulder * 0.4, crest)} ${p(left + shoulder, crest)}`,
    `L ${p(right - shoulder, crest)}`,
    // Shoulder back out.
    `C ${p(right - shoulder * 0.4, crest)} ${p(right, crest + shoulder * 0.6)} ${p(right, knee)}`,
    // Ease back onto the rule.
    `C ${p(right, base - 1)} ${p(right + flare * 0.5, base)} ${p(right + flare, base)}`,
    `L ${p(RUN, base)}`,
  ].join(" ");
}
