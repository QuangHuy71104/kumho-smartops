"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { kumhoSamco } from "../../content/kumho-samco";
import type { AppUser } from "../../lib/supabase/server.ts";
import { customerLoginHref } from "../../lib/supabase/customer-return.ts";
import { addOperatingDays } from "../_lib/operating-time";
import { BOOKING_CUTOFF_MINUTES, BOOKING_CUTOFF_MS, tripDepartureAt, tripSaleState } from "../_lib/ticket-sale";
import GoogleMark from "../(public)/_components/GoogleMark";
import publicStyles from "../(public)/public.module.css";
import SeatDeckPicker from "../ve-xe/_components/SeatDeckPicker";
import { SEAT_CODE, SEAT_LAYOUTS, seatLayout, type SeatLayout } from "../ve-xe/_lib/seat-layout";
import { availableSeatCount, formatDemoPrice, formatTravelDate, PAYMENT_METHODS, seatsFor, type TicketRoute, type TicketTrip } from "../ve-xe/_lib/ticket-data";
import BookingSearchForm from "./_components/BookingSearchForm";
import { bookingSearchHref, nearbyTravelDates, type BookingCatalog, type BookingSearch } from "./_lib/booking-search";
import styles from "./customer-booking.module.css";

type CartItem = { tripId: string; seats: string[] };
type Sort = "departure" | "price" | "available";
type DepartureWindow = "all" | "morning" | "afternoon" | "evening";
type CheckoutStatus = { type: "success" | "error"; text: string };
const CART_KEY = "kumhogo:cart:v1";
const DEPARTURE_WINDOWS = [
  { id: "all", label: "Cả ngày", range: [0, 24] },
  { id: "morning", label: "Trước 12:00", range: [0, 12] },
  { id: "afternoon", label: "12:00–17:59", range: [12, 18] },
  { id: "evening", label: "Từ 18:00", range: [18, 24] },
] as const;

function decodeCart(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((item) => {
    if (!item || typeof item.tripId !== "string" || seen.has(item.tripId) || !Array.isArray(item.seats)) return [];
    const seats = [...new Set<string>(item.seats.filter((seat: unknown): seat is string => (
      typeof seat === "string" && SEAT_CODE.test(seat)
    )))].slice(0, 10);
    if (!seats.length) return [];
    seen.add(item.tripId);
    return [{ tripId: item.tripId, seats }];
  }).slice(0, 5);
}

function TripCard({ trip, route, inCart, available, closed, scheduleOnly, locked, onChoose }: {
  trip: TicketTrip; route: TicketRoute; inCart: number; available: number; closed: boolean; scheduleOnly: boolean; locked: boolean; onChoose: () => void;
}) {
  const { noun } = SEAT_LAYOUTS[seatLayout(trip.seatLayout)];
  const saleLabel = closed ? "Đã đóng đặt vé" : scheduleOnly ? "Tạm ngừng đặt vé" : inCart ? `Đã chọn ${inCart} ${noun}` : `Chọn ${noun}`;
  const arrivesTomorrow = trip.arrival < trip.departure;
  return <article className={styles.tripCard} aria-label={`Chuyến ${trip.departure}`}>
    <header className={styles.tripHeader}><strong>{trip.vehicle}</strong><span>{trip.serviceClass}</span></header>
    <div className={styles.timeline}>
      <div><span>Khởi hành</span><time dateTime={trip.departure}>{trip.departure}</time><strong>{route.origin}</strong></div>
      <div className={styles.duration}><span>{route.duration}</span><i aria-hidden="true" /></div>
      <div><span>{arrivesTomorrow ? "Đến ngày hôm sau" : "Đến nơi"}</span><time dateTime={trip.arrival}>{trip.arrival}</time><strong>{route.destination}</strong></div>
    </div>
    <div className={styles.tripFare}>
      <div><strong>{formatDemoPrice(trip.price)}</strong><span> / vé</span></div>
      <p className={!closed && !scheduleOnly && available ? styles.available : styles.soldOut}>{closed ? "Giờ đón khách" : scheduleOnly ? "Chưa kiểm tra được chỗ trống" : available ? `Còn ${available} ${noun}` : "Hết chỗ"}</p>
      <button className={styles.action} type="button" disabled={closed || scheduleOnly || !available || locked} onClick={onChoose}>{saleLabel}</button>
    </div>
    <details className={styles.tripDetails}>
      <summary>Điểm đón và trả khách</summary>
      <dl><div><dt>Điểm đón</dt><dd>{trip.pickupPoint}</dd></div><div><dt>Điểm trả</dt><dd>{trip.dropoffPoint}</dd></div></dl>
    </details>
  </article>;
}

function BookingGuide() {
  return <section className={styles.bookingGuide} id="huong-dan-dat-ve" aria-labelledby="booking-guide-title">
    <figure className={styles.guidePicture}>
      <Image src="/kumhogo-sleeper-interior.webp" alt="Khoang xe giường nằm với lối đi ở giữa" fill sizes="(max-width: 720px) 90vw, (max-width: 1100px) 33vw, 390px" />
      <figcaption>Ảnh minh họa</figcaption>
    </figure>
    <div className={styles.guideContent}>
      <h2 id="booking-guide-title">Hướng dẫn đặt vé</h2>
      <details>
        <summary>Xem điểm đón và giờ đến ở đâu?</summary>
        <p>Mở <strong>Điểm đón và trả khách</strong> trên thẻ chuyến để xem địa chỉ cụ thể. Nếu xe đến sau nửa đêm, giờ đến sẽ có nhãn <strong>Đến ngày hôm sau</strong>. Đặt vé chậm nhất {BOOKING_CUTOFF_MINUTES} phút trước giờ đi.</p>
      </details>
      <details>
        <summary>Chọn ghế hoặc giường như thế nào?</summary>
        <p>Dùng bộ lọc <strong>Loại xe</strong> để tìm xe ghế ngồi, giường nằm hoặc khoang riêng khi tuyến có nhiều lựa chọn. Trên xe có hai tầng, chọn <strong>Tầng dưới</strong> hoặc <strong>Tầng trên</strong> để xem từng sơ đồ. Bạn chỉ có thể chọn chỗ còn trống.</p>
      </details>
      <details>
        <summary>Khi nào vé xuất hiện trong tài khoản?</summary>
        <p>Giỏ vé lưu lựa chọn của bạn. Để gửi yêu cầu giữ chỗ, đăng nhập Google, điền thông tin người đặt rồi bấm <strong>Xác nhận đặt vé</strong>. Khi hệ thống cấp mã đơn, xem trạng thái trong <Link href="/ve-cua-toi">Vé của tôi</Link>.</p>
      </details>
      <Link className={styles.guideSupport} href="/ho-tro">Hỗ trợ đơn vé</Link>
    </div>
  </section>;
}

export default function CustomerBookingSite({ user, authConfigured, catalog, catalogState, search, today, serverTime }: {
  user: AppUser | null;
  authConfigured: boolean;
  catalog: BookingCatalog;
  catalogState: "sample" | "connected" | "schedule-only";
  search: BookingSearch;
  today: string;
  serverTime: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [sort, setSort] = useState<Sort>("departure");
  const [departureWindow, setDepartureWindow] = useState<DepartureWindow>("all");
  const [vehicleFilter, setVehicleFilter] = useState<SeatLayout | "all">("all");
  const [includeSoldOut, setIncludeSoldOut] = useState(false);
  const [selectedTripId, setSelectedTripId] = useState("");
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutStatus, setCheckoutStatus] = useState<CheckoutStatus | null>(null);
  const [now, setNow] = useState(serverTime);
  const seatDialog = useRef<HTMLDialogElement>(null);
  const canBook = catalogState === "connected" && authConfigured;
  const scheduleOnly = catalogState === "schedule-only";
  const activeSort = scheduleOnly && sort === "available" ? "departure" : sort;
  const route = catalog.routes.find((item) => item.id === search.routeId);
  const selectedTrip = catalog.trips.find((trip) => trip.id === selectedTripId);
  const selectedLayout = seatLayout(selectedTrip?.seatLayout);
  const selectedNoun = SEAT_LAYOUTS[selectedLayout].noun;
  const selectedRoute = catalog.routes.find((item) => item.id === selectedTrip?.routeId);
  const selectedSaleOpen = selectedTrip ? tripSaleState(selectedTrip, now) === "open" : false;
  const checkoutPath = `${bookingSearchHref(search)}#gio-ve`;

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try { setCart(decodeCart(JSON.parse(localStorage.getItem(CART_KEY) ?? "[]"))); } catch { setCart([]); }
      setHydrated(true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch { /* Keep the cart available in memory. */ }
  }, [cart, hydrated]);

  useEffect(() => {
    if (selectedTripId && !seatDialog.current?.open) seatDialog.current?.showModal();
  }, [selectedTripId]);

  useEffect(() => {
    const midnight = Date.parse(`${addOperatingDays(today, 1)}T00:00:00+07:00`);
    const boundaries = catalog.trips.flatMap((trip) => {
      const departure = tripDepartureAt(trip);
      return [departure - BOOKING_CUTOFF_MS, departure];
    }).sort((left, right) => left - right);
    let timer: number;
    function update() {
      window.clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      if (current >= midnight) {
        router.refresh();
        return;
      }
      const nextBoundary = Math.min(midnight, boundaries.find((boundary) => boundary > current) ?? midnight);
      timer = window.setTimeout(update, nextBoundary - current);
    }
    timer = window.setTimeout(update, 0);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [catalog.trips, router, today]);

  const routeTrips = catalog.trips.filter((trip) => trip.routeId === search.routeId)
    .map((trip) => ({ trip, sale: tripSaleState(trip, now) }))
    .filter(({ sale }) => sale !== "departed");
  const allTrips = routeTrips.filter(({ trip }) => trip.date === search.date)
    .map(({ trip, sale }) => ({ trip, sale, available: availableSeatCount(trip) }));
  const vehicleTypes = new Set(allTrips.map(({ trip }) => seatLayout(trip.seatLayout)));
  const activeVehicleFilter = vehicleFilter !== "all" && vehicleTypes.has(vehicleFilter) ? vehicleFilter : "all";
  const activeWindow = DEPARTURE_WINDOWS.find((item) => item.id === departureWindow) ?? DEPARTURE_WINDOWS[0];
  const matches = allTrips.filter(({ trip, available, sale }) => {
    const hour = Number(trip.departure.slice(0, 2));
    return (activeVehicleFilter === "all" || activeVehicleFilter === seatLayout(trip.seatLayout))
      && (scheduleOnly || sale === "closed" || includeSoldOut || available > 0)
      && hour >= activeWindow.range[0] && hour < activeWindow.range[1];
  }).sort((first, second) => {
    const byDeparture = first.trip.departure.localeCompare(second.trip.departure);
    if (activeSort === "price") return first.trip.price - second.trip.price || byDeparture;
    if (activeSort === "available") return second.available - first.available || byDeparture;
    return byDeparture;
  });
  const nextDate = routeTrips.find(({ trip, sale }) => trip.date > search.date && sale === "open")?.trip.date;
  const filtersActive = departureWindow !== "all" || activeVehicleFilter !== "all" || includeSoldOut;

  const cartDetails = cart.map((item) => {
    const trip = catalog.trips.find((entry) => entry.id === item.tripId);
    const itemRoute = catalog.routes.find((entry) => entry.id === trip?.routeId);
    const freeSeats = trip ? seatsFor(trip).filter((seat) => !seat.reserved).map((seat) => seat.code) : [];
    const closed = !trip || tripSaleState(trip, now) !== "open";
    const available = !closed && !!itemRoute && item.seats.every((seat) => freeSeats.includes(seat));
    return { ...item, trip, route: itemRoute, available, closed, total: available && trip ? trip.price * item.seats.length : 0 };
  });
  const hasUnavailable = cartDetails.some((item) => !item.available);
  const cartCount = cart.reduce((sum, item) => sum + item.seats.length, 0);
  const cartTotal = cartDetails.reduce((sum, item) => sum + item.total, 0);
  const seatInventory = selectedTrip ? seatsFor(selectedTrip) : [];
  const validSelection = selectedSeats.filter((code) => seatInventory.some((seat) => seat.code === code && !seat.reserved));
  const cartFull = cart.length >= 5 && !cart.some((item) => item.tripId === selectedTripId);

  function resetFilters(showSoldOut = false) {
    setDepartureWindow("all");
    setVehicleFilter("all");
    setIncludeSoldOut(showSoldOut);
  }

  function searchTrips(next: BookingSearch) {
    resetFilters();
    startTransition(() => router.push(bookingSearchHref(next), { scroll: false }));
  }

  function chooseTrip(trip: TicketTrip) {
    if (!hydrated || scheduleOnly || tripSaleState(trip, now) !== "open") return;
    setSelectedTripId(trip.id);
    setSelectedSeats(cart.find((item) => item.tripId === trip.id)?.seats.filter((code) => !trip.reservedSeats.includes(code)) ?? []);
  }

  function addToCart() {
    if (!selectedTrip || !selectedSaleOpen || !validSelection.length || cartFull || submitting) return;
    setCart((current) => [
      ...current.filter((item) => item.tripId !== selectedTrip.id),
      { tripId: selectedTrip.id, seats: [...validSelection].sort() },
    ]);
    setCheckoutStatus(null);
    seatDialog.current?.close();
  }

  async function checkout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !canBook || !cartCount || hasUnavailable || submitting) return;
    const fields = new FormData(event.currentTarget);
    const customerName = String(fields.get("customerName") ?? "").trim();
    const customerPhone = String(fields.get("customerPhone") ?? "").trim();
    if (customerName.length < 2 || (customerPhone.match(/\d/g)?.length ?? 0) < 7) {
      setCheckoutStatus({ type: "error", text: "Kiểm tra lại họ tên và số điện thoại của người đặt." });
      return;
    }
    setSubmitting(true);
    setCheckoutStatus(null);
    try {
      const response = await fetch("/api/customer/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ customerName, customerPhone, paymentMethod: fields.get("paymentMethod"), items: cart }),
      });
      const payload = await response.json().catch(() => null) as { order?: { id: string }; detail?: string } | null;
      if (!response.ok || !payload?.order) throw new Error(payload?.detail ?? "Không thể giữ chỗ lúc này.");
      setCart([]);
      setCheckoutStatus({ type: "success", text: `Đã đặt chỗ. Mã đơn của bạn là ${payload.order.id}.` });
    } catch (error) {
      setCheckoutStatus({ type: "error", text: error instanceof Error ? error.message : "Không thể đặt vé lúc này." });
    } finally {
      setSubmitting(false);
      router.refresh();
    }
  }

  return <>
    <div className={styles.masthead}>
      <div className={publicStyles.frame}>
        <div className={styles.intro}>
          <h1>Tìm chuyến xe</h1>
          <a className={styles.guideLink} href="#huong-dan-dat-ve">Hướng dẫn đặt vé</a>
        </div>
        <BookingSearchForm key={bookingSearchHref(search)} routes={catalog.routes} search={search} today={today} pending={pending} onSearch={searchTrips} />
      </div>
    </div>

    <div className={`${publicStyles.frame} ${styles.bookingFrame}`}>
      {scheduleOnly ? <div className={styles.catalogNotice} role="status"><p>Đang hiển thị lịch dự kiến. Đặt vé trực tuyến tạm gián đoạn.</p><button className={styles.outline} type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())}>{pending ? "Đang tải…" : "Thử tải lại"}</button></div> : null}
      <div className={styles.workspace}>
        <section className={styles.results} aria-labelledby="trip-results" aria-busy={pending}>
          <div className={styles.resultsHeading}>
            <h2 id="trip-results">{route ? <>{route.origin}<span className={styles.routeDirection} aria-hidden="true">→</span><span className={publicStyles.srOnly}> đến </span>{route.destination}</> : "Kết quả tìm chuyến"}</h2>
            <p>Ngày {formatTravelDate(search.date)}</p>
          </div>
          {route ? <nav className={styles.dateRail} aria-label="Chọn ngày đi">
            {nearbyTravelDates(search.date, today).map(({ date, weekday, shortDate }) => {
              const tripCount = routeTrips.filter(({ trip }) => trip.date === date).length;
              return <Link href={bookingSearchHref({ routeId: search.routeId, date })} scroll={false} key={date} aria-current={date === search.date ? "date" : undefined} aria-label={`Chuyến ngày ${formatTravelDate(date)}, ${tripCount} chuyến`}>
                <span>{weekday}</span><strong>{shortDate}</strong><small>{tripCount} chuyến</small>
              </Link>;
            })}
          </nav> : null}

          {allTrips.length ? <div className={styles.filters}>
            <fieldset><legend>Giờ khởi hành</legend><div className={styles.timeFilters}>{DEPARTURE_WINDOWS.map((item) => (
              <button key={item.id} type="button" aria-pressed={departureWindow === item.id} onClick={() => setDepartureWindow(item.id)}>{item.label}</button>
            ))}</div></fieldset>
            {vehicleTypes.size > 1 ? <label className={styles.sort}><span>Loại xe</span>
              <select value={activeVehicleFilter} onChange={(event) => setVehicleFilter(event.target.value as SeatLayout | "all")}>
                <option value="all">Tất cả loại xe</option>
                {[...vehicleTypes].map((layout) => <option key={layout} value={layout}>{SEAT_LAYOUTS[layout].label}</option>)}
              </select>
            </label> : null}
            {!scheduleOnly ? <label className={styles.soldOutFilter}><input type="checkbox" checked={includeSoldOut} onChange={(event) => setIncludeSoldOut(event.target.checked)} /> Hiện chuyến hết chỗ</label> : null}
          </div> : null}
          <div className={styles.resultControls}>
            <p aria-live="polite"><strong>{matches.length} chuyến</strong></p>
            {filtersActive ? <button type="button" className={styles.clearFilters} onClick={() => resetFilters()}>Xóa bộ lọc</button> : null}
            {allTrips.length ? <label className={styles.sort}><span>Sắp xếp</span><select value={activeSort} onChange={(event) => setSort(event.target.value as Sort)}>
              <option value="departure">Giờ đi sớm nhất</option><option value="price">Giá thấp nhất</option>
              {!scheduleOnly ? <option value="available">Nhiều chỗ trống nhất</option> : null}
            </select></label> : null}
          </div>

          {route && matches.length ? <div className={styles.tripList}>{matches.map(({ trip, available, sale }) => (
            <TripCard key={trip.id} trip={trip} route={route} available={available} closed={sale === "closed"} scheduleOnly={scheduleOnly} locked={!hydrated || submitting} inCart={cart.find((item) => item.tripId === trip.id)?.seats.length ?? 0} onChoose={() => chooseTrip(trip)} />
          ))}</div> : <div className={styles.empty}>
            <h3>{allTrips.length ? "Không có chuyến theo bộ lọc" : search.date === today ? "Hôm nay không còn chuyến cho tuyến này" : "Chưa có chuyến trong ngày này"}</h3>
            {allTrips.length ? <button className={styles.outline} type="button" onClick={() => resetFilters(true)}>Xem tất cả các chuyến</button>
              : nextDate ? <Link className={styles.outline} href={bookingSearchHref({ routeId: search.routeId, date: nextDate })}>Xem chuyến ngày {formatTravelDate(nextDate)}</Link>
                : <p>Hãy chọn ngày đi hoặc hành trình khác.</p>}
          </div>}
        </section>

        <div className={styles.sidebar}>
          <aside className={styles.cartPanel} id="gio-ve" aria-labelledby="cart-title">
            <div className={styles.cartHeading}><h2 id="cart-title">Giỏ vé</h2><span>{cartCount} chỗ</span></div>
            {cartDetails.length ? <ul className={styles.cartList}>{cartDetails.map((item) => (
              <li key={item.tripId}>
                <strong>{item.route ? `${item.route.origin} → ${item.route.destination}` : scheduleOnly ? "Chưa kiểm tra được chuyến" : "Chuyến đã đóng bán"}</strong>
                {item.trip ? <span>{item.trip.departure} · {formatTravelDate(item.trip.date)} · {item.trip.vehicle}</span> : null}
                <span>Mã chỗ {item.seats.join(", ")}{item.available ? ` · ${formatDemoPrice(item.total)}` : ""}</span>
                {!item.available && !scheduleOnly ? <p className={styles.alert}>{item.closed ? "Chuyến đã đóng đặt vé. Vui lòng bỏ chuyến này khỏi giỏ." : "Chỗ đã chọn không còn trống. Vui lòng chọn lại hoặc bỏ chuyến này."}</p> : null}
                <button className={styles.remove} type="button" disabled={submitting} onClick={() => setCart((current) => current.filter((entry) => entry.tripId !== item.tripId))} aria-label={`Bỏ chuyến ${item.trip?.departure ?? item.tripId} khỏi giỏ`}>×</button>
              </li>
            ))}</ul> : <p className={styles.cartEmpty}>Chọn chỗ từ danh sách chuyến để thêm vé vào giỏ.</p>}

            {cartCount ? <div className={styles.cartTotal}><span>Tạm tính</span><strong>{formatDemoPrice(cartTotal)}</strong></div> : null}
            {cartCount && !hasUnavailable ? <div className={styles.checkout}>
              {canBook && user ? <form onSubmit={checkout}>
                <label>Họ và tên người đặt<input name="customerName" defaultValue={user.displayName} autoComplete="name" required minLength={2} maxLength={100} /></label>
                <label>Số điện thoại<input type="tel" name="customerPhone" autoComplete="tel" required maxLength={32} /></label>
                <label>Phương thức dự kiến<select name="paymentMethod" defaultValue="Chưa chọn">{PAYMENT_METHODS.map((method) => <option key={method}>{method}</option>)}</select></label>
                <button className={styles.action} type="submit" disabled={submitting}>{submitting ? "Đang giữ ghế…" : "Xác nhận đặt vé"}</button>
                <p>Đơn mới ở trạng thái chờ thanh toán.</p>
              </form> : canBook ? <Link className={styles.outline} href={customerLoginHref(checkoutPath)}><GoogleMark /> Đăng nhập Google để đặt vé</Link>
                : <p>Đặt vé trực tuyến hiện chưa khả dụng.</p>}
            </div> : null}
            {checkoutStatus ? <div className={styles.checkoutStatus} role={checkoutStatus.type === "error" ? "alert" : "status"}>
              <p className={checkoutStatus.type === "error" ? styles.alert : styles.available}>{checkoutStatus.text}</p>
              {checkoutStatus.type === "success" ? <Link className={publicStyles.textLink} href="/ve-cua-toi">Xem vé của tôi</Link> : null}
            </div> : null}
          </aside>
          <div className={styles.bookingNotes}>
            <p>Đặt vé chậm nhất <strong>{BOOKING_CUTOFF_MINUTES} phút</strong> trước giờ khởi hành.</p>
            <p>Lịch, giá và chỗ hiển thị thuộc hệ thống KumhoGo. Gọi <a href={kumhoSamco.bookingLine.href}>{kumhoSamco.bookingLine.label}</a> để xác nhận lịch khai thác của nhà xe.</p>
            {route?.id === "RT-SG-BMT" ? <p><Link href="/gioi-thieu#published-route-title">Xem điểm đón và trả khách do nhà xe công bố</Link></p> : null}
          </div>
        </div>
      </div>
      <BookingGuide />
    </div>

    {cartCount ? <div className={styles.mobileCart} data-booking-mobile-cart><div><span>{cartCount} chỗ trong giỏ</span><strong>{formatDemoPrice(cartTotal)}</strong></div><a className={styles.action} href="#gio-ve">Xem giỏ vé</a></div> : null}

    <dialog className={styles.seatDialog} aria-labelledby="seat-dialog-title" ref={seatDialog} onClose={() => { setSelectedTripId(""); setSelectedSeats([]); }}>
      <div className={styles.dialogHeader}><div><h2 id="seat-dialog-title">Chọn {selectedNoun}</h2>{selectedTrip ? <p>{formatTravelDate(selectedTrip.date)} · {selectedTrip.departure} · {selectedTrip.vehicle}</p> : null}</div><button className={styles.close} type="button" aria-label="Đóng sơ đồ chỗ" onClick={() => seatDialog.current?.close()}>×</button></div>
      {selectedTrip && selectedRoute && selectedSaleOpen ? <><div className={styles.dialogBody}>
        <div className={styles.mapArea}>
          <div className={styles.seatLegend}><span><i /> Còn trống</span><span><i /> Đã chọn</span><span><i /> Đã đặt</span></div>
          <SeatDeckPicker key={selectedTrip.id} layout={selectedLayout} seats={seatInventory}>{(rows, columns, deck) => (
            <div className={styles.seatMap} data-layout={selectedLayout} role="group" aria-label={deck ?? `Sơ đồ ${selectedNoun}`}><div className={styles.driver}>Đầu xe</div>
              {rows.map((row) => <div className={styles.seatRow} data-columns={columns} key={row[0].row}>
                {row.map((seat) => (
                  <button key={seat.code} type="button" disabled={seat.reserved} aria-pressed={validSelection.includes(seat.code)}
                    aria-label={`${selectedNoun} ${seat.code}${seat.reserved ? " đã đặt" : ""}`}
                    onClick={() => {
                      if (validSelection.includes(seat.code)) setSelectedSeats(validSelection.filter((code) => code !== seat.code));
                      else if (validSelection.length < 10) setSelectedSeats([...validSelection, seat.code]);
                    }}>{seat.code}</button>
                ))}
              </div>)}
            </div>
          )}</SeatDeckPicker>
        </div>
        <div className={styles.seatSummary}>
          <h3>{selectedRoute.origin} → {selectedRoute.destination}</h3>
          <dl><div><dt>Điểm đón</dt><dd>{selectedTrip.pickupPoint}</dd></div><div><dt>Điểm trả</dt><dd>{selectedTrip.dropoffPoint}</dd></div></dl>
        </div>
      </div>
      <div className={styles.seatActions}>
        <div>
          <div className={styles.selection} aria-live="polite"><span>{validSelection.length ? `Mã chỗ ${[...validSelection].sort().join(", ")}` : `Chưa chọn ${selectedNoun}`}</span><strong>{formatDemoPrice(validSelection.length * selectedTrip.price)}</strong></div>
          {validSelection.length === 10 ? <p role="status">Mỗi chuyến chọn tối đa 10 chỗ.</p> : null}
          {cartFull ? <p className={styles.alert}>Giỏ đã có 5 chuyến. Bạn có thể bỏ một chuyến để chọn thêm.</p> : null}
        </div>
        <button className={styles.action} type="button" disabled={!validSelection.length || cartFull} onClick={addToCart}>Thêm vào giỏ vé</button>
      </div></> : <p className={styles.empty} role="status">Chuyến này đã đóng đặt vé.</p>}
    </dialog>
  </>;
}
