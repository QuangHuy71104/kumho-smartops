"use client";

import { translator } from "../(public)/_lib/language";
import { usePublicLanguage } from "../(public)/_components/PublicPreferences";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { kumhoSamco } from "../../content/kumho-samco";
import type { AppUser } from "../../lib/supabase/server.ts";
import { customerLoginHref, profileSetupHref } from "../../lib/supabase/customer-return.ts";
import type { PlannedDeparture } from "./_lib/public-booking";
import { saving } from "../../lib/transport-rules";
import { bookingBasePath, BOOKING_DEMO_PATH, BOOKING_SITE_ORIGIN, VNPAY_SESSION_PATH, bookingPath, isPracticeTrip } from "../../lib/booking-demo-path";
import { PHONE_PATTERN, PROFILE_REQUIRED, validPassengerName, validPassengerPhone, validStreetAddress } from "../../lib/passenger-contact";
import { TRANSFER_ADDRESS_MIN, TRANSFER_ADDRESS_MAX, TRANSFER_FEE } from "../../lib/passenger-services";
import { addOperatingDays } from "../_lib/operating-time";
import AddressPicker, { type AddressSelection } from "../_components/AddressPicker";
import CustomerPhoneLookup from "../_components/CustomerPhoneLookup";
import { BOOKING_CUTOFF_MINUTES, BOOKING_CUTOFF_MS, tripDepartureAt, tripSaleState } from "../_lib/ticket-sale";
import GoogleMark from "../(public)/_components/GoogleMark";
import CustomerOrders from "../(public)/_components/CustomerOrders";
import publicStyles from "../(public)/public.module.css";
import page from "../(public)/secondary.module.css";
import SeatDeckPicker from "../ve-xe/_components/SeatDeckPicker";
import { SEAT_LAYOUTS, seatLayout, type SeatLayout } from "../ve-xe/_lib/seat-layout";
import { availableSeatCount, formatDemoPrice, formatTravelDate, seatsFor, type TicketRoute, type TicketTrip } from "../ve-xe/_lib/ticket-data";
import BookingSearchForm from "./_components/BookingSearchForm";
import { bookingSearchHref, nearbyTravelDates, type BookingCatalog, type BookingSearch } from "./_lib/booking-search";
import { useTicketCart } from "./_lib/use-ticket-cart";
import styles from "./customer-booking.module.css";

type Sort = "departure" | "price" | "available";
type DepartureWindow = "all" | "morning" | "afternoon" | "evening";
const DEPARTURE_WINDOWS = [
  { id: "all", label: "Cả ngày", range: [0, 24] },
  { id: "morning", label: "Trước 12:00", range: [0, 12] },
  { id: "afternoon", label: "12:00–17:59", range: [12, 18] },
  { id: "evening", label: "Từ 18:00", range: [18, 24] },
] as const;

function TripCard({ trip, route, inCart, available, closed, scheduleOnly, locked, onChoose }: {
  trip: TicketTrip; route: TicketRoute; inCart: number; available: number; closed: boolean; scheduleOnly: boolean; locked: boolean; onChoose: () => void;
}) {
  const language = usePublicLanguage();
  const t = translator(language);
  const { noun } = SEAT_LAYOUTS[seatLayout(trip.seatLayout)];
  const nounFor = (count: number) => language === "en" && count !== 1 ? `${t(noun)}s` : t(noun);
  const saleLabel = closed ? t("Đã đóng đặt vé") : scheduleOnly ? t("Tạm ngừng đặt vé")
    : inCart ? t("Đã chọn {count} {seat}", { count: inCart, seat: nounFor(inCart) }) : t("Chọn {seat}", { seat: t(noun) });
  const arrivesTomorrow = trip.arrival < trip.departure;
  return <article className={styles.tripCard} aria-label={t("Chuyến {time}", { time: trip.departure })}>
    <header className={styles.tripHeader}><strong>{t(trip.vehicle)}</strong><span>{t(trip.serviceClass)}{isPracticeTrip(trip.id) && " · " + t("Chuyến thực hành")}</span></header>
    <div className={styles.timeline}>
      <div><span>{t("Khởi hành")}</span><time dateTime={trip.departure}>{trip.departure}</time><strong>{t(route.origin)}</strong></div>
      <div className={styles.duration}><span>{t(route.duration)}</span><i aria-hidden="true" /></div>
      <div><span>{arrivesTomorrow ? t("Đến ngày hôm sau") : t("Đến nơi")}</span><time dateTime={trip.arrival}>{trip.arrival}</time><strong>{t(route.destination)}</strong></div>
    </div>
    <div className={styles.tripFare}>
      <div><strong>{formatDemoPrice(trip.price)}</strong><span>{" " + t("/ vé")}</span></div>
      <p className={!closed && !scheduleOnly && available ? styles.available : styles.soldOut}>{closed ? t("Giờ đón khách") : scheduleOnly ? t("Chưa kiểm tra được chỗ trống") : available ? t("Còn {count} {seat}", { count: available, seat: nounFor(available) }) : t("Hết chỗ")}</p>
      <button className={styles.action} type="button" disabled={closed || scheduleOnly || !available || locked} onClick={onChoose}>{saleLabel}</button>
    </div>
    <details className={styles.tripDetails}>
      <summary>{t("Điểm đón và trả khách")}</summary>
      <dl><div><dt>{t("Điểm đón")}</dt><dd>{t(trip.pickupPoint)}</dd></div><div><dt>{t("Điểm trả")}</dt><dd>{t(trip.dropoffPoint)}</dd></div></dl>
    </details>
  </article>;
}

function BookingGuide() {
  const t = translator(usePublicLanguage());
  return <section className={styles.bookingGuide} id="huong-dan-dat-ve" aria-labelledby="booking-guide-title">
    <figure className={styles.guidePicture}>
      <Image src={bookingPath("/kumhogo-sleeper-interior.webp")} alt={t("Khoang xe giường nằm với lối đi ở giữa")} fill sizes="(max-width: 720px) 90vw, (max-width: 1100px) 33vw, 390px" />
      <figcaption>{t("Ảnh minh họa")}</figcaption>
    </figure>
    <div className={styles.guideContent}>
      <h2 id="booking-guide-title">{t("Hướng dẫn đặt vé")}</h2>
      <details>
        <summary>{t("Xem điểm đón và giờ đến ở đâu?")}</summary>
        <p>{t("Mở") + " "}<strong>{t("Điểm đón và trả khách")}</strong>{" " + t("trên thẻ chuyến để xem địa chỉ cụ thể. Nếu xe đến sau nửa đêm, giờ đến sẽ có nhãn") + " "}<strong>{t("Đến ngày hôm sau")}</strong>{t(". Đặt vé chậm nhất") + " "}{BOOKING_CUTOFF_MINUTES}{" " + t("phút trước giờ đi.")}</p>
      </details>
      <details>
        <summary>{t("Chọn ghế hoặc giường như thế nào?")}</summary>
        <p>{t("Dùng bộ lọc") + " "}<strong>{t("Loại xe")}</strong>{" " + t("để tìm xe ghế ngồi, giường nằm hoặc khoang riêng khi tuyến có nhiều lựa chọn. Trên xe có hai tầng, chọn") + " "}<strong>{t("Tầng dưới")}</strong>{" " + t("hoặc") + " "}<strong>{t("Tầng trên")}</strong>{" " + t("để xem từng sơ đồ. Bạn chỉ có thể chọn chỗ còn trống.")}</p>
      </details>
      <details>
        <summary>{t("Khi nào vé xuất hiện trong tài khoản?")}</summary>
        <p>{t("Giỏ vé lưu lựa chọn của bạn. Để gửi yêu cầu giữ chỗ, đăng nhập Google, điền thông tin người đặt rồi bấm") + " "}<strong>{t("Xác nhận đặt vé")}</strong>{t(". Khi hệ thống cấp mã đơn, xem trạng thái tại") + " "}<Link href="/lich-su-mua-ve">{t("Lịch sử mua vé")}</Link>.</p>
      </details>
      <Link className={styles.guideSupport} href="/lien-he">{t("Hỗ trợ đơn vé")}</Link>
    </div>
  </section>;
}

export default function CustomerBookingSite({ offers=[], planned=[], user, authConfigured, catalog, catalogState, search, today, serverTime, cartPage = false, qrEnabled = false, demoPayments = false, vnPayCheckout = false, checkoutProfile }: {
  user: AppUser | null;
  authConfigured: boolean;
  catalog: BookingCatalog;
  catalogState: "sample" | "connected" | "schedule-only";
  search: BookingSearch;
  today: string;
  serverTime: number;
  planned?: PlannedDeparture[];
  offers?:{code:string;percent:number;cap:number;expiry:string}[];
  cartPage?: boolean;
  qrEnabled?: boolean;
  demoPayments?: boolean;
  vnPayCheckout?: boolean;
  checkoutProfile?: { name: string; phone: string; confirmed: boolean } | null;
}) {
  const language = usePublicLanguage();
  const t = translator(language);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { cart, count: cartCount, hydrated, updateCart } = useTicketCart();
  const [selectedPayment,setPayment]=useState(qrEnabled||demoPayments?"Ví điện tử":"Tiền mặt");
  const practiceCart = cart.some(item => isPracticeTrip(item.tripId));
  const mixedCart = practiceCart && cart.some(item => !isPracticeTrip(item.tripId));
  const payment = practiceCart ? "vnpay" : selectedPayment;
  const [offerCode,setOfferCode]=useState("");
  const [sort, setSort] = useState<Sort>("departure");
  const [departureWindow, setDepartureWindow] = useState<DepartureWindow>("all");
  const [vehicleFilter, setVehicleFilter] = useState<SeatLayout | "all">("all");
  const [includeSoldOut, setIncludeSoldOut] = useState(false);
  const [selectedTripId, setSelectedTripId] = useState("");
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [contactName, setContactName] = useState(checkoutProfile?.name ?? user?.displayName ?? "");
  const [contactPhone, setContactPhone] = useState(checkoutProfile?.phone ?? "");
  const [contactAddress, setContactAddress] = useState<AddressSelection | null>(null);
  const [checkoutError, setCheckoutError] = useState("");
  const [transfers, setTransfers] = useState(new Map<string, AddressSelection>());
  const [now, setNow] = useState(serverTime);
  const seatDialog = useRef<HTMLDialogElement>(null);
  const canBook = catalogState === "connected" && authConfigured;
  const needsProfile = !!user && !user.isGuest && !checkoutProfile?.confirmed;
  const scheduleOnly = catalogState === "schedule-only";
  const activeSort = scheduleOnly && sort === "available" ? "departure" : sort;
  const tentative = planned.filter(p=>p.routeId===search.routeId && p.date===search.date && p.departureAt>now);
  const route = catalog.routes.find((item) => item.id === search.routeId);
  const selectedTrip = catalog.trips.find((trip) => trip.id === selectedTripId);
  const selectedLayout = seatLayout(selectedTrip?.seatLayout);
  const selectedNoun = t(SEAT_LAYOUTS[selectedLayout].noun);
  const selectedRoute = catalog.routes.find((item) => item.id === selectedTrip?.routeId);
  const selectedSaleOpen = selectedTrip ? tripSaleState(selectedTrip, now) === "open" : false;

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
    return { ...item, trip, route: itemRoute, available, closed, freeSeats, total: available && trip ? trip.price * item.seats.length : 0 };
  });
  const hasUnavailable = cartDetails.some((item) => !item.available);
  const cartPlaces = language === "en" && cartCount === 1 ? "1 place" : t("{count} chỗ", { count: cartCount });
  const allowExtra=!bookingBasePath&&!demoPayments&&payment!=="vnpay";
  const canDiscount=allowExtra&&payment==="Tiền mặt"&&cart.length===1&&!hasUnavailable&&offers.length>0;
  const offer=canDiscount?offers.find(o=>o.code===offerCode):undefined;
  const cartTotal = cartDetails.reduce((sum, item) => sum + item.total, 0);
  const saved=offer?saving(cartTotal,cart[0].seats.length,offer):0;
  const reverse=cartDetails.length===1&&cartDetails[0].trip?catalog.routes.find(r=>r.origin===cartDetails[0].route?.destination&&r.destination===cartDetails[0].route?.origin):undefined;
  const outward=cartDetails[0]?.trip;
  const inbound=reverse&&outward?catalog.trips.find(t=>t.routeId===reverse.id && (t.departureAt??0)>new Date(outward.date+"T"+outward.arrival+":00+07:00").getTime()+(outward.arrival<outward.departure?86400000:0)&&tripSaleState(t,now)==="open"):undefined;
  const transferTotal = cartDetails.reduce((sum, item) => sum + (item.available && transfers.has(item.tripId) ? TRANSFER_FEE : 0), 0);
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
    const selection = { tripId: selectedTrip.id, seats: [...validSelection].sort() };
    updateCart((current) => current.some((item) => item.tripId === selection.tripId)
      ? current.map((item) => item.tripId === selection.tripId ? selection : item)
      : [...current, selection]);
    seatDialog.current?.close();
  }

  function changeQuantity(item: typeof cartDetails[number], direction: "add" | "remove") {
    if (!hydrated || submitting || (direction === "add" && (scheduleOnly || !item.available))) return;
    if (direction === "remove" && item.seats.length === 1) updateTransfer(item.tripId, null);
    updateCart((current) => current.flatMap((entry) => {
      if (entry.tripId !== item.tripId) return [entry];
      if (direction === "remove") return entry.seats.length > 1 ? [{ ...entry, seats: entry.seats.slice(0, -1) }] : [];
      const free = item.freeSeats.find((code) => !entry.seats.includes(code));
      return free && entry.seats.length < 10 ? [{ ...entry, seats: [...entry.seats, free] }] : [entry];
    }));
  }

  function updateTransfer(tripId: string, selection: AddressSelection | null) {
    setTransfers((current) => {
      const next = new Map(current);
      if (selection === null) next.delete(tripId);
      else next.set(tripId, selection);
      return next;
    });
  }

  async function checkout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || needsProfile || !canBook || !cartCount || hasUnavailable || submitting || mixedCart || (practiceCart && !vnPayCheckout)) return;
    const fields = new FormData(event.currentTarget);
    const customerName = String(fields.get("customerName") ?? "").trim();
    const customerPhone = String(fields.get("customerPhone") ?? "").trim();
    if (!validPassengerName(customerName) || !validPassengerPhone(customerPhone)) {
      setCheckoutError(!validPassengerName(customerName) ? "Nhập họ tên hợp lệ, không dùng số hoặc ký tự đặc biệt." : "Nhập số điện thoại hợp lệ từ 7 đến 15 chữ số.");
      return;
    }
    const itemsWithTransfer = cart.map((item) => {
      const transfer = transfers.get(item.tripId);
      const name=String(fields.get("name-"+item.tripId)??"").trim();
      const phone=String(fields.get("phone-"+item.tripId)??"").trim();
      return { ...item, ...(allowExtra&&(name||phone)?{passenger:{name,phone}}:{}), transferAddress: transfer?.address.trim() ?? null, transferPoint: transfer?.point ?? null };
    });
    if(itemsWithTransfer.some(({passenger:p})=>p&&(!validPassengerName(p.name)||!validPassengerPhone(p.phone)))){
      setCheckoutError("Vui lòng điền họ tên và số điện thoại hợp lệ của người đi.");return;
    }
    if (itemsWithTransfer.some(({ transferAddress }) => transferAddress !== null && !validStreetAddress(transferAddress, TRANSFER_ADDRESS_MIN))) {
      setCheckoutError("Vui lòng nhập địa chỉ cho chuyến có trung chuyển.");
      return;
    }
    setSubmitting(true);
    setCheckoutError("");
    try {
      const useVNPay = vnPayCheckout && fields.get("paymentMethod") === "vnpay";
      let items = itemsWithTransfer;
      if (useVNPay) {
        const session = await fetch(VNPAY_SESSION_PATH, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ tripIds: cart.map(({ tripId }) => tripId) }),
        });
        const primary = await session.json().catch(() => null) as { tripPlan?: string; detail?: string } | null;
        if (!session.ok || !primary?.tripPlan) throw new Error(primary?.detail ?? "Không thể mở phiên thanh toán VNPay lúc này.");

        const mappedSession = await fetch(BOOKING_DEMO_PATH + VNPAY_SESSION_PATH, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ tripPlan: primary.tripPlan }),
        });
        const online = await mappedSession.json().catch(() => null) as { tripMapping?: Record<string, string>; detail?: string } | null;
        const tripMapping = online?.tripMapping;
        if (!mappedSession.ok || !tripMapping) throw new Error(online?.detail ?? "Không thể mở phiên thanh toán VNPay lúc này.");
        items = itemsWithTransfer.map((item) => {
          const mappedId = tripMapping[item.tripId];
          if (!mappedId) throw new Error("Không thể mở phiên thanh toán VNPay lúc này.");
          return { ...item, tripId: mappedId };
        });
      }
      const endpoint = useVNPay ? BOOKING_DEMO_PATH + "/api/customer/orders" : bookingPath("/api/customer/orders");
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ customerName, customerPhone, ...(offer?{offer:{code:offer.code,total:cartTotal+transferTotal-saved}}:{}), paymentMethod: useVNPay ? "Ví điện tử" : fields.get("paymentMethod"), items }),
      });
      const payload = await response.json().catch(() => null) as { order?: { id: string }; detail?: string } | null;
      if (!response.ok || !payload?.order) throw new Error(payload?.detail ?? "Không thể giữ chỗ lúc này.");
      updateCart((current) => current.filter((item) => !cart.some((sent) => sent.tripId === item.tripId && sent.seats.join(",") === item.seats.join(","))));
      const payment = `/thanh-toan?don=${encodeURIComponent(payload.order.id)}`;
      if (useVNPay) window.location.assign(BOOKING_DEMO_PATH + payment);
      else router.push(payment);
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : "Không thể đặt vé lúc này.");
      setSubmitting(false);
      router.refresh();
    }
  }

  const cartPanel = <aside className={styles.cartPanel} data-full-cart={cartPage || undefined} id="gio-ve" aria-labelledby="cart-title">
    <div className={styles.cartHeading}><h2 id="cart-title">{t(cartPage ? "Chỗ đang chọn" : "Giỏ vé")}</h2><span>{cartPlaces}</span></div>
    {cartDetails.length ? <ul className={styles.cartList}>{cartDetails.map((item) => (
      <li key={item.tripId}>
        <strong>{item.route ? `${t(item.route.origin)} → ${t(item.route.destination)}` : scheduleOnly ? t("Chưa kiểm tra được chuyến") : t("Chuyến đã đóng bán")}</strong>
        {item.trip ? <span>{item.trip.departure} · {formatTravelDate(item.trip.date)} · {t(item.trip.vehicle)}{isPracticeTrip(item.tripId) && " · " + t("Chuyến thực hành")}</span> : null}
        <span>{t("Mã chỗ") + " "}{item.seats.join(", ")}{item.available ? ` · ${formatDemoPrice(item.total)}` : ""}</span>
        {cartPage ? <div className={styles.cartItemActions}>
          <div className={styles.quantity} role="group" aria-label={t("Số chỗ chuyến {time}", { time: item.trip?.departure ?? item.tripId })}>
            <button type="button" onClick={() => changeQuantity(item, "remove")} disabled={submitting} aria-label={t("Giảm số chỗ")}>−</button>
            <output aria-live="polite">{item.seats.length}</output>
            <button type="button" onClick={() => changeQuantity(item, "add")} disabled={submitting || scheduleOnly || !item.available || item.seats.length >= Math.min(10, item.freeSeats.length)} aria-label={t("Tăng số chỗ")}>+</button>
          </div>
          {item.trip && !item.closed && !scheduleOnly ? <button type="button" className={styles.outline} disabled={submitting} onClick={() => item.trip && chooseTrip(item.trip)}>{t("Đổi ghế")}</button> : null}
        </div> : null}
        {!item.available && !scheduleOnly ? <p className={styles.alert}>{item.closed ? t("Chuyến đã đóng đặt vé. Vui lòng bỏ chuyến này khỏi giỏ.") : t("Chỗ đã chọn không còn trống. Vui lòng chọn lại hoặc bỏ chuyến này.")}</p> : null}
        <button className={styles.remove} type="button" disabled={submitting} onClick={() => {
          updateCart((current) => current.filter((entry) => entry.tripId !== item.tripId));
          updateTransfer(item.tripId, null);
        }} aria-label={t("Bỏ chuyến {time} khỏi giỏ", { time: item.trip?.departure ?? item.tripId })}>×</button>
      </li>
    ))}</ul> : <p className={styles.cartEmpty}>{t("Chọn chỗ từ danh sách chuyến để thêm vé vào giỏ.")}</p>}
    {inbound && <Link className={styles.outline} href={bookingSearchHref({routeId:inbound.routeId,date:inbound.date})}>{t("Chọn chuyến về")}</Link>}
    {saved>0&&<div className={styles.cartTotal}><span>{offer?.code}</span><strong>−{formatDemoPrice(saved)}</strong></div>}
    {transferTotal > 0 ? <div className={styles.cartTotal}><span>{t("Phí trung chuyển")}</span><strong>{formatDemoPrice(transferTotal)}</strong></div> : null}
    {cartCount > 0 ? <div className={styles.cartTotal}><span>{t("Tạm tính")}</span><strong>{formatDemoPrice(cartTotal + transferTotal - saved)}</strong></div> : null}
    <div className={styles.checkout}>
      {!cartPage ? cartCount > 0 && <Link className={styles.action} href="/gio-ve">{t("Xem giỏ vé")}</Link>
        : !cartCount ? <Link className={styles.outline} href="/dat-ve">{t("Tìm chuyến xe")}</Link>
          : hasUnavailable ? null
            : canBook && needsProfile ? <div>
              <p>{t(PROFILE_REQUIRED)}</p>
              <Link className={styles.action} href={demoPayments ? BOOKING_SITE_ORIGIN + profileSetupHref("/gio-ve") : profileSetupHref("/gio-ve")}>
                {t("Hoàn tất hồ sơ")}
              </Link>
            </div>
            : canBook && user ? <form onSubmit={checkout}>
              {user.isGoogle && !user.isLinkedGoogle ? <CustomerPhoneLookup scope="customer" t={t} name="customerPhone"
                value={contactPhone} onChange={setContactPhone} onContact={(contact) => {
                  setContactAddress(contact?.address ? { address: contact.address, point: contact.addressPoint ?? null } : null);
                  if (contact) {
                    setContactName(contact.name);
                    setContactPhone(contact.phone);
                  }
                }} /> : <label>{t("Số điện thoại")}<input type="tel" name="customerPhone" value={contactPhone} onChange={(event) => setContactPhone(event.target.value)}
                  autoComplete="tel" pattern={PHONE_PATTERN} required maxLength={32} /></label>}
              <label>{t("Họ và tên người đặt")}<input name="customerName" value={contactName} onChange={(event) => setContactName(event.target.value)} autoComplete="name" required minLength={2} maxLength={100} /></label>
              {user.email && <label>Email<input type="email" value={user.email} autoComplete="email" readOnly /></label>}
              {cartDetails.map(({ tripId, trip, route: itinerary }) => <fieldset className={styles.cartTransfer} disabled={submitting} key={tripId}>
                <legend>{t("Trung chuyển")}{itinerary && trip ? ` · ${t(itinerary.origin)} → ${t(itinerary.destination)} · ${trip.departure} ${formatTravelDate(trip.date)}` : ""}</legend>
                {allowExtra&&<details><summary>{t("Đặt hộ người khác")}</summary>
                <label>{t("Họ tên người đi")}<input name={"name-"+tripId} maxLength={100}/></label>
                <label>{t("Số điện thoại người đi")}<input type="tel" name={"phone-"+tripId} maxLength={20}/></label>
                </details>}
                <label>{t("Bạn có cần trung chuyển không?")}<select value={transfers.has(tripId) ? "yes" : "no"}
                  onChange={(event) => updateTransfer(tripId, event.target.value === "yes" ? { address: "", point: null } : null)}>
                  <option value="no">{t("Không trung chuyển")}</option>
                  <option value="yes">{t("Có trung chuyển")} (+{formatDemoPrice(TRANSFER_FEE)})</option>
                </select></label>
                {transfers.get(tripId) ? <AddressPicker label={t("Địa chỉ trung chuyển")} t={t} minLength={TRANSFER_ADDRESS_MIN}
                  maxLength={TRANSFER_ADDRESS_MAX} value={transfers.get(tripId)!} onChange={(selection) => updateTransfer(tripId, selection)} /> : null}
                {transfers.has(tripId) && contactAddress && <button type="button" className={styles.outline} onClick={() => updateTransfer(tripId, contactAddress)}>
                  {t("Dùng địa chỉ trong hồ sơ")}
                </button>}
              </fieldset>)}
              <label>{t("Phương thức thanh toán")}<select name="paymentMethod" value={payment} onChange={event=>setPayment(event.target.value)}>
                {demoPayments ? <option value="Ví điện tử">{t("Thanh toán trực tuyến")}</option> : null}
                {vnPayCheckout ? <option value="vnpay">{t("Thanh toán qua VNPay")} (Sandbox)</option> : null}
                {!practiceCart && qrEnabled ? <option value="Ví điện tử">{t("Quét QR qua OnePay")}</option> : null}
                {!practiceCart && <option value="Tiền mặt">{t("Tiền mặt tại quầy")}</option>}
                {practiceCart && !vnPayCheckout && <option value="vnpay">{t("VNPay Sandbox chưa khả dụng")}</option>}
              </select></label>
              {canDiscount&&<label>{t("Ưu đãi")}<select value={offerCode} onChange={e=>setOfferCode(e.target.value)}>
                <option value="">{t("Không áp dụng")}</option>
                {offers.map(o=><option key={o.code} value={o.code}>{o.code} · −{o.percent}% · {formatDemoPrice(o.cap)} · {o.expiry}</option>)}
              </select><small>{t("Dùng một lần khi đặt, không áp dụng phí trung chuyển. Vé ưu đãi không được đổi chuyến.")}</small></label>}
              {practiceCart && <p>{t("Chuyến thực hành dùng VNPay Sandbox. Vé chỉ có giá trị trong buổi thực hành.")}</p>}
              {mixedCart && <p role="alert">{t("Vui lòng đặt chuyến thực hành và chuyến vận hành trong hai đơn riêng.")}</p>}
              {!practiceCart && !vnPayCheckout && !demoPayments && !qrEnabled ? <p>{t("Thanh toán QR đang chưa khả dụng. Bạn có thể trả tiền mặt tại quầy.")}</p> : null}
              <button className={styles.action} type="submit" disabled={submitting || mixedCart || (practiceCart && !vnPayCheckout)}>{submitting ? t("Đang giữ ghế…") : t("Xác nhận đặt vé")}</button>
              <p>{t("Đơn mới ở trạng thái chờ thanh toán.")}</p>
            </form> : canBook ? <Link className={styles.outline} href={customerLoginHref("/gio-ve")}>
              {demoPayments ? t("Tiếp tục với tư cách khách") : <><GoogleMark />{" " + t("Đăng nhập Google để đặt vé")}</>}
            </Link>
              : <p>{t("Đặt vé trực tuyến hiện chưa khả dụng.")}</p>}
      {checkoutError ? <p className={styles.alert} role="alert">{t(checkoutError)}</p> : null}
    </div>
  </aside>;

  return <>
    {cartPage ? <>
    <section className={page.masthead}>
      <div className={`${publicStyles.frame} ${page.mastheadInner}`}>
        <div><h1>{t("Giỏ vé")}</h1><p>{t("Kiểm tra chỗ đã chọn và theo dõi thanh toán của các đơn gần đây.")}</p></div>
        <Link href="/dat-ve" className={page.mastheadAction}>{t("Chọn thêm chuyến") + " →"}</Link>
      </div>
    </section>
    <div className={`${publicStyles.frame} ${page.shell} ${page.accountGrid}`}>
      {cartPanel}
      {user ? <CustomerOrders key={user.id} recent /> : <section className={page.panel}>
        <h2>{t("Đơn gần đây")}</h2>
        <p>{t("Đăng nhập để xem tình trạng thanh toán của các đơn đã đặt.")}</p>
        <Link className={page.textLink} href="/lich-su-mua-ve">{t("Lịch sử mua vé") + " →"}</Link>
      </section>}
    </div>
    </> : <>
    <div className={styles.masthead}>
      <div className={publicStyles.frame}>
        <div className={styles.intro}>
          <h1>{t("Tìm chuyến xe")}</h1>
          <a className={styles.guideLink} href="#huong-dan-dat-ve">{t("Hướng dẫn đặt vé")}</a>
        </div>
        <BookingSearchForm key={bookingSearchHref(search)} routes={catalog.routes} search={search} today={today} pending={pending} onSearch={searchTrips} />
      </div>
    </div>

    <div className={`${publicStyles.frame} ${styles.bookingFrame}`}>
      {scheduleOnly ? <div className={styles.catalogNotice} role="status"><p>{t("Chưa tải được lịch chuyến")}</p><button className={styles.outline} type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())}>{pending ? t("Đang tải…") : t("Thử tải lại")}</button></div> : null}
      {catalogState === "connected" && !catalog.trips.length && !tentative.length && <div className={styles.catalogNotice} role="status"><p>{t("Chưa có chuyến được công bố mở bán.")}</p></div>}
      <div className={styles.workspace}>
        <section className={styles.results} aria-labelledby="trip-results" aria-busy={pending}>
          <div className={styles.resultsHeading}>
            <h2 id="trip-results">{route ? <>{t(route.origin)}<span className={styles.routeDirection} aria-hidden="true">→</span><span className={publicStyles.srOnly}>{" " + t("đến") + " "}</span>{t(route.destination)}</> : t("Kết quả tìm chuyến")}</h2>
            <p>{t("Ngày") + " "}{formatTravelDate(search.date)}</p>
          </div>
          {route ? <nav className={styles.dateRail} aria-label={t("Chọn ngày đi")}>
            {nearbyTravelDates(search.date, today, language).map(({ date, weekday, shortDate }) => {
              const tripCount = routeTrips.filter(({ trip }) => trip.date === date).length;
              return <Link href={bookingSearchHref({ routeId: search.routeId, date })} scroll={false} key={date} aria-current={date === search.date ? "date" : undefined} aria-label={t("Chuyến ngày {date}, {count} chuyến", { date: formatTravelDate(date), count: tripCount })}>
                <span>{weekday}</span><strong>{shortDate}</strong><small>{!tripCount&&planned.some(p=>p.routeId===search.routeId&&p.date===date&&p.departureAt>now)?t("Lịch dự kiến"):tripCount+" "+t("chuyến")}</small>
              </Link>;
            })}
          </nav> : null}

          {allTrips.length ? <div className={styles.filters}>
            <fieldset><legend>{t("Giờ khởi hành")}</legend><div className={styles.timeFilters}>{DEPARTURE_WINDOWS.map((item) => (
              <button key={item.id} type="button" aria-pressed={departureWindow === item.id} onClick={() => setDepartureWindow(item.id)}>{t(item.label)}</button>
            ))}</div></fieldset>
            {vehicleTypes.size > 1 ? <label className={styles.sort}><span>{t("Loại xe")}</span>
              <select value={activeVehicleFilter} onChange={(event) => setVehicleFilter(event.target.value as SeatLayout | "all")}>
                <option value="all">{t("Tất cả loại xe")}</option>
                {[...vehicleTypes].map((layout) => <option key={layout} value={layout}>{t(SEAT_LAYOUTS[layout].label)}</option>)}
              </select>
            </label> : null}
            {!scheduleOnly ? <label className={styles.soldOutFilter}><input type="checkbox" checked={includeSoldOut} onChange={(event) => setIncludeSoldOut(event.target.checked)} />{" " + t("Hiện chuyến hết chỗ")}</label> : null}
          </div> : null}
          <div className={styles.resultControls}>
            <p aria-live="polite"><strong>{matches.length}{" " + t("chuyến")}</strong></p>
            {filtersActive ? <button type="button" className={styles.clearFilters} onClick={() => resetFilters()}>{t("Xóa bộ lọc")}</button> : null}
            {allTrips.length ? <label className={styles.sort}><span>{t("Sắp xếp")}</span><select value={activeSort} onChange={(event) => setSort(event.target.value as Sort)}>
              <option value="departure">{t("Giờ đi sớm nhất")}</option><option value="price">{t("Giá thấp nhất")}</option>
              {!scheduleOnly ? <option value="available">{t("Nhiều chỗ trống nhất")}</option> : null}
            </select></label> : null}
          </div>

          {tentative.length>0 && <section className={styles.empty}>
            <h3>{t("Lịch dự kiến")}</h3>
            <div className={styles.tentative}>{tentative.map(p=><time key={p.departureAt} dateTime={p.departure}>{p.departure}</time>)}</div>
            <p>{t("Nhà xe đang xác nhận xe và tài xế. Các giờ này chưa mở bán.")}</p>
          </section>}
          {route && matches.length ? <div className={styles.tripList}>{matches.map(({ trip, available, sale }) => (
            <TripCard key={trip.id} trip={trip} route={route} available={available} closed={sale === "closed"} scheduleOnly={scheduleOnly} locked={!hydrated || submitting} inCart={cart.find((item) => item.tripId === trip.id)?.seats.length ?? 0} onChoose={() => chooseTrip(trip)} />
          ))}</div> : tentative.length && !allTrips.length ? null : <div className={styles.empty}>
            {!allTrips.length && <Link className={styles.outline} href={"/lich-trinh?ngay="+search.date}>{t("Xem lịch trình")}</Link>}
            <h3>{allTrips.length ? t("Không có chuyến theo bộ lọc") : search.date === today ? t("Hôm nay không còn chuyến cho tuyến này") : t("Chưa có chuyến trong ngày này")}</h3>
            {allTrips.length ? <button className={styles.outline} type="button" onClick={() => resetFilters(true)}>{t("Xem tất cả các chuyến")}</button>
              : nextDate ? <Link className={styles.outline} href={bookingSearchHref({ routeId: search.routeId, date: nextDate })}>{t("Xem chuyến ngày") + " "}{formatTravelDate(nextDate)}</Link>
                : <p>{t("Hãy chọn ngày đi hoặc hành trình khác.")}</p>}
          </div>}
        </section>

        <div className={styles.sidebar}>
          {cartPanel}
          <div className={styles.bookingNotes}>
            <p>{t("Đặt vé chậm nhất") + " "}<strong>{BOOKING_CUTOFF_MINUTES}{" " + t("phút")}</strong>{" " + t("trước giờ khởi hành.")}</p>
            <p>{t("Lịch, giá và chỗ hiển thị thuộc hệ thống KumhoGo. Gọi") + " "}<a href={kumhoSamco.bookingLine.href}>{kumhoSamco.bookingLine.label}</a>{" " + t("để xác nhận lịch khai thác của nhà xe.")}</p>
            {route?.id === "RT-SG-BMT" ? <p><Link href="/ve-chung-toi#published-route-title">{t("Xem điểm đón và trả khách do nhà xe công bố")}</Link></p> : null}
          </div>
        </div>
      </div>
      <BookingGuide />
    </div>

    {cartCount ? <div className={styles.mobileCart} data-booking-mobile-cart><div><span>{language === "en" ? `${cartPlaces} in cart` : t("{count} chỗ trong giỏ", { count: cartCount })}</span><strong>{formatDemoPrice(cartTotal)}</strong></div><Link className={styles.action} href="/gio-ve">{t("Xem giỏ vé")}</Link></div> : null}
    </>}

    <dialog className={styles.seatDialog} aria-labelledby="seat-dialog-title" ref={seatDialog} onClose={() => { setSelectedTripId(""); setSelectedSeats([]); }}>
      <div className={styles.dialogHeader}><div><h2 id="seat-dialog-title">{t("Chọn {seat}", { seat: selectedNoun })}</h2>{selectedTrip ? <p>{formatTravelDate(selectedTrip.date)} · {selectedTrip.departure} · {t(selectedTrip.vehicle)}</p> : null}</div><button className={styles.close} type="button" aria-label={t("Đóng sơ đồ chỗ")} onClick={() => seatDialog.current?.close()}>×</button></div>
      {selectedTrip && selectedRoute && selectedSaleOpen ? <><div className={styles.dialogBody}>
        <div className={styles.mapArea}>
          <div className={styles.seatLegend}><span><i />{" " + t("Còn trống")}</span><span><i />{" " + t("Đã chọn")}</span><span><i />{" " + t("Đã đặt")}</span></div>
          <SeatDeckPicker key={selectedTrip.id} layout={selectedLayout} seats={seatInventory} deckLabels={[t("Tầng dưới"), t("Tầng trên")]} groupLabel={t("Chọn tầng")}>{(rows, columns, deck) => (
            <div className={styles.seatMap} data-layout={selectedLayout} role="group" aria-label={deck ?? t("Sơ đồ {seat}", { seat: selectedNoun })}><div className={styles.driver}>{t("Đầu xe")}</div>
              {rows.map((row) => <div className={styles.seatRow} data-columns={columns} key={row[0].row}>
                {row.map((seat) => (
                  <button key={seat.code} type="button" disabled={seat.reserved} aria-pressed={validSelection.includes(seat.code)}
                    aria-label={`${selectedNoun} ${seat.code}${seat.reserved ? ` ${t("đã đặt")}` : ""}`}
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
          <h3>{t(selectedRoute.origin)} → {t(selectedRoute.destination)}</h3>
          <dl><div><dt>{t("Điểm đón")}</dt><dd>{t(selectedTrip.pickupPoint)}</dd></div><div><dt>{t("Điểm trả")}</dt><dd>{t(selectedTrip.dropoffPoint)}</dd></div></dl>
        </div>
      </div>
      <div className={styles.seatActions}>
        <div>
          <div className={styles.selection} aria-live="polite"><span>{validSelection.length ? t("Mã chỗ {codes}", { codes: [...validSelection].sort().join(", ") }) : t("Chưa chọn {seat}", { seat: selectedNoun })}</span><strong>{formatDemoPrice(validSelection.length * selectedTrip.price)}</strong></div>
          {validSelection.length === 10 ? <p role="status">{t("Mỗi chuyến chọn tối đa 10 chỗ.")}</p> : null}
          {cartFull ? <p className={styles.alert}>{t("Giỏ đã có 5 chuyến. Bạn có thể bỏ một chuyến để chọn thêm.")}</p> : null}
        </div>
        <button className={styles.action} type="button" disabled={!validSelection.length || cartFull || submitting} onClick={addToCart}>{t(cartPage ? "Cập nhật chỗ" : "Thêm vào giỏ vé")}</button>
      </div></> : <p className={styles.empty} role="status">{t("Chuyến này đã đóng đặt vé.")}</p>}
    </dialog>
  </>;
}
