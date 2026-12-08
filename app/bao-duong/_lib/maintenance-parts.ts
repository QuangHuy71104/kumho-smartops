import { addOperatingDays, operatingDate } from "../../_lib/operating-time.ts";
import type { ChecklistItem, ChecklistStore, WorkOrder } from "./maintenance.ts";

const PARTS = [
  { id: "engine", label: "Động cơ và dầu máy", pattern: /dong co|thay dau|dau may|dau va chat long|boi tron|lam mat/u },
  { id: "brakes", label: "Hệ thống phanh", pattern: /phanh|thang dia|ma thang/u },
  { id: "tires", label: "Lốp và bánh xe", pattern: /\blop\b|banh xe|ap suat lop/u },
  { id: "electrical", label: "Điện và chiếu sáng", pattern: /chieu sang|\bdien\b(?!\s+lanh)|\bden\b|ac quy/u },
  { id: "transmission", label: "Hệ truyền động", pattern: /truyen dong|hop so|goi do|truc cac dang/u },
  { id: "climate", label: "Điều hòa khoang", pattern: /dieu hoa|dien lanh|loc gio|moi chat|nhiet do dau ra/u },
  { id: "body", label: "Thân xe và tải", pattern: /than xe|khoang hang|phan bo tai|tai trong|va tai/u },
] as const;

export type PartId = (typeof PARTS)[number]["id"];
export type VehicleModelKind = "coach" | "minibus" | "truck";

export const PART_LEVELS = {
  urgent: { label: "Cần xử lý ngay", rank: 0 },
  due: { label: "Sắp đến hạn", rank: 1 },
  inProgress: { label: "Đang thực hiện", rank: 2 },
  planned: { label: "Đã lên lịch", rank: 3 },
  checked: { label: "Đã kiểm tra", rank: 4 },
  unknown: { label: "Chưa có dữ liệu", rank: 5 },
} as const;

export type PartLevel = keyof typeof PART_LEVELS;
export type MaintenancePart = {
  id: PartId;
  label: string;
  level: PartLevel;
  order?: WorkOrder;
  checks: ChecklistItem[];
};

function normalize(value: string) {
  return value.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{Diacritic}/gu, "").replaceAll("đ", "d");
}

function partsMentioned(value: string) {
  const name = normalize(value);
  return PARTS.filter(({ pattern }) => pattern.test(name)).map(({ id }) => id);
}

export function modelKind(vehicleName: string): VehicleModelKind {
  const name = normalize(vehicleName);
  if (/thung|\bhino\b|\bisuzu\b|xe hang|xe tai/u.test(name)) return "truck";
  if (/16 cho|\btransit\b|\bsolati\b/u.test(name)) return "minibus";
  return "coach";
}

function workOrderLevel(order: WorkOrder, today: string, soon: string): PartLevel {
  if (order.status === "Hoàn tất") return "checked";
  if (order.status === "Quá hạn" || order.priority === "Khẩn") return "urgent";
  if (order.status === "Đang thực hiện") return "inProgress";
  const date = /^(\d{2})\/(\d{2})\/(\d{4})$/u.exec(order.dueDate);
  const deadline = date ? `${date[3]}-${date[2]}-${date[1]}` : null;
  if (order.remainingKm <= 0 || (deadline && deadline <= today)) return "urgent";
  if (order.status === "Sắp đến hạn" || (deadline && deadline <= soon)
      || (order.dailyKm > 0 && order.remainingKm <= order.dailyKm * 2)) return "due";
  return "planned";
}

export function maintenanceParts(orders: readonly WorkOrder[], checklist: ChecklistStore, today = operatingDate()): MaintenancePart[] {
  const soon = addOperatingDays(today, 2);
  const mapped = orders.map((order) => {
    const primary = partsMentioned(order.job);
    const checks = order.checklist.map((item) => {
      let parts = partsMentioned(item.label);
      if (parts.length === 0 && item.id === "pressure") {
        parts = primary.filter((part) => part === "brakes" || part === "tires");
      }
      return { item: { ...item, done: checklist[order.id]?.[item.id] ?? item.done }, parts };
    });
    return { order, primary, checks, level: workOrderLevel(order, today, soon) };
  });

  return PARTS.map(({ id, label }): MaintenancePart => {
    const matches = mapped.flatMap(({ order, primary, checks, level }) => {
      const related = checks.filter(({ parts }) => parts.includes(id)).map(({ item }) => item);
      const namedInOrder = primary.includes(id);
      if (!namedInOrder && related.length === 0) return [];
      const partLevel = !namedInOrder && related.every(({ done }) => done) ? "checked" : level;
      return [{ order, checks: related, level: partLevel }];
    }).sort((a, b) => PART_LEVELS[a.level].rank - PART_LEVELS[b.level].rank
      || a.order.remainingKm - b.order.remainingKm);
    return { id, label, ...(matches[0] ?? { level: "unknown", checks: [] }) };
  }).sort((a, b) => PART_LEVELS[a.level].rank - PART_LEVELS[b.level].rank);
}
