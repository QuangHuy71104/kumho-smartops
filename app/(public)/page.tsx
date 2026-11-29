import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { kumhoSamco } from "../../content/kumho-samco";
import styles from "./public.module.css";

export const metadata: Metadata = {
  title: { absolute: "KumhoGo | Đặt vé xe liên tỉnh" },
  description: "Tìm chuyến, chọn ghế và tìm hiểu về dịch vụ vận tải của Kumho Samco Buslines.",
};

export default function HomePage() {
  return <div className={styles.home}>
    <section className={`${styles.frame} ${styles.homeHero}`} aria-labelledby="home-title">
      <div className={styles.heroCopy}>
        <p className={styles.eyebrow}>Vận tải hành khách liên tỉnh</p>
        <h1 id="home-title">Mỗi hành trình<br />bắt đầu từ <em>một chỗ ngồi.</em></h1>
        <p>Tra cứu chuyến, chọn ghế và xem vé đã đặt của bạn trên KumhoGo.</p>
        <div className={styles.heroActions}>
          <Link href="/dat-ve" className={styles.primary}>Tìm chuyến xe <span aria-hidden="true">↗</span></Link>
          <Link href="/ve-cua-toi" className={styles.secondary}>Xem vé của tôi</Link>
        </div>
      </div>
      <figure className={styles.heroMedia}>
        <div><Image src="/kumhogo-coach-hero.webp" alt="Xe khách liên tỉnh trên cung đường qua đồi xanh" fill preload sizes="(max-width: 760px) 100vw, 55vw" /></div>
        <figcaption>Ảnh minh họa</figcaption>
      </figure>
    </section>

    <section className={`${styles.frame} ${styles.routeFeature}`} aria-labelledby="featured-route">
      <div><p className={styles.eyebrow}>Tuyến cố định của nhà xe</p><h2 id="featured-route">TP.HCM <span aria-hidden="true">↔</span><span className={styles.srOnly}>đi và về</span> Buôn Ma Thuột</h2></div>
      <div><p>Xem lịch chạy, giá vé và điểm đón trả do Kumho Samco công bố.</p><a className={styles.textLink} href={kumhoSamco.featuredRouteUrl}>Thông tin từ nhà xe ↗</a></div>
    </section>

    <section className={`${styles.frame} ${styles.homeMore}`} aria-label="Tìm hiểu thêm">
      <article><h2>Về Kumho Samco</h2><p>Doanh nghiệp vận tải hoạt động từ năm {kumhoSamco.founded}, cung cấp dịch vụ xe khách, xe hợp đồng và vận chuyển hàng hóa.</p><Link className={styles.textLink} href="/gioi-thieu">Giới thiệu công ty →</Link></article>
      <article><h2>Cần hỗ trợ chuyến đi?</h2><p>Tìm kênh liên hệ của nhà xe hoặc gửi yêu cầu về đơn đã đặt trên KumhoGo.</p><Link className={styles.textLink} href="/ho-tro">Đến trang hỗ trợ →</Link></article>
    </section>
  </div>;
}
