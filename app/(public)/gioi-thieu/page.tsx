import type { Metadata } from "next";
import Link from "next/link";
import { kumhoSamco } from "../../../content/kumho-samco";
import styles from "../public.module.css";

export const metadata: Metadata = {
  title: "Giới thiệu Kumho Samco Buslines",
  description: "Thông tin doanh nghiệp và các lĩnh vực vận tải của Kumho Samco Buslines.",
};

export default function AboutPage() {
  return <div className={styles.frame}>
    <section className={styles.pageIntro}>
      <p className={styles.eyebrow}>Giới thiệu doanh nghiệp</p>
      <h1>Kumho Samco Buslines</h1>
      <p>{kumhoSamco.name} được thành lập năm {kumhoSamco.founded} với sự góp vốn của Tổng công ty SAMCO và Tập đoàn Kumho.</p>
    </section>
    <div className={styles.detailGrid}>
      <section className={styles.contentPanel}>
        <h2>Lĩnh vực hoạt động</h2>
        <dl className={styles.serviceList}>
          <div><dt>Vận tải hành khách</dt><dd>Vận chuyển hành khách liên tỉnh theo tuyến cố định và vận tải bằng xe buýt.</dd></div>
          <div><dt>Thuê xe hợp đồng</dt><dd>Cung cấp xe có tài xế cho đoàn du lịch, trường học và doanh nghiệp. <a href={kumhoSamco.rentalUrl}>Xem dịch vụ ↗</a></dd></div>
          <div><dt>Vận tải hàng hóa</dt><dd>Vận chuyển hàng hóa bằng đường bộ.</dd></div>
        </dl>
        <a className={styles.textLink} href={kumhoSamco.profileUrl}>Hồ sơ công ty trên website nhà xe ↗</a>
      </section>
      <aside className={styles.highlightPanel}>
        <h2>Thông tin doanh nghiệp</h2>
        <dl className={styles.factList}>
          <div><dt>Năm thành lập</dt><dd>{kumhoSamco.founded}</dd></div>
          <div><dt>Mã số doanh nghiệp</dt><dd>{kumhoSamco.registration}</dd></div>
          <div><dt>Địa chỉ</dt><dd>{kumhoSamco.address}</dd></div>
        </dl>
        <Link className={styles.textLink} href="/ho-tro">Kênh liên hệ →</Link>
      </aside>
    </div>
  </div>;
}
