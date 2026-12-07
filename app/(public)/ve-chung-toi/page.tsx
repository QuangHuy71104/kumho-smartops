import { bookingPath } from "../../../lib/booking-demo-path";
import { localizedMetadata, publicTranslator } from "../_lib/preferences";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { buonMaThuotService, kumhoSamco } from "../../../content/kumho-samco";
import shared from "../public.module.css";
import styles from "../secondary.module.css";

const metadata: Metadata = {
  title: "Về chúng tôi | Kumho Samco Buslines",
  description: "Thông tin doanh nghiệp, đội xe tuyến TP.HCM – Buôn Ma Thuột và dịch vụ thuê xe hợp đồng của Kumho Samco Buslines.",
  alternates: { canonical: "/ve-chung-toi" },
};

export function generateMetadata() {
  return localizedMetadata(metadata);
}

// Configurations and on-board amenities published for the TP.HCM – Buôn Ma Thuột route.
const coachDescriptions: Partial<Record<string, string>> = {
  "34 giường": "Giường nằm tiêu chuẩn, có chăn và gối cho hành trình đường dài.",
  "22 phòng": "Khoang nằm riêng cho hành khách muốn có thêm không gian riêng tư.",
  "24 phòng": "Khoang nằm riêng có rèm che và ổ sạc.",
};

export default async function AboutPage() {
  const t = await publicTranslator();
  return <>
    <section className={styles.masthead} aria-labelledby="about-title">
      <div className={`${shared.frame} ${styles.aboutGrid}`}>
        <div className={styles.aboutCopy}>
          <h1 id="about-title">Kumho Samco<br />Buslines</h1>
          <p>{t(kumhoSamco.name)}{" " + t("được thành lập năm") + " "}{kumhoSamco.founded}{" " + t("với sự góp vốn của Tổng công ty SAMCO và Tập đoàn Kumho.")}</p>
          <Link className={styles.mastheadAction} href="/lien-he">{t("Thông tin liên hệ") + " "}<span aria-hidden="true">→</span></Link>
        </div>
        <figure className={styles.aboutPhoto}>
          <Image src={bookingPath("/kumhogo-coach-office.webp")} alt={t("Khu vực đón khách tại văn phòng xe liên tỉnh")} fill sizes="(max-width: 760px) 90vw, 47vw" />
          <figcaption>{t("Ảnh minh họa")}</figcaption>
        </figure>
      </div>
    </section>
    <div className={`${shared.frame} ${styles.shell}`}>
      <dl className={styles.aboutFacts} aria-label={t("Thông tin doanh nghiệp")}>
        <div><dt>{t("Năm thành lập")}</dt><dd>{kumhoSamco.founded}</dd></div>
        <div><dt>{t("Mã số doanh nghiệp")}</dt><dd>{kumhoSamco.registration}</dd></div>
        <div><dt>{t("Trụ sở")}</dt><dd>{t(kumhoSamco.address)}</dd></div>
      </dl>
      <section className={styles.services} aria-labelledby="services-title">
        <div className={styles.sectionHeading}><h2 id="services-title">{t("Lĩnh vực hoạt động")}</h2></div>
        <div className={styles.serviceCards}>
          <article><h3>{t("Vận tải hành khách")}</h3><p>{t("Vận chuyển hành khách liên tỉnh theo tuyến cố định và vận tải bằng xe buýt.")}</p><Link href="/lich-trinh">{t("Xem lịch trình") + " "}<span aria-hidden="true">→</span></Link></article>
          <article><h3>{t("Thuê xe hợp đồng")}</h3><p>{t("Xe có tài xế dành cho đoàn du lịch, trường học và doanh nghiệp.")}</p><a href="#thue-xe-hop-dong">{t("Xem lựa chọn thuê xe") + " "}<span aria-hidden="true">↓</span></a></article>
          <article><h3>{t("Vận tải hàng hóa")}</h3><p>{t("Dịch vụ vận chuyển hàng hóa bằng đường bộ.")}</p><Link href="/lien-he">{t("Liên hệ gửi hàng") + " "}<span aria-hidden="true">→</span></Link></article>
        </div>
      </section>
      <section className={styles.routeFacts} aria-labelledby="published-route-title">
        <div className={styles.sectionHeading}>
          <h2 id="published-route-title">{t("TP.HCM – Buôn Ma Thuột")}</h2>
          <p>{t("Kumho Samco công bố tuyến chạy hằng ngày ở cả hai chiều, có chuyến ngày và chuyến đêm.")}</p>
        </div>
        <dl className={styles.routeStops}>
          {buonMaThuotService.stops.map((stop) => (
            <div key={stop.city}><dt>{t(stop.city)}</dt><dd><strong>{t(stop.terminal)}</strong><span>{t(stop.address)}</span></dd></div>
          ))}
        </dl>
        <div className={styles.routeNotes}>
          <p>{t("Thời gian di chuyển") + " "}{t(buonMaThuotService.duration.toLowerCase())}.</p>
          <Link className={styles.textLink} href="/lien-he#hanh-ly-trung-chuyen">{t("Hành lý và trung chuyển") + " "}<span aria-hidden="true">→</span></Link>
        </div>
      </section>
      <section className={styles.services} aria-labelledby="fleet-title">
        <div className={styles.sectionHeading}>
          <h2 id="fleet-title">{t("Đội xe giường nằm tuyến Buôn Ma Thuột")}</h2>
          <p>{t("Các dòng xe Kumho Samco công bố có chăn, gối, Wi-Fi, nước uống và khăn lạnh.")}</p>
        </div>
        <div className={`${styles.serviceCards} ${styles.coachCards}`}>
          {buonMaThuotService.coaches.map(({ name, detail }) => (
            <article key={detail}>
              <h3>{t(name)} · {t(detail)}</h3>
              {coachDescriptions[detail] ? <p>{t(coachDescriptions[detail])}</p> : null}
            </article>
          ))}
        </div>
      </section>
      <section className={styles.charter} aria-labelledby="thue-xe-hop-dong">
        <div className={styles.charterCopy}>
          <h2 id="thue-xe-hop-dong">{t("Thuê xe theo lịch của đoàn")}</h2>
          <p>{t("Đoàn du lịch, trường học và doanh nghiệp có thể thuê xe kèm tài xế cho lịch trình riêng. Kumho Samco công bố các lựa chọn xe 29 chỗ, 45 chỗ và xe giường nằm 34 chỗ.")}</p>
        </div>
        <Link className={shared.primary} href="/lien-he#tu-van-thue-xe">{t("Liên hệ tư vấn") + " "}<span aria-hidden="true">→</span></Link>
      </section>
    </div>
  </>;
}
