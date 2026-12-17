export const parcelStages: Record<string, string> = {
  received: "Đã nhận hàng",
  loaded: "Đã đưa lên xe",
  delivered: "Đã giao",
  settled: "Đã đối soát",
};
export function membership(spend: number) {
  if (spend >= 10_000_000) return { name: "Platinum", next: null };
  if (spend >= 5_000_000) return { name: "Gold", next: 10_000_000 };
  if (spend >= 2_000_000) return { name: "Silver", next: 5_000_000 };
  return { name: "Member", next: 2_000_000 };
}
export function discount(fare: number, percent: number, cap: number) {
  if (![fare, percent, cap].every(Number.isSafeInteger) || percent < 0 || percent > 100 || fare < 1 || cap < 0)
    throw new Error("Invalid discount");
  return Math.min(fare - 1, Math.floor((fare * percent) / 100), cap);
}
export function saving(fare: number, seats: number, offer: { percent: number; cap: number }) {
  if (!Number.isSafeInteger(seats) || seats < 1 || fare < 1) return 0;
  return Math.floor(discount(fare, offer.percent, offer.cap) / seats) * seats;
}
export function demandEstimate(departures: number, sold: number, capacity: number) {
  if (departures < 7 || capacity <= 0) return null;
  return {
    seats: Math.round(sold / departures),
    occupancy: Math.round((100 * sold) / capacity),
    suggestExtra: sold >= capacity * 0.9,
  };
}
