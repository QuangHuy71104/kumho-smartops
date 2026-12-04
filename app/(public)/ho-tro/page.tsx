import type { Metadata } from "next";
import Link from "next/link";
import { buonMaThuotService, kumhoSamco } from "../../../content/kumho-samco";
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
  return <>
    <section className={page.masthead} aria-labelledby="support-title">
      <div className={`${styles.frame} ${page.mastheadInner}`}>
        <div>
          <h1 id="support-title">Hỗ trợ chuyến đi</h1>
          <p>Hỏi về lịch xe, điểm đón hoặc gửi yêu cầu về vé đã đặt.</p>
        </div>
        <div className={page.mastheadActions}>
          <a className={page.mastheadAction} href="#request-heading">Gửi yêu cầu <span aria-hidden="true">↓</span></a>
          <a className={page.mastheadAction} href="#faq-heading">Câu hỏi thường gặp <span aria-hidden="true">↓</span></a>
        </div>
      </div>
    </section>
    <div className={`${styles.frame} ${page.shell}`}>
      <div className={page.supportGrid}>
        <section className={`${page.panel} ${page.contactPanel}`} aria-labelledby="contact-heading">
          <h2 id="contact-heading">Liên hệ Kumho Samco</h2>
          <div className={page.callout}>
            <div><span>Tổng đài đặt vé</span><strong>{kumhoSamco.bookingLine.label}</strong></div>
            <a href={kumhoSamco.bookingLine.href} className={styles.primary}>Gọi tổng đài</a>
          </div>
          <dl className={page.contactList}>
            <div><dt>Hotline</dt><dd><a href={kumhoSamco.hotline.href}>{kumhoSamco.hotline.label}</a></dd></div>
            <div><dt>Email</dt><dd><a href={`mailto:${kumhoSamco.email}`}>{kumhoSamco.email}</a></dd></div>
          </dl>
        </section>
        <section className={page.panel} aria-labelledby="request-heading">
          <h2 id="request-heading">Hỗ trợ đơn vé KumhoGo</h2>
          <p>Gửi yêu cầu cho bộ phận hỗ trợ. Bạn có thể tìm mã đơn trong <Link className={page.textLink} href="/ve-cua-toi">Vé của tôi</Link>.</p>
          {canSend && user ? <SupportRequestForm /> : canSend ? (
            <div className={page.stateBox}>
              <p>Dùng tài khoản Google bạn đã dùng để đặt vé.</p>
              <Link href={customerLoginHref("/ho-tro")} className={styles.secondary}><GoogleMark /> Đăng nhập để gửi yêu cầu</Link>
            </div>
          ) : <p className={page.stateBox}>Biểu mẫu đang tạm đóng. Bạn có thể gọi tổng đài để được hỗ trợ.</p>}
        </section>
      </div>
      <section className={page.offices} aria-labelledby="offices-heading">
        <div className={page.sectionHeading}>
          <h2 id="offices-heading">Phòng vé tuyến TP.HCM – Buôn Ma Thuột</h2>
          <p>Mở cửa {buonMaThuotService.officeHours}</p>
        </div>
        <div className={page.officeGrid}>{buonMaThuotService.stops.map(({ city, terminal, address, phone }) => (
          <article className={page.office} key={city}>
            <h3>{terminal}</h3>
            <p>{address}</p>
            <a className={page.textLink} href={phone.href}>{phone.label}</a>
          </article>
        ))}</div>
      </section>
      <section className={page.faq} aria-labelledby="faq-heading">
        <h2 id="faq-heading">Câu hỏi thường gặp</h2>
        <div>
          <details><summary>Tìm mã đơn ở đâu?</summary><p>Đăng nhập bằng tài khoản Google đã dùng đặt vé rồi mở <Link className={page.textLink} href="/ve-cua-toi">Vé của tôi</Link>.</p></details>
          <details><summary>Xem giá vé và điểm đón ở đâu?</summary><p>Vào trang <Link className={page.textLink} href="/dat-ve">Đặt vé</Link>, tìm chuyến và mở mục Điểm đón và trả khách.</p></details>
          <details><summary>Muốn hủy vé thì làm thế nào?</summary><p>Lấy mã đơn trong <Link className={page.textLink} href="/ve-cua-toi">Vé của tôi</Link> rồi <a className={page.textLink} href="#request-heading">gửi yêu cầu hủy</a>. Bạn cũng có thể gọi tổng đài để hỏi về điều kiện hủy và hoàn tiền.</p></details>
        </div>
      </section>
    </div>
  </>;
}
