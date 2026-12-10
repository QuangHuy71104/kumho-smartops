import { addOperatingDays, operatingClock, operatingDate } from "../../_lib/operating-time.ts";
import type { Driver, DriverShift } from "./drivers.ts";

export const DRIVER_ID = /^NVTX-[A-Z0-9]{4,19}$/u;
export const SHIFT_ID = /^CL-[A-F0-9]{16,24}$/u;
export const ATTENDANCE_STATES = ["pending", "present", "absent", "leave"] as const;
export type AttendanceState = typeof ATTENDANCE_STATES[number];

export type DriverProfile = Driver & {
  phone: string; email: string; birthDate: string; address: string; licenseNumber: string; licenseDate: string;
};

export type WorkShift = {
  id: string; driverId: string; driverName: string; shift: DriverShift; startsAt: string; endsAt: string;
  location: string; duties: string; note: string; attendance: AttendanceState; checkedInAt: string | null; checkedOutAt: string | null;
  attendanceNote: string; attendanceUpdatedAt: string | null; version: string;
};

export function monthWindow(month: string | undefined) {
  const key = month && /^(?:19|20|21)\d{2}-(?:0[1-9]|1[0-2])$/u.test(month) ? month : operatingDate().slice(0, 7);
  const first = key + "-01";
  const next = new Date(first + "T00:00:00Z");
  next.setUTCMonth(next.getUTCMonth() + 1);
  const until = next.toISOString().slice(0, 10);
  const days: string[] = [];
  for (let day = first; day < until; day = addOperatingDays(day, 1)) days.push(day);
  return { key, first, until, days, previous: addOperatingDays(first, -1).slice(0, 7), following: until.slice(0, 7) };
}

export function localTimestamp(value: string) {
  return new Date(value + ":00+07:00").toISOString();
}

export function dateTimeField(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return `${operatingDate(date)}T${operatingClock(date)}`;
}

export function formatShiftTime(value: string) {
  const date = new Date(value);
  return `${operatingClock(date)} · ${operatingDate(date).split("-").reverse().join("/")}`;
}

export function attendanceLabel(shift: WorkShift) {
  if (shift.attendance === "leave") return "Nghỉ phép";
  if (shift.attendance === "absent") return "Vắng";
  if (shift.attendance === "pending" || !shift.checkedInAt) return "Chưa chấm công";
  const late = Date.parse(shift.checkedInAt) > Date.parse(shift.startsAt);
  return shift.checkedOutAt ? (late ? "Đã chấm · vào muộn" : "Đã chấm công") : (late ? "Đã vào ca · vào muộn" : "Đã vào ca");
}

export function workedMinutes(shift: WorkShift) {
  return shift.checkedInAt && shift.checkedOutAt ? Math.floor((Date.parse(shift.checkedOutAt) - Date.parse(shift.checkedInAt)) / 60_000) : 0;
}
