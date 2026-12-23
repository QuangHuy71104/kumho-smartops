import { requireManager } from "../../../../lib/supabase/server";
import { readPassengerReport, reportDays, salesReport } from "../../../../lib/server/db/passenger-report";
import { errorProblemResponse } from "../../../../lib/server/http/problem";
import { protectCsvCell } from "../../../bao-cao/_lib/reports";

export async function GET(request: Request) {
  try {
    await requireManager("report:export");
    const days = reportDays(new URL(request.url).searchParams.get("ky"));
    const byBooking = new URL(request.url).searchParams.get("loai") === "dat-ve";
    const sales = byBooking ? await salesReport(days) : null;
    const rows = sales ? [] : await readPassengerReport(days);
    const header = sales?.columns ?? ["Ngày chạy", "Tuyến", "Chuyến", "Sức chứa", "Chỗ đã thanh toán", "Chỗ đã lên xe", "Đã thu", "Đã hoàn", "Thu sau hoàn"];
    const cells = sales?.rows ?? rows.map((row) => [
      row.day, row.route, row.trips, row.capacity, row.sold, row.boarded, row.gross, row.refunded,
      String(BigInt(row.gross) - BigInt(row.refunded)),
    ]);
    return new Response("\uFEFF" + [header, ...cells].map((row) => row.map(protectCsvCell).join(",")).join("\r\n"), {
      headers: { "content-type": "text/csv; charset=utf-8", "cache-control": "no-store",
        "content-disposition": `attachment; filename="kumhogo-${sales ? "dat-ve-" : ""}${days}-ngay.csv"` },
    });
  } catch (error) {
    return errorProblemResponse(error);
  }
}
