const customerReturns = new Set(["/", "/dat-ve", "/dat-ve#gio-ve", "/ho-tro", "/ve-cua-toi"]);

export function customerReturn(value: string | null) {
  if (value === "/#gio-ve") return "/dat-ve#gio-ve";
  if (value === "/#ho-tro") return "/ho-tro";
  return value && customerReturns.has(value) ? value : "/";
}

export function customerLoginHref(next: string, error?: "auth-config" | "google" | "callback") {
  const query = new URLSearchParams({ next: customerReturn(next) });
  if (error) query.set("error", error);
  return `/dat-ve/dang-nhap?${query}`;
}
