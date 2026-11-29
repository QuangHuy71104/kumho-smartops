import type { Metadata } from "next";
import { Suspense } from "react";
import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { kumhoSamco } from "../../content/kumho-samco";
import { operatingDate } from "../_lib/operating-time";
import { BOOKING_CUTOFF_MINUTES, tripSaleState } from "../_lib/ticket-sale";
import { publicBookingProps } from "../dat-ve/_lib/public-booking";
import BookingRouteFields from "../dat-ve/_components/BookingRouteFields";
import shared from "./public.module.css";
import styles from "./home.module.css";

export const metadata: Metadata = {
  title: { absolute: "KumhoGo | Đặt vé xe liên tỉnh" },
  description: "Tìm chuyến, chọn ghế và tìm hiểu về dịch vụ vận tải của Kumho Samco Buslines.",
};

async function QuickTripSearch() {
  const { catalog, serverTime } = await publicBookingProps();
  const route = catalog.routes.find(({ id }) => id === "RT-SG-BMT") ?? catalog.routes[0];
  const today = operatingDate(new Date(serverTime));
  const firstTrip = catalog.trips.find((trip) => trip.routeId === route?.id && tripSaleState(trip, serverTime) === "open");

  if (!route) return <div className={styles.searchFallback}>
    <p>Danh sách tuyến đang tạm thời không khả dụng.</p>
    <Link className={shared.primary} href="/dat-ve">Mở trang đặt vé <span aria-hidden="true">→</span></Link>
  </div>;

  return <Form action="/dat-ve" className={styles.searchForm}>
    <BookingRouteFields routes={catalog.routes} initialRouteId={route.id} className={styles.searchField} />
    <label className={styles.searchField}>
      <span>Ngày khởi hành</span>
      <input name="ngay" type="date" min={today} defaultValue={firstTrip?.date ?? today} required />
    </label>
    <button type="submit" className={`${shared.primary} ${styles.searchButton}`}>Tìm chuyến <span aria-hidden="true">→</span></button>
  </Form>;
}

export default function HomePage() {
  return <>
    <section className={styles.hero} aria-labelledby="home-title">
      <div className={`${shared.frame} ${styles.heroInner}`}>
        <div className={styles.heroCopy}>
          <h1 id="home-title">Đặt vé xe khách <em>liên tỉnh.</em></h1>
          <p>Xem giờ khởi hành, chọn ghế và tra cứu vé trên KumhoGo.</p>
        </div>
        <figure className={styles.heroMedia}>
          <Image src="/kumhogo-coach-hero.webp" alt="Xe khách liên tỉnh trên cung đường qua đồi xanh" fill fetchPriority="high" sizes="(max-width: 760px) 90vw, (max-width: 1400px) 48vw, 660px" />
          <figcaption>Ảnh minh họa</figcaption>
        </figure>
      </div>
    </section>

    <section className={`${shared.frame} ${styles.searchSection}`} aria-label="Tìm chuyến nhanh">
      <Suspense fallback={<div className={styles.searchFallback} role="status">Đang tải tuyến xe…</div>}>
        <QuickTripSearch />
      </Suspense>
      <p className={styles.searchNote}>Đặt vé chậm nhất {BOOKING_CUTOFF_MINUTES} phút trước giờ khởi hành.</p>
    </section>

    <section className={`${shared.frame} ${styles.featured}`} aria-labelledby="featured-route">
      <div className={styles.sectionHeading}>
        <h2 id="featured-route">Tuyến nhà xe công bố</h2>
        <p>Lịch, giá vé và điểm đón trả chính thức trên website Kumho Samco.</p>
      </div>
      <a className={styles.featuredRoute} href={kumhoSamco.featuredRouteUrl}>
        <div className={styles.routeStops}>
          <span>TP.HCM</span><span className={styles.routeLine} aria-hidden="true"/><span className={shared.srOnly}>đi và về</span><span>Buôn Ma Thuột</span>
        </div>
        <span className={styles.routeAction}>Xem lịch nhà xe <span aria-hidden="true">↗</span></span>
      </a>
    </section>

    <section className={`${shared.frame} ${styles.quickLinks}`} aria-label="Thông tin hành khách">
      <Link href="/ve-cua-toi"><strong>Vé của tôi</strong><span>Tra cứu mã vé và trạng thái đơn.</span><span aria-hidden="true">→</span></Link>
      <Link href="/ho-tro"><strong>Hỗ trợ chuyến đi</strong><span>Tìm kênh liên hệ của nhà xe.</span><span aria-hidden="true">→</span></Link>
      <Link href="/gioi-thieu"><strong>Về Kumho Samco</strong><span>Tìm hiểu doanh nghiệp và dịch vụ.</span><span aria-hidden="true">→</span></Link>
    </section>
  </>;
}
