const customerReturns = new Set(["/", "/#gio-ve", "/#ho-tro", "/dat-ve", "/dat-ve#gio-ve"]);

export function customerReturn(value: string | null) {
  return value && customerReturns.has(value) ? value : "/";
}
