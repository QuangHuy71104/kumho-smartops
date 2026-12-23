import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { bookingBasePath, BOOKING_SITE_ORIGIN } from "../../../../lib/booking-demo-path";
import { BOOKING_CODE, ORDER_CODE, paymentMethod, mayCancelTicket, changeDeadline, cancellationDeadline, cancellationHours, ticketDetailHref, ticketStatus } from "../../../../lib/customer-orders";
import { mapPointHref } from "../../../../lib/passenger-contact";
import { readCounterOrders, readCustomerOrders } from "../../../../lib/server/db/customer-orders";
import { readBoardingPasses } from "../../../../lib/server/db/boarding-passes";
import { customerLoginHref } from "../../../../lib/supabase/customer-return";
import { getCurrentAppUser } from "../../../../lib/supabase/server";
import { operatingDate, OPERATING_TIME_ZONE } from "../../../_lib/operating-time";
import { bookingSearchHref } from "../../../dat-ve/_lib/booking-search";
import { formatDemoPrice, formatTravelDate } from "../../../ve-xe/_lib/ticket-data";
import CancelTicket from "../../_components/CancelTicket";
import BoardingPasses from "../../_components/BoardingPasses";
import TicketStatus from "../../_components/TicketStatus";
import { localizedMetadata, publicTranslator } from "../../_lib/preferences";
import styles from "../../public.module.css";
import page from "../../secondary.module.css";

const metadata: Metadata = { title: "Chi tiết vé", robots: { index: false, follow: false } };
const deadlineTime = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: OPERATING_TIME_ZONE });

export function generateMetadata() {
  return localizedMetadata(metadata);
}

function maskPhone(phone: string) {
  return phone.length > 6 ? `${phone.slice(0, 3)}••••${phone.slice(-3)}` : phone;
}

function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  return domain ? `${name.slice(0, 2)}••••@${domain}` : email;
}

export default async function TicketDetailPage({ params, searchParams }: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ ve?: string | string[]; "doi-chuyen"?: string }>;
}) {
  const [{ code }, query, t, user] = await Promise.all([params, searchParams, publicTranslator(), getCurrentAppUser().catch(() => null)]);
  const counter = BOOKING_CODE.test(code);
  if (!counter && !ORDER_CODE.test(code)) notFound();
  const bookingId = typeof query.ve === "string" && BOOKING_CODE.test(query.ve) ? query.ve : null;
  if (query.ve !== undefined && !bookingId) notFound();
  if (!user) redirect(customerLoginHref(ticketDetailHref(code, bookingId)));
  const [order] = counter ? await readCounterOrders(user.id, code) : await readCustomerOrders({ userId: user.id, code, exact: true });
  if (!order) notFound();
  const tickets = bookingId ? order.items.filter((item) => item.bookingId === bookingId) : order.items;
  if (!tickets.length) notFound();
  const paidBookings = tickets.flatMap((item) => item.bookingId && item.status === "Đã giữ chỗ" && item.paymentStatus === "Đã thanh toán" ? [item.bookingId] : []);
  const passes = !counter && paidBookings.length ? await readBoardingPasses(user.id, paidBookings) : [];
  const today = operatingDate(new Date(order.serverTime));

  return <>
    <section className={page.masthead}>
      <div className={`${styles.frame} ${page.mastheadInner}`}>
        <div><h1>{t("Chi tiết vé")}</h1><p>{order.id}</p></div>
        <Link href={bookingBasePath && user.isLinkedGoogle ? BOOKING_SITE_ORIGIN + "/lich-su-mua-ve" : "/lich-su-mua-ve"} className={page.mastheadAction}>{"← " + t("Lịch sử mua vé")}</Link>
      </div>
    </section>
    <div className={`${styles.frame} ${page.shell} ${page.ticketDetailShell}`}>
      {query["doi-chuyen"] === "1" && <p className={page.stateBox} role="status">{t("Đã đổi chuyến. Chi tiết vé và mã lên xe đã được cập nhật.")}</p>}
      {bookingId && order.items.length > 1 ? <nav className={page.ticketLinks} aria-label={t("Các vé trong đơn")}>
        <Link href={ticketDetailHref(order.id)} className={page.textLink}>{t("Xem tất cả vé trong đơn") + " →"}</Link>
      </nav> : null}
      <div className={page.ticketDetailGrid}>
        <div className={page.ticketCards}>{tickets.map((ticket) => {
          const status = ticketStatus(ticket, order.online_status, order.serverTime);
          const paid = ticket.paymentStatus === "Đã thanh toán";
          const cutoff = cancellationDeadline(ticket.departureAt, ticket.paymentStatus);
          const canShowDeadline = !counter && ticket.status === "Đã giữ chỗ" && !!ticket.bookingId && Number.isFinite(cutoff);
          const canCancel = canShowDeadline && mayCancelTicket(order, ticket);
          const rebook = ticket.routeId ? bookingSearchHref({ routeId: ticket.routeId, date: ticket.date >= today ? ticket.date : today }) : null;
          return <article key={ticket.tripId} className={page.orderCard}>
            <header className={page.orderHeading}>
              <div><span>{ticket.bookingId ?? t("Tuyến đường")}</span><h2>{t(ticket.routeLabel)}</h2></div>
              <TicketStatus status={status} t={t} />
            </header>
            <div className={page.ticketDetailBody}>
              <dl className={page.ticketFacts}>
                <div><dt>{t("Khởi hành")}</dt><dd>{ticket.departure.slice(0, 5)} · {formatTravelDate(ticket.date)}</dd></div>
                <div><dt>{t("Ghế")}</dt><dd>{ticket.seats.join(", ")}</dd></div>
                <div><dt>{t("Điểm đón")}</dt><dd>{ticket.pickupPoint ? t(ticket.pickupPoint) : t("Đang cập nhật")}</dd></div>
                <div><dt>{t("Điểm trả")}</dt><dd>{ticket.dropoffPoint ? t(ticket.dropoffPoint) : t("Đang cập nhật")}</dd></div>
                <div><dt>{t("Giá vé")}</dt><dd>{formatDemoPrice(Number(ticket.lineTotal) - Number(ticket.transferFee ?? 0))}</dd></div>
                {Number(ticket.transferFee) > 0 ? <div><dt>{t("Phí trung chuyển")}</dt><dd>{formatDemoPrice(Number(ticket.transferFee))}</dd></div> : null}
                {ticket.transferAddress ? <div><dt>{t("Địa chỉ trung chuyển")}</dt><dd>
                  {ticket.transferPoint ? <a className={page.textLink} href={mapPointHref(ticket.transferPoint)} target="_blank" rel="noreferrer">{ticket.transferAddress}</a>
                    : ticket.transferAddress}
                </dd></div> : null}
                <div><dt>{t("Phương thức thanh toán")}</dt><dd>{t(paymentMethod(ticket, order))}</dd></div>
                {ticket.refundedAt && <div><dt>{t("Thời điểm ghi nhận hoàn tiền")}</dt><dd>{new Date(ticket.refundedAt).toLocaleString("vi-VN", { timeZone: OPERATING_TIME_ZONE })}</dd></div>}
                {ticket.refundAmount != null ? <div><dt>{t("Số tiền đã hoàn")}</dt><dd>{formatDemoPrice(Number(ticket.refundAmount))}</dd></div> : null}
              </dl>
              {!counter && paid && ticket.bookingId ? <BoardingPasses passes={passes.filter((pass) => pass.bookingId === ticket.bookingId)} /> : null}
              {canShowDeadline ? <p className={page.ticketPolicy}>
                {status === "Giao dịch đang xử lý" ? t("Bạn có thể hủy vé sau khi giao dịch được đối soát.")
                  : canCancel ? t("Hủy trước ít nhất {hours} giờ. Hạn hủy lúc {time} ngày {date} (giờ Việt Nam).", {
                    hours: cancellationHours(ticket.paymentStatus),
                    time: deadlineTime.format(cutoff),
                    date: formatTravelDate(operatingDate(new Date(cutoff))),
                  }) : t("Vé đã qua hạn tự hủy. Vui lòng liên hệ hỗ trợ.")}
              </p> : null}
              {counter && ticket.status === "Đã giữ chỗ" && <p className={page.ticketPolicy}>{t("Vé do nhân viên đặt. Liên hệ quầy vé để yêu cầu hủy và đối soát.")}</p>}
              {ticket.refundStatus && order.online_mode === "vnpay_sandbox" && <p className={page.ticketPolicy}>{t("VNPay Sandbox chỉ ghi nhận trạng thái hoàn tiền, không chuyển tiền thật.")}</p>}
              {ticket.status === "Đã hủy" && !paid && <p className={page.ticketPolicy}>{t("Vé chưa thanh toán nên không phát sinh hoàn tiền.")}</p>}
              {ticket.refundStatus === "pending" ? <p className={page.ticketPolicy}>{t("Nhân viên đang kiểm tra điều kiện và số tiền hoàn. Bạn có thể theo dõi kết quả tại đây.")}</p> : null}
              <div className={page.ticketActions}>
                {ticket.bookingId && canCancel && order.serverTime <= changeDeadline(ticket.departureAt, ticket.paymentStatus) && ticket.routeId && <Link className={styles.secondary}
                  href={`/lich-su-mua-ve/${order.id}/doi-chuyen?ve=${ticket.bookingId}`}>{t("Đổi chuyến")}</Link>}
                {rebook ? <Link href={rebook} className={styles.primary}>{t("Đặt lại vé") + " →"}</Link> : null}
                {ticket.bookingId && canCancel ? <CancelTicket sandbox={order.online_mode === "vnpay_sandbox"} bookingId={ticket.bookingId} paid={paid} seatCount={ticket.seats.length} /> : null}
              </div>
            </div>
          </article>;
        })}</div>
        <aside className={page.panel}>
          <h2>{t("Thông tin đặt vé")}</h2>
          <dl className={page.ticketFacts}>
            <div><dt>{t(counter ? "Mã vé" : "Mã đơn")}</dt><dd>{order.id}</dd></div>
            <div><dt>{t("Tổng tiền đơn ban đầu")}</dt><dd>{formatDemoPrice(Number(order.total_amount))}</dd></div>
            {order.contact ? <>
              <div><dt>{t("Họ và tên")}</dt><dd>{order.contact.name}</dd></div>
              <div><dt>{t("Số điện thoại")}</dt><dd>{maskPhone(order.contact.phone)}</dd></div>
              <div><dt>Email</dt><dd>{maskEmail(order.contact.email)}</dd></div>
            </> : null}
          </dl>
          {!counter && order.status === "Chờ thanh toán" && (!order.expired || order.online_status === "pending" || order.online_status === "review")
            ? <Link href={`/thanh-toan?don=${order.id}`} className={styles.secondary}>{t("Xem và thanh toán")}</Link> : null}
          <Link href="/lien-he#request-heading" className={page.textLink}>{t("Liên hệ hỗ trợ") + " →"}</Link>
        </aside>
      </div>
    </div>
  </>;
}
