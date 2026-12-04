import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { buonMaThuotService, kumhoSamco } from "../../../content/kumho-samco";
import shared from "../public.module.css";
import styles from "../secondary.module.css";

export const metadata: Metadata = {
  title: "Về chúng tôi | Kumho Samco Buslines",
  description: "Thông tin doanh nghiệp, đội xe tuyến TP.HCM – Buôn Ma Thuột và dịch vụ thuê xe hợp đồng của Kumho Samco Buslines.",
  alternates: { canonical: "/ve-chung-toi" },
};

// Configurations and on-board amenities published for the TP.HCM – Buôn Ma Thuột route.
const coachDescriptions: Partial<Record<string, string>> = {
  "34 giường": "Giường nằm tiêu chuẩn, có chăn và gối cho hành trình đường dài.",
  "22 phòng": "Khoang nằm riêng cho hành khách muốn có thêm không gian riêng tư.",
  "24 phòng": "Khoang nằm riêng có rèm che và ổ sạc.",
};

export default function AboutPage() {
  return <>
    <section className={styles.masthead} aria-labelledby="about-title">
      <div className={`${shared.frame} ${styles.aboutGrid}`}>
        <div className={styles.aboutCopy}>
          <h1 id="about-title">Kumho Samco<br />Buslines</h1>
          <p>{kumhoSamco.name} được thành lập năm {kumhoSamco.founded} với sự góp vốn của Tổng công ty SAMCO và Tập đoàn Kumho.</p>
          <Link className={styles.mastheadAction} href="/lien-he">Thông tin liên hệ <span aria-hidden="true">→</span></Link>
        </div>
        <figure className={styles.aboutPhoto}>
          <Image src="/kumhogo-coach-office.webp" alt="Khu vực đón khách tại văn phòng xe liên tỉnh" fill sizes="(max-width: 760px) 90vw, 47vw" />
          <figcaption>Ảnh minh họa</figcaption>
        </figure>
      </div>
    </section>
    <div className={`${shared.frame} ${styles.shell}`}>
      <dl className={styles.aboutFacts} aria-label="Thông tin doanh nghiệp">
        <div><dt>Năm thành lập</dt><dd>{kumhoSamco.founded}</dd></div>
        <div><dt>Mã số doanh nghiệp</dt><dd>{kumhoSamco.registration}</dd></div>
        <div><dt>Trụ sở</dt><dd>{kumhoSamco.address}</dd></div>
      </dl>
      <section className={styles.services} aria-labelledby="services-title">
        <div className={styles.sectionHeading}><h2 id="services-title">Lĩnh vực hoạt động</h2></div>
        <div className={styles.serviceCards}>
          <article><h3>Vận tải hành khách</h3><p>Vận chuyển hành khách liên tỉnh theo tuyến cố định và vận tải bằng xe buýt.</p><Link href="/lich-trinh">Xem lịch trình <span aria-hidden="true">→</span></Link></article>
          <article><h3>Thuê xe hợp đồng</h3><p>Xe có tài xế dành cho đoàn du lịch, trường học và doanh nghiệp.</p><a href="#thue-xe-hop-dong">Xem lựa chọn thuê xe <span aria-hidden="true">↓</span></a></article>
          <article><h3>Vận tải hàng hóa</h3><p>Dịch vụ vận chuyển hàng hóa bằng đường bộ.</p><Link href="/lien-he">Liên hệ gửi hàng <span aria-hidden="true">→</span></Link></article>
        </div>
      </section>
      <section className={styles.routeFacts} aria-labelledby="published-route-title">
        <div className={styles.sectionHeading}>
          <h2 id="published-route-title">TP.HCM – Buôn Ma Thuột</h2>
          <p>Kumho Samco công bố tuyến chạy hằng ngày ở cả hai chiều, có chuyến ngày và chuyến đêm.</p>
        </div>
        <dl className={styles.routeStops}>
          {buonMaThuotService.stops.map((stop) => (
            <div key={stop.city}><dt>{stop.city}</dt><dd><strong>{stop.terminal}</strong><span>{stop.address}</span></dd></div>
          ))}
        </dl>
        <div className={styles.routeNotes}>
          <p>Thời gian di chuyển {buonMaThuotService.duration.toLowerCase()}.</p>
          <Link className={styles.textLink} href="/lien-he#hanh-ly-trung-chuyen">Hành lý và trung chuyển <span aria-hidden="true">→</span></Link>
        </div>
      </section>
      <section className={styles.services} aria-labelledby="fleet-title">
        <div className={styles.sectionHeading}>
          <h2 id="fleet-title">Đội xe giường nằm tuyến Buôn Ma Thuột</h2>
          <p>Các dòng xe Kumho Samco công bố có chăn, gối, Wi-Fi, nước uống và khăn lạnh.</p>
        </div>
        <div className={`${styles.serviceCards} ${styles.coachCards}`}>
          {buonMaThuotService.coaches.map(({ name, detail }) => (
            <article key={detail}>
              <h3>{name} {detail}</h3>
              {coachDescriptions[detail] ? <p>{coachDescriptions[detail]}</p> : null}
            </article>
          ))}
        </div>
      </section>
      <section className={styles.charter} aria-labelledby="thue-xe-hop-dong">
        <div className={styles.charterCopy}>
          <h2 id="thue-xe-hop-dong">Thuê xe theo lịch của đoàn</h2>
          <p>Đoàn du lịch, trường học và doanh nghiệp có thể thuê xe kèm tài xế cho lịch trình riêng. Kumho Samco công bố các lựa chọn xe 29 chỗ, 45 chỗ và xe giường nằm 34 chỗ.</p>
        </div>
        <Link className={shared.primary} href="/lien-he#tu-van-thue-xe">Liên hệ tư vấn <span aria-hidden="true">→</span></Link>
      </section>
    </div>
  </>;
}
