"use client";

import { useMemo, useSyncExternalStore } from "react";
import { bookingBasePath, LEGACY_BOOKING_DEMO_PATH } from "../../../lib/booking-demo-path";
import { SEAT_CODE } from "../../ve-xe/_lib/seat-layout";

type CartItem = { tripId: string; seats: string[] };
const cartScope = bookingBasePath ? LEGACY_BOOKING_DEMO_PATH : "";
const CART_KEY = `kumhogo:cart:v1${cartScope}`;
const CART_EVENT = `kumhogo:cart-change${cartScope}`;
let memoryCart = "[]";

function decodeCart(value: string | null): CartItem[] {
  try {
    const items: unknown = JSON.parse(value ?? "[]");
    if (!Array.isArray(items)) return [];
    const seen = new Set<string>();
    return items.flatMap((item) => {
      if (!item || typeof item.tripId !== "string" || seen.has(item.tripId) || !Array.isArray(item.seats)) return [];
      const seats = [...new Set<string>(item.seats.filter((seat: unknown): seat is string => (
        typeof seat === "string" && SEAT_CODE.test(seat)
      )))].slice(0, 10);
      if (!seats.length) return [];
      seen.add(item.tripId);
      return [{ tripId: item.tripId, seats }];
    }).slice(0, 5);
  } catch {
    return [];
  }
}

function readCart() {
  try { return localStorage.getItem(CART_KEY) ?? "[]"; } catch { return memoryCart; }
}

function subscribe(listener: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === CART_KEY || event.key === null) listener();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(CART_EVENT, listener);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CART_EVENT, listener);
  };
}

function updateCart(update: (cart: CartItem[]) => CartItem[]) {
  memoryCart = JSON.stringify(update(decodeCart(readCart())));
  try { localStorage.setItem(CART_KEY, memoryCart); } catch { /* Keep the cart in memory. */ }
  window.dispatchEvent(new Event(CART_EVENT));
}

export function useTicketCart() {
  const snapshot = useSyncExternalStore(subscribe, readCart, () => null);
  const cart = useMemo(() => decodeCart(snapshot), [snapshot]);
  const count = cart.reduce((sum, item) => sum + item.seats.length, 0);
  return { cart, count, hydrated: snapshot !== null, updateCart };
}
