import { test, expect } from "@playwright/test";
test("parcel lookup requires both factors and does not reveal customer data", async ({ page }) => {
  await page.goto("/van-don");
  await page.getByLabel("Mã vận đơn").fill("VD-0000000000000000");
  await page.getByLabel("Số điện thoại gửi hoặc nhận").fill("000");
  await page.getByRole("button", { name: "Tra cứu", exact: true }).click();
  await expect(page.getByText(/Không tìm thấy vận đơn phù hợp/)).toBeVisible();
});
test("staff screens require staff sessions", async ({ request }) => {
  for (const route of [
    "van-hanh",
    "so-quy",
    "nhan-su",
    "nhan-su/phan-bo",
    "doi-soat",
    "van-don",
    "nhat-ky",
    "uu-dai",
  ]) {
    const response = await request.get("/quan-tri/" + route, { maxRedirects: 0 });
    expect([307, 308]).toContain(response.status());
    expect(response.headers().location).toContain("/quan-tri/dang-nhap");
  }
});
test("no anonymous notifications or position writes", async ({ page, request }) => {
  for (const tep of ["xlsx", "pdf"])
    expect([401, 403]).toContain((await request.get("/api/manager/export?loai=doanh-thu&tep=" + tep)).status());
  await page.goto("/hanh-trinh");
  await expect(page).toHaveURL(/dat-ve\/dang-nhap/);
  expect((await request.post("/api/internal/alerts")).status()).toBe(403);
  expect([401, 403]).toContain((await request.post("/api/manager/position", { data: {} })).status());
});
test("calendar advertises provisional hours separately", async ({ page }) => {
  test.skip(!process.env.E2E_CALENDAR_DAY, "Requires imported future timetable");
  await page.setViewportSize({ width: 390, height: 850 });
  for (const [route, hour] of [
    ["RT-MDC-LD", "14:00"],
    ["RT-LD-MDC", "12:30"],
  ]) {
    await page.goto("/lich-trinh?tuyen=" + route + "&ngay=" + process.env.E2E_CALENDAR_DAY);
    await expect(page.getByRole("heading", { name: /Lịch dự kiến/ })).toBeVisible();
    await expect(page.getByText(hour, { exact: false }).first()).toBeVisible();
    await expect(page.getByText(/Các giờ này chưa mở bán/)).toBeVisible();
    await page.goto("/dat-ve?tuyen=" + route + "&ngay=" + process.env.E2E_CALENDAR_DAY);
    await expect(page.getByRole("heading", { name: "Lịch dự kiến" })).toBeVisible();
    await expect(page.locator("time").filter({ hasText: hour })).toBeVisible();
    await expect(page.getByText(/Các giờ này chưa mở bán/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  }
});
