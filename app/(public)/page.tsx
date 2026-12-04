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
  { id: "RT-SG-BMT", from: "TP.HCM", to: "Buôn Ma Thuột", description: "Đồi cà phê và những buổi sớm trên cao nguyên.", photo: "/kumhogo-highlands.webp", alt: "Minh họa đồi cà phê trên cao nguyên" },
  { id: "RT-SG-VT", from: "TP.HCM", to: "Vũng Tàu", description: "Bờ biển và những cung đường ven đồi.", photo: "/kumhogo-coast.webp", alt: "Minh họa bãi biển và đồi ven bờ" },
  { id: "RT-SG-CT", from: "TP.HCM", to: "Cần Thơ", description: "Chợ nổi và nhịp sống miền sông nước.", photo: "/kumhogo-mekong.webp", alt: "Minh họa ghe chở trái cây trên sông miền Tây" },
] as const;

const PASSENGER_GUIDES = [
  { heading: "Kiểm tra điểm đón", text: "Mở chi tiết chuyến để xem bến, quầy đón và giờ đến. Chuyến qua đêm có thể đến vào ngày hôm sau.", href: "/ho-tro#chuan-bi-chuyen-di", label: "Chuẩn bị trước chuyến" },
  { heading: "Hành lý và trung chuyển", text: "Xem mức hành lý nhà xe công bố cho tuyến Buôn Ma Thuột và cách hỏi về điểm trung chuyển.", href: "/ho-tro#hanh-ly-trung-chuyen", label: "Xem hướng dẫn hành lý" },
  { heading: "Tra cứu vé đã đặt", text: "Đăng nhập bằng tài khoản đã đặt vé để xem mã đơn, mã chỗ và trạng thái của chuyến.", href: "/ve-cua-toi", label: "Mở Vé của tôi" },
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
        {routes.map(({ id, from, to, description, photo, alt }) => {
          const trip = bookableTrips.find((item) => item.routeId === id);
          const query = trip ? { tuyen: id, ngay: trip.date } : { tuyen: id };
          return <Link key={id} className={styles.routeCard} href={{ pathname: "/dat-ve", query }}>
            <div className={styles.routePhoto}>
              <Image src={photo} alt={alt} fill sizes="(max-width: 530px) 90vw, (max-width: 760px) 44vw, (max-width: 1330px) 30vw, 390px" />
            </div>
            <div className={styles.routeCardBody}>
              <div className={styles.routeStops}>
                <span>{from}</span>
                <span className={styles.routeLine} aria-hidden="true" />
                <span className={shared.srOnly}>đến</span>
                <strong>{to}</strong>
              </div>
              <p>{description}</p>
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
      <figure className={styles.servicePhoto}>
        <Image src="/kumhogo-sleeper-interior.webp" alt="Khoang giường nằm hai tầng với rèm và gối" fill sizes="(max-width: 760px) 90vw, (max-width: 1330px) 44vw, 545px" />
        <figcaption>Ảnh minh họa</figcaption>
      </figure>
      <div className={styles.serviceCopy}>
        <p>Thông tin tuyến do Kumho Samco công bố</p>
        <h2 id="service-title">TP.HCM – Buôn Ma Thuột</h2>
        <p>Di chuyển {buonMaThuotService.duration.toLocaleLowerCase("vi-VN")}. Nhà xe công bố miễn phí {buonMaThuotService.includedBaggage} trên tuyến này.</p>
        <div className={styles.coaches}>
          {buonMaThuotService.coaches.map(({ name, detail }) => <div key={detail}><strong>{detail}</strong><span>{name}</span></div>)}
        </div>
        <div className={styles.serviceActions}>
          <Link href="/gioi-thieu#fleet-title" className={shared.secondary}>Xem các loại xe</Link>
          <a className={shared.textLink} href={kumhoSamco.bookingLine.href}>Tổng đài {kumhoSamco.bookingLine.label}</a>
        </div>
      </div>
    </section>

    <section className={`${shared.frame} ${styles.passengerGuide}`} aria-labelledby="passenger-guide-title">
      <div className={styles.sectionHeading}>
        <h2 id="passenger-guide-title">Chuẩn bị cho chuyến đi</h2>
        <Link className={shared.textLink} href="/ho-tro">Hỗ trợ hành khách</Link>
      </div>
      <div className={styles.guideGrid}>
        {PASSENGER_GUIDES.map(({ heading, text, href, label }) => <article key={href}>
          <h3>{heading}</h3>
          <p>{text}</p>
          <Link className={shared.textLink} href={href}>{label}</Link>
        </article>)}
      </div>
    </section>

    <section className={`${shared.frame} ${styles.groupTravel}`} aria-labelledby="group-travel-title">
      <div>
        <h2 id="group-travel-title">Thuê xe cho chuyến đi theo đoàn</h2>
        <p>Kumho Samco có xe kèm tài xế cho đoàn du lịch, trường học và doanh nghiệp.</p>
      </div>
      <Link className={shared.secondary} href="/ho-tro#tu-van-thue-xe">Liên hệ thuê xe</Link>
    </section>
  </>;
}
