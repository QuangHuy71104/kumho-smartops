import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { buonMaThuotService, kumhoSamco } from "../../../content/kumho-samco";
import { getCurrentAppUser } from "../../../lib/supabase/server.ts";
import { isCustomerAuthConfigured } from "../../../lib/supabase/config.ts";
import { customerLoginHref } from "../../../lib/supabase/customer-return.ts";
import { BOOKING_CUTOFF_MINUTES } from "../../_lib/ticket-sale";
import SupportRequestForm from "../_components/SupportRequestForm";
import GoogleMark from "../_components/GoogleMark";
import styles from "../public.module.css";
import page from "../secondary.module.css";

export const metadata: Metadata = {
  title: "Liên hệ Kumho Samco",
  description: "Hỗ trợ vé KumhoGo, phòng vé Kumho Samco, thông tin hành lý, trung chuyển và liên hệ thuê xe.",
  alternates: { canonical: "/lien-he" },
};

export default async function SupportPage() {
  const user = await getCurrentAppUser().catch(() => null);
  const canSend = isCustomerAuthConfigured() && !!process.env.DATABASE_URL?.trim();
  return <>
    <section className={page.masthead} aria-labelledby="support-title">
      <div className={`${styles.frame} ${page.aboutGrid}`}>
        <div>
          <h1 id="support-title">Liên hệ</h1>
          <p>Gọi tổng đài, tìm phòng vé hoặc gửi yêu cầu về chuyến đi của bạn.</p>
          <div className={`${page.mastheadActions} ${page.contactActions}`}>
            <a className={page.mastheadAction} href="#request-heading">Gửi yêu cầu <span aria-hidden="true">↓</span></a>
            <a className={page.mastheadAction} href="#offices-heading">Tìm phòng vé <span aria-hidden="true">↓</span></a>
          </div>
        </div>
        <figure className={`${page.aboutPhoto} ${page.contactPhoto}`}>
          <Image src="/kumhogo-ticket-counter.webp" alt="Nhân viên quầy vé hướng dẫn hành khách xem thông tin chuyến đi" fill sizes="(max-width: 740px) 90vw, (max-width: 1330px) 47vw, 620px" />
          <figcaption>Ảnh minh họa</figcaption>
        </figure>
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
          <p>Gửi yêu cầu cho bộ phận hỗ trợ. Bạn có thể tìm mã đơn tại <Link className={page.textLink} href="/tra-cuu-ve">Tra cứu vé</Link>.</p>
          {canSend && user ? <SupportRequestForm /> : canSend ? (
            <div className={page.stateBox}>
              <p>Dùng tài khoản Google bạn đã dùng để đặt vé.</p>
              <Link href={customerLoginHref("/lien-he")} className={styles.secondary}><GoogleMark /> Đăng nhập để gửi yêu cầu</Link>
            </div>
          ) : <p className={page.stateBox}>Biểu mẫu đang tạm đóng. Bạn có thể gọi tổng đài để được hỗ trợ.</p>}
        </section>
      </div>
      <section className={page.services} aria-labelledby="chuan-bi-chuyen-di">
        <div className={page.sectionHeading}>
          <h2 id="chuan-bi-chuyen-di">Trước khi ra bến</h2>
        </div>
        <div className={`${page.serviceCards} ${page.preparation}`}>
          <article>
            <h3>Kiểm tra vé</h3>
            <p>Mở <Link className={page.textLink} href="/tra-cuu-ve">Tra cứu vé</Link> để kiểm tra ngày đi, giờ khởi hành và số ghế. Lưu mã đơn để tiện tra cứu khi cần.</p>
          </article>
          <article>
            <h3>Xác nhận nơi đón</h3>
            <p>Mở chi tiết chuyến ở trang <Link className={page.textLink} href="/dat-ve">Đặt vé</Link> để xem điểm đón trả. Gọi tổng đài khi cần xác nhận điểm đón hoặc giờ có mặt.</p>
          </article>
          <article>
            <h3>Chuẩn bị giấy tờ</h3>
            <p>Mang giấy tờ tùy thân và mã xác nhận nếu cần đối chiếu thông tin tại quầy vé.</p>
          </article>
        </div>
      </section>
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
      <section className={page.passengerServices} aria-labelledby="hanh-ly-trung-chuyen">
        <div className={page.sectionHeading}>
          <h2 id="hanh-ly-trung-chuyen">Hành lý và trung chuyển</h2>
          <p>Thông tin Kumho Samco công bố cho tuyến TP.HCM – Buôn Ma Thuột.</p>
        </div>
        <dl className={page.assistanceList}>
          <div><dt>Hành lý ký gửi</dt><dd>Miễn phí 20 kg mỗi khách. Báo trước với tổng đài nếu mang đồ quá cân hoặc cồng kềnh.</dd></div>
          <div><dt>Tại Buôn Ma Thuột</dt><dd>Hỗ trợ trung chuyển nội thành trong bán kính khoảng 10 km, tùy khả năng sắp xếp của nhà xe.</dd></div>
          <div><dt>Tại TP.HCM</dt><dd>Hỗ trợ đưa đến bệnh viện cho hành khách chiều Buôn Ma Thuột – TP.HCM đi khám, chữa bệnh.</dd></div>
        </dl>
        <a className={page.textLink} href={kumhoSamco.bookingLine.href}>Gọi {kumhoSamco.bookingLine.label} để báo trước nhu cầu trung chuyển <span aria-hidden="true">→</span></a>
      </section>
      <section className={page.faq} aria-labelledby="faq-heading">
        <h2 id="faq-heading">Câu hỏi thường gặp</h2>
        <div>
          <details><summary>Tìm mã đơn ở đâu?</summary><p>Đăng nhập bằng tài khoản Google đã dùng đặt vé rồi mở <Link className={page.textLink} href="/tra-cuu-ve">Tra cứu vé</Link>.</p></details>
          <details><summary>Khi nào KumhoGo ngừng nhận đặt vé?</summary><p>KumhoGo ngừng nhận đặt vé trực tuyến {BOOKING_CUTOFF_MINUTES} phút trước giờ khởi hành. Bạn có thể gọi tổng đài để hỏi thêm lựa chọn nếu sát giờ đi.</p></details>
          <details><summary>Đơn của tôi đang chờ thanh toán. Tôi cần làm gì?</summary><p>Mở <Link className={page.textLink} href="/tra-cuu-ve">Tra cứu vé</Link> để lấy mã đơn, sau đó <a className={page.textLink} href="#request-heading">gửi yêu cầu hỗ trợ</a> hoặc gọi tổng đài để được hướng dẫn xác nhận đơn.</p></details>
          <details><summary>Tôi muốn đổi chuyến hoặc hủy vé</summary><p>Lấy mã đơn từ <Link className={page.textLink} href="/tra-cuu-ve">Tra cứu vé</Link> rồi <a className={page.textLink} href="#request-heading">gửi yêu cầu</a>. Điều kiện đổi, hủy và hoàn tiền tùy loại vé và thời điểm, bạn có thể gọi tổng đài để xác nhận.</p></details>
          <details><summary>Yêu cầu hóa đơn ở đâu?</summary><p>Mở <Link className={page.textLink} href="/hoa-don">Hóa đơn</Link> để gửi yêu cầu cho đơn vé KumhoGo của bạn.</p></details>
        </div>
      </section>
      <section className={page.charter} aria-labelledby="tu-van-thue-xe">
        <div className={page.charterCopy}>
          <h2 id="tu-van-thue-xe">Tư vấn thuê xe hợp đồng</h2>
          <p>Chuẩn bị ngày đi, điểm đón, điểm đến và số người để bộ phận tư vấn chọn xe phù hợp.</p>
        </div>
        <dl className={page.charterContacts}>
          {kumhoSamco.charterContacts.map(({ region, label, href }) => (
            <div key={region}><dt>{region}</dt><dd><a className={page.textLink} href={href}>{label}</a></dd></div>
          ))}
        </dl>
      </section>
    </div>
  </>;
}
