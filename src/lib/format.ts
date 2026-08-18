/** Formatting shared across screens. Keep every duration and peso in one voice. */

export function minutes(value: number): string {
  const rounded = Math.max(1, Math.round(value));
  if (rounded < 60) return `${rounded} min`;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}

export function km(value: number): string {
  return value < 1 ? `${Math.round(value * 1000)} m` : `${value.toFixed(1)} km`;
}

export function clockTime(date: Date | number): string {
  return new Date(date).toLocaleTimeString("en-PH", {
    hour: "numeric",
    minute: "2-digit",
  });
}

/** "in 6 min" for an ETA measured from now. */
export function arrivalAt(minutesFromNow: number): string {
  return clockTime(Date.now() + minutesFromNow * 60_000);
}

export function relativeSince(timestamp: number): string {
  const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
  if (seconds < 10) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins} min ago`;
  return `${Math.round(mins / 60)} hr ago`;
}

export const OCCUPANCY = {
  seats: { label: "Seats free", tone: "var(--band-4)" },
  standing: { label: "Standing", tone: "var(--band-3)" },
  full: { label: "Full", tone: "var(--band-1)" },
} as const;

export const VEHICLE_LABEL = {
  jeepney: "Jeepney",
  "modern-puj": "Modern PUJ",
  bus: "Bus",
} as const;

export const STOP_KIND = {
  terminal: "Terminal",
  official: "Loading point",
  loading: "Roadside stop",
} as const;
