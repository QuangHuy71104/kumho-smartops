import type { Metadata } from "next";
import { Suspense } from "react";
import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { buonMaThuotService, kumhoSamco } from "../../content/kumho-samco";
import { operatingDate } from "../_lib/operating-time";
import { BOOKING_CUTOFF_MINUTES, tripSaleState } from "../_lib/ticket-sale";
import { availableSeatCount, formatDemoPrice, formatTravelDate } from "../ve-xe/_lib/ticket-data";
import { publicBookingProps } from "../dat-ve/_lib/public-booking";
import BookingRouteFields from "../dat-ve/_components/BookingRouteFields";
import shared from "./public.module.css";
import styles from "./home.module.css";

export const metadata: Metadata = {
  title: { absolute: "KumhoGo | Đặt vé xe liên tỉnh" },
  description: "Tìm chuyến, chọn ghế và tìm hiểu về dịch vụ vận tải của Kumho Samco Buslines.",
};

const HOME_ROUTES = [
  { id: "RT-SG-BMT", from: "TP.HCM", to: "Buôn Ma Thuột" },
  { id: "RT-SG-VT", from: "TP.HCM", to: "Vũng Tàu" },
  { id: "RT-SG-CT", from: "TP.HCM", to: "Cần Thơ" },
] as const;

async function TripDiscovery() {
  const { catalog, catalogState, serverTime } = await publicBookingProps();
  const route = catalog.routes.find(({ id }) => id === HOME_ROUTES[0].id) ?? catalog.routes[0];
  const today = operatingDate(new Date(serverTime));
  const bookableTrips = catalog.trips.filter((trip) => tripSaleState(trip, serverTime) === "open"
    && (catalogState !== "connected" || availableSeatCount(trip) > 0));
  const firstTrip = bookableTrips.find((trip) => trip.routeId === route?.id);
  const routes = HOME_ROUTES.filter(({ id }) => catalog.routes.some((item) => item.id === id));

  return <>
    <section className={`${shared.frame} ${styles.searchSection}`} aria-labelledby="quick-search">
      <div className={styles.searchHeading}>
        <h2 id="quick-search">Tìm vé xe</h2>
        <p>Đặt trước giờ đi ít nhất {BOOKING_CUTOFF_MINUTES} phút</p>
      </div>
      {route ? <Form action="/dat-ve" className={styles.searchForm}>
        <BookingRouteFields routes={catalog.routes} initialRouteId={route.id} className={styles.searchField} />
        <label className={styles.searchField}>
          <span>Ngày khởi hành</span>
          <input name="ngay" type="date" min={today} defaultValue={firstTrip?.date ?? today} required />
        </label>
        <button type="submit" className={`${shared.primary} ${styles.searchButton}`}>Tìm chuyến</button>
      </Form> : <div className={styles.searchFallback}>
        <p>Danh sách tuyến đang tạm thời không khả dụng.</p>
        <Link className={shared.primary} href="/dat-ve">Mở trang đặt vé</Link>
      </div>}
    </section>

    {routes.length > 0 ? <section className={`${shared.frame} ${styles.featured}`} aria-labelledby="routes-title">
      <div className={styles.sectionHeading}>
        <h2 id="routes-title">Tuyến trên KumhoGo</h2>
        <Link className={shared.textLink} href="/dat-ve">Xem tất cả chuyến</Link>
      </div>
      <div className={styles.routeGrid}>
        {routes.map(({ id, from, to }) => {
          const trip = bookableTrips.find((item) => item.routeId === id);
          const query = trip ? { tuyen: id, ngay: trip.date } : { tuyen: id };
          return <Link key={id} className={styles.routeCard} href={{ pathname: "/dat-ve", query }}>
            <div className={styles.routeStops}>
              <span>{from}</span>
              <span className={styles.routeLine} aria-hidden="true" />
              <span className={shared.srOnly}>đến</span>
              <strong>{to}</strong>
            </div>
            <div className={styles.routeSummary}>
              {trip && catalogState === "connected" ? <>
                <span>Chuyến kế tiếp {trip.departure} · {formatTravelDate(trip.date)}</span>
                <strong>{formatDemoPrice(trip.price)}</strong>
              </> : <span>Xem lịch chuyến</span>}
            </div>
          </Link>;
        })}
      </div>
    </section> : null}
  </>;
}

export default function HomePage() {
  return <>
    <section className={styles.hero} aria-labelledby="home-title">
      <figure className={styles.heroMedia}>
        <Image src="/kumhogo-coach-hero.webp" alt="Xe khách liên tỉnh trên cung đường qua đồi xanh" fill fetchPriority="high" sizes="(max-width: 760px) 100vw, 61vw" />
        <figcaption>Ảnh minh họa</figcaption>
      </figure>
      <div className={`${shared.frame} ${styles.heroInner}`}>
        <div className={styles.heroCopy}>
          <p className={styles.operator}>Kumho Samco Buslines</p>
          <h1 id="home-title">Đặt vé xe khách <em>liên tỉnh</em></h1>
          <p>Tìm chuyến theo ngày, chọn chỗ trên sơ đồ xe và quản lý vé trên KumhoGo.</p>
        </div>
      </div>
    </section>

    <Suspense fallback={<div className={`${shared.frame} ${styles.searchSection} ${styles.searchFallback}`} role="status">Đang tải tuyến xe…</div>}>
      <TripDiscovery />
    </Suspense>

    <section className={`${shared.frame} ${styles.service}`} aria-labelledby="service-title">
      <div className={styles.serviceCopy}>
        <p>Thông tin tuyến do Kumho Samco công bố</p>
        <h2 id="service-title">TP.HCM – Buôn Ma Thuột</h2>
        <p>Thời gian di chuyển {buonMaThuotService.duration.toLocaleLowerCase("vi-VN")}.</p>
        <Link href="/gioi-thieu" className={shared.secondary}>Thông tin nhà xe</Link>
      </div>
      <div className={styles.serviceDetails}>
        <div className={styles.coaches}>
          {buonMaThuotService.coaches.map(({ name, detail }) => <div key={detail}><strong>{detail}</strong><span>{name}</span></div>)}
        </div>
        <p>Xác nhận lịch khai thác qua tổng đài <a href={kumhoSamco.bookingLine.href}>{kumhoSamco.bookingLine.label}</a>.</p>
      </div>
    </section>

    <section className={`${shared.frame} ${styles.quickLinks}`} aria-label="Thông tin hành khách">
      <Link href="/ve-cua-toi"><strong>Vé của tôi</strong><span>Tra cứu mã vé và trạng thái đơn.</span></Link>
      <Link href="/ho-tro"><strong>Hỗ trợ chuyến đi</strong><span>Gửi yêu cầu về vé hoặc gọi tổng đài.</span></Link>
    </section>
  </>;
}
