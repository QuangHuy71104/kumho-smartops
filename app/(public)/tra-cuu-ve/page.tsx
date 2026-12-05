import { localizedMetadata, publicTranslator } from "../_lib/preferences";
import type { Metadata } from "next";
import Link from "next/link";
import TicketLookup from "../_components/TicketLookup";
import styles from "../public.module.css";
import page from "../secondary.module.css";

const metadata: Metadata = {
  title: "Tra cứu vé xe",
  description: "Tra cứu vé KumhoGo bằng số điện thoại đặt vé và mã đơn.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/tra-cuu-ve" },
};

export function generateMetadata() {
  return localizedMetadata(metadata);
}

export default async function TicketLookupPage() {
  const t = await publicTranslator();
  return <>
    <section className={page.masthead} aria-labelledby="orders-title">
      <div className={`${styles.frame} ${page.mastheadInner}`}>
        <div>
          <h1 id="orders-title">{t("Tra cứu vé")}</h1>
          <p>{t("Kiểm tra giờ khởi hành, chỗ đã chọn và tình trạng thanh toán.")}</p>
        </div>
        <Link className={page.mastheadAction} href="/dat-ve">{t("Đặt chuyến mới") + " "}<span aria-hidden="true">→</span></Link>
      </div>
    </section>
    <div className={`${styles.frame} ${page.shell} ${page.accountGrid}`}>
      <TicketLookup />
      <aside className={`${page.panel} ${page.sidePanel}`} aria-labelledby="ticket-help-heading">
        <h2 id="ticket-help-heading">{t("Cần hỗ trợ về vé?")}</h2>
        <p>{t("Chuẩn bị mã đơn hoặc ngày đi và điểm đón khi liên hệ. Nhân viên có thể dùng thông tin đó để xác định chuyến của bạn.")}</p>
        <Link href="/lien-he#request-heading" className={page.textLink}>{t("Liên hệ hỗ trợ") + " "}<span aria-hidden="true">→</span></Link>
        <Link href="/lich-su-mua-ve" className={page.textLink}>{t("Lịch sử mua vé") + " "}<span aria-hidden="true">→</span></Link>
      </aside>
    </div>
  </>;
}
