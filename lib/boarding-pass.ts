export const BOARDING_LEAD_MINUTES = 60;

export function boardingCode(token: string) {
  return `KGO1:${token}`;
}

export function parseBoardingCode(value: string) {
  return /^KGO1:([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/iu.exec(value.trim())?.[1].toLowerCase() ?? null;
}

export function boardingWindow(departureAt: number, now: number) {
  if (now >= departureAt) return "closed";
  if (now < departureAt - BOARDING_LEAD_MINUTES * 60_000) return "early";
  return "open";
}

export type BoardingPass = {
  bookingId: string;
  orderId: string;
  routeLabel: string;
  date: string;
  departure: string;
  pickupPoint: string;
  seat: string;
  token: string;
  checkedInAt: string | null;
};

export type BoardingScan = Omit<BoardingPass, "token"> & {
  canCheckIn: boolean;
  result: "ready" | "early" | "closed" | "activated" | "used";
};
