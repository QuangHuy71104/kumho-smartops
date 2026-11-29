import type { Metadata } from "next";
import Link from "next/link";
import { kumhoSamco } from "../../../content/kumho-samco";
import { getCurrentAppUser } from "../../../lib/supabase/server.ts";
import { isCustomerAuthConfigured } from "../../../lib/supabase/config.ts";
import { customerLoginHref } from "../../../lib/supabase/customer-return.ts";
import SupportRequestForm from "../_components/SupportRequestForm";
import GoogleMark from "../_components/GoogleMark";
import styles from "../public.module.css";
import page from "../secondary.module.css";

export const metadata: Metadata = {
  title: "Hỗ trợ hành khách",
  description: "Tổng đài, kênh liên hệ của Kumho Samco và hỗ trợ đơn vé trên KumhoGo.",
};

export default async function SupportPage() {
  const user = await getCurrentAppUser().catch(() => null);
  const canSend = isCustomerAuthConfigured() && !!process.env.DATABASE_URL?.trim();
  return <div className={`${styles.frame} ${page.shell}`}>
    <section className={page.intro}>
      <h1>Hỗ trợ chuyến đi</h1>
      <p>Tra cứu thông tin nhà xe hoặc gửi yêu cầu về vé đã đặt trên KumhoGo.</p>
    </section>
    <div className={page.supportGrid}>
      <section className={`${page.panel} ${page.officialPanel}`} aria-labelledby="official-heading">
        <h2 id="official-heading">Liên hệ Kumho Samco</h2>
        <p>Hỏi về chuyến thực tế, điểm đón trả hoặc vé mua từ nhà xe.</p>
        <div className={page.callout}>
          <div><span>Tổng đài đặt vé</span><strong>{kumhoSamco.bookingLine.label}</strong></div>
          <a href={kumhoSamco.bookingLine.href} className={styles.primary}>Gọi tổng đài</a>
        </div>
        <dl className={page.contactList}>
          <div><dt>Hotline</dt><dd><a href={kumhoSamco.hotline.href}>{kumhoSamco.hotline.label}</a></dd></div>
          <div><dt>Email</dt><dd><a href={`mailto:${kumhoSamco.email}`}>{kumhoSamco.email}</a></dd></div>
          <div><dt>Văn phòng</dt><dd>{kumhoSamco.address}</dd></div>
        </dl>
        <a className={page.textLink} href={kumhoSamco.contactUrl}>Trang liên hệ chính thức <span aria-hidden="true">↗</span></a>
      </section>
      <section className={page.panel} aria-labelledby="request-heading">
        <h2 id="request-heading">Hỗ trợ đơn vé KumhoGo</h2>
        <p>Gửi yêu cầu cho bộ phận quản lý. Mã đơn có trong <Link className={page.textLink} href="/ve-cua-toi">Vé của tôi</Link>.</p>
        {canSend && user ? <SupportRequestForm /> : canSend ? (
          <div className={page.stateBox}>
            <p>Đăng nhập bằng tài khoản Google bạn đã dùng để đặt vé.</p>
            <Link href={customerLoginHref("/ho-tro")} className={styles.secondary}><GoogleMark /> Đăng nhập để gửi yêu cầu</Link>
          </div>
        ) : <p className={page.stateBox}>Biểu mẫu đang tạm đóng. Với chuyến thực tế, vui lòng liên hệ nhà xe.</p>}
      </section>
    </div>
    <section className={page.faq} aria-labelledby="faq-heading">
      <h2 id="faq-heading">Câu hỏi thường gặp</h2>
      <div>
        <details><summary>Tìm mã đơn ở đâu?</summary><p>Đăng nhập bằng tài khoản Google đã dùng đặt vé rồi mở <Link className={page.textLink} href="/ve-cua-toi">Vé của tôi</Link>.</p></details>
        <details><summary>Xem giá vé và điểm đón của nhà xe ở đâu?</summary><p>Tra cứu trên <a className={page.textLink} href={kumhoSamco.featuredRouteUrl}>trang tuyến TP.HCM – Buôn Ma Thuột của Kumho Samco</a> hoặc gọi tổng đài đặt vé.</p></details>
        <details><summary>Muốn hủy vé đã mua từ nhà xe thì làm thế nào?</summary><p>Xem <a className={page.textLink} href={kumhoSamco.cancellationPolicyUrl}>chính sách hủy vé và hoàn tiền của Kumho Samco</a> trước khi liên hệ nhà xe.</p></details>
      </div>
    </section>
  </div>;
}
