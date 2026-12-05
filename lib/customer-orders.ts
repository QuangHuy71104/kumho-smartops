export const ORDER_CODE = /^KGO-[0-9]{6}-[A-F0-9]{10}$/u;

export function normalizeBookingPhone(value: string) {
  const digits = value.replace(/[^0-9]/gu, "");
  return digits.replace(/^(?:0084|84)([0-9]{9,10})$/u, "0$1");
}

export type CustomerOrder = {
  id: string;
  status: "Chờ thanh toán" | "Đã xác nhận" | "Đã hủy";
  payment_status: "Chưa thanh toán" | "Thanh toán một phần" | "Đã thanh toán";
  payment_method: string;
  total_amount: number | string;
  balance: string;
  created_at: string;
  expired: boolean;
  online_status?: "pending" | "failed" | "paid" | "review" | null;
  items: {
    tripId: string;
    routeLabel: string;
    date: string;
    departure: string;
    seats: string[];
    status: string | null;
    paymentStatus: string | null;
    pickupPoint: string | null;
  }[];
};
