import { buonMaThuotService, kumhoSamco } from "../../../content/kumho-samco.ts";
import { BOOKING_CUTOFF_MINUTES } from "../../_lib/ticket-sale.ts";
import { addOperatingDays, operatingDate } from "../../_lib/operating-time.ts";
import type { PublicLanguage } from "../_lib/language.ts";

export const newsTopics = {
  "cam-nang": "Cẩm nang hành khách",
  "dich-vu": "Đội xe và dịch vụ",
};

export type NewsArticle = {
  slug: string;
  topic: keyof typeof newsTopics;
  title: string;
  summary: string;
  image: string;
  imageAlt: string;
  publishedAt?: string;
  englishTitle?: string;
  englishSummary?: string;
  sections: { title: string; body: string; englishTitle?: string; englishBody?: string }[];
  action: { label: string; href: string; englishLabel?: string };
};

// Route, fleet and baggage details checked against the operator's published TP.HCM – Buôn Ma Thuột guide.
// https://kumhosamco.com.vn/xe-khach-sai-gon-buon-ma-thuot/
const [hcmStop, buonMaThuotStop] = buonMaThuotService.stops;

export const newsArticles: [NewsArticle, ...NewsArticle[]] = [
  {
    slug: "chuan-bi-chuyen-di-buon-ma-thuot",
    topic: "cam-nang",
    title: "Đi Buôn Ma Thuột bằng xe khách cần chuẩn bị gì?",
    summary: "Chọn khung giờ, kiểm tra nơi đón và lưu thông tin vé trước khi ra bến.",
    image: "/kumhogo-boarding.webp",
    imageAlt: "Hai hành khách kéo vali đến cửa xe khách ở bến",
    sections: [
      {
        title: "Chọn giờ đi theo thời gian cần có mặt",
        body: `Kumho Samco công bố tuyến TP.HCM – Buôn Ma Thuột có chuyến ngày và chuyến đêm. Thời gian di chuyển ${buonMaThuotService.duration.toLowerCase()}, tùy điều kiện giao thông và thời tiết. Nếu có hẹn ở nơi đến, hãy chừa thêm thời gian để di chuyển từ điểm trả khách.`,
        englishBody: "Kumho Samco lists daytime and overnight services from Ho Chi Minh City to Buôn Ma Thuột. Plan for about 7.5–8 hours depending on traffic and weather. Allow extra time to reach your destination from the drop-off point.",
      },
      {
        title: "Xác nhận điểm đón khi xem chuyến",
        body: `Hai đầu tuyến nhà xe công bố là ${hcmStop.terminal} tại ${hcmStop.address} và ${buonMaThuotStop.terminal.toLowerCase()} tại ${buonMaThuotStop.address}. Mở chi tiết chuyến để kiểm tra địa chỉ đón trả. Nếu muốn lên xe ở điểm dọc đường, gọi ${kumhoSamco.bookingLine.label} để xác nhận điểm đón.`,
        englishBody: `The operator lists Former Miền Đông Bus Station at 292 Đinh Bộ Lĩnh and its office at ${buonMaThuotStop.address} as endpoints. Check your trip details for pickup and drop-off addresses. Call ${kumhoSamco.bookingLine.label} to confirm any intermediate pickup.`,
      },
      {
        title: "Giữ mã đơn và giấy tờ trong tầm tay",
        body: `Sau khi đặt, mở Tra cứu vé để kiểm tra ngày đi, giờ xe chạy, số ghế và trạng thái của đơn. Mang giấy tờ tùy thân nếu cần đối chiếu tại quầy. KumhoGo nhận đặt online chậm nhất ${BOOKING_CUTOFF_MINUTES} phút trước giờ khởi hành.`,
        englishBody: `After booking, open Find tickets to check your date, departure time, seats and order status. Carry ID in case the counter needs it. Online booking closes ${BOOKING_CUTOFF_MINUTES} minutes before departure.`,
      },
    ],
    action: { label: "Tìm chuyến đi Buôn Ma Thuột", href: "/dat-ve?tuyen=RT-SG-BMT" },
  },
  {
    slug: "chon-giuong-nam-hay-phong-rieng",
    topic: "dich-vu",
    title: "Chọn giường nằm hay phòng riêng cho chuyến đêm?",
    summary: "So sánh xe 34 giường, 22 phòng và 24 phòng trên tuyến TP.HCM – Buôn Ma Thuột.",
    image: "/kumhogo-night-cabin.webp",
    imageAlt: "Phòng nằm có rèm, chăn gối và cửa sổ nhìn ra trời chạng vạng",
    sections: [
      {
        title: "Xe 34 giường",
        body: "Đây là dòng giường nằm tiêu chuẩn trên tuyến. Mỗi khách có một giường riêng, kèm chăn và gối. Đây là lựa chọn phù hợp nếu bạn muốn nằm nghỉ với giá vé thấp hơn các dòng phòng riêng.",
      },
      {
        title: "Xe 22 phòng và 24 phòng",
        body: "Cả hai dòng có khoang nằm riêng. Theo thông tin Kumho Samco công bố, xe 24 phòng có thêm rèm che và ổ sạc từng khoang. Trên tuyến, nhà xe cũng công bố có Wi-Fi, nước uống và khăn lạnh.",
      },
      {
        title: "Kiểm tra đúng dòng xe trước khi chọn chỗ",
        body: "Xem loại xe trên thẻ chuyến và mở sơ đồ chỗ. Chọn tầng phù hợp khi xe có nhiều tầng. Giá và chỗ còn trống được hiển thị theo chuyến bạn đang mở trên KumhoGo.",
      },
    ],
    action: { label: "Xem các dòng xe", href: "/ve-chung-toi#fleet-title" },
  },
  {
    slug: "hanh-ly-va-trung-chuyen-buon-ma-thuot",
    topic: "cam-nang",
    title: "Hành lý và trung chuyển trên tuyến Buôn Ma Thuột",
    summary: "Xem mức hành lý ký gửi và cách báo trước khi cần trung chuyển.",
    image: "/kumhogo-baggage.webp",
    imageAlt: "Vali và túi du lịch bên khoang hành lý của xe khách",
    sections: [
      {
        title: "Sắp xếp hành lý trước chuyến",
        body: `Theo công bố của Kumho Samco, tuyến TP.HCM – Buôn Ma Thuột miễn phí ${buonMaThuotService.includedBaggage}. Khi mang đồ quá cân hoặc cồng kềnh, hãy gọi tổng đài ${kumhoSamco.bookingLine.label} để hỏi khả năng tiếp nhận trước khi ra bến.`,
        englishBody: `Kumho Samco lists 20 kg of checked luggage per passenger on the Ho Chi Minh City – Buôn Ma Thuột route. For heavy or oversized items, call ${kumhoSamco.bookingLine.label} before traveling to confirm what can be accepted.`,
      },
      {
        title: "Báo trước nhu cầu trung chuyển tại Buôn Ma Thuột",
        body: "Kumho Samco công bố có hỗ trợ trung chuyển nội thành trong bán kính khoảng 10 km, tùy khả năng sắp xếp. Báo địa chỉ cụ thể khi đặt vé để tổng đài xác nhận điểm và giờ đón.",
      },
      {
        title: "Hỗ trợ hành khách đi khám tại TP.HCM",
        body: "Chiều Buôn Ma Thuột – TP.HCM có hỗ trợ đưa đến bệnh viện cho khách đi khám, chữa bệnh. Khi đặt vé, cung cấp tên bệnh viện cho tổng đài để hỏi cách sắp xếp.",
      },
    ],
    action: { label: "Xem hỗ trợ hành lý và trung chuyển", href: "/lien-he#hanh-ly-trung-chuyen" },
  },
  {
    slug: "chuan-bi-thue-xe-cho-doan",
    topic: "dich-vu",
    title: "Thuê xe cho đoàn cần chuẩn bị thông tin gì?",
    summary: "Xác định số người, điểm đón trả và lịch trình trước khi hỏi loại xe và giá thuê.",
    image: "/kumhogo-group-charter.webp",
    imageAlt: "Nhóm khách mang hành lý chuẩn bị lên xe đi theo đoàn",
    sections: [
      {
        title: "Ước lượng số khách và hành lý",
        body: "Kumho Samco công bố các dòng xe hợp đồng 29 chỗ, 45 chỗ và xe giường nằm 34 chỗ có tài xế. Cho bộ phận tư vấn biết số người và lượng hành lý dự kiến để chọn xe phù hợp.",
      },
      {
        title: "Ghi lại lịch trình theo từng chặng",
        body: "Chuẩn bị ngày đi, giờ xe cần có mặt, các điểm đón, điểm đến và giờ trả khách. Nếu đoàn cần luân chuyển giữa nhiều địa điểm, ghi riêng thứ tự và khoảng thời gian dừng ở từng nơi.",
      },
      {
        title: "Xác nhận đầu mối và chi phí",
        body: "Cử một người giữ liên lạc với điều phối. Khi nhận báo giá, xác nhận các khoản đã gồm trong giá, điều kiện thay đổi lịch và số điện thoại điều phối trước chuyến.",
      },
    ],
    action: { label: "Liên hệ tư vấn thuê xe", href: "/lien-he#tu-van-thue-xe" },
  },
];

const firstDailyPost = "2026-12-10";
const destinations = [
  { name: "Đà Lạt", route: "RT-SG-DL", photo: "/kumhogo-highlands.webp", alt: "Minh họa đồi cà phê trên cao nguyên" },
  { name: "Vũng Tàu", route: "RT-SG-VT", photo: "/kumhogo-coast.webp", alt: "Minh họa bãi biển và đồi ven bờ" },
  { name: "Cần Thơ", route: "RT-SG-CT", photo: "/kumhogo-mekong.webp", alt: "Minh họa ghe chở trái cây trên sông miền Tây" },
  { name: "Phan Thiết", route: "RT-SG-PT", photo: "/kumhogo-coast.webp", alt: "Minh họa bãi biển và đồi ven bờ" },
  { name: "Buôn Ma Thuột", route: "RT-SG-BMT", photo: "/kumhogo-highlands.webp", alt: "Minh họa đồi cà phê trên cao nguyên" },
  { name: "Rạch Giá", route: "RT-SG-RG", photo: "/kumhogo-mekong.webp", alt: "Minh họa ghe chở trái cây trên sông miền Tây" },
  { name: "Hà Tiên", route: "RT-SG-HT", photo: "/kumhogo-coast.webp", alt: "Minh họa bãi biển và đồi ven bờ" },
  { name: "Kiên Lương", route: "RT-SG-KL", photo: "/kumhogo-boarding.webp", alt: "Hai hành khách kéo vali đến cửa xe khách ở bến" },
] as const;

const dailyTips = [
  { title: "Chọn giờ đi và giờ đến", englishTitle: "Choosing a departure and arrival time",
    body: "So sánh giờ đến của các chuyến trước khi đặt, nhất là khi cần nối chuyến. Nếu xe đến sau nửa đêm, kiểm tra ngày đến và lên kế hoạch di chuyển tiếp từ bến.",
    englishBody: "Compare arrival times before booking, especially for a connection. If your coach arrives after midnight, check the arrival date and plan how to get from the terminal." },
  { title: "Kiểm tra bến và điểm đón", englishTitle: "Checking your terminal and pickup point",
    body: "Mở chi tiết chuyến để xem điểm đón và điểm trả. Kiểm tra địa chỉ trước khi gọi xe ra bến và dành thêm thời gian nếu di chuyển vào giờ đông.",
    englishBody: "Open the trip details for the pickup and drop-off points. Check the exact address before arranging transport, and allow extra time in busy periods." },
  { title: "Chọn chỗ cho nhóm đi cùng", englishTitle: "Choosing seats for a group",
    body: "Mở sơ đồ xe để xem vị trí ghế hoặc giường. Nếu muốn ngồi gần nhau, kiểm tra cùng một tầng và đặt các chỗ còn trống trong cùng đơn.",
    englishBody: "Open the coach layout to see seats or berths. If you want to travel together, look for places on the same deck and add them to one order." },
  { title: "Chuẩn bị hành lý để lên xe", englishTitle: "Packing for the coach",
    body: "Để giấy tờ và đồ cần dùng trong túi nhỏ. Với hành lý cồng kềnh, liên hệ hỗ trợ trước khi khởi hành để hỏi mức hành lý và cách gửi của chuyến đã chọn.",
    englishBody: "Keep your ID and items you need on board in a small bag. For bulky items, contact support before departure to check the allowance and the luggage process for your trip." },
  { title: "Kiểm tra vé trước ngày khởi hành", englishTitle: "Checking your ticket before departure",
    body: "Mở Vé của tôi hoặc Tra cứu vé để kiểm tra ngày đi, giờ đi, số chỗ và tình trạng thanh toán. Lưu mã đơn để dễ đối chiếu khi đến quầy.",
    englishBody: "Open My tickets or Find tickets to check the date, departure time, seat and payment status. Save your order reference so you can find it at the counter." },
] as const;

function dailyPost(day: string): NewsArticle {
  const index = Math.round((Date.parse(day) - Date.parse(firstDailyPost)) / 86_400_000);
  const destination = destinations[index % destinations.length];
  const tip = dailyTips[index % dailyTips.length];
  return {
    slug: "cam-nang-" + day, topic: "cam-nang", publishedAt: day, image: destination.photo, imageAlt: destination.alt,
    title: `Đi ${destination.name} · ${tip.title}`, englishTitle: `Travel to ${destination.name} · ${tip.englishTitle}`,
    summary: `Gợi ý chuẩn bị khi đi xe khách đến ${destination.name}, kèm đường dẫn xem lịch chuyến.`,
    englishSummary: `Prepare for your coach trip to ${destination.name} and check the current timetable.`,
    sections: [{ ...tip }, {
      title: "Mở lịch trình theo ngày đi", englishTitle: "Check the timetable for your travel date",
      body: `Vào Lịch trình để xem các chuyến đến ${destination.name}. Chọn ngày đi để kiểm tra giờ khởi hành, dòng xe và chỗ còn trống. Vé online đóng trước giờ xe chạy ${BOOKING_CUTOFF_MINUTES} phút.`,
      englishBody: `Open the timetable for ${destination.name}. Choose your travel date to see departures, coach types and available seats. Online sales close ${BOOKING_CUTOFF_MINUTES} minutes before departure.`,
    }],
    action: { label: "Xem lịch trình", englishLabel: "View the timetable", href: `/lich-trinh?tuyen=${destination.route}` },
  };
}

export function recentNews(today = operatingDate()): [NewsArticle, ...NewsArticle[]] {
  if (today < firstDailyPost) return newsArticles;
  const dates = Array.from({ length: 7 }, (_, index) => addOperatingDays(today, -index)).filter((day) => day >= firstDailyPost);
  return [dailyPost(today), ...dates.slice(1).map(dailyPost), ...newsArticles];
}

export function findNews(slug: string, today = operatingDate()) {
  const date = /^cam-nang-(\d{4}-\d{2}-\d{2})$/u.exec(slug)?.[1];
  if (date && date >= firstDailyPost && date <= today && Number.isFinite(Date.parse(date)) && addOperatingDays(date, 0) === date) {
    return dailyPost(date);
  }
  return newsArticles.find((article) => article.slug === slug);
}

export function localizeNews(article: NewsArticle, language: PublicLanguage) {
  if (language === "vi") return article;
  return {
    ...article, title: article.englishTitle ?? article.title, summary: article.englishSummary ?? article.summary,
    sections: article.sections.map((section) => ({ ...section, title: section.englishTitle ?? section.title, body: section.englishBody ?? section.body })),
    action: { ...article.action, label: article.action.englishLabel ?? article.action.label },
  };
}
