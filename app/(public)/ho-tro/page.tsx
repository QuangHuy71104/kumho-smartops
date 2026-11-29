import type { Metadata } from "next";
import Link from "next/link";
import { kumhoSamco } from "../../../content/kumho-samco";
import { getCurrentAppUser } from "../../../lib/supabase/server.ts";
import { isCustomerAuthConfigured } from "../../../lib/supabase/config.ts";
import { customerLoginHref } from "../../../lib/supabase/customer-return.ts";
import SupportRequestForm from "../_components/SupportRequestForm";
import GoogleMark from "../_components/GoogleMark";
import styles from "../public.module.css";

export const metadata: Metadata = {
  title: "Hỗ trợ hành khách",
  description: "Tổng đài, kênh liên hệ của Kumho Samco và hỗ trợ đơn vé trên KumhoGo.",
};

export default async function SupportPage() {
  const user = await getCurrentAppUser().catch(() => null);
  const canSend = isCustomerAuthConfigured() && !!process.env.DATABASE_URL?.trim();
  return <div className={styles.frame}>
    <section className={styles.pageIntro}>
      <p className={styles.eyebrow}>Hành khách</p>
      <h1>Hỗ trợ chuyến đi</h1>
      <p>Liên hệ Kumho Samco về chuyến thực tế hoặc gửi yêu cầu về đơn vé trên KumhoGo.</p>
    </section>
    <div className={styles.detailGrid}>
      <section className={styles.contentPanel}>
        <h2>Kênh liên hệ của nhà xe</h2>
        <dl className={styles.serviceList}>
          <div><dt>Tổng đài đặt vé</dt><dd><a className={styles.contactNumber} href={kumhoSamco.bookingLine.href}>{kumhoSamco.bookingLine.label}</a></dd></div>
          <div><dt>Hotline</dt><dd><a href={kumhoSamco.hotline.href}>{kumhoSamco.hotline.label}</a></dd></div>
          <div><dt>Email</dt><dd><a href={`mailto:${kumhoSamco.email}`}>{kumhoSamco.email}</a></dd></div>
          <div><dt>Văn phòng</dt><dd>{kumhoSamco.address}</dd></div>
        </dl>
        <a className={styles.textLink} href={kumhoSamco.contactUrl}>Trang liên hệ chính thức ↗</a>
      </section>
      <section className={styles.highlightPanel}>
        <h2>Gửi yêu cầu trên KumhoGo</h2>
        <p>Nếu đã đặt vé trên hệ thống, hãy ghi mã đơn để bộ phận quản lý tra cứu.</p>
        {canSend && user ? <SupportRequestForm /> : canSend ? (
          <Link href={customerLoginHref("/ho-tro")} className={styles.secondary}><GoogleMark /> Đăng nhập để gửi yêu cầu</Link>
        ) : <p className={styles.notice}>Biểu mẫu đang tạm đóng. Với chuyến thực tế, vui lòng dùng các kênh liên hệ của nhà xe.</p>}
      </section>
    </div>
    <section className={styles.faq}>
      <h2>Câu hỏi thường gặp</h2>
      <details><summary>Tìm mã đơn ở đâu?</summary><p>Đăng nhập bằng tài khoản Google đã dùng đặt vé rồi mở <Link href="/ve-cua-toi">Vé của tôi</Link>.</p></details>
      <details><summary>Xem giá vé và điểm đón của nhà xe ở đâu?</summary><p>Tra cứu trên <a href={kumhoSamco.featuredRouteUrl}>trang tuyến TP.HCM – Buôn Ma Thuột của Kumho Samco</a> hoặc gọi tổng đài đặt vé.</p></details>
      <details><summary>Muốn hủy vé đã mua từ nhà xe thì làm thế nào?</summary><p>Xem <a href={kumhoSamco.cancellationPolicyUrl}>chính sách hủy vé và hoàn tiền của Kumho Samco</a> trước khi liên hệ nhà xe.</p></details>
    </section>
  </div>;
}
