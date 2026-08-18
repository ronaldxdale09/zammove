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

/** How much of a tab the cradle spans. Tight enough to hug the icon and its
 *  label, and to leave clear bar either side of it — a cradle that fills the
 *  whole tab reaches the ends of the bar, where there is no room left to fade
 *  the line out and the first tab comes out lopsided. */
const ARCH = 0.34;
/** Radius of the cradle's shoulders. Generous, so the turn reads as a curve. */
const SHOULDER = 17;
/** How far the rule eases outward before it commits to the turn. The longer
 *  this is, the less the curve looks bolted on. */
const FLARE = 32;
/**
 * How deep the cradle goes.
 *
 * The two orientations want different things. On the phone bar the icons sit
 * above their labels, so a deep cradle passes behind both and reads as the line
 * carrying the tab.
 *
 * The rail has no such room. Its labels run almost its full width, and a label
 * is horizontal however the bar is turned — so a curve crossing the rail must
 * cross the words. There the stroke keeps to a lane of its own down the edge
 * and only bows within it.
 */
const DEPTH = { horizontal: { ofTab: 0.62, ofBar: 0.72 }, vertical: { ofBar: 0.15 } };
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
  const half = Math.min(column * ARCH, centre - 2);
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
