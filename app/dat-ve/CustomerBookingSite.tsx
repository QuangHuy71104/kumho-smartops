"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { AppUser } from "../../lib/supabase/server.ts";
import { customerLoginHref } from "../../lib/supabase/customer-return.ts";
import { kumhoSamco } from "../../content/kumho-samco";
import GoogleMark from "../(public)/_components/GoogleMark";
import publicStyles from "../(public)/public.module.css";
import {
  DEFAULT_TRAVEL_DATE,
  formatDemoPrice,
  formatTravelDate,
  seatsFor,
  type TicketRoute,
  type TicketTrip,
} from "../ve-xe/_lib/ticket-data.ts";
import styles from "./customer-booking.module.css";

type CartItem = { tripId: string; seats: string[] };
type Props = {
  user: AppUser | null;
  authConfigured: boolean;
  catalog: { routes: TicketRoute[]; trips: TicketTrip[] };
  catalogState: "sample" | "connected" | "unavailable";
};
const CART_KEY = "kumhogo:cart:v1";

function decodeCart(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const candidate = item as Record<string, unknown>;
    if (typeof candidate.tripId !== "string" || !Array.isArray(candidate.seats)) return [];
    const seats = [...new Set(candidate.seats.filter((seat): seat is string => (
      typeof seat === "string" && /^[A-D]\d{2}$/.test(seat)
    )))].slice(0, 10);
    return seats.length ? [{ tripId: candidate.tripId, seats }] : [];
  }).slice(0, 5);
}

export default function CustomerBookingSite({ user, authConfigured, catalog, catalogState }: Props) {
  const router = useRouter();
  const { routes: ticketRoutes, trips: ticketTrips } = catalog;
  const canBook = catalogState === "connected" && authConfigured;
  const defaultRoute = ticketTrips[0]?.routeId ?? ticketRoutes[0]?.id ?? "";
  const defaultDate = ticketTrips[0]?.date ?? DEFAULT_TRAVEL_DATE;
  const [routeId, setRouteId] = useState(defaultRoute);
  const [travelDate, setTravelDate] = useState(defaultDate);
  const [search, setSearch] = useState({ routeId: defaultRoute, date: defaultDate });
  const [cart, setCart] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [selectedTrip, setSelectedTrip] = useState<TicketTrip | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [customerName, setCustomerName] = useState(user?.displayName ?? "");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Chưa chọn");
  const [checkoutState, setCheckoutState] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const seatDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try { setCart(decodeCart(JSON.parse(localStorage.getItem(CART_KEY) ?? "[]"))); } catch { setCart([]); }
      setHydrated(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (hydrated) localStorage.setItem(CART_KEY, JSON.stringify(cart));
  }, [cart, hydrated]);

  const results = ticketTrips.filter((trip) => trip.routeId === search.routeId && trip.date === search.date);
  const cartDetails = useMemo(() => cart.flatMap((item) => {
    const trip = ticketTrips.find((candidate) => candidate.id === item.tripId);
    const route = ticketRoutes.find((candidate) => candidate.id === trip?.routeId);
    return trip && route ? [{ ...item, trip, route, total: trip.price * item.seats.length }] : [];
  }), [cart, ticketRoutes, ticketTrips]);
  const cartCount = cartDetails.reduce((sum, item) => sum + item.seats.length, 0);
  const cartTotal = cartDetails.reduce((sum, item) => sum + item.total, 0);

  function openSeats(trip: TicketTrip) {
    setSelectedTrip(trip);
    setSelectedSeats(cart.find((item) => item.tripId === trip.id)?.seats.filter((seat) => !trip.reservedSeats.includes(seat)) ?? []);
    seatDialog.current?.showModal();
  }

  function toggleSeat(code: string, unavailable: boolean) {
    if (unavailable) return;
    setSelectedSeats((current) => current.includes(code)
      ? current.filter((seat) => seat !== code)
      : current.length < 10 ? [...current, code] : current);
  }

  function addSelectedSeats() {
    if (!selectedTrip || selectedSeats.length === 0) return;
    setCart((current) => [
      ...current.filter((item) => item.tripId !== selectedTrip.id),
      { tripId: selectedTrip.id, seats: selectedSeats },
    ]);
    seatDialog.current?.close();
    document.getElementById("gio-ve")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function checkout() {
    if (!user || !canBook) return;
    setCheckoutState("submitting");
    setMessage("");
    try {
      const response = await fetch("/api/customer/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ customerName, customerPhone, paymentMethod, items: cartDetails.map(({ tripId, seats }) => ({ tripId, seats })) }),
      });
      const payload = await response.json() as { order?: { id: string }; detail?: string };
      if (!response.ok || !payload.order) throw new Error(payload.detail ?? "Không thể giữ chỗ lúc này.");
      setCart([]);
      setCheckoutState("success");
      setMessage(`Đặt vé thành công. Mã đơn của bạn là ${payload.order.id}.`);
    } catch (error) {
      setCheckoutState("error");
      setMessage(error instanceof Error ? error.message : "Không thể đặt vé lúc này.");
    } finally {
      router.refresh();
    }
  }

  const selectedSeatInventory = selectedTrip ? seatsFor(selectedTrip) : [];
  const selectedRoute = ticketRoutes.find((route) => route.id === selectedTrip?.routeId);
  const cartFull = cart.length >= 5 && !cart.some((item) => item.tripId === selectedTrip?.id);

  return (
    <div className={publicStyles.frame}>
      <section className={publicStyles.pageIntro}>
        <p className={publicStyles.eyebrow}>Đặt vé KumhoGo</p>
        <h1>Tìm chuyến xe</h1>
        <p>Chọn tuyến, ngày đi và ghế còn trống.</p>
      </section>
      <div className={styles.catalogNotice}>
        <p>Lịch và giá trên KumhoGo thuộc hệ thống mô phỏng.</p>
        <a href={kumhoSamco.featuredRouteUrl}>Xem lịch từ nhà xe ↗</a>
      </div>
      <form className={styles.searchCard} onSubmit={(event) => { event.preventDefault(); setSearch({ routeId, date: travelDate }); }}>
        <label><span>Tuyến đường</span><select required value={routeId} onChange={(event) => setRouteId(event.target.value)}>
          {!ticketRoutes.length ? <option value="">Chưa có tuyến</option> : null}
          {ticketRoutes.map((route) => <option key={route.id} value={route.id}>{route.origin} → {route.destination}</option>)}
        </select></label>
        <label><span>Ngày khởi hành</span><input type="date" required value={travelDate} onChange={(event) => setTravelDate(event.target.value)} /></label>
        <button className={publicStyles.primary} type="submit" disabled={!ticketRoutes.length}>Tìm chuyến xe <span aria-hidden="true">→</span></button>
      </form>

      <section className={styles.contentGrid}>
        <div className={styles.results}>
          <div className={styles.sectionHeading}>
            <div><h2>{results.length} chuyến phù hợp</h2><p>{formatTravelDate(search.date)}</p></div>
            {cartCount ? <a className={publicStyles.textLink} href="#gio-ve">Giỏ vé ({cartCount}) ↓</a> : null}
            {catalogState === "unavailable" ? <p role="status">Lịch chuyến tạm thời không tải được.</p> : null}
          </div>
          {results.length ? results.map((trip) => {
            const route = ticketRoutes.find((entry) => entry.id === trip.routeId);
            if (!route) return null;
            const available = trip.capacity - trip.reservedSeats.length;
            const inCart = cart.find((item) => item.tripId === trip.id)?.seats.length ?? 0;
            return (
              <article className={styles.tripCard} key={trip.id}>
                <div className={styles.tripRibbon}>{trip.vehicle} <span>·</span> {trip.serviceClass}</div>
                <div className={styles.timeBlock}><strong>{trip.departure}</strong><span>{route.origin}</span></div>
                <div className={styles.journey}><span>{route.duration}</span><i aria-hidden="true" /></div>
                <div className={styles.timeBlock}><strong>{trip.arrival}</strong><span>{route.destination}</span></div>
                <div className={styles.tripMeta}>Còn {Math.max(0, available)} ghế</div>
                <div className={styles.priceBlock}><strong>{formatDemoPrice(trip.price)}</strong><button type="button" disabled={available < 1} onClick={() => openSeats(trip)}>{inCart ? `Đã chọn ${inCart} ghế` : "Chọn ghế"}</button></div>
              </article>
            );
          }) : <div className={styles.empty}>Chưa có chuyến phù hợp trong ngày đã chọn.</div>}
        </div>

        <aside className={styles.cartPanel} id="gio-ve">
          <div className={styles.cartTitle}><h2>Giỏ vé</h2><b>{cartCount} vé</b></div>
          {cartDetails.length ? <div className={styles.cartItems}>{cartDetails.map((item) => (
            <article key={item.tripId}>
              <button type="button" aria-label="Xóa chuyến khỏi giỏ" onClick={() => setCart((current) => current.filter((entry) => entry.tripId !== item.tripId))}>×</button>
              <span>{item.route.origin} → {item.route.destination}</span>
              <strong>{item.trip.departure} · {formatTravelDate(item.trip.date)}</strong>
              <small>Ghế {item.seats.join(", ")} · {formatDemoPrice(item.total)}</small>
            </article>
          ))}</div> : <div className={styles.cartEmpty}><strong>Giỏ vé đang trống</strong><p>Chọn chuyến và thêm ghế vào giỏ.</p></div>}

          {cartDetails.length ? (
            <div className={styles.checkout}>
              {canBook && user ? <>
                <label>Họ và tên<input autoComplete="name" maxLength={100} value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Nguyễn Văn A" /></label>
                <label>Số điện thoại<input type="tel" autoComplete="tel" maxLength={32} value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} placeholder="0901 234 567" /></label>
                <label>Phương thức dự kiến<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option>Chưa chọn</option><option>Chuyển khoản</option><option>Thẻ ngân hàng</option><option>Ví điện tử</option><option>Tiền mặt</option></select></label>
              </> : null}
              <div className={styles.total}><span>Tạm tính</span><strong>{formatDemoPrice(cartTotal)}</strong></div>
              {canBook && user ? <button className={styles.checkoutButton} type="button" disabled={checkoutState === "submitting" || customerName.trim().length < 2 || (customerPhone.match(/\d/g)?.length ?? 0) < 7} onClick={checkout}>{checkoutState === "submitting" ? "Đang giữ ghế..." : "Xác nhận đặt vé"}</button>
                : canBook ? <Link className={styles.googleCheckout} href={customerLoginHref("/dat-ve#gio-ve")}><GoogleMark /> Đăng nhập Google để đặt vé</Link> : <p>Đặt vé trực tuyến hiện chưa khả dụng.</p>}
              {canBook && user ? <small className={styles.secure}>Đơn mới ở trạng thái chờ thanh toán.</small> : null}
            </div>
          ) : null}
          {message ? <p className={checkoutState === "success" ? styles.success : styles.error} role="status">{message}</p> : null}
          {checkoutState === "success" ? <Link className={styles.orderLink} href="/ve-cua-toi">Xem vé của tôi →</Link> : null}
        </aside>
      </section>

      <dialog className={styles.seatDialog} aria-labelledby="seat-dialog-title" ref={seatDialog} onClose={() => setSelectedSeats([])}>
        {selectedTrip ? <div className={styles.seatDialogInner}>
          <div className={styles.dialogHeader}><div><h2 id="seat-dialog-title">Chọn ghế</h2><p>{selectedTrip.departure} · {selectedRoute?.origin} · {formatTravelDate(selectedTrip.date)}</p></div><button type="button" aria-label="Đóng" onClick={() => seatDialog.current?.close()}>×</button></div>
          <div className={styles.seatLegend}><span><i className={styles.availableSeat} /> Còn trống</span><span><i className={styles.selectedSeat} /> Đang chọn</span><span><i className={styles.unavailableSeat} /> Đã đặt</span></div>
          <div className={styles.seatMap}><div className={styles.driver}>Vô lăng</div>{Array.from({ length: Math.ceil(selectedSeatInventory.length / 4) }, (_, row) => <div className={styles.seatRow} key={row}>{selectedSeatInventory.slice(row * 4, row * 4 + 4).map((seat) => {
            const unavailable = seat.reserved;
            const selected = selectedSeats.includes(seat.code);
            return <button type="button" key={seat.code} disabled={unavailable} aria-pressed={selected} className={selected ? styles.seatSelected : ""} onClick={() => toggleSeat(seat.code, unavailable)}>{seat.code}</button>;
          })}</div>)}</div>
          {cartFull ? <p className={styles.error}>Giỏ vé chứa tối đa 5 chuyến. Hãy xóa một chuyến để thêm chuyến mới.</p> : null}
          <div className={styles.dialogFooter}><div><span>{selectedSeats.length} ghế</span><strong>{formatDemoPrice(selectedSeats.length * selectedTrip.price)}</strong></div><button type="button" disabled={!selectedSeats.length || cartFull} onClick={addSelectedSeats}>Thêm vào giỏ vé</button></div>
        </div> : null}
      </dialog>
    </div>
  );
}
