"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { AppUser } from "../../lib/supabase/server.ts";
import {
  DEFAULT_TRAVEL_DATE,
  formatDemoPrice,
  formatTravelDate,
  seatsFor,
  type TicketRoute,
  type TicketTrip,
} from "../ve-xe/_lib/ticket-data.ts";
import styles from "./customer-booking.module.css";
import CustomerAccount from "./CustomerAccount";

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

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.5a4.7 4.7 0 0 1-2 3.1v2.6h3.2c1.9-1.8 3.1-4.4 3.1-7.6Z" />
      <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.4l-3.2-2.6c-.9.6-2 1-3.5 1a5.9 5.9 0 0 1-5.5-4.1H3.2v2.6A10 10 0 0 0 12 22Z" />
      <path fill="#FBBC05" d="M6.5 13.9A6 6 0 0 1 6.2 12c0-.7.1-1.3.3-1.9V7.5H3.2A10 10 0 0 0 2 12c0 1.6.4 3.1 1.2 4.5l3.3-2.6Z" />
      <path fill="#EA4335" d="M12 6c1.6 0 3 .5 4.1 1.6l3-3A10 10 0 0 0 3.2 7.5l3.3 2.6A5.9 5.9 0 0 1 12 6Z" />
    </svg>
  );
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
  const [orderVersion, setOrderVersion] = useState(0);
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
      setOrderVersion((version) => version + 1);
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

  return (
    <div className={styles.site}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/#tim-chuyen" aria-label="KumhoGo - Trang đặt vé">
          <span className={styles.brandMark}>K</span>
          <span><strong>KumhoGo</strong><small>Đi đúng chuyến · Trọn hành trình</small></span>
        </Link>
        <nav aria-label="Điều hướng website khách hàng">
          <a href="#tim-chuyen">Tìm chuyến</a><a href="#gioi-thieu">Giới thiệu</a><a href="#ho-tro">Hỗ trợ</a>
          {user ? <a href="#ve-cua-toi">Vé của tôi</a> : null}
        </nav>
        <div className={styles.headerActions}>
          <a className={styles.adminLink} href="/quan-tri/dang-nhap">Dành cho nhà xe</a>
          {user ? (
            <div className={styles.userMenu}>
              <span>{user.displayName.slice(0, 1).toUpperCase()}</span><strong>{user.displayName}</strong>
              <form action="/auth/customer/signout" method="post"><button type="submit">Đăng xuất</button></form>
            </div>
          ) : <a className={styles.loginButton} href="/dat-ve/dang-nhap"><GoogleMark /> Đăng nhập</a>}
          <a className={styles.cartButton} href="#gio-ve" aria-label={`Giỏ vé có ${cartCount} vé`}>
            <span aria-hidden="true">▣</span> Giỏ vé <b>{cartCount}</b>
          </a>
        </div>
      </header>

      <main>
        <section className={styles.hero} id="tim-chuyen">
          <div className={styles.heroGlow} aria-hidden="true" />
          <div className={styles.heroCopy}>
            <h1>Đi xa thật nhẹ,<br /><em>đặt vé thật nhanh.</em></h1>
            <p>Chọn chuyến, chọn ghế và quản lý hành trình trong một trải nghiệm duy nhất.</p>
          </div>
          <div className={styles.routeArt} aria-hidden="true">
            <div className={styles.sun} /><div className={styles.road} /><div className={styles.bus}>KUMHO<span>GO</span></div>
          </div>
          <form className={styles.searchCard} onSubmit={(event) => { event.preventDefault(); setSearch({ routeId, date: travelDate }); }}>
            <label><span>Tuyến đường</span><select value={routeId} onChange={(event) => setRouteId(event.target.value)}>{ticketRoutes.map((route) => <option key={route.id} value={route.id}>{route.origin} → {route.destination}</option>)}</select></label>
            <label><span>Ngày khởi hành</span><input type="date" required value={travelDate} onChange={(event) => setTravelDate(event.target.value)} /></label>
            <button type="submit">Tìm chuyến xe</button>
          </form>
        </section>

        <section className={styles.contentGrid}>
          <div className={styles.results}>
            <div className={styles.sectionHeading}>
              <div><span>CHUYẾN PHÙ HỢP</span><h2>{results.length} chuyến đang mở bán</h2><p>{formatTravelDate(search.date)}</p></div>
              {catalogState !== "connected" ? <p role="status">{catalogState === "sample" ? "Dữ liệu minh họa. Chưa mở đặt vé." : "Lịch chuyến tạm thời không tải được."}</p> : null}
            </div>
            {results.length ? results.map((trip) => {
              const route = ticketRoutes.find((entry) => entry.id === trip.routeId);
              if (!route) return null;
              const available = trip.capacity - trip.reservedSeats.length;
              const inCart = cart.find((item) => item.tripId === trip.id)?.seats.length ?? 0;
              return (
                <article className={styles.tripCard} key={trip.id}>
                  <div className={styles.tripRibbon}>{trip.serviceClass}</div>
                  <div className={styles.timeBlock}><strong>{trip.departure}</strong><span>{route.origin}</span></div>
                  <div className={styles.journey}><span>{route.duration}</span><div><i /><b /><i /></div><small>Chạy thẳng</small></div>
                  <div className={styles.timeBlock}><strong>{trip.arrival}</strong><span>{route.destination}</span></div>
                  <div className={styles.tripMeta}><span>◫ {trip.vehicle}</span><span>⌁ {trip.serviceClass}</span><span>✓ Còn {available} ghế</span></div>
                  <div className={styles.priceBlock}><small>Từ</small><strong>{formatDemoPrice(trip.price)}</strong><span>/ vé</span><button type="button" onClick={() => openSeats(trip)}>{inCart ? `Đã chọn ${inCart} ghế` : "Chọn ghế"}</button></div>
                </article>
              );
            }) : <div className={styles.empty}>Chưa có chuyến phù hợp trong ngày đã chọn.</div>}
          </div>

          <aside className={styles.cartPanel} id="gio-ve">
            <div className={styles.cartTitle}><span>Giỏ vé của bạn</span><b>{cartCount} vé</b></div>
            {cartDetails.length ? <div className={styles.cartItems}>{cartDetails.map((item) => (
              <article key={item.tripId}>
                <button type="button" aria-label="Xóa chuyến khỏi giỏ" onClick={() => setCart((current) => current.filter((entry) => entry.tripId !== item.tripId))}>×</button>
                <span>{item.route.origin} → {item.route.destination}</span>
                <strong>{item.trip.departure} · {formatTravelDate(item.trip.date)}</strong>
                <small>Ghế {item.seats.join(", ")} · {formatDemoPrice(item.total)}</small>
              </article>
            ))}</div> : <div className={styles.cartEmpty}><span>▣</span><strong>Giỏ vé đang trống</strong><p>Chọn một chuyến xe và ghế ngồi phù hợp để bắt đầu.</p></div>}

            {cartDetails.length ? (
              <div className={styles.checkout}>
                <label>Họ và tên<input value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Nguyễn Văn A" /></label>
                <label>Số điện thoại<input value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} inputMode="tel" placeholder="0901 234 567" /></label>
                <label>Phương thức dự kiến<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option>Chưa chọn</option><option>Chuyển khoản</option><option>Thẻ ngân hàng</option><option>Ví điện tử</option><option>Tiền mặt</option></select></label>
                <div className={styles.total}><span>Tổng thanh toán</span><strong>{formatDemoPrice(cartTotal)}</strong></div>
                {canBook && user ? <button className={styles.checkoutButton} type="button" disabled={checkoutState === "submitting" || customerName.trim().length < 2 || (customerPhone.match(/\d/g)?.length ?? 0) < 7} onClick={checkout}>{checkoutState === "submitting" ? "Đang giữ ghế..." : "Xác nhận đặt vé"}</button>
                  : canBook ? <a className={styles.googleCheckout} href="/auth/customer/google?next=%2F%23gio-ve"><GoogleMark /> Đăng nhập Google để đặt vé</a> : <p>Đặt vé trực tuyến hiện chưa khả dụng.</p>}
                <small className={styles.secure}>Đơn mới ở trạng thái chờ thanh toán.</small>
              </div>
            ) : null}
            {message ? <p className={checkoutState === "success" ? styles.success : styles.error} role="status">{message}</p> : null}
          </aside>
        </section>

        <section className={styles.publicSection} id="gioi-thieu">
          <h2>Giới thiệu Kumho Samco Buslines</h2>
          <p>Thành lập năm 2007, Kumho Samco Buslines hoạt động trong lĩnh vực vận tải hành khách liên tỉnh, vận chuyển hàng hóa và cho thuê xe theo hợp đồng.</p>
        </section>
        <CustomerAccount user={user} orderVersion={orderVersion} available={canBook} />
      </main>

      <footer className={styles.footer}><div><strong>KumhoGo</strong><p>Dự án mô phỏng đặt vé và điều hành vận tải.</p></div><a href="/quan-tri/dang-nhap">Đăng nhập quản lý</a></footer>

      <dialog className={styles.seatDialog} ref={seatDialog} onClose={() => setSelectedSeats([])}>
        {selectedTrip ? <div className={styles.seatDialogInner}>
          <div className={styles.dialogHeader}><div><span>CHỌN GHẾ</span><h2>{selectedTrip.departure} · {selectedRoute?.origin}</h2><p>{formatTravelDate(selectedTrip.date)} · {selectedTrip.vehicle}</p></div><button type="button" aria-label="Đóng" onClick={() => seatDialog.current?.close()}>×</button></div>
          <div className={styles.seatLegend}><span><i className={styles.availableSeat} /> Còn trống</span><span><i className={styles.selectedSeat} /> Đang chọn</span><span><i className={styles.unavailableSeat} /> Đã đặt</span></div>
          <div className={styles.seatMap}><div className={styles.driver}>Vô lăng</div>{Array.from({ length: Math.ceil(selectedSeatInventory.length / 4) }, (_, row) => <div className={styles.seatRow} key={row}>{selectedSeatInventory.slice(row * 4, row * 4 + 4).map((seat) => {
            const unavailable = seat.reserved;
            const selected = selectedSeats.includes(seat.code);
            return <button type="button" key={seat.code} disabled={unavailable} className={selected ? styles.seatSelected : unavailable ? styles.seatUnavailable : ""} onClick={() => toggleSeat(seat.code, unavailable)}>{seat.code}</button>;
          })}</div>)}</div>
          <div className={styles.dialogFooter}><div><span>{selectedSeats.length} ghế</span><strong>{formatDemoPrice(selectedSeats.length * selectedTrip.price)}</strong></div><button type="button" disabled={!selectedSeats.length} onClick={addSelectedSeats}>Thêm vào giỏ vé</button></div>
        </div> : null}
      </dialog>
    </div>
  );
}
