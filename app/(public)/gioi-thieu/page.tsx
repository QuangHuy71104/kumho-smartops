import type { Metadata } from "next";
import Link from "next/link";
import { kumhoSamco } from "../../../content/kumho-samco";
import shared from "../public.module.css";
import styles from "../home.module.css";

export const metadata: Metadata = {
  title: "Giới thiệu Kumho Samco Buslines",
  description: "Thông tin doanh nghiệp và các lĩnh vực vận tải của Kumho Samco Buslines.",
};

export default function AboutPage() {
  return <>
    <section className={styles.aboutHero} aria-labelledby="about-title">
      <div className={`${shared.frame} ${styles.aboutGrid}`}>
        <div className={styles.aboutCopy}>
          <p className={shared.eyebrow}>Giới thiệu doanh nghiệp</p>
          <h1 id="about-title">Kumho Samco Buslines</h1>
          <p>{kumhoSamco.name} được thành lập năm {kumhoSamco.founded} với sự góp vốn của Tổng công ty SAMCO và Tập đoàn Kumho.</p>
          <a className={shared.textLink} href={kumhoSamco.profileUrl}>Đọc hồ sơ chính thức <span aria-hidden="true">↗</span></a>
        </div>
        <aside className={styles.aboutFacts} aria-labelledby="about-facts-title">
          <h2 id="about-facts-title">Thông tin doanh nghiệp</h2>
          <dl>
            <div><dt>Năm thành lập</dt><dd>{kumhoSamco.founded}</dd></div>
            <div><dt>Mã số doanh nghiệp</dt><dd>{kumhoSamco.registration}</dd></div>
            <div><dt>Văn phòng</dt><dd>{kumhoSamco.address}</dd></div>
          </dl>
          <Link className={shared.textLink} href="/ho-tro">Xem kênh liên hệ <span aria-hidden="true">→</span></Link>
        </aside>
      </div>
    </section>
    <div className={shared.frame}>
      <section className={styles.services} aria-labelledby="services-title">
        <div className={styles.sectionHeading}><h2 id="services-title">Lĩnh vực hoạt động</h2></div>
        <div className={styles.serviceCards}>
          <article><h3>Vận tải hành khách</h3><p>Vận chuyển hành khách liên tỉnh theo tuyến cố định và vận tải bằng xe buýt.</p><a href={kumhoSamco.featuredRouteUrl}>Xem tuyến nhà xe công bố <span aria-hidden="true">↗</span></a></article>
          <article><h3>Thuê xe hợp đồng</h3><p>Xe có tài xế dành cho đoàn du lịch, trường học và doanh nghiệp.</p><a href={kumhoSamco.rentalUrl}>Xem dịch vụ <span aria-hidden="true">↗</span></a></article>
          <article><h3>Vận tải hàng hóa</h3><p>Dịch vụ vận chuyển hàng hóa bằng đường bộ.</p><a href={kumhoSamco.contactUrl}>Liên hệ nhà xe <span aria-hidden="true">↗</span></a></article>
        </div>
      </section>
    </div>
  </>;
}
