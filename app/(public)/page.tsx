import { bookingPath, isPracticeTrip } from "../../lib/booking-demo-path";
import { localizedMetadata, publicPreferences, publicTranslator } from "./_lib/preferences";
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
import { localizeNews } from "./tin-tuc/articles";
import { publishedNews } from "../../lib/server/db/passenger-news";
import shared from "./public.module.css";
import styles from "./home.module.css";

const metadata: Metadata = {
  title: { absolute: "KumhoGo | Đặt vé xe liên tỉnh" },
  description: "Tìm chuyến, chọn ghế và tìm hiểu về dịch vụ vận tải của Kumho Samco Buslines.",
};

export function generateMetadata() {
  return localizedMetadata(metadata);
}

const HOME_ROUTES = [
  { id: "RT-SG-BMT", from: "TP.HCM", to: "Buôn Ma Thuột", description: "Đồi cà phê và những buổi sớm trên cao nguyên.", photo: "/kumhogo-highlands.webp", alt: "Minh họa đồi cà phê trên cao nguyên" },
  { id: "RT-SG-VT", from: "TP.HCM", to: "Vũng Tàu", description: "Bờ biển và những cung đường ven đồi.", photo: "/kumhogo-coast.webp", alt: "Minh họa bãi biển và đồi ven bờ" },
  { id: "RT-SG-CT", from: "TP.HCM", to: "Cần Thơ", description: "Chợ nổi và nhịp sống miền sông nước.", photo: "/kumhogo-mekong.webp", alt: "Minh họa ghe chở trái cây trên sông miền Tây" },
] as const;

const QUICK_ACTIONS = [
  { title: "Lịch trình", text: "Xem giờ xe theo tuyến", href: "/lich-trinh" },
  { title: "Tra cứu vé", text: "Xem vé đã đặt", href: "/tra-cuu-ve" },
  { title: "Hóa đơn", text: "Gửi yêu cầu theo mã đơn", href: "/hoa-don" },
  { title: "Liên hệ", text: "Tìm tổng đài và phòng vé", href: "/lien-he" },
] as const;

async function TripDiscovery() {
  const t = await publicTranslator();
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
        <h2 id="quick-search">{t("Tìm vé xe")}</h2>
        <p>{t("Đặt trước giờ đi ít nhất {minutes} phút", { minutes: BOOKING_CUTOFF_MINUTES })}</p>
      </div>
      {route ? <Form action="/dat-ve" className={styles.searchForm}>
        <BookingRouteFields routes={catalog.routes} initialRouteId={route.id} className={styles.searchField} />
        <label className={styles.searchField}>
          <span>{t("Ngày khởi hành")}</span>
          <input name="ngay" type="date" min={today} defaultValue={firstTrip?.date ?? today} required />
        </label>
        <button type="submit" className={`${shared.primary} ${styles.searchButton}`}>{t("Tìm chuyến")}</button>
      </Form> : <div className={styles.searchFallback}>
        <p>{t("Danh sách tuyến đang tạm thời không khả dụng.")}</p>
        <Link className={shared.primary} href="/dat-ve">{t("Mở trang đặt vé")}</Link>
      </div>}
    </section>

    <div className={`${shared.frame} ${styles.quickActions}`}>
      {QUICK_ACTIONS.map(({ title, text, href }) => <Link key={href} href={href}>
        <span><strong>{t(title)}</strong><small>{t(text)}</small></span>
        <span aria-hidden="true">→</span>
      </Link>)}
    </div>

    {routes.length > 0 ? <section className={`${shared.frame} ${styles.featured}`} aria-labelledby="routes-title">
      <div className={styles.sectionHeading}>
        <h2 id="routes-title">{t("Tuyến trên KumhoGo")}</h2>
        <Link className={shared.textLink} href="/lich-trinh">{t("Xem lịch trình") + " "}<span aria-hidden="true">→</span></Link>
      </div>
      <div className={styles.routeGrid}>
        {routes.map(({ id, from, to, description, photo, alt }) => {
          const trip = bookableTrips.find((item) => item.routeId === id);
          const query = trip ? { tuyen: id, ngay: trip.date } : { tuyen: id };
          return <Link key={id} className={styles.routeCard} href={{ pathname: "/dat-ve", query }}>
            <div className={styles.routePhoto}>
              <Image src={bookingPath(photo)} alt={t(alt)} fill sizes="(max-width: 530px) 90vw, (max-width: 760px) 44vw, (max-width: 1330px) 30vw, 390px" />
            </div>
            <div className={styles.routeCardBody}>
              <div className={styles.routeStops}>
                <span>{t(from)}</span>
                <span className={styles.routeLine} aria-hidden="true" />
                <span className={shared.srOnly}>{t("đến")}</span>
                <strong>{to}</strong>
              </div>
              <p>{t(description)}</p>
            </div>
            <div className={styles.routeSummary}>
              {trip && catalogState === "connected" ? <>
                <span>{t(isPracticeTrip(trip.id) ? "Chuyến thực hành" : "Chuyến kế tiếp") + " "}{trip.departure} · {formatTravelDate(trip.date)}</span>
                <strong>{formatDemoPrice(trip.price)}</strong>
              </> : <span>{t("Xem lịch chuyến")}</span>}
            </div>
          </Link>;
        })}
      </div>
    </section> : null}
  </>;
}

export default async function HomePage() {
  const [t, { language }] = await Promise.all([publicTranslator(), publicPreferences()]);
  const guides = (await publishedNews()).slice(0, 3).map((article) => localizeNews(article, language));
  return <>
    <section className={styles.hero} aria-labelledby="home-title">
      <figure className={styles.heroMedia}>
        <Image src={bookingPath("/kumhogo-coach-hero.webp")} alt={t("Xe khách liên tỉnh trên cung đường qua đồi xanh")} fill fetchPriority="high" sizes="(max-width: 760px) 100vw, 61vw" />
        <figcaption>{t("Ảnh minh họa")}</figcaption>
      </figure>
      <div className={`${shared.frame} ${styles.heroInner}`}>
        <div className={styles.heroCopy}>
          <p className={styles.operator}>Kumho Samco Buslines</p>
          <h1 id="home-title">{t("Đặt vé xe khách") + " "}<em>{t("liên tỉnh")}</em></h1>
          <p>{t("Tìm chuyến theo ngày, chọn chỗ trên sơ đồ xe và quản lý vé trên KumhoGo.")}</p>
        </div>
      </div>
    </section>

    <Suspense fallback={<div className={`${shared.frame} ${styles.searchSection} ${styles.searchFallback}`} role="status">{t("Đang tải tuyến xe…")}</div>}>
      <TripDiscovery />
    </Suspense>

    <section className={`${shared.frame} ${styles.service}`} aria-labelledby="service-title">
      <figure className={styles.servicePhoto}>
        <Image src={bookingPath("/kumhogo-sleeper-interior.webp")} alt={t("Khoang giường nằm hai tầng với rèm và gối")} fill sizes="(max-width: 760px) 90vw, (max-width: 1330px) 44vw, 545px" />
        <figcaption>{t("Ảnh minh họa")}</figcaption>
      </figure>
      <div className={styles.serviceCopy}>
        <p>{t("Thông tin tuyến do Kumho Samco công bố")}</p>
        <h2 id="service-title">{t("TP.HCM – Buôn Ma Thuột")}</h2>
        <p>{t("Di chuyển") + " "}{t(buonMaThuotService.duration.toLocaleLowerCase("vi-VN"))}{t(". Nhà xe công bố miễn phí") + " "}{t(buonMaThuotService.includedBaggage)}{" " + t("trên tuyến này.")}</p>
        <div className={styles.coaches}>
          {buonMaThuotService.coaches.map(({ name, detail }) => <div key={detail}><strong>{t(detail)}</strong><span>{t(name)}</span></div>)}
        </div>
        <div className={styles.serviceActions}>
          <Link href="/ve-chung-toi#fleet-title" className={shared.secondary}>{t("Xem các loại xe")}</Link>
          <a className={shared.textLink} href={kumhoSamco.bookingLine.href}>{t("Tổng đài") + " "}{kumhoSamco.bookingLine.label}</a>
        </div>
      </div>
    </section>

    <section className={`${shared.frame} ${styles.passengerGuide}`} aria-labelledby="passenger-guide-title">
      <div className={styles.sectionHeading}>
        <h2 id="passenger-guide-title">{t("Chuẩn bị cho chuyến đi")}</h2>
        <Link className={shared.textLink} href="/tin-tuc">{t("Xem Tin tức") + " "}<span aria-hidden="true">→</span></Link>
      </div>
      <div className={styles.guideGrid}>
        {guides.map(({ slug, title, summary, image, imageAlt }) => <article key={slug}>
          <Link className={styles.guideCard} href={`/tin-tuc/${slug}`} aria-labelledby={`guide-${slug}`}>
            <figure className={styles.guidePhoto}>
              <Image src={bookingPath(image)} alt={t(imageAlt)} fill sizes="(max-width: 620px) 90vw, (max-width: 900px) 44vw, (max-width: 1330px) 30vw, 390px" />
              <figcaption>{t("Ảnh minh họa")}</figcaption>
            </figure>
            <div className={styles.guideCopy}>
              <h3 id={`guide-${slug}`}>{t(title)}</h3>
              <p>{t(summary)}</p>
              <span aria-hidden="true">→</span>
            </div>
          </Link>
        </article>)}
      </div>
    </section>

    <section className={`${shared.frame} ${styles.groupTravel}`} aria-labelledby="group-travel-title">
      <div className={styles.groupCopy}>
        <h2 id="group-travel-title">{t("Thuê xe cho chuyến đi theo đoàn")}</h2>
        <p>{t("Kumho Samco có xe kèm tài xế cho đoàn du lịch, trường học và doanh nghiệp.")}</p>
        <Link className={shared.secondary} href="/lien-he#tu-van-thue-xe">{t("Liên hệ thuê xe")}</Link>
      </div>
      <figure className={styles.groupPhoto}>
        <Image src={bookingPath("/kumhogo-group-charter.webp")} alt={t("Nhóm khách mang hành lý chuẩn bị lên xe đi theo đoàn")} fill sizes="(max-width: 620px) 90vw, (max-width: 1330px) 41vw, 550px" />
        <figcaption>{t("Ảnh minh họa")}</figcaption>
      </figure>
    </section>
  </>;
}
