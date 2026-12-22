import { bookingPath, isPracticeTrip } from "../../../lib/booking-demo-path";
import { localizedMetadata, publicTranslator } from "../_lib/preferences";
import type { Metadata } from "next";
import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { kumhoSamco } from "../../../content/kumho-samco";
import { operatingClock, operatingDate } from "../../_lib/operating-time";
import { BOOKING_CUTOFF_MINUTES, tripSaleState } from "../../_lib/ticket-sale";
import BookingRouteFields from "../../dat-ve/_components/BookingRouteFields";
import { bookingSearchHref, resolveBookingSearch, type BookingSearch } from "../../dat-ve/_lib/booking-search";
import { publicTimetableProps } from "../../dat-ve/_lib/public-booking";
import { availableSeatCount, formatTravelDate } from "../../ve-xe/_lib/ticket-data";
import shared from "../public.module.css";
import styles from "./schedule.module.css";

const metadata: Metadata = {
  title: "Lịch trình xe khách",
  description: "Tra cứu giờ khởi hành, dòng xe và tình trạng chuyến theo tuyến và ngày đi trên KumhoGo.",
};

export function generateMetadata() {
  return localizedMetadata(metadata);
}

function scheduleHref({ routeId, date }: BookingSearch) {
  return `/lich-trinh?${new URLSearchParams({ tuyen: routeId, ngay: date })}`;
}

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ tuyen?: string | string[]; ngay?: string | string[] }> }) {
  const t = await publicTranslator();
  const [{ catalog, catalogState, authConfigured, serverTime, planned: calendar }, query] = await Promise.all([publicTimetableProps(), searchParams]);
  const timestamp = new Date(serverTime);
  const today = operatingDate(timestamp);
  const routes = catalog.routes;
  const search = resolveBookingSearch(catalog, query.tuyen, query.ngay, today);
  const selectedRoute = routes.find(({ id }) => id === search.routeId);
  const connected = catalogState === "connected";
  const planned = calendar.filter(slot=>slot.routeId===search.routeId && slot.date===search.date);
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
            <h1 id="schedule-title">{t("Lịch trình xe khách")}</h1>
            <p>{t("Tra cứu giờ đi, giờ đến và dòng xe theo tuyến.")}</p>
          </div>
          <figure className={styles.boardingPhoto}>
            <Image src={bookingPath("/kumhogo-boarding.webp")} alt={t("Hai hành khách kéo vali đến cửa xe khách ở bến")} fill sizes="(max-width: 610px) 90vw, (max-width: 1330px) 40vw, 540px" />
            <figcaption>{t("Ảnh minh họa")}</figcaption>
          </figure>
        </div>
        <Form key={scheduleHref(search)} action="/lich-trinh" scroll={false} className={styles.search}>
          <BookingRouteFields routes={routes} initialRouteId={search.routeId} />
          <label><span>{t("Ngày đi")}</span><input type="date" name="ngay" min={today} defaultValue={search.date} required /></label>
          <button type="submit" className={shared.primary} disabled={!routes.length}>{t("Xem lịch trình")}</button>
        </Form>
      </div>
    </section>

    <div className={`${shared.frame} ${styles.workspace}`}>
      <section className={styles.results} aria-labelledby="departures-title">
        <div className={styles.resultHeading}>
          <div>
            <h2 id="departures-title">{selectedRoute ? <>{t(selectedRoute.origin)}<span aria-hidden="true"> → </span><span className={shared.srOnly}>{" " + t("đến") + " "}</span>{t(selectedRoute.destination)}</> : t("Giờ khởi hành")}</h2>
            <p><time dateTime={search.date}>{formatTravelDate(search.date)}</time> · {departures.length}{" " + t(departures.some(({ trip }) => isPracticeTrip(trip.id)) ? "chuyến thực hành đã phân công" : "chuyến đã công bố")}{planned.length>0 && <> · {planned.length} {t("giờ dự kiến")}</>}</p>
          </div>
          {selectedRoute && departures.length ? <Link className={onlineBooking && hasOpenSeats ? shared.primary : shared.secondary} href={bookingSearchHref(search)}>
            {onlineBooking && hasOpenSeats ? t("Chọn chỗ và đặt vé") : t("Mở trang Đặt vé")}
          </Link> : null}
        </div>

        {planned.length>0 && !departures.length && <div className={styles.planned}>
          <h3>{t("Lịch dự kiến")} · {formatTravelDate(search.date)}</h3>
          <p>{planned.map(p=>p.departure).join(" · ")}</p>
          <small>{t("Nhà xe đang xác nhận xe và tài xế. Các giờ này chưa mở bán.")}</small>
        </div>}
        {!connected ? <p className={styles.notice}>{t("Chưa tải được lịch chuyến")}</p> : !catalog.trips.length && !planned.length ?
          <p className={styles.notice}>{t("Chưa có chuyến được công bố mở bán.")}</p> : null}
        {connected && !onlineBooking ? <p className={styles.notice}>{t("Đặt vé trực tuyến hiện chưa khả dụng.")}</p> : null}
        {departures.length ? <>
          <div className={styles.listHeading}><span>{t("Giờ Việt Nam")}</span><span>{t("Cập nhật lúc") + " "}{operatingClock(timestamp)}</span></div>
          <ul className={styles.timetable} aria-label={t("Các chuyến trong ngày")}>
            {departures.map(({ trip, sale, seats }) => (
              <li key={trip.id} className={styles.departure}>
                <div className={styles.journey}>
                  <div><span>{t("Khởi hành")}</span><time dateTime={`${trip.date}T${trip.departure}`}>{trip.departure}</time></div>
                  <div className={styles.duration}><span>{selectedRoute ? t(selectedRoute.duration) : null}</span></div>
                  <div><span>{trip.arrival < trip.departure ? t("Đến ngày hôm sau") : t("Đến nơi")}</span><time dateTime={trip.arrival}>{trip.arrival}</time></div>
                </div>
                <div className={styles.vehicle}><strong>{t(trip.vehicle)}</strong><span>{t(trip.serviceClass)}</span></div>
                <span className={styles.availability} data-available={seats !== null && seats > 0 ? true : undefined}>
                  {sale === "closed" ? t("Đã đóng đặt vé") : seats === null ? t("Lịch dự kiến") : seats ? t("Còn {count} chỗ", { count: seats }) : t("Hết chỗ")}
                </span>
              </li>
            ))}
          </ul>
          {planned.length>0 && <details className={styles.planned}><summary>{t("Lịch dự kiến")}</summary>
            <p>{planned.map(p=>p.departure).join(" · ")}</p><small>{t("Nhà xe đang xác nhận xe và tài xế. Các giờ này chưa mở bán.")}</small></details>}
        </> : planned.length ? null : <div className={styles.empty}>
          <h3>{!selectedRoute ? t("Chưa có lịch trình để hiển thị") : search.date === today ? t("Hôm nay không còn chuyến cho tuyến này") : t("Chưa có chuyến cho ngày đã chọn")}</h3>
          {nextDate ? <Link className={shared.textLink} href={scheduleHref({ ...search, date: nextDate })}>{t("Xem lịch ngày") + " "}{formatTravelDate(nextDate)}</Link>
            : <p>{t("Chọn ngày khác hoặc thử một tuyến trong danh sách.")}</p>}
        </div>}
      </section>

      <aside className={styles.sidebar} aria-label={t("Thông tin lịch trình")}>
        {routes.length ? <nav className={styles.routePanel} aria-labelledby="schedule-routes-title">
          <h2 id="schedule-routes-title">{t("Các tuyến trên KumhoGo")}</h2>
          <ul>
            {routes.map((route) => <li key={route.id}>
              <Link className={styles.routeLink} href={scheduleHref({ routeId: route.id, date: search.date })} aria-current={route.id === search.routeId ? "true" : undefined}>
                <span><strong>{t(route.origin)}</strong><span>{t("Đến") + " "}{t(route.destination)}</span></span>
                <small>{routeCounts.has(route.id)?routeCounts.get(route.id)+" "+t("chuyến"):t("Xem lịch trình")}</small>
              </Link>
            </li>)}
          </ul>
        </nav> : null}
        <div className={styles.notes}>
          <p>{t("Đặt vé chậm nhất") + " "}<strong>{BOOKING_CUTOFF_MINUTES}{" " + t("phút")}</strong>{" " + t("trước giờ khởi hành.")}</p>
          <p>{t("Lịch hiển thị thuộc hệ thống KumhoGo. Gọi") + " "}<a href={kumhoSamco.bookingLine.href}>{kumhoSamco.bookingLine.label}</a>{" " + t("để xác nhận lịch khai thác của nhà xe.")}</p>
          <Link href="/lien-he">{t("Hỗ trợ chuyến đi")}</Link>
        </div>
      </aside>
    </div>
  </>;
}
