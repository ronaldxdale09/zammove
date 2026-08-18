/**
 * Philippine PUJ fare structure: a flat minimum fare covers the first few
 * kilometres, then a per-kilometre rate applies. Students, seniors and PWDs
 * ride at a 20% discount by law.
 */
export const FARE = {
  baseFare: 13,
  baseKm: 4,
  perKmAfter: 1.8,
  discountRate: 0.2,
  /** Modern PUJs and buses charge a higher minimum. */
  byVehicle: {
    jeepney: { baseFare: 13, perKmAfter: 1.8 },
    "modern-puj": { baseFare: 15, perKmAfter: 1.9 },
    bus: { baseFare: 15, perKmAfter: 2.65 },
  },
} as const;

export type VehicleType = keyof typeof FARE.byVehicle;

/** Fares are collected in whole pesos — round up, the way a driver does. */
export function fareFor(km: number, vehicleType: VehicleType = "jeepney") {
  const rate = FARE.byVehicle[vehicleType] ?? FARE.byVehicle.jeepney;
  const extra = Math.max(0, km - FARE.baseKm);
  const regular = Math.ceil(rate.baseFare + extra * rate.perKmAfter);
  return {
    regular,
    discounted: Math.ceil(regular * (1 - FARE.discountRate)),
  };
}

export function formatPeso(amount: number): string {
  return `₱${amount.toLocaleString("en-PH")}`;
}
