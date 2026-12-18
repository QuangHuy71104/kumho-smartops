import type { TDocumentDefinitions, TableCell } from "pdfmake/interfaces";
export type Report = {
  title: string;
  caption: string;
  columns: string[];
  rows: (string | number)[][];
  amounts: number[];
  wide: number;
};

function reportRows(r: Report) {
  const lines = r.rows.map((row) =>
    row.map((v) => (typeof v === "string" ? v.replace(/\p{Cc}/gu, " ") : v)),
  );
  if (!lines.length) return [["Chưa có dữ liệu", ...r.columns.slice(1).map(() => "")]];
  if (r.amounts.length)
    lines.push(
      r.columns.map((_, i) =>
        i === 0 ? "Tổng cộng" : r.amounts.includes(i) ? r.rows.reduce((sum, row) => sum + Number(row[i]), 0) : "",
      ),
    );
  return lines;
}
export async function excelFile(r: Report) {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("KSOps", {
    views: [{ state: "frozen", ySplit: 3 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  for (const [index, label] of [r.title, r.caption].entries()) {
    sheet.mergeCells(index + 1, 1, index + 1, r.columns.length);
    const cell = sheet.getCell(index + 1, 1);
    cell.value = label;
    cell.font = { bold: !index, size: index ? 11 : 16, color: { argb: "FF702039" } };
    sheet.getRow(index + 1).height = index ? 24 : 32;
  }
  sheet.addRow(r.columns);
  sheet.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: r.columns.length } };
  const data = reportRows(r);
  data.forEach((row) => sheet.addRow(row));
  r.columns.forEach((name, i) => {
    const col = sheet.getColumn(i + 1);
    col.width =
      i === r.wide
        ? 44
        : Math.min(
            32,
            Math.max(16, name.length + 3, ...data.slice(0, 80).map((row) => String(row[i]).length + 3)),
          );
    if (r.amounts.includes(i)) col.numFmt = "#,##0";
  });
  sheet.eachRow((row, n) => {
    if (n <= 2) return;
    const header = n === 3,
      total = n === data.length + 3 && r.amounts.length > 0 && r.rows.length > 0;
    row.height = header ? 26 : 34;
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.alignment = { vertical: "middle", wrapText: true };
      cell.font = { bold: header || total, color: { argb: header ? "FFFFFFFF" : "FF25364D" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: header ? "FF81233B" : total ? "FFFBEAEF" : n % 2 ? "FFF3F6FA" : "FFFFFFFF" },
      };
    });
  });
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
export async function pdfFile(r: Report) {
  const [{ default: Printer }, { default: fonts }] = await Promise.all([
    import("pdfmake"),
    import("pdfmake/build/vfs_fonts.js"),
  ]);
  const printer = new Printer({
    Roboto: {
      normal: Buffer.from(fonts["Roboto-Regular.ttf"], "base64"),
      bold: Buffer.from(fonts["Roboto-Medium.ttf"], "base64"),
    },
  });
  const data = reportRows(r);
  const body: TableCell[][] = [
    r.columns.map((text) => ({ text, bold: true, color: "white", fillColor: "#752039", margin: [2, 5, 2, 5] })),
    ...data.map((row, n) =>
      row.map(
        (v, i): TableCell => ({
          text: typeof v === "number" ? v.toLocaleString("vi-VN") : v,
          alignment: r.amounts.includes(i) ? "right" : "left",
          bold: r.amounts.length > 0 && n === data.length - 1,
          fillColor: n % 2 ? "#eff3f8" : "#ffffff",
          margin: [2, 4, 2, 4],
        }),
      ),
    ),
  ];
  const doc: TDocumentDefinitions = {
    pageSize: "A4",
    pageOrientation: "landscape",
    pageMargins: [26, 34, 26, 38],
    defaultStyle: { font: "Roboto", fontSize: 9 },
    info: { title: r.title },
    footer: (n, total) => ({
      text: "KSOps    ·    " + n + " / " + total,
      alignment: "right",
      margin: [0, 8, 26, 0],
      fontSize: 9,
    }),
    content: [
      { text: r.title, fontSize: 17, bold: true, color: "#752039" },
      { text: r.caption, margin: [0, 6, 0, 14], color: "#495469" },
      {
        layout: "noBorders",
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: r.columns.map((_, i) => (i === r.wide ? 185 : "*")),
          body,
        },
      },
    ],
  };
  const stream = printer.createPdfKitDocument(doc);
  return await new Promise<Uint8Array>((resolve, reject) => {
    const parts: Buffer[] = [];
    stream.on("data", (chunk) => parts.push(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(new Uint8Array(Buffer.concat(parts))));
    stream.end();
  });
}
