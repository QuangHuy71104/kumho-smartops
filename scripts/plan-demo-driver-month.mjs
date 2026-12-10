import { createHash } from "node:crypto";
import { clockToMinutes, operatingDate } from "../app/_lib/operating-time.ts";
import { ticketRoutes } from "../app/ve-xe/_lib/ticket-data.ts";

const dayMs = 86_400_000;
const restMs = 12 * 3_600_000;
const dayIndex = (date) => Date.parse(date + "T00:00:00Z") / dayMs;
const isoDay = (index) => new Date(index * dayMs).toISOString().slice(0, 10);
const clockPattern = /^(?<start>(?:[01]\d|2[0-3]):[0-5]\d)\s*[–—-]\s*(?<end>(?:[01]\d|2[0-3]):[0-5]\d)$/u;

const defaultHours = {
  "Ca sáng": ["06:00", "14:00"],
  "Ca chiều": ["14:00", "22:00"],
  "Ca đêm": ["22:00", "06:00"],
  "Linh hoạt": ["07:00", "15:00"],
};

export function demoMonthBounds(month) {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/u.test(month ?? "")) throw new Error("Expected --driver-month YYYY-MM.");
  const first = month + "-01";
  const following = new Date(first + "T00:00:00Z");
  following.setUTCMonth(following.getUTCMonth() + 1);
  return { first, until: following.toISOString().slice(0, 10) };
}

function relativeDate(date, clock) {
  return date + "T" + clock + ":00+07:00";
}

function assignmentText(driver, date, offset) {
  if (driver.license_expiry < date) return "Hỗ trợ tại bến, kiểm tra danh sách và bàn giao ca (không lái xe)";
  const tasks = driver.home_base === "Kho trung chuyển Sóng Thần"
    ? ["Rà soát lệnh giao hàng và đối chiếu kiện tại kho", "Bàn giao xe và hồ sơ vận chuyển hàng hóa", "Trực kho, dự phòng giao nhận theo điều phối"]
    : ["Kiểm tra xe và hỗ trợ khách tại điểm đón", "Trực bến và bàn giao phương tiện", "Trực dự phòng theo điều phối"];
  const station = {
    "Bãi xe Thủ Đức": "Bến xe Miền Đông Mới",
    "Bãi xe Bình Tân": "Bến xe Miền Tây",
  }[driver.home_base] ?? driver.home_base;
  const routes = ticketRoutes.filter((route) => route.origin === station);
  const route = routes.length ? routes[offset % routes.length] : undefined;
  return tasks[offset % tasks.length] + (route ? " · hướng " + route.destination : "");
}

function withinFiveWorkdays(days, day) {
  for (let weekStart = day - 6; weekStart <= day; weekStart++) {
    let count = 0;
    for (let date = weekStart; date < weekStart + 7; date++) count += Number(days.has(date));
    if (count >= 5) return false;
  }
  return true;
}

export function planDemoDriverMonth(month, drivers, existingWork) {
  const { first, until } = demoMonthBounds(month);
  const monthStart = dayIndex(first);
  const monthEnd = dayIndex(until);
  const busyByDriver = Map.groupBy(existingWork, (shift) => shift.driver_id);
  const plan = [];

  for (const [index, driver] of drivers.entries()) {
    if (driver.availability === "Nghỉ phép") continue;
    const time = clockPattern.exec(driver.shift_window)?.groups;
    const [start, end] = time && time.start !== time.end ? [time.start, time.end] : defaultHours[driver.shift];
    const overnight = clockToMinutes(end) < clockToMinutes(start);
    const busy = (busyByDriver.get(driver.id) ?? []).map(({ starts_at, ends_at }) => ({
      start: new Date(starts_at).getTime(),
      end: new Date(ends_at).getTime(),
    }));
    const workdays = new Set(busy.map((window) => dayIndex(operatingDate(new Date(window.start)))));

    for (let day = monthStart; day < monthEnd; day++) {
      const offset = day - monthStart + index;
      if (offset % 7 >= 5 || workdays.has(day) || !withinFiveWorkdays(workdays, day)) continue;
      const date = isoDay(day);
      const startsAt = relativeDate(date, start);
      const endsAt = relativeDate(isoDay(day + Number(overnight)), end);
      const startMs = Date.parse(startsAt);
      const endMs = Date.parse(endsAt);
      if (busy.some((window) => startMs < window.end + restMs && endMs > window.start - restMs)) continue;

      const id = "CL-" + createHash("sha256").update(`demo-month:${driver.id}:${date}`).digest("hex").slice(0, 24).toUpperCase();
      plan.push({
        id, driver_id: driver.id, shift: driver.shift, starts_at: startsAt, ends_at: endsAt, location: driver.home_base,
        duties: assignmentText(driver, date, offset),
        note: "Phân công tự động tháng " + month.slice(5) + "/" + month.slice(0, 4),
      });
      busy.push({ start: startMs, end: endMs });
      workdays.add(day);
    }
  }
  return plan;
}
