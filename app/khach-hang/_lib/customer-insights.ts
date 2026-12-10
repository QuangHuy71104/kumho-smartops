import { addOperatingDays } from "../../_lib/operating-time.ts";
import type { CustomerOrder, CustomerSegment, CustomerType } from "./customer-data.ts";
import type { CustomerContactSource } from "../../../lib/customer-identity.ts";

export const CRM_RISKS = ["Cao", "Theo dõi", "Thấp", "Chưa đủ dữ liệu"] as const;
export type CrmRisk = (typeof CRM_RISKS)[number];
export const CRM_PROFILE_ID = /^KH-[A-Z0-9-]{4,21}$/u;
export const SURVEY_TOKEN = /^[0-9a-f]{64}$/u;
export const SURVEY_DAYS = 14;

export const CRM_RULES = {
  segmentDays: 365,
  strategicOrders: 5,
  strategicValue: 50_000_000,
  frequentOrders: 3,
  riskDays: 90,
  highOverdueDays: 7,
  highCancelCount: 2,
  highCancelRate: 0.3,
  lowScore: 3,
  watchScore: 4,
  minimumLowScores: 2,
} as const;

export type CrmTransaction = CustomerOrder & { key: string; rating: number | null };
export type CrmInvoice = { dueDate: string; paid: boolean };
export type CrmFeedback = { date: string; rating: number };
export type CustomerFields = {
  displayName: string;
  type: CustomerType;
  email: string;
  phone: string;
  address: string;
  owner: string;
  servicePreference: string;
  tags: string[];
  note: string;
};

export type CustomerListItem = Pick<CustomerFields, "displayName" | "type" | "email" | "phone" | "owner"> & {
  id: string;
  phoneHistory: { phone: string; addedDate: string }[];
  source: CustomerContactSource;
  segment: CustomerSegment;
  risk: CrmRisk;
  satisfaction: number | null;
  feedbackCount: number;
  feedbackTotal: number;
  completedCount: number;
  completedValue: number;
};

export type CustomerProfile = CustomerFields & {
  id: string;
  source: CustomerContactSource;
  phoneHistory: CustomerListItem["phoneHistory"];
  birthDate: string | null;
  gender: string | null;
  occupation: string | null;
  createdDate: string;
  lastActivity: string;
  transactions: CrmTransaction[];
  insights: ReturnType<typeof measureCustomer>;
};

export function measureCustomer(orders: readonly CrmTransaction[], invoices: readonly CrmInvoice[], feedback: readonly CrmFeedback[], today: string) {
  const { segmentDays, strategicOrders, strategicValue, frequentOrders, riskDays, highOverdueDays,
    highCancelCount, highCancelRate, lowScore, watchScore, minimumLowScores } = CRM_RULES;
  const recentStart = addOperatingDays(today, -(riskDays - 1));
  const segmentStart = addOperatingDays(today, -(segmentDays - 1));
  const completed = orders.filter(({ date, status }) => status === "Hoàn tất" && date >= segmentStart && date <= today);
  const completedCount = completed.length;
  const completedValue = completed.reduce((total, order) => total + order.value, 0);
  const segment: CustomerSegment = completedCount >= strategicOrders && completedValue >= strategicValue ? "Chiến lược"
    : completedCount >= frequentOrders ? "Thường xuyên" : orders.length ? "Tiềm năng" : "Mới";
  const recentOrders = orders.filter(({ date }) => date >= recentStart && date <= today);
  const cancellations = recentOrders.filter(({ status }) => status === "Đã hủy").length;
  const cancelRate = recentOrders.length ? cancellations / recentOrders.length : 0;
  const overdue = invoices.filter(({ dueDate, paid }) => !paid && dueDate < today);
  const oldest = overdue.reduce((date, item) => item.dueDate < date ? item.dueDate : date, today);
  const overdueDays = Math.round((Date.parse(today) - Date.parse(oldest)) / 86_400_000);
  const replies = feedback.filter(({ date }) => date >= recentStart && date <= today);
  const feedbackCount = replies.length;
  const feedbackTotal = replies.reduce((total, reply) => total + reply.rating, 0);
  const satisfaction = feedbackCount ? feedbackTotal / feedbackCount : null;
  const risk: CrmRisk = overdueDays >= highOverdueDays || (cancellations >= highCancelCount && cancelRate >= highCancelRate)
    || (feedbackCount >= minimumLowScores && satisfaction !== null && satisfaction < lowScore) ? "Cao"
    : overdue.length > 0 || cancellations > 0 || (satisfaction !== null && satisfaction < watchScore) ? "Theo dõi"
      : recentOrders.length || feedbackCount || invoices.some((invoice) => invoice.dueDate >= recentStart)
        ? "Thấp" : "Chưa đủ dữ liệu";
  return { segment, risk, satisfaction, feedbackCount, feedbackTotal, completedCount, completedValue,
    recentOrderCount: recentOrders.length, cancellations, cancelRate, overdueCount: overdue.length, overdueDays };
}
