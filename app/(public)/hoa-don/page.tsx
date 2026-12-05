import { localizedMetadata, publicTranslator } from "../_lib/preferences";
import type { Metadata } from "next";
import Link from "next/link";
import { kumhoSamco } from "../../../content/kumho-samco";
import { isCustomerAuthConfigured } from "../../../lib/supabase/config.ts";
import { customerLoginHref } from "../../../lib/supabase/customer-return.ts";
import { getCurrentAppUser } from "../../../lib/supabase/server.ts";
import GoogleMark from "../_components/GoogleMark";
import SupportRequestForm from "../_components/SupportRequestForm";
import shared from "../public.module.css";
import layout from "../secondary.module.css";
import styles from "./invoice.module.css";

const metadata: Metadata = {
  title: "Hỗ trợ hóa đơn",
  description: "Gửi yêu cầu xuất hoặc nhận lại hóa đơn dựa trên mã đơn vé KumhoGo.",
};

export function generateMetadata() {
  return localizedMetadata(metadata);
}

export default async function InvoicePage() {
  const t = await publicTranslator();
  const user = await getCurrentAppUser().catch(() => null);
  const canSend = isCustomerAuthConfigured() && !!process.env.DATABASE_URL?.trim();

  return <>
    <section className={layout.masthead} aria-labelledby="invoice-title">
      <div className={`${shared.frame} ${layout.mastheadInner}`}>
        <div>
          <h1 id="invoice-title">{t("Hóa đơn")}</h1>
          <p>{t("Gửi mã đơn vé để bộ phận hỗ trợ kiểm tra yêu cầu xuất hoặc nhận lại hóa đơn của bạn.")}</p>
        </div>
        <Link className={layout.mastheadAction} href="/tra-cuu-ve">{t("Tra cứu mã đơn") + " "}<span aria-hidden="true">→</span></Link>
      </div>
    </section>
    <div className={`${shared.frame} ${layout.shell} ${styles.grid}`}>
      <section className={`${layout.panel} ${styles.request}`} aria-labelledby="invoice-request-heading">
        <h2 id="invoice-request-heading">{t("Gửi yêu cầu hóa đơn")}</h2>
        {canSend && user ? <>
          <p>{t("Bạn có thể tìm mã đơn trong") + " "}<Link className={layout.textLink} href="/lich-su-mua-ve">{t("lịch sử đặt vé")}</Link>.</p>
          <SupportRequestForm invoice />
        </> : canSend ? <>
          <p>{t("Đăng nhập bằng tài khoản Google đã dùng để đặt vé.")}</p>
          <Link className={shared.primary} href={customerLoginHref("/hoa-don")}><span className={layout.googleIcon}><GoogleMark /></span>{" " + t("Đăng nhập bằng Google")}</Link>
        </> : <p>{t("Biểu mẫu đang tạm đóng. Bạn có thể gọi tổng đài để được hỗ trợ.")}</p>}
      </section>
      <aside className={`${layout.panel} ${styles.assistance}`} aria-labelledby="invoice-help-heading">
        <h2 id="invoice-help-heading">{t("Bạn mua vé tại quầy?")}</h2>
        <p>{t("Chuẩn bị mã vé và ngày đi khi liên hệ tổng đài để được hướng dẫn về hóa đơn.")}</p>
        <a className={styles.phone} href={kumhoSamco.bookingLine.href}>{kumhoSamco.bookingLine.label}</a>
        <Link href="/lien-he" className={layout.textLink}>{t("Xem các kênh liên hệ") + " "}<span aria-hidden="true">→</span></Link>
      </aside>
    </div>
  </>;
}
