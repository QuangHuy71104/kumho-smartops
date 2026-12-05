import type { Metadata } from "next";
import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { kumhoSamco } from "../../../content/kumho-samco";
import { operatingClock, operatingDate } from "../../_lib/operating-time";
import { BOOKING_CUTOFF_MINUTES, tripSaleState } from "../../_lib/ticket-sale";
import BookingRouteFields from "../../dat-ve/_components/BookingRouteFields";
import { bookingSearchHref, resolveBookingSearch, type BookingSearch } from "../../dat-ve/_lib/booking-search";
import { publicBookingProps } from "../../dat-ve/_lib/public-booking";
import { availableSeatCount, formatTravelDate } from "../../ve-xe/_lib/ticket-data";
import shared from "../public.module.css";
import styles from "./schedule.module.css";

export const metadata: Metadata = {
  title: "Lịch trình xe khách",
  description: "Tra cứu giờ khởi hành, dòng xe và tình trạng chuyến theo tuyến và ngày đi trên KumhoGo.",
};

function scheduleHref({ routeId, date }: BookingSearch) {
  return `/lich-trinh?${new URLSearchParams({ tuyen: routeId, ngay: date })}`;
}

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ tuyen?: string | string[]; ngay?: string | string[] }> }) {
  const [{ catalog, catalogState, authConfigured, serverTime }, query] = await Promise.all([publicBookingProps(), searchParams]);
  const timestamp = new Date(serverTime);
  const today = operatingDate(timestamp);
  const search = resolveBookingSearch(catalog, query.tuyen, query.ngay, today);
  const selectedRoute = catalog.routes.find(({ id }) => id === search.routeId);
  const connected = catalogState === "connected";
  const onlineBooking = connected && authConfigured;
  const routeCounts = new Map<string, number>();
  const upcoming = catalog.trips.flatMap((trip) => {
    const sale = tripSaleState(trip, serverTime);
    if (sale === "departed") return [];
    if (trip.date === search.date) routeCounts.set(trip.routeId, (routeCounts.get(trip.routeId) ?? 0) + 1);
    return [{ trip, sale }];
  });
  const departures = upcoming.filter(({ trip }) => trip.routeId === search.routeId && trip.date === search.date)
    .map(({ trip, sale }) => ({ trip, sale, seats: connected && sale === "open" ? availableSeatCount(trip) : null }))
    .sort((first, second) => first.trip.departure.localeCompare(second.trip.departure));
  const nextDate = upcoming.filter(({ trip }) => trip.routeId === search.routeId && trip.date > search.date)
    .map(({ trip }) => trip.date).sort()[0];
  const hasOpenSeats = departures.some(({ seats }) => seats !== null && seats > 0);

  return <>
    <section className={styles.masthead} aria-labelledby="schedule-title">
      <div className={shared.frame}>
        <div className={styles.mastheadIntro}>
          <div>
            <h1 id="schedule-title">Lịch trình xe khách</h1>
            <p>Tra cứu giờ đi, giờ đến và dòng xe theo tuyến.</p>
          </div>
          <figure className={styles.boardingPhoto}>
            <Image src="/kumhogo-boarding.webp" alt="Hai hành khách kéo vali đến cửa xe khách ở bến" fill sizes="(max-width: 610px) 90vw, (max-width: 1330px) 40vw, 540px" />
            <figcaption>Ảnh minh họa</figcaption>
          </figure>
        </div>
        <Form key={scheduleHref(search)} action="/lich-trinh" scroll={false} className={styles.search}>
          <BookingRouteFields routes={catalog.routes} initialRouteId={search.routeId} />
          <label><span>Ngày đi</span><input type="date" name="ngay" min={today} defaultValue={search.date} required /></label>
          <button type="submit" className={shared.primary} disabled={!catalog.routes.length}>Xem lịch trình</button>
        </Form>
      </div>
    </section>

    <div className={`${shared.frame} ${styles.workspace}`}>
      <section className={styles.results} aria-labelledby="departures-title">
        <div className={styles.resultHeading}>
          <div>
            <h2 id="departures-title">{selectedRoute ? <>{selectedRoute.origin}<span aria-hidden="true"> → </span><span className={shared.srOnly}> đến </span>{selectedRoute.destination}</> : "Giờ khởi hành"}</h2>
            <p><time dateTime={search.date}>{formatTravelDate(search.date)}</time> · {departures.length} chuyến</p>
          </div>
          {selectedRoute && departures.length ? <Link className={onlineBooking && hasOpenSeats ? shared.primary : shared.secondary} href={bookingSearchHref(search)}>
            {onlineBooking && hasOpenSeats ? "Chọn chỗ và đặt vé" : "Mở trang Đặt vé"}
          </Link> : null}
        </div>

        {!connected ? <p className={styles.notice}>Lịch dự kiến. Thông tin chỗ trống hiện chưa khả dụng.</p> : null}
        {connected && !onlineBooking ? <p className={styles.notice}>Đặt vé trực tuyến hiện chưa khả dụng.</p> : null}
        {departures.length ? <>
          <div className={styles.listHeading}><span>Giờ Việt Nam</span><span>Cập nhật lúc {operatingClock(timestamp)}</span></div>
          <ul className={styles.timetable} aria-label="Các chuyến trong ngày">
            {departures.map(({ trip, sale, seats }) => (
              <li key={trip.id} className={styles.departure}>
                <div className={styles.journey}>
                  <div><span>Khởi hành</span><time dateTime={`${trip.date}T${trip.departure}`}>{trip.departure}</time></div>
                  <div className={styles.duration}><span>{selectedRoute?.duration}</span></div>
                  <div><span>{trip.arrival < trip.departure ? "Đến ngày hôm sau" : "Đến nơi"}</span><time dateTime={trip.arrival}>{trip.arrival}</time></div>
                </div>
                <div className={styles.vehicle}><strong>{trip.vehicle}</strong><span>{trip.serviceClass}</span></div>
                <span className={styles.availability} data-available={seats !== null && seats > 0 ? true : undefined}>
                  {sale === "closed" ? "Đã đóng đặt vé" : seats === null ? "Lịch dự kiến" : seats ? `Còn ${seats} chỗ` : "Hết chỗ"}
                </span>
              </li>
            ))}
          </ul>
        </> : <div className={styles.empty}>
          <h3>{!selectedRoute ? "Chưa có lịch trình để hiển thị" : search.date === today ? "Hôm nay không còn chuyến cho tuyến này" : "Chưa có chuyến cho ngày đã chọn"}</h3>
          {nextDate ? <Link className={shared.textLink} href={scheduleHref({ ...search, date: nextDate })}>Xem lịch ngày {formatTravelDate(nextDate)}</Link>
            : <p>Chọn ngày khác hoặc thử một tuyến trong danh sách.</p>}
        </div>}
      </section>

      <aside className={styles.sidebar} aria-label="Thông tin lịch trình">
        {catalog.routes.length ? <nav className={styles.routePanel} aria-labelledby="schedule-routes-title">
          <h2 id="schedule-routes-title">Các tuyến trên KumhoGo</h2>
          <ul>
            {catalog.routes.map((route) => <li key={route.id}>
              <Link className={styles.routeLink} href={scheduleHref({ routeId: route.id, date: search.date })} aria-current={route.id === search.routeId ? "true" : undefined}>
                <span><strong>{route.origin}</strong><span>Đến {route.destination}</span></span>
                <small>{routeCounts.get(route.id) ?? 0} chuyến</small>
              </Link>
            </li>)}
          </ul>
        </nav> : null}
        <div className={styles.notes}>
          <p>Đặt vé chậm nhất <strong>{BOOKING_CUTOFF_MINUTES} phút</strong> trước giờ khởi hành.</p>
          <p>Lịch hiển thị thuộc hệ thống KumhoGo. Gọi <a href={kumhoSamco.bookingLine.href}>{kumhoSamco.bookingLine.label}</a> để xác nhận lịch khai thác của nhà xe.</p>
          <Link href="/lien-he">Hỗ trợ chuyến đi</Link>
        </div>
      </aside>
    </div>
  </>;
}
