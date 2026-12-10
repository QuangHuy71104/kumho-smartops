import { extraDriverId, extraVehicleId } from "../app/ve-xe/_lib/extra-service.ts";
import { demoCustomerNames } from "./demo-customer-names.mjs";

const east = "Bến xe Miền Đông Mới";
const west = "Bến xe Miền Tây";
const daLat = "Bến xe Liên tỉnh Đà Lạt";
const buonMaThuot = "Bến xe phía Nam Buôn Ma Thuột";

const extraDrivers = [
  ["Nguyễn Đức Mạnh", east], ["Trần Quốc Bảo", east],
  ["Lê Tuấn Anh", east], ["Phạm Việt Hùng", east],
  ["Hồ Văn Đạt", west], ["Võ Nhật Quang", west],
  ["Trương Gia Phúc", east], ["Dương Minh Đức", daLat],
  ["Đỗ Văn Kiên", east], ["Huỳnh Đức Lộc", daLat],
  ["Vũ Hoàng Thiện", east], ["Bùi Quốc Lâm", buonMaThuot],
  ["Phan Trọng Tín", east], ["Mai Thanh Hoàng", buonMaThuot],
];
const vehicles = [
  ["Xe ghế liên tỉnh 28 chỗ", "Xe 29 chỗ", east, "28 ghế"],
  ["Xe ghế liên tỉnh 28 chỗ", "Xe 29 chỗ", east, "28 ghế"],
  ["Xe ghế liên tỉnh 28 chỗ", "Xe 29 chỗ", west, "28 ghế"],
  ["Giường phòng 22 chỗ", "Xe giường nằm", east, "22 phòng"],
  ["Giường phòng 22 chỗ", "Xe giường nằm", daLat, "22 phòng"],
  ["Giường nằm 34 chỗ", "Xe giường nằm", east, "34 giường"],
  ["Giường nằm 34 chỗ", "Xe giường nằm", buonMaThuot, "34 giường"],
];
const originalSurnames = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Võ", "Bùi", "Đặng", "Đỗ", "Hồ", "Ngô", "Dương", "Huỳnh", "Lý", "Châu"];
const originalGivenNames = ["Minh Anh", "Quang Huy", "Thảo Linh", "Tuấn Kiệt", "Ngọc Mai", "Thanh Tâm",
  "Hải Yến", "Đức Khang", "Phương Nhi", "Hữu Phúc", "Khánh Vân", "Anh Thư"];
const areas = ["Thủ Đức, TP.HCM", "Bình Tân, TP.HCM", "Phú Nhuận, TP.HCM", "Vũng Tàu",
  "Buôn Ma Thuột", "Cần Thơ", "Đà Lạt", "Phan Thiết", "Rạch Giá", "Hà Tiên", "Kiên Lương", "Bình Thạnh, TP.HCM"];
const preferences = ["Chuyến sáng", "Vé khứ hồi", "Giường nằm", "Chuyến cuối tuần", "Giường phòng", "Limousine"];
const domains = ["example.com", "example.net", "example.org"];
const areaCodes = ["415", "312", "617"];
const organization = "KSO-TRANSPORT";

function emailAlias(name, number, domain) {
  const handle = name.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").replaceAll(" ", ".");
  return `${handle}${number}@${domain}`;
}

// NANPA reserves 555-0100–0199 for fictional use. Contact domains are IANA examples.
const demoPhone = (area, suffix) => "1" + area + "555" + String(suffix).padStart(4, "0");

function demoCustomerIdentity(name, index) {
  return {
    id: "KH-DEMO-" + String(index + 1).padStart(4, "0"), name,
    email: emailAlias(name, 10 + index % 81, domains[index % domains.length]),
  };
}

export async function refreshDemoCustomerNames(client) {
  const fixtures = demoCustomerNames.map((name, index) => {
    const previousName = originalSurnames[index % originalSurnames.length] + " " + originalGivenNames[Math.floor(index / originalSurnames.length)];
    return { ...demoCustomerIdentity(name, index), previousName, previousEmail: demoCustomerIdentity(previousName, index).email };
  });
  const result = await client.query(`
    UPDATE public.customers customer SET
      display_name = fixture.name,
      contact_email = CASE WHEN customer.contact_email = fixture."previousEmail" THEN fixture.email ELSE customer.contact_email END,
      updated_at = now()
    FROM jsonb_to_recordset($2::jsonb) AS fixture(id varchar, name varchar, email varchar, "previousName" varchar, "previousEmail" varchar)
    WHERE customer.id = fixture.id AND customer.organization_id = $1 AND customer.auth_user_id IS NULL
      AND customer.display_name = fixture."previousName"`, [organization, JSON.stringify(fixtures)]);
  return result.rowCount;
}

export async function seedDemoActivity(client) {
  const drivers = extraDrivers.map(([name, base], index) => {
    const number = index + 31;
    return { id: extraDriverId(number), name, base, phone: "+" + demoPhone("202", 100 + number),
      email: emailAlias(name, number, domains[index % domains.length]), night: index >= 6, number };
  });
  await client.query(`
    INSERT INTO public.drivers
      (id, organization_id, full_name, phone, email, birth_date, address, license_number, license_class, license_expiry,
       home_base, availability, shift, shift_window, compliance_percent, hours_this_week, current_assignment)
    SELECT fixture.id, org.id, fixture.name, fixture.phone, fixture.email,
      make_date(1979 + fixture.number % 17, fixture.number % 12 + 1, fixture.number % 25 + 1),
      'Khu vực ' || fixture.base || ' (địa chỉ mẫu)', 'DEMO-' || fixture.id, 'Hạng D', date '2030-12-31',
      fixture.base, 'Sẵn sàng', CASE WHEN fixture.night THEN 'Ca đêm' ELSE 'Ca sáng' END,
      CASE WHEN fixture.night THEN 'Theo chuyến tăng cường buổi tối' ELSE 'Theo chuyến tăng cường ban ngày' END,
      0, 0, 'Tổ chuyến tăng cường'
    FROM jsonb_to_recordset($1::jsonb) AS fixture(id varchar, name varchar, base varchar, phone varchar, email varchar, night boolean, number int)
    JOIN public.organizations org ON org.id = $2
    ON CONFLICT (id) DO NOTHING`, [JSON.stringify(drivers), organization]);

  const { rows: legacyDrivers } = await client.query(`
    SELECT id, full_name AS name FROM public.drivers
    WHERE organization_id = $1 AND id ~ '^NVTX-00(0[1-9]|[12][0-9]|30)$' AND email = lower(id) || '@example.invalid'
  `, [organization]);
  const legacyEmails = legacyDrivers.map(({ id, name }) => ({ id, email: emailAlias(name, Number(id.slice(5)), domains[Number(id.slice(5)) % domains.length]) }));
  await client.query(`
    UPDATE public.drivers driver SET email = fixture.email, updated_at = now()
    FROM jsonb_to_recordset($2::jsonb) AS fixture(id varchar, email varchar)
    WHERE driver.id = fixture.id AND driver.organization_id = $1 AND driver.email = lower(driver.id) || '@example.invalid'
  `, [organization, JSON.stringify(legacyEmails)]);

  const fleet = vehicles.map(([name, type, depot, capacity], index) =>
    ({ id: extraVehicleId(index + 1), name, type, depot, capacity }));
  await client.query(`
    INSERT INTO public.vehicles (id, organization_id, name, vehicle_type, operational_status, depot, current_driver_name,
      current_assignment, next_milestone, odometer_km, service_remaining_km, readiness_percent, capacity_label, last_inspection)
    SELECT fleet.id, org.id, fleet.name, fleet.type, 'Sẵn sàng', fleet.depot, 'Theo lịch ca',
      'Chuyến tăng cường', 'Theo lịch khởi hành', 0, 8000, 100, fleet.capacity, 'Kiểm tra trước chuyến'
    FROM jsonb_to_recordset($1::jsonb) AS fleet(id varchar, name varchar, type varchar, depot varchar, capacity varchar)
    JOIN public.organizations org ON org.id = $2 ON CONFLICT (id) DO NOTHING`, [JSON.stringify(fleet), organization]);

  const customers = demoCustomerNames.map((name, index) => ({
    ...demoCustomerIdentity(name, index),
    phone: demoPhone(areaCodes[index % areaCodes.length], 100 + Math.floor(index / areaCodes.length)),
    address: areas[(index + Math.floor(index / 12)) % areas.length],
    preference: preferences[(index + Math.floor(index / 6)) % preferences.length],
  }));
  await client.query(`
    INSERT INTO public.customers (id, organization_id, display_name, customer_type, contact_email, contact_phone, contact_address,
      segment, risk_level, satisfaction, last_interaction, account_owner, service_preference, note)
    SELECT fixture.id, org.id, fixture.name, 'Cá nhân', fixture.email, fixture.phone, fixture.address,
      'Mới', 'Thấp', 0, '', 'Nhóm CSKH Vé', fixture.preference, 'Hồ sơ khách hàng mẫu'
    FROM jsonb_to_recordset($1::jsonb) AS fixture(id varchar, name varchar, email varchar, phone varchar, address varchar, preference varchar)
    JOIN public.organizations org ON org.id = $2
    WHERE NOT EXISTS (SELECT FROM public.customer_phone_numbers number WHERE number.phone = fixture.phone AND number.customer_id <> fixture.id)
    ON CONFLICT (id) DO NOTHING`, [JSON.stringify(customers), organization]);
  await refreshDemoCustomerNames(client);
  await client.query(`
    UPDATE public.customers customer SET
      contact_phone = CASE WHEN customer.contact_phone = '' THEN '164655501' || right(customer.id, 2) ELSE customer.contact_phone END,
      contact_email = CASE WHEN customer.contact_email = '' THEN 'lienhe.' || lower(customer.id) || '@example.org' ELSE customer.contact_email END,
      updated_at = now()
    WHERE customer.organization_id = $1 AND customer.auth_user_id IS NULL AND customer.id ~ '^KH-000[1-8]$'
      AND (customer.contact_phone = '' OR customer.contact_email = '')
      AND NOT EXISTS (SELECT FROM public.customer_phone_numbers number
        WHERE number.phone = '164655501' || right(customer.id, 2) AND number.customer_id <> customer.id)
  `, [organization]);
  await client.query(`
    INSERT INTO public.customer_phone_numbers (phone, customer_id)
    SELECT customer.contact_phone, customer.id FROM public.customers customer
    WHERE customer.organization_id = $1 AND customer.auth_user_id IS NULL
      AND (customer.id ~ '^KH-DEMO-[0-9]{4}$' OR customer.id ~ '^KH-000[1-8]$')
      AND customer.contact_phone ~ '^1(415|312|617|646)55501[0-9]{2}$'
    ON CONFLICT (phone) DO NOTHING`, [organization]);
  const { rows: [result] } = await client.query("SELECT public.refresh_automatic_web_bookings() AS bookings");
  return result.bookings;
}
