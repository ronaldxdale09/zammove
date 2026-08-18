/**
 * Vehicle glyphs.
 *
 * A jeepney's silhouette is specific: a long forward hood, an upright
 * windshield, then a low canopy roof over the passenger bench with the side
 * open along its whole length. Drawing a generic van loses exactly the cues a
 * commuter uses to spot one down the road, so the hood, the roof rail and the
 * open side windows are all kept even at 14 px.
 *
 * Windows are punched out with the even-odd rule, so the badge colour shows
 * through them and the glyph stays a single fill.
 */

const JEEPNEY_PATH = [
  // Body: rear panel, canopy roof, windshield, hood, grille, chassis.
  "M2.4 2.6 H14.2 L18.0 6.2 H24.7",
  // Upright grille — the Willys-jeep face the body was built on.
  "A1 1 0 0 1 25.7 7.2 V9.9",
  "A0.9 0.9 0 0 1 24.8 10.8 H2.4",
  "C1.8 10.8 1.4 10.4 1.4 9.8 V3.6",
  "C1.4 3.0 1.8 2.6 2.4 2.6 Z",
  // Open side — three window bays along the passenger bench.
  "M3.3 4.0 H6.3 V6.6 H3.3 Z",
  "M7.2 4.0 H10.2 V6.6 H7.2 Z",
  "M11.1 4.0 H13.7 V6.6 H11.1 Z",
  // Windshield.
  "M14.9 4.0 L17.2 6.2 H14.9 Z",
].join(" ");

export function JeepneyGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 16" className={className} fill="currentColor" aria-hidden>
      {/* Roof rail — every jeepney carries one, and it reads at any size. */}
      <rect x="1.6" y="1.2" width="13.4" height="1.1" rx="0.55" />
      <path d={JEEPNEY_PATH} fillRule="evenodd" />
      <circle cx="7.4" cy="11.6" r="2.1" />
      <circle cx="22.2" cy="11.6" r="2.1" />
    </svg>
  );
}

export function BusGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 16" className={className} fill="currentColor" aria-hidden>
      <path
        fillRule="evenodd"
        d={[
          "M2.4 2.0 H25.0 C25.9 2.0 26.6 2.7 26.6 3.6 V9.4",
          "C26.6 10.2 25.9 10.9 25.0 10.9 H2.4",
          "C1.6 10.9 0.9 10.2 0.9 9.4 V3.6 C0.9 2.7 1.6 2.0 2.4 2.0 Z",
          "M2.6 3.6 H8.0 V6.9 H2.6 Z",
          "M9.2 3.6 H14.6 V6.9 H9.2 Z",
          "M15.8 3.6 H21.2 V6.9 H15.8 Z",
          "M22.4 3.6 H25.0 V6.9 H22.4 Z",
        ].join(" ")}
      />
      <circle cx="7.2" cy="11.7" r="2.1" />
      <circle cx="21.0" cy="11.7" r="2.1" />
    </svg>
  );
}

/**
 * Loading point.
 *
 * Zamboanga paints "yellow box" loading bays on the carriageway, so that box —
 * with a passenger stepping into it — is the marker for a designated point.
 */
export function LoadingBayGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden>
      <circle cx="8" cy="3.4" r="1.9" />
      <path d="M5.4 6.4h5.2c.5 0 .9.4.9.9v3.1c0 .5-.4.9-.9.9h-.6v2.9c0 .4-.3.7-.7.7h-.5a.7.7 0 0 1-.7-.7v-2.9h-.4v2.9c0 .4-.3.7-.7.7h-.5a.7.7 0 0 1-.7-.7v-2.9h-.6a.9.9 0 0 1-.9-.9V7.3c0-.5.4-.9.9-.9Z" />
    </svg>
  );
}

/** Terminal — where jeepneys queue and a route begins or ends. */
export function TerminalGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden>
      {/* Waiting shed: a roof on two posts. */}
      <path d="M1.4 5.6 8 1.8l6.6 3.8a.7.7 0 0 1-.35 1.3H1.75a.7.7 0 0 1-.35-1.3Z" />
      <rect x="2.6" y="8.1" width="1.7" height="6" rx="0.5" />
      <rect x="11.7" y="8.1" width="1.7" height="6" rx="0.5" />
      <rect x="5.2" y="10.4" width="5.6" height="1.5" rx="0.6" />
    </svg>
  );
}
