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

export const metadata: Metadata = {
  title: "Hỗ trợ hóa đơn",
  description: "Gửi yêu cầu xuất hoặc nhận lại hóa đơn dựa trên mã đơn vé KumhoGo.",
};

export default async function InvoicePage() {
  const user = await getCurrentAppUser().catch(() => null);
  const canSend = isCustomerAuthConfigured() && !!process.env.DATABASE_URL?.trim();

  return <>
    <section className={layout.masthead} aria-labelledby="invoice-title">
      <div className={`${shared.frame} ${layout.mastheadInner}`}>
        <div>
          <h1 id="invoice-title">Hóa đơn</h1>
          <p>Gửi mã đơn vé để bộ phận hỗ trợ kiểm tra yêu cầu xuất hoặc nhận lại hóa đơn của bạn.</p>
        </div>
        <Link className={layout.mastheadAction} href="/tra-cuu-ve">Tra cứu mã đơn <span aria-hidden="true">→</span></Link>
      </div>
    </section>
    <div className={`${shared.frame} ${layout.shell} ${styles.grid}`}>
      <section className={`${layout.panel} ${styles.request}`} aria-labelledby="invoice-request-heading">
        <h2 id="invoice-request-heading">Gửi yêu cầu hóa đơn</h2>
        {canSend && user ? <>
          <p>Bạn có thể tìm mã đơn trong <Link className={layout.textLink} href="/tra-cuu-ve">lịch sử đặt vé</Link>.</p>
          <SupportRequestForm invoice />
        </> : canSend ? <>
          <p>Đăng nhập bằng tài khoản Google đã dùng để đặt vé.</p>
          <Link className={shared.primary} href={customerLoginHref("/hoa-don")}><span className={layout.googleIcon}><GoogleMark /></span> Đăng nhập bằng Google</Link>
        </> : <p>Biểu mẫu đang tạm đóng. Bạn có thể gọi tổng đài để được hỗ trợ.</p>}
      </section>
      <aside className={`${layout.panel} ${styles.assistance}`} aria-labelledby="invoice-help-heading">
        <h2 id="invoice-help-heading">Bạn mua vé tại quầy?</h2>
        <p>Chuẩn bị mã vé và ngày đi khi liên hệ tổng đài để được hướng dẫn về hóa đơn.</p>
        <a className={styles.phone} href={kumhoSamco.bookingLine.href}>{kumhoSamco.bookingLine.label}</a>
        <Link href="/lien-he" className={layout.textLink}>Xem các kênh liên hệ <span aria-hidden="true">→</span></Link>
      </aside>
    </div>
  </>;
}
