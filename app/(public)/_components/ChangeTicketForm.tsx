"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { bookingPath } from "../../../lib/booking-demo-path";
import { ticketDetailHref } from "../../../lib/customer-orders";
import { tripDepartureAt } from "../../_lib/ticket-sale";
import { seatLayout, seatPositions } from "../../ve-xe/_lib/seat-layout";
import { formatDemoPrice, formatTravelDate, type TicketTrip } from "../../ve-xe/_lib/ticket-data";
import { translator } from "../_lib/language";
import { usePublicLanguage } from "./PublicPreferences";
import layout from "../public.module.css";
import page from "../secondary.module.css";

export default function ChangeTicketForm({ orderId, id, fromTripId, trips, count, oldTotal, transferFee, paid }: {
  orderId: string; id: string; fromTripId: string; trips: TicketTrip[];
  count: number; oldTotal: number; transferFee: number; paid: boolean;
}) {
  const t = translator(usePublicLanguage());
  const router = useRouter();
  const [tripId, selectTrip] = useState(trips[0]?.id ?? "");
  const [seats, setSeats] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const trip = trips.find((entry) => entry.id === tripId);
  const nextTotal = trip ? trip.price * count + transferFee : oldTotal;
  const difference = nextTotal - oldTotal;
  const needsSupport = paid && difference !== 0;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trip || seats.length !== count || running || needsSupport) return;
    setRunning(true);
    setError("");
    try {
      const response = await fetch(bookingPath("/api/customer/tickets/change"), {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, orderId, fromTripId, tripId, seats, confirmedTotal: nextTotal,
          confirmedDeparture: tripDepartureAt(trip) }),
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.detail ?? "Chưa đổi được chuyến.");
      }
      router.replace(ticketDetailHref(orderId, id) + "&doi-chuyen=1");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Chưa đổi được chuyến.");
      setRunning(false);
    }
  }

  if (!trip) return <p role="status">{t("Chưa có chuyến khác còn đủ ghế trên cùng tuyến.")}</p>;
  const available = seatPositions(seatLayout(trip.seatLayout), trip.capacity)
    .filter(({ code }) => !trip.reservedSeats.includes(code));

  return <form className={page.form} onSubmit={submit}>
    <label>{t("Chọn chuyến mới")}<select value={tripId} disabled={running} onChange={(event) => {
      selectTrip(event.target.value);
      setSeats([]);
      setError("");
    }}>
      {trips.map((entry) => <option key={entry.id} value={entry.id}>
        {formatTravelDate(entry.date)} · {entry.departure} · {t(entry.vehicle)} · {formatDemoPrice(entry.price)}
      </option>)}
    </select></label>
    <fieldset disabled={running || needsSupport}>
      <legend>{t("Chọn đúng {count} chỗ", { count })}</legend>
      <div className={page.supportPair}>
        {available.map(({ code, deck }) => <label className={page.supportCheck} key={code}>
          <input type="checkbox" checked={seats.includes(code)} disabled={seats.length === count && !seats.includes(code)}
            onChange={(event) => {
              const checked = event.target.checked;
              setSeats((current) => checked ? [...current, code] : current.filter((seat) => seat !== code));
            }} />
          {code}{seatLayout(trip.seatLayout) !== "seated" && seatLayout(trip.seatLayout) !== "limousine" ? ` · ${t("Tầng")} ${deck + 1}` : ""}
        </label>)}
      </div>
    </fieldset>
    <dl className={page.ticketFacts}>
      <div><dt>{t("Giá vé cũ")}</dt><dd>{formatDemoPrice(oldTotal)}</dd></div>
      <div><dt>{t("Giá vé mới")}</dt><dd>{formatDemoPrice(nextTotal)}</dd></div>
      <div><dt>{t("Chênh lệch")}</dt><dd>{difference > 0 ? "+" : ""}{formatDemoPrice(difference)}</dd></div>
    </dl>
    {needsSupport ? <p>{t("Vé đã thanh toán có chênh lệch giá.")} <Link href="/lien-he#request-heading">{t("Liên hệ hỗ trợ")}</Link></p>
      : <button className={layout.primary} disabled={running || seats.length !== count} type="submit">{t("Xác nhận đổi chuyến")}</button>}
    {error && <p role="alert">{t(error)}</p>}
  </form>;
}
