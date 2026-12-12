export const SUPPORT_TRACKING_CODE = /^[0-9a-f]{48}$/u;

export function supportStatus(startedAt: unknown, resolvedAt: unknown) {
  return resolvedAt ? "Đã giải quyết" : startedAt ? "Đang xử lý" : "Đã tiếp nhận";
}

export const supportTopics = {
  booking: { label: "Đặt vé và lịch trình", prompt: "Cho biết tuyến, ngày đi và bước bạn đang gặp khó khăn." },
  payment: { label: "Thanh toán và hoàn tiền", prompt: "Cho biết phương thức thanh toán, thời điểm giao dịch và trạng thái hiển thị." },
  change: { label: "Đổi chuyến hoặc hủy vé", prompt: "Cho biết chuyến đã đặt và thay đổi bạn mong muốn." },
  transfer: { label: "Điểm đón, trả và trung chuyển", prompt: "Cho biết tuyến, điểm đón hoặc trả và vấn đề bạn cần hỗ trợ." },
  luggage: { label: "Hành lý, gửi đồ và đồ thất lạc", prompt: "Mô tả đồ vật, chuyến xe và nơi bạn gửi hoặc nhìn thấy lần cuối." },
  invoice: { label: "Hóa đơn", prompt: "Cho biết bạn cần xuất, nhận lại hay điều chỉnh hóa đơn." },
  account: { label: "Tài khoản và lỗi website", prompt: "Cho biết trang, thiết bị và thông báo lỗi bạn gặp." },
  feedback: { label: "Góp ý và khiếu nại", prompt: "Mô tả sự việc, địa điểm và điều bạn muốn nhà xe hỗ trợ." },
  other: { label: "Yêu cầu khác", prompt: "Mô tả vấn đề và kết quả bạn mong muốn." },
} as const;

export type SupportTopic = keyof typeof supportTopics;
export const supportTopicIds = Object.keys(supportTopics) as SupportTopic[];
export type SupportContactMode = "account" | "guest" | "anonymous";

export function supportTopicLabel(topic: string) {
  return Object.hasOwn(supportTopics, topic) ? supportTopics[topic as SupportTopic].label : supportTopics.other.label;
}

export function containsSupportContact(value: string) {
  return /[\w.+-]+@[\w.-]+\.\w{2,}/u.test(value) ||
    /(?:\+?84[ .-]?|0)(?:\d[ .-]?){8,10}\d/u.test(value) ||
    /\bKGO-\d{6}-[0-9A-F]{10}\b/iu.test(value);
}
