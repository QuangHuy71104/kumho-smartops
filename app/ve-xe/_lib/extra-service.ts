import { addOperatingDays, clockToMinutes } from "../../_lib/operating-time.ts";

const launch = "2026-12-10";
type ExtraLeg = { code: string; routeId: string; departure: string; minutes: number; vehicle: "coach" | "sleeper" | "cabin22"; price: number };
type ExtraService = {
  out: ExtraLeg;
  back: ExtraLeg;
};

const shortServices: readonly ExtraService[] = [
  { out: { code: "V1", routeId: "RT-SG-VT", departure: "11:20", minutes: 150, vehicle: "coach", price: 175000 },
    back: { code: "V2", routeId: "RT-VT-SG", departure: "14:50", minutes: 155, vehicle: "coach", price: 175000 } },
  { out: { code: "P1", routeId: "RT-SG-PT", departure: "08:20", minutes: 225, vehicle: "coach", price: 190000 },
    back: { code: "P2", routeId: "RT-PT-SG", departure: "13:10", minutes: 240, vehicle: "coach", price: 190000 } },
  { out: { code: "C1", routeId: "RT-SG-CT", departure: "09:20", minutes: 225, vehicle: "coach", price: 210000 },
    back: { code: "C2", routeId: "RT-CT-SG", departure: "14:10", minutes: 230, vehicle: "coach", price: 210000 } },
];

const longServices: readonly ExtraService[] = [
  { out: { code: "D1", routeId: "RT-SG-DL", departure: "18:10", minutes: 405, vehicle: "cabin22", price: 420000 },
    back: { code: "D2", routeId: "RT-DL-SG", departure: "19:15", minutes: 420, vehicle: "cabin22", price: 420000 } },
  { out: { code: "B1", routeId: "RT-SG-BMT", departure: "18:40", minutes: 375, vehicle: "sleeper", price: 360000 },
    back: { code: "B2", routeId: "RT-BMT-SG", departure: "18:55", minutes: 380, vehicle: "sleeper", price: 360000 } },
];

export const extraDriverId = (number: number) => "NVTX-" + String(number).padStart(4, "0");
export const extraVehicleId = (number: number) => "DEMO-XT-" + String(number).padStart(2, "0");
export const extraTripKey = (leg: ExtraLeg) => "X" + leg.code + leg.departure.replace(":", "");
export const isExtraTripId = (id: string) => /^TRP-\d{6}-X[VPCDB][12]\d{4}$/u.test(id);

export function extraDepartureLegs(date: string) {
  return date >= launch ? [...shortServices, ...longServices].flatMap(({ out, back }) => [out, back]) : [];
}

function dutyTime(date: string, minute: number) {
  const value = minute % 1440;
  const clock = [Math.floor(value / 60), value % 60].map((part) => String(part).padStart(2, "0")).join(":");
  return addOperatingDays(date, Math.floor(minute / 1440)) + "T" + clock + ":00+07:00";
}

export function extraCrewDuties(date: string) {
  if (date < launch) return [];
  const day = Math.floor((Date.parse(date) - Date.parse(launch)) / 86_400_000);
  const team = day % 2;
  const swapDrivers = Math.floor(day / 2) % 2;
  const onDuty = (code: string, shift: "Ca sáng" | "Ca đêm", driver: number, vehicle: number, legs: ExtraLeg[]) => {
    const last = legs.at(-1)!;
    return {
      driverId: extraDriverId(driver), vehicleId: extraVehicleId(vehicle), shift, legs,
      startsAt: dutyTime(date, clockToMinutes(legs[0].departure) - 30),
      endsAt: dutyTime(date, clockToMinutes(last.departure) + last.minutes + 15),
      id: "CL-" + date.replaceAll("-", "") + "E" + code.padStart(7, "0"),
    };
  };
  return [
    ...shortServices.map((service, index) => onDuty((index + 1).toString(), "Ca sáng", 31 + index * 2 + team, index + 1, [service.out, service.back])),
    ...longServices.flatMap((service, index) => {
      const driver = 37 + index * 4 + team * 2;
      const vehicle = 4 + index * 2;
      return [
        onDuty((4 + index * 2).toString(), "Ca đêm", driver + swapDrivers, vehicle + team, [service.out]),
        onDuty((5 + index * 2).toString(), "Ca đêm", driver + 1 - swapDrivers, vehicle + 1 - team, [service.back]),
      ];
    }),
  ];
}
