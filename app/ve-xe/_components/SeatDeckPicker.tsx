import { useState, type ReactNode } from "react";
import { SEAT_LAYOUTS, type SeatLayout } from "../_lib/seat-layout";
import type { Seat } from "../_lib/ticket-data";
import styles from "./SeatDeckPicker.module.css";

const DECK_LABELS = ["Tầng dưới", "Tầng trên"] as const;

export default function SeatDeckPicker({ layout, seats, children, deckLabels = DECK_LABELS, groupLabel = "Chọn tầng" }: {
  layout: SeatLayout;
  seats: Seat[];
  children: (rows: Seat[][], columns: number, deckLabel: string | undefined) => ReactNode;
  deckLabels?: readonly [string, string];
  groupLabel?: string;
}) {
  const [selectedDeck, setSelectedDeck] = useState(0);
  const { columns, decks } = SEAT_LAYOUTS[layout];
  const activeDeck = decks > 1 ? selectedDeck : 0;
  const rows = new Map<number, Seat[]>();
  for (const seat of seats) {
    if (seat.deck !== activeDeck) continue;
    const row = rows.get(seat.row);
    if (row) row.push(seat);
    else rows.set(seat.row, [seat]);
  }
  return <>
    {decks > 1 ? <div className={styles.deckPicker} role="group" aria-label={groupLabel}>
      {deckLabels.map((label, index) => <button key={index} type="button" aria-pressed={activeDeck === index}
        onClick={() => setSelectedDeck(index)}>{label}</button>)}
    </div> : null}
    {children([...rows.values()], columns, decks > 1 ? deckLabels[activeDeck] : undefined)}
  </>;
}
