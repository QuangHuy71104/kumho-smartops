import type { Metadata } from "next";
import Link from "next/link";
import type { BoardingPass } from "../../../lib/boarding-pass";
import { ticketDetailHref } from "../../../lib/customer-orders";
import { readBoardingPasses } from "../../../lib/server/db/boarding-passes";
import { customerLoginHref } from "../../../lib/supabase/customer-return";
import { getCurrentAppUser } from "../../../lib/supabase/server";
import { formatTravelDate } from "../../ve-xe/_lib/ticket-data";
import BoardingPasses from "../_components/BoardingPasses";
import { localizedMetadata, publicTranslator } from "../_lib/preferences";
import styles from "../public.module.css";
import page from "../secondary.module.css";

const metadata: Metadata = { title: "Vé của tôi", robots: { index: false, follow: false } };

export function generateMetadata() {
  return localizedMetadata(metadata);
}

export default async function MyTicketsPage() {
  const [t, user] = await Promise.all([publicTranslator(), getCurrentAppUser()]);
  const passes = user ? await readBoardingPasses(user.id) : [];
  const trips = Map.groupBy(passes, (pass: BoardingPass) => pass.bookingId);
  return <>
    <section className={page.masthead}>
      <div className={`${styles.frame} ${page.mastheadInner}`}>
        <div><h1>{t("Vé của tôi")}</h1><p>{t("Mở vé lên xe để nhà xe quét mã QR cho từng ghế.")}</p></div>
        <Link href="/lich-su-mua-ve" className={page.mastheadAction}>{t("Lịch sử mua vé") + " →"}</Link>
      </div>
    </section>
    <div className={`${styles.frame} ${page.shell} ${page.boardingList}`}>
      {!user ? <section className={page.panel}>
        <h2>{t("Đăng nhập bằng Google")}</h2>
        <p>{t("Dùng tài khoản Google đã đặt vé để mở vé lên xe.")}</p>
        <Link className={styles.primary} href={customerLoginHref("/ve-cua-toi")}>{t("Đăng nhập bằng Google")}</Link>
      </section> : trips.size ? [...trips].map(([bookingId, group]) => {
        const [trip] = group;
        return <article className={page.orderCard} key={bookingId}>
          <header className={page.orderHeading}>
            <div><span>{bookingId}</span><h2>{t(trip.routeLabel)}</h2></div>
            <Link href={ticketDetailHref(trip.orderId, bookingId)} className={page.textLink}>{t("Chi tiết vé") + " →"}</Link>
          </header>
          <div className={page.ticketDetailBody}>
            <dl className={page.ticketFacts}>
              <div><dt>{t("Khởi hành")}</dt><dd>{trip.departure} · {formatTravelDate(trip.date)}</dd></div>
              <div><dt>{t("Điểm đón")}</dt><dd>{t(trip.pickupPoint)}</dd></div>
            </dl>
            <BoardingPasses passes={group} />
          </div>
        </article>;
      }) : <section className={page.panel}>
        <h2>{t("Chưa có vé lên xe")}</h2>
        <p>{t("Vé của chuyến sắp đi xuất hiện tại đây sau khi thanh toán được xác nhận.")}</p>
        <Link className={styles.secondary} href="/lich-su-mua-ve">{t("Lịch sử mua vé")}</Link>
      </section>}
    </div>
  </>;
}
