import { addOperatingDays, operatingDate } from "../../_lib/operating-time.ts";
import type { DriverDocument, DocumentState } from "./drivers.ts";
import type { WorkShift } from "./workforce.ts";

export const DRIVER_DOCUMENT_STATES = ["Hợp lệ", "Sắp hết hạn", "Cần bổ sung"] as const satisfies readonly DocumentState[];
export const COMPLIANCE_DOCUMENTS = [
  { field: "licenseDocument", label: "Giấy phép lái xe", order: 1 },
  { field: "healthDocument", label: "Giấy khám sức khỏe", order: 2 },
  { field: "safetyDocument", label: "Chứng nhận an toàn", order: 3 },
] as const;

const timeToleranceMinutes = 5;
const toleranceMs = timeToleranceMinutes * 60_000;
const expiringDays = 30;

type ComplianceProfile = {
  hasLicenseDetails: boolean;
  licenseDate: string;
  documents: readonly DriverDocument[];
};

type ComplianceShift = Pick<WorkShift, "startsAt" | "endsAt" | "attendance" | "checkedInAt" | "checkedOutAt">;

function licenseResult(profile: ComplianceProfile, state: DocumentState | undefined, today: string) {
  if (profile.licenseDate && profile.licenseDate < today) return { points: 0, detail: "Giấy phép đã hết hạn." };
  if (!profile.hasLicenseDetails || !profile.licenseDate) return { points: 0, detail: "Thiếu thông tin giấy phép." };
  if (!state || state === "Cần bổ sung") return { points: 0, detail: "Giấy phép chưa được xác minh." };
  return state === "Sắp hết hạn" || profile.licenseDate <= addOperatingDays(today, expiringDays)
    ? { points: 15, detail: "Giấy phép sắp hết hạn." }
    : { points: 30, detail: "Giấy phép hợp lệ và còn hạn." };
}

function documentResult(state: DocumentState | undefined) {
  switch (state) {
    case "Hợp lệ": return { points: 10, detail: state };
    case "Sắp hết hạn": return { points: 5, detail: state };
    default: return { points: 0, detail: "Cần bổ sung hoặc xác minh." };
  }
}

export function calculateDriverCompliance(profile: ComplianceProfile, shifts: readonly ComplianceShift[], now: Date) {
  const today = operatingDate(now);
  const month = today.slice(0, 7);
  const first = Date.parse(month + "-01T00:00:00+07:00");
  const cutoff = now.getTime();
  let present = 0;
  let absent = 0;
  let pending = 0;
  let leave = 0;
  let onTime = 0;
  let checkedOut = 0;

  for (const shift of shifts) {
    const starts = Date.parse(shift.startsAt);
    const ends = Date.parse(shift.endsAt);
    if (starts < first || ends > cutoff) continue;
    if (shift.attendance === "leave") {
      leave++;
    } else if (shift.attendance === "absent") {
      absent++;
    } else if (shift.attendance === "present" && shift.checkedInAt) {
      present++;
      if (Date.parse(shift.checkedInAt) <= starts + toleranceMs) onTime++;
      if (shift.checkedOutAt && Date.parse(shift.checkedOutAt) >= ends - toleranceMs) checkedOut++;
    } else {
      pending++;
    }
  }

  const marked = present + absent;
  const state = (label: string) => profile.documents.find((document) => document.label === label)?.state;
  const attendancePoints = (count: number, maximum: number) => marked ? Math.round(count * maximum / marked) : null;
  const criteria = [
    { label: COMPLIANCE_DOCUMENTS[0].label, max: 30, ...licenseResult(profile, state(COMPLIANCE_DOCUMENTS[0].label), today),
      rule: `30 nếu hợp lệ và còn trên ${expiringDays} ngày, 15 nếu sắp hết hạn, 0 nếu thiếu, chưa xác minh hoặc đã hết hạn.` },
    ...COMPLIANCE_DOCUMENTS.slice(1).map(({ label }) => ({
      label, max: 10, ...documentResult(state(label)), rule: "10 nếu hợp lệ, 5 nếu sắp hết hạn, 0 nếu cần bổ sung hoặc xác minh.",
    })),
    { label: "Có mặt", max: 25, points: attendancePoints(present, 25), detail: `${present}/${marked} ca`,
      rule: "25 × tỷ lệ ca có mặt trong số ca đã chấm." },
    { label: "Vào ca đúng giờ", max: 15, points: attendancePoints(onTime, 15), detail: `${onTime}/${marked} ca`,
      rule: `15 × tỷ lệ ca vào trước hoặc trong ${timeToleranceMinutes} phút sau giờ bắt đầu.` },
    { label: "Ghi giờ ra cuối ca", max: 10, points: attendancePoints(checkedOut, 10), detail: `${checkedOut}/${marked} ca`,
      rule: `10 × tỷ lệ ca có giờ ra từ ${timeToleranceMinutes} phút trước giờ kết thúc trở đi.` },
  ];
  const documentPoints = criteria.slice(0, 3).reduce((total, item) => total + (item.points ?? 0), 0);
  return {
    month, marked, pending, leave, documentPoints, criteria,
    total: marked ? criteria.reduce((total, item) => total + (item.points ?? 0), 0) : null,
  };
}

export type DriverCompliance = ReturnType<typeof calculateDriverCompliance>;
