export const SEAT_LAYOUTS = {
  seated: { label: "Ghế ngồi", noun: "ghế", columns: 4, decks: 1 },
  limousine: { label: "Limousine ghế ngồi", noun: "ghế", columns: 3, decks: 1 },
  sleeper: { label: "Giường nằm", noun: "giường", columns: 3, decks: 2 },
  bunk: { label: "Giường tầng", noun: "giường", columns: 3, decks: 2 },
  cabin: { label: "Giường phòng", noun: "phòng", columns: 2, decks: 2 },
} as const;

export type SeatLayout = keyof typeof SEAT_LAYOUTS;
const POSITIONS = ["A", "B", "C", "D"] as const;
export const SEAT_CODE = /^[A-D]\d{2}$/u;

export function seatLayout(value: unknown): SeatLayout {
  return typeof value === "string" && Object.hasOwn(SEAT_LAYOUTS, value) ? value as SeatLayout : "seated";
}

export function seatPositions(layout: SeatLayout, capacity: number) {
  const { columns, decks } = SEAT_LAYOUTS[layout];
  const lowerCapacity = Math.ceil(capacity / decks);
  const lowerRows = Math.ceil(lowerCapacity / columns);
  return Array.from({ length: capacity }, (_, index) => {
    const deck = index < lowerCapacity ? 0 : 1;
    const deckIndex = index - deck * lowerCapacity;
    const position = POSITIONS[deckIndex % columns];
    const row = deck * lowerRows + Math.floor(deckIndex / columns) + 1;
    return { code: `${position}${String(row).padStart(2, "0")}`, row, position, deck };
  });
}
