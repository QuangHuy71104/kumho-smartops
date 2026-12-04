// Public company information from kumhosamco.com.vn.
export const kumhoSamco = {
  name: "Công ty TNHH Vận tải Kumho Samco Buslines",
  founded: 2007,
  registration: "0305308215",
  address: "292 Đinh Bộ Lĩnh, Phường Bình Thạnh, TP.HCM",
  email: "lienhe@kumhosamco.com.vn",
  bookingLine: { label: "1900 6065", href: "tel:19006065" },
  hotline: { label: "0903 580 000", href: "tel:0903580000" },
  charterContacts: [
    { region: "Miền Nam", label: "0932 633 889", href: "tel:0932633889" },
    { region: "Miền Bắc", label: "070 700 1221", href: "tel:0707001221" },
  ],
};

// https://kumhosamco.com.vn/xe-khach-sai-gon-buon-ma-thuot/ and /tong-dai-dat-ve/
export const buonMaThuotService = {
  duration: "Khoảng 7,5–8 giờ",
  includedBaggage: "20 kg hành lý ký gửi mỗi khách",
  officeHours: "05:00–23:30",
  stops: [
    { city: "TP.HCM", terminal: "Bến xe Miền Đông cũ", address: "292 Đinh Bộ Lĩnh, phường Bình Thạnh, TP.HCM", phone: { label: "028 3511 2112", href: "tel:02835112112" } },
    { city: "Buôn Ma Thuột", terminal: "Văn phòng Kumho Samco", address: "148–150 Lê Duẩn, Buôn Ma Thuột", phone: { label: "0262 3999 898", href: "tel:02623999898" } },
  ],
  coaches: [
    { name: "Xe giường nằm", detail: "34 giường" },
    { name: "Xe phòng nằm", detail: "22 phòng" },
    { name: "Xe phòng nằm", detail: "24 phòng" },
  ],
};
