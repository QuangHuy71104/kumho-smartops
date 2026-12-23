"use client";

import { useRouter } from "next/navigation";
import { portalRouteFor } from "../../lib/access-control";
import { bookingPath } from "../../lib/booking-demo-path";
import styles from "./PortalShell.module.css";

const groups = [
  {
    label: "Bán vé và hành khách",
    items: [
      portalRouteFor("/ve-xe"),
      { path: "/ve-xe/danh-sach", label: "Vé đã đặt" },
      { path: "/ve-xe/quet-ve", label: "Quét vé lên xe" },
      portalRouteFor("/khach-hang"),
      portalRouteFor("/quan-tri/ho-tro"),
      { path: "/quan-tri/uu-dai", label: "Ưu đãi thành viên" },
    ],
  },
  {
    label: "Điều hành và đội xe",
    items: [
      { path: "/quan-tri/trong-ca", label: "Lịch chạy trong ngày" },
      { path: "/ve-xe/lich-chay", label: "Quản lý lịch chạy" },
      { path: "/quan-tri/van-hanh", label: "Vận hành chuyến và đổi tài xế" },
      portalRouteFor("/dieu-phoi"),
      portalRouteFor("/tai-xe"),
      { path: "/tai-xe/ca-lam", label: "Ca làm và chấm công" },
      portalRouteFor("/doi-xe"),
      portalRouteFor("/bao-duong"),
    ],
  },
  {
    label: "Kinh doanh và kế toán",
    items: [
      portalRouteFor("/don-hang"),
      { path: "/quan-tri/van-don", label: "Gửi hàng và COD" },
      portalRouteFor("/hop-dong"),
      { path: "/quan-tri/so-quy", label: "Sổ quỹ và bàn giao ca" },
      { path: "/quan-tri/doi-soat", label: "Đối soát và chi phí" },
      portalRouteFor("/tai-chinh"),
      portalRouteFor("/bao-cao"),
    ],
  },
  {
    label: "Quản trị",
    items: [
      portalRouteFor("/cong-viec"),
      { path: "/quan-tri/nhan-su", label: "Chi nhánh và nhân viên" },
      { path: "/quan-tri/nhan-su/phan-bo", label: "Phân bổ theo chi nhánh" },
      { path: "/quan-tri/phan-quyen", label: "Phân quyền nhân viên" },
      { path: "/quan-tri/tin-tuc", label: "Tin tức" },
      { path: "/quan-tri/nhat-ky", label: "Nhật ký hoạt động" },
    ],
  },
];

export default function FunctionSwitcher({ scanner = false }: { scanner?: boolean }) {
  const router = useRouter();
  function navigate(path: string) {
    // The camera policy applies to the document, so reload on both scanner transitions.
    if (scanner || path === "/ve-xe/quet-ve") window.location.assign(bookingPath(path));
    else router.push(path);
  }
  return (
    <select className={styles.functionSwitcher} aria-label="Chuyển chức năng" value=""
      onChange={(event) => navigate(event.currentTarget.value)}>
      <option value="" disabled>Chuyển chức năng</option>
      <option value="/quan-tri">Tổng quan</option>
      {groups.map(({ label, items }) => (
        <optgroup key={label} label={label}>
          {items.map((item) => <option key={item.path} value={item.path}>{item.label}</option>)}
        </optgroup>
      ))}
    </select>
  );
}
