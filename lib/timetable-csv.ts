export const TIMETABLE_COLUMNS = [
  "routeId", "date", "departure", "arrival", "vehicle", "service", "pickup", "dropoff", "capacity", "price", "layout",
] as const;
export const MAX_TIMETABLE_CSV_BYTES = 128_000;
export const MAX_TIMETABLE_CSV_ROWS = 100;

export function timetableCsv(input: string) {
  const source = input.replace(/^\uFEFF/u, "").trimEnd() + "\n";
  const rows: string[][] = [];
  const field = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n)/uy;
  let cells: string[] = [];
  while (field.lastIndex < source.length) {
    const match = field.exec(source);
    if (!match) throw new Error(`CSV sai định dạng ở dòng dữ liệu ${rows.length + 1}.`);
    cells.push(match[1] === undefined ? match[2].trim() : match[1].replaceAll('""', '"').trim());
    if (match[3] !== ",") {
      if (cells.length !== 1 || cells[0] !== "") rows.push(cells);
      cells = [];
    }
  }
  if (rows.length < 2 || rows.length > MAX_TIMETABLE_CSV_ROWS + 1 || rows[0].join(",") !== TIMETABLE_COLUMNS.join(",")) {
    throw new Error("Dùng đúng cột trong tệp mẫu và nhập từ 1 đến 100 chuyến.");
  }
  return rows.slice(1).map((values, index) => {
    if (values.length !== TIMETABLE_COLUMNS.length) throw new Error(`Dòng ${index + 2} chưa đủ cột.`);
    return Object.fromEntries(TIMETABLE_COLUMNS.map((name, column) => [name, values[column]]));
  });
}
