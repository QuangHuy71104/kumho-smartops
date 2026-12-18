import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { excelFile, pdfFile } from "../lib/server/reports/files.ts";
import { ticketMessage, deliverTickets } from "../lib/server/db/ticket-mail.ts";
const report = {
  title: "Hành khách",
  caption: "Bến xe Miền Đông",
  columns: ["Mã vé", "Tuyến", "Số tiền"],
  wide: 1,
  amounts: [2],
  rows: [
    ["=1+2", "Thủ Đức → Đà Lạt", 125000],
    ["002", "Đắk Lắk", 420000],
  ],
};
test("Excel totals are numeric, leading zero and formula-like text remain text", async () => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await excelFile(report));
  const sheet = workbook.getWorksheet("KSOps");
  assert.equal(sheet.getCell("A4").value, "=1+2");
  assert.equal(sheet.getCell("A5").value, "002");
  assert.equal(sheet.getCell("B4").value, "Thủ Đức → Đà Lạt");
  assert.equal(sheet.getCell("C6").value, 545000);
});
test("PDF includes embedded font and handles multi-page and empty reports", async () => {
  for (const rows of [[], Array(80).fill(report.rows[0])]) {
    const pdf = Buffer.from(await pdfFile({ ...report, rows })).toString("latin1");
    assert.ok(pdf.startsWith("%PDF-") && pdf.includes("/FontFile2") && pdf.trimEnd().endsWith("%%EOF"));
    if (rows.length) assert.ok((pdf.match(/\/Type \/Page\b/g) || []).length > 1);
  }
});
test("only paid active tickets get one QR per passenger and never expose the token in text", async () => {
  const row = {
    email: "passenger@example.com",
    booking_id: "BK-01",
    paid: true,
    departure: "07:00",
    pickup_point: "Bến xe",
    route_label: "Tuyến",
    amount: 100000,
    seats: ["A01", "A02"].map((seat, i) => ({ seat, token: "00000000-0000-4000-b000-00000000000" + i })),
  };
  const paid = await ticketMessage({ ...row, event: "paid" });
  assert.equal(paid.attachments.length, 2);
  assert.equal(Buffer.from(paid.attachments[0].content, "base64").subarray(1, 4).toString(), "PNG");
  assert.notEqual(paid.attachments[0].content, paid.attachments[1].content);
  assert.ok(!paid.text.includes(row.seats[0].token));
  for (const event of ["cancelled", "refund", "reminder", "changed"])
    assert.equal((await ticketMessage({ ...row, event, paid: event !== "changed" })).attachments, undefined);
});
test("ticket worker skips obsolete mail, retries failures and acknowledges accepted delivery", async (t) => {
  const statements = [];
  const db = {
    async query(sql, params) {
      statements.push([sql, params]);
      if (sql.includes("WITH ready")) return { rows: [{ id: "1" }, { id: "2" }, { id: "3" }] };
      if (sql.startsWith("SELECT m.id"))
        return {
          rows: params[0] === "1" ? [] : [{ event: "reminder", email: "test@example.org", booking_id: "BK-02" }],
        };
      return { rows: [] };
    },
  };
  const calls = [];
  t.mock.method(globalThis, "fetch", async (_, init) => {
    calls.push(init.headers["Idempotency-Key"]);
    return new Response(null, { status: calls.length === 1 ? 429 : 200 });
  });
  assert.deepEqual(await deliverTickets(db, "test@example.org", "fake"), { sent: 1, failed: 1 });
  assert.deepEqual(calls, ["ksops-ticket-2", "ksops-ticket-3"]);
  assert.ok(statements.some(([sql]) => sql.includes("SET skipped_at")));
  assert.ok(statements.some(([, params]) => params?.[0] === "2" && params[1] === "HTTP 429"));
  assert.ok(statements.some(([sql]) => sql.includes("SET delivered_at")));
});
