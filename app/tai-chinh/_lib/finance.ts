export type InvoiceStatus = "Đã thanh toán" | "Chờ thanh toán" | "Quá hạn";

export type Invoice = {
  id: string;
  customer: string;
  reference: string;
  service: "Hàng hóa" | "Vé hành khách" | "Xe hợp đồng";
  amount: number;
  dueDate: string;
  status: InvoiceStatus;
};

export function formatCurrency(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
}

export function decodePaidInvoiceIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string" && /^INV-\d{4}-\d{3}$/.test(item))) {
    return null;
  }
  return [...new Set(value)];
}
