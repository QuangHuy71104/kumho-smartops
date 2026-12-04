import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { buonMaThuotService, kumhoSamco } from "../../../content/kumho-samco";
import shared from "../public.module.css";
import styles from "../secondary.module.css";

export const metadata: Metadata = {
  title: "Giới thiệu Kumho Samco Buslines",
  description: "Thông tin doanh nghiệp và các lĩnh vực vận tải của Kumho Samco Buslines.",
};

export default function AboutPage() {
  return <>
    <section className={styles.masthead} aria-labelledby="about-title">
      <div className={`${shared.frame} ${styles.aboutGrid}`}>
        <div className={styles.aboutCopy}>
          <h1 id="about-title">Kumho Samco<br />Buslines</h1>
          <p>{kumhoSamco.name} được thành lập năm {kumhoSamco.founded} với sự góp vốn của Tổng công ty SAMCO và Tập đoàn Kumho.</p>
          <Link className={styles.mastheadAction} href="/ho-tro">Thông tin liên hệ <span aria-hidden="true">→</span></Link>
        </div>
        <figure className={styles.aboutPhoto}>
          <Image src="/kumhogo-coach-hero.webp" alt="Xe khách trên đường qua vùng đồi xanh" fill sizes="(max-width: 760px) 90vw, 47vw" />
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
          <article><h3>Vận tải hành khách</h3><p>Vận chuyển hành khách liên tỉnh theo tuyến cố định và vận tải bằng xe buýt.</p><Link href="/dat-ve">Xem lịch chuyến <span aria-hidden="true">→</span></Link></article>
          <article><h3>Thuê xe hợp đồng</h3><p>Xe có tài xế dành cho đoàn du lịch, trường học và doanh nghiệp.</p><Link href="/ho-tro">Liên hệ thuê xe <span aria-hidden="true">→</span></Link></article>
          <article><h3>Vận tải hàng hóa</h3><p>Dịch vụ vận chuyển hàng hóa bằng đường bộ.</p><Link href="/ho-tro">Liên hệ gửi hàng <span aria-hidden="true">→</span></Link></article>
        </div>
      </section>
      <section className={styles.routeFacts} aria-labelledby="published-route-title">
        <div className={styles.sectionHeading}>
          <h2 id="published-route-title">TP.HCM – Buôn Ma Thuột</h2>
          <p>Thông tin tuyến do Kumho Samco công bố</p>
        </div>
        <dl className={styles.routeStops}>
          {buonMaThuotService.stops.map((stop) => (
            <div key={stop.city}><dt>{stop.city}</dt><dd><strong>{stop.terminal}</strong><span>{stop.address}</span></dd></div>
          ))}
        </dl>
        <div className={styles.routeNotes}>
          <p>Thời gian di chuyển {buonMaThuotService.duration.toLowerCase()}.</p>
          <p>Dòng xe gồm {buonMaThuotService.coaches.map((coach) => coach.detail).join(", ")}.</p>
        </div>
      </section>
    </div>
  </>;
}
