import Link from "next/link";
import { tripSaleState } from "../../_lib/ticket-sale";
import { operatingDate } from "../../_lib/operating-time";
import { formatTravelDate, type TicketRoute, type TicketTrip } from "../../ve-xe/_lib/ticket-data";
import styles from "./DashboardOverview.module.css";

type TicketCatalog = { routes: TicketRoute[]; trips: TicketTrip[] };

function openTripsToday(catalog: TicketCatalog | null, today: string, now = Date.now()) {
  return catalog?.trips.filter((trip) => trip.date === today && tripSaleState(trip, now) === "open") ?? [];
}

const quickActions = [
  { label: "Bán vé mới", detail: "Tìm chuyến & chọn ghế", href: "/ve-xe", icon: "+" },
  { label: "Danh sách khách", detail: "Tra cứu hành khách", href: "/khach-hang", icon: "KH" },
  { label: "Điều hành chuyến", detail: "Xe, tài xế & giờ chạy", href: "/dieu-phoi", icon: "CX" },
  { label: "Xem báo cáo", detail: "Doanh thu & hiệu suất", href: "/bao-cao", icon: "BC" },
] as const;

function MetricCards({ trips }: { trips: TicketTrip[] }) {
  const heldSeats = trips.reduce((total, trip) => total + trip.reservedSeats.length, 0);
  const capacity = trips.reduce((total, trip) => total + trip.capacity, 0);
  const occupancy = capacity ? Math.round(heldSeats / capacity * 100) : 0;
  const metrics = [
    { label: "Chuyến mở bán", value: trips.length, unit: "chuyến", tone: "brand" },
    { label: "Ghế đã giữ", value: heldSeats, unit: "ghế", tone: "blue" },
    { label: "Ghế còn trống", value: Math.max(0, capacity - heldSeats), unit: "ghế", tone: "success" },
    { label: "Tỉ lệ lấp đầy", value: `${occupancy}%`, unit: "", tone: "warning" },
  ];
  return (
    <section className={styles.metricGrid} aria-label="Chỉ số bán vé trong ngày">
      {metrics.map((metric) => (
        <article className={styles.metricCard} data-tone={metric.tone} key={metric.label}>
          <div className={styles.metricHeading}>
            <span>{metric.label}</span>
            <i aria-hidden="true" />
          </div>
          <div className={styles.metricValue}>
            <strong>{metric.value}</strong>
            {metric.unit ? <small>{metric.unit}</small> : null}
          </div>
        </article>
      ))}
    </section>
  );
}

function TodayTrips({ trips, routes, available }: { trips: TicketTrip[]; routes: TicketRoute[]; available: boolean }) {
  const upcoming = trips.slice(0, 5);
  return (
    <section className={`${styles.panel} ${styles.tripsPanel}`} aria-labelledby="today-trips-title">
      <div className={styles.panelHeading}>
        <div>
          <span>Lịch chạy hôm nay</span>
          <h2 id="today-trips-title">Chuyến sắp khởi hành</h2>
        </div>
        <Link href="/ve-xe">Xem danh sách chuyến <span aria-hidden="true">→</span></Link>
      </div>
      <div className={styles.tripList}>
        {upcoming.length === 0 && <p role="status">{available ? "Hôm nay đã hết chuyến mở bán." : "Chưa tải được lịch chuyến."}</p>}
        {upcoming.map((trip, index) => {
          const route = routes.find((item) => item.id === trip.routeId);
          const fill = Math.round((trip.reservedSeats.length / trip.capacity) * 100);
          return (
            <article className={styles.tripRow} key={trip.id}>
              <time dateTime={`${trip.date}T${trip.departure}`}>
                <strong>{trip.departure}</strong>
                <span>{index === 0 ? "Sắp chạy" : "Hôm nay"}</span>
              </time>
              <div className={styles.tripRoute}>
                <div>
                  <strong>{route?.origin ?? trip.pickupPoint}</strong>
                  <span aria-hidden="true">→</span>
                  <strong>{route?.destination ?? trip.dropoffPoint}</strong>
                </div>
                <small>{trip.id} · {trip.vehicle} · {trip.serviceClass}</small>
              </div>
              <div className={styles.occupancy}>
                <div><span>{trip.reservedSeats.length}/{trip.capacity} ghế</span><strong>{fill}%</strong></div>
                <div className={styles.progress} role="progressbar" aria-label={`Lấp đầy chuyến ${trip.id}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={fill}>
                  <span style={{ width: `${fill}%` }} />
                </div>
              </div>
              <Link aria-label={`Mở bán vé chuyến ${trip.id}`} href={`/ve-xe/chuyen/${encodeURIComponent(trip.id)}?${new URLSearchParams({ tuyen: trip.routeId, ngay: trip.date })}`}>Bán vé</Link>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function QuickActions() {
  return (
    <aside className={`${styles.panel} ${styles.quickPanel}`} aria-labelledby="quick-actions-title">
      <div className={styles.panelHeading}>
        <div>
          <span>Thao tác nhanh</span>
          <h2 id="quick-actions-title">Bắt đầu công việc</h2>
        </div>
      </div>
      <div className={styles.quickList}>
        {quickActions.map((action) => (
          <Link href={action.href} key={action.label}>
            <i aria-hidden="true">{action.icon}</i>
            <span><strong>{action.label}</strong><small>{action.detail}</small></span>
            <b aria-hidden="true">›</b>
          </Link>
        ))}
      </div>
    </aside>
  );
}

function AttentionPanel() {
  return (
    <section className={`${styles.panel} ${styles.attentionPanel}`} aria-labelledby="attention-title">
      <div className={styles.panelHeading}>
        <div>
          <span>Cần xử lý</span>
          <h2 id="attention-title">Ưu tiên trong ca</h2>
        </div>
        <strong>3 việc</strong>
      </div>
      <div className={styles.attentionList}>
        <Link href="/ve-xe/danh-sach">
          <i data-tone="warning" aria-hidden="true">!</i>
          <span><strong>3 đặt chỗ sắp hết thời gian giữ</strong><small>Xác nhận thanh toán trước 09:10</small></span>
          <em>Vé xe</em>
        </Link>
        <Link href="/dieu-phoi">
          <i data-tone="danger" aria-hidden="true">!</i>
          <span><strong>Chuyến 14:00 chưa hoàn tất danh sách khách</strong><small>TRP-D2203 · TP.HCM → Vũng Tàu</small></span>
          <em>Chuyến xe</em>
        </Link>
        <Link href="/quan-tri/ho-tro">
          <i data-tone="info" aria-hidden="true">i</i>
          <span><strong>1 phản hồi khách hàng cần gọi lại</strong><small>Hạn xử lý trong ca sáng</small></span>
          <em>CSKH</em>
        </Link>
      </div>
    </section>
  );
}

function SalesMix() {
  const channels = [
    { label: "Quầy vé", value: 52, amount: "5,8 tr" },
    { label: "Trực tuyến", value: 34, amount: "3,8 tr" },
    { label: "Đại lý", value: 14, amount: "1,5 tr" },
  ];

  return (
    <aside className={`${styles.panel} ${styles.salesPanel}`} aria-labelledby="sales-mix-title">
      <div className={styles.panelHeading}>
        <div>
          <span>Kênh bán</span>
          <h2 id="sales-mix-title">Cơ cấu doanh thu</h2>
        </div>
      </div>
      <div className={styles.salesList}>
        {channels.map((channel) => (
          <div key={channel.label}>
            <div><span>{channel.label}</span><strong>{channel.amount} · {channel.value}%</strong></div>
            <div className={styles.channelBar}><span style={{ width: `${channel.value}%` }} /></div>
          </div>
        ))}
      </div>
    </aside>
  );
}

export function ShiftOverview() {
  return <div className={styles.secondaryGrid}>
    <AttentionPanel />
    <SalesMix />
  </div>;
}

export default function DashboardOverview({ catalog }: { catalog: TicketCatalog | null }) {
  const today = operatingDate();
  const trips = openTripsToday(catalog, today);
  return (
    <div className={styles.dashboard}>
      <section className={styles.welcome} aria-labelledby="shift-overview-title">
        <div>
          <span className={styles.live}><i aria-hidden="true" /> Đang trong ca</span>
          <h2 id="shift-overview-title">Tình hình trong ca</h2>
          <p>{formatTravelDate(today)}</p>
        </div>
        <div className={styles.welcomeActions}>
          <Link href="/quan-tri/trong-ca">Xem chi tiết trong ca</Link>
          <Link href="/ve-xe">+ Bán vé mới</Link>
        </div>
      </section>
      {catalog && <MetricCards trips={trips} />}
      <div className={styles.primaryGrid}>
        <TodayTrips trips={trips} routes={catalog?.routes ?? []} available={catalog !== null} />
        <QuickActions />
      </div>
    </div>
  );
}
