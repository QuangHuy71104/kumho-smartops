import { BOOKING_SITE_ORIGIN, bookingBasePath, bookingPath } from "../../../lib/booking-demo-path";
import { localizedMetadata, publicTranslator } from "../_lib/preferences";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buonMaThuotService, kumhoSamco } from "../../../content/kumho-samco";
import { getCurrentAppUser } from "../../../lib/supabase/server.ts";
import { readPassengerProfile } from "../../../lib/server/db/passenger-profile";
import { isCustomerAuthConfigured } from "../../../lib/supabase/config.ts";
import { customerLoginHref } from "../../../lib/supabase/customer-return.ts";
import { BOOKING_CUTOFF_MINUTES } from "../../_lib/ticket-sale";
import SupportRequestForm from "../_components/SupportRequestForm";
import styles from "../public.module.css";
import page from "../secondary.module.css";

const metadata: Metadata = {
  title: "Liên hệ Kumho Samco",
  description: "Hỗ trợ vé KumhoGo, phòng vé Kumho Samco, thông tin hành lý, trung chuyển và liên hệ thuê xe.",
  alternates: { canonical: "/lien-he" },
};

export function generateMetadata() {
  return localizedMetadata(metadata);
}

export default async function SupportPage() {
  if (bookingBasePath) redirect(new URL("/lien-he#request-heading", BOOKING_SITE_ORIGIN).href);
  const t = await publicTranslator();
  const user = await getCurrentAppUser().catch(() => null);
  const profile = user ? await readPassengerProfile(user.id, user.displayName).catch(() => null) : null;
  const canSend = !!process.env.DATABASE_URL?.trim();
  return <>
    <section className={page.masthead} aria-labelledby="support-title">
      <div className={`${styles.frame} ${page.aboutGrid}`}>
        <div>
          <h1 id="support-title">{t("Liên hệ")}</h1>
          <p>{t("Gọi tổng đài, tìm phòng vé hoặc gửi yêu cầu về chuyến đi của bạn.")}</p>
          <div className={`${page.mastheadActions} ${page.contactActions}`}>
            <a className={page.mastheadAction} href="#request-heading">{t("Gửi yêu cầu") + " "}<span aria-hidden="true">↓</span></a>
            <a className={page.mastheadAction} href="#offices-heading">{t("Tìm phòng vé") + " "}<span aria-hidden="true">↓</span></a>
          </div>
        </div>
        <figure className={`${page.aboutPhoto} ${page.contactPhoto}`}>
          <Image src={bookingPath("/kumhogo-ticket-counter.webp")} alt={t("Nhân viên quầy vé hướng dẫn hành khách xem thông tin chuyến đi")} fill sizes="(max-width: 740px) 90vw, (max-width: 1330px) 47vw, 620px" />
          <figcaption>{t("Ảnh minh họa")}</figcaption>
        </figure>
      </div>
    </section>
    <div className={`${styles.frame} ${page.shell}`}>
      <div className={page.supportGrid}>
        <section className={`${page.panel} ${page.contactPanel}`} aria-labelledby="contact-heading">
          <h2 id="contact-heading">{t("Liên hệ Kumho Samco")}</h2>
          <div className={page.callout}>
            <div><span>{t("Tổng đài đặt vé")}</span><strong>{kumhoSamco.bookingLine.label}</strong></div>
            <a href={kumhoSamco.bookingLine.href} className={styles.primary}>{t("Gọi tổng đài")}</a>
          </div>
          <dl className={page.contactList}>
            <div><dt>Hotline</dt><dd><a href={kumhoSamco.hotline.href}>{kumhoSamco.hotline.label}</a></dd></div>
            <div><dt>Email</dt><dd><a href={`mailto:${kumhoSamco.email}`}>{kumhoSamco.email}</a></dd></div>
          </dl>
        </section>
        <section className={page.panel} aria-labelledby="request-heading">
          <h2 id="request-heading">{t("Hỗ trợ khách hàng")}</h2>
          <p>{t("Nhân viên KumhoGo sẽ tiếp nhận và tư vấn cho bạn. Nếu yêu cầu liên quan đến vé, bạn có thể tìm mã đơn tại") + " "}<Link className={page.textLink} href="/tra-cuu-ve">{t("Tra cứu vé")}</Link>.</p>
          <p><Link href="/lien-he/theo-doi" className={page.textLink}>{t("Theo dõi yêu cầu hỗ trợ")}</Link></p>
          {canSend ? <SupportRequestForm account={user ? { name: profile?.name || user.displayName, email: user.email, phone: profile?.phone ?? "" } : undefined}
            loginHref={!user && isCustomerAuthConfigured() ? customerLoginHref("/lien-he#request-heading") : undefined} />
            : <p className={page.stateBox}>{t("Biểu mẫu đang tạm đóng. Bạn có thể gọi tổng đài để được hỗ trợ.")}</p>}
        </section>
      </div>
      <section className={page.services} aria-labelledby="chuan-bi-chuyen-di">
        <div className={page.sectionHeading}>
          <h2 id="chuan-bi-chuyen-di">{t("Trước khi ra bến")}</h2>
        </div>
        <div className={`${page.serviceCards} ${page.preparation}`}>
          <article>
            <h3>{t("Kiểm tra vé")}</h3>
            <p>{t("Mở") + " "}<Link className={page.textLink} href="/tra-cuu-ve">{t("Tra cứu vé")}</Link>{" " + t("để kiểm tra ngày đi, giờ khởi hành và số ghế. Lưu mã đơn để tiện tra cứu khi cần.")}</p>
          </article>
          <article>
            <h3>{t("Xác nhận nơi đón")}</h3>
            <p>{t("Mở chi tiết chuyến ở trang") + " "}<Link className={page.textLink} href="/dat-ve">{t("Đặt vé")}</Link>{" " + t("để xem điểm đón trả. Gọi tổng đài khi cần xác nhận điểm đón hoặc giờ có mặt.")}</p>
          </article>
          <article>
            <h3>{t("Chuẩn bị giấy tờ")}</h3>
            <p>{t("Mang giấy tờ tùy thân và mã xác nhận nếu cần đối chiếu thông tin tại quầy vé.")}</p>
          </article>
        </div>
      </section>
      <section className={page.offices} aria-labelledby="offices-heading">
        <div className={page.sectionHeading}>
          <h2 id="offices-heading">{t("Phòng vé tuyến TP.HCM – Buôn Ma Thuột")}</h2>
          <p>{t("Mở cửa") + " "}{buonMaThuotService.officeHours}</p>
        </div>
        <div className={page.officeGrid}>{buonMaThuotService.stops.map(({ city, terminal, address, phone }) => (
          <article className={page.office} key={city}>
            <h3>{t(terminal)}</h3>
            <p>{t(address)}</p>
            <a className={page.textLink} href={phone.href}>{phone.label}</a>
          </article>
        ))}</div>
      </section>
      <section className={page.passengerServices} aria-labelledby="hanh-ly-trung-chuyen">
        <div className={page.sectionHeading}>
          <h2 id="hanh-ly-trung-chuyen">{t("Hành lý và trung chuyển")}</h2>
          <p>{t("Thông tin Kumho Samco công bố cho tuyến TP.HCM – Buôn Ma Thuột.")}</p>
        </div>
        <dl className={page.assistanceList}>
          <div><dt>{t("Hành lý ký gửi")}</dt><dd>{t("Miễn phí 20 kg mỗi khách. Báo trước với tổng đài nếu mang đồ quá cân hoặc cồng kềnh.")}</dd></div>
          <div><dt>{t("Tại Buôn Ma Thuột")}</dt><dd>{t("Hỗ trợ trung chuyển nội thành trong bán kính khoảng 10 km, tùy khả năng sắp xếp của nhà xe.")}</dd></div>
          <div><dt>{t("Tại TP.HCM")}</dt><dd>{t("Hỗ trợ đưa đến bệnh viện cho hành khách chiều Buôn Ma Thuột – TP.HCM đi khám, chữa bệnh.")}</dd></div>
        </dl>
        <a className={page.textLink} href={kumhoSamco.bookingLine.href}>{t("Gọi") + " "}{kumhoSamco.bookingLine.label}{" " + t("để báo trước nhu cầu trung chuyển") + " "}<span aria-hidden="true">→</span></a>
      </section>
      <section className={page.faq} aria-labelledby="faq-heading">
        <h2 id="faq-heading">{t("Câu hỏi thường gặp")}</h2>
        <div>
          <details><summary>{t("Tìm mã đơn ở đâu?")}</summary><p>{t("Đăng nhập bằng tài khoản Google đã dùng đặt vé rồi mở") + " "}<Link className={page.textLink} href="/lich-su-mua-ve">{t("Lịch sử mua vé")}</Link>.</p></details>
          <details><summary>{t("Khi nào KumhoGo ngừng nhận đặt vé?")}</summary><p>{t("KumhoGo ngừng nhận đặt vé trực tuyến") + " "}{BOOKING_CUTOFF_MINUTES}{" " + t("phút trước giờ khởi hành. Bạn có thể gọi tổng đài để hỏi thêm lựa chọn nếu sát giờ đi.")}</p></details>
          <details><summary>{t("Đơn của tôi đang chờ thanh toán. Tôi cần làm gì?")}</summary><p>{t("Mở") + " "}<Link className={page.textLink} href="/tra-cuu-ve">{t("Tra cứu vé")}</Link>{" " + t("để lấy mã đơn, sau đó") + " "}<a className={page.textLink} href="#request-heading">{t("gửi yêu cầu hỗ trợ")}</a>{" " + t("hoặc gọi tổng đài để được hướng dẫn xác nhận đơn.")}</p></details>
          <details><summary>{t("Tôi muốn đổi chuyến hoặc hủy vé")}</summary>
            <p>{t("Đăng nhập Google và mở chi tiết vé trong lịch sử mua vé. Hạn tự hủy là 2 giờ trước giờ đi với vé chưa thanh toán và 24 giờ với vé đã thanh toán.")}{" "}<Link className={page.textLink} href="/lich-su-mua-ve">{t("Lịch sử mua vé")}</Link></p>
          </details>
          <details><summary>{t("Yêu cầu hóa đơn ở đâu?")}</summary><p>{t("Mở") + " "}<Link className={page.textLink} href="/hoa-don">{t("Hóa đơn")}</Link>{" " + t("để gửi yêu cầu cho đơn vé KumhoGo của bạn.")}</p></details>
        </div>
      </section>
      <section className={page.charter} aria-labelledby="tu-van-thue-xe">
        <div className={page.charterCopy}>
          <h2 id="tu-van-thue-xe">{t("Tư vấn thuê xe hợp đồng")}</h2>
          <p>{t("Chuẩn bị ngày đi, điểm đón, điểm đến và số người để bộ phận tư vấn chọn xe phù hợp.")}</p>
        </div>
        <dl className={page.charterContacts}>
          {kumhoSamco.charterContacts.map(({ region, label, href }) => (
            <div key={region}><dt>{t(region)}</dt><dd><a className={page.textLink} href={href}>{label}</a></dd></div>
          ))}
        </dl>
      </section>
    </div>
  </>;
}
