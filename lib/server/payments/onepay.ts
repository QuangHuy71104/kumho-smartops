import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { demoPaymentsEnabled } from "../../demo-payments.ts";

export type OnePayConfig = {
  mode: "live" | "sandbox";
  origin: string;
  merchant: string;
  accessCode: string;
  secret: string;
  queryUser: string;
  queryPassword: string;
};

export function onePayConfig(env = process.env): OnePayConfig | null {
  if (demoPaymentsEnabled(env)) return null;
  const mode = env.ONEPAY_MODE;
  if (mode !== "live" && mode !== "sandbox") return null;
  if (mode === "sandbox" && env.VERCEL_ENV === "production") return null;
  const { ONEPAY_ORIGIN, ONEPAY_MERCHANT, ONEPAY_ACCESS_CODE, ONEPAY_HASH_KEY, ONEPAY_QUERY_USER, ONEPAY_QUERY_PASSWORD } = env;
  if (!ONEPAY_ORIGIN || !ONEPAY_MERCHANT || !ONEPAY_ACCESS_CODE || !ONEPAY_HASH_KEY ||
      !/^(?:[\da-f]{2}){16,64}$/iu.test(ONEPAY_HASH_KEY) || !ONEPAY_QUERY_USER || !ONEPAY_QUERY_PASSWORD) return null;
  const origin = URL.parse(ONEPAY_ORIGIN);
  if (!origin || origin.protocol !== "https:" || origin.origin !== ONEPAY_ORIGIN || origin.origin.length > 56) return null;
  return {
    mode, origin: origin.origin, merchant: ONEPAY_MERCHANT, accessCode: ONEPAY_ACCESS_CODE, secret: ONEPAY_HASH_KEY,
    queryUser: ONEPAY_QUERY_USER, queryPassword: ONEPAY_QUERY_PASSWORD,
  };
}

export function onePayHash(params: URLSearchParams, secret: string) {
  const data = [...params].filter(([key]) => key !== "vpc_SecureHash" && /^(?:vpc_|user_)/u.test(key))
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([key, value]) => `${key}=${value}`).join("&");
  return createHmac("sha256", Buffer.from(secret, "hex")).update(data).digest("hex").toUpperCase();
}

export function onePayVerified(params: URLSearchParams, config: OnePayConfig) {
  const signature = params.get("vpc_SecureHash");
  const keys = [...params.keys()];
  if (!signature || !/^[\da-f]{64}$/iu.test(signature) || new Set(keys).size !== keys.length) return false;
  return timingSafeEqual(Buffer.from(onePayHash(params, config.secret), "hex"), Buffer.from(signature, "hex"));
}

export function onePayIp(headers: Headers) {
  return [headers.get("x-vercel-forwarded-for"), headers.get("x-forwarded-for"), headers.get("x-real-ip")]
    .flatMap((header) => header?.split(",")[0].trim() ?? [])
    .find((ip) => isIP(ip) !== 0);
}

function onePayHost(config: OnePayConfig) {
  return config.mode === "sandbox" ? "https://mtf.onepay.vn" : "https://onepay.vn";
}

export function onePayCheckoutUrl(config: OnePayConfig, payment: {
  reference: string;
  orderId: string;
  amount: string;
  ip: string;
  locale: "vn" | "en";
  expiresAt: Date;
}) {
  const url = new URL("/paygate/vpcpay.op", onePayHost(config));
  url.search = new URLSearchParams({
    vpc_Version: "2",
    vpc_Command: "pay",
    vpc_Currency: "VND",
    vpc_AccessCode: config.accessCode,
    vpc_Merchant: config.merchant,
    vpc_Locale: payment.locale,
    vpc_CardList: "QR",
    vpc_MerchTxnRef: payment.reference,
    vpc_OrderInfo: payment.orderId,
    vpc_Amount: `${payment.amount}00`,
    vpc_TicketNo: payment.ip,
    vpc_ExpiryTime: payment.expiresAt.toISOString().replace(/[-:]/gu, "").replace(/\.\d{3}/u, ""),
    vpc_ReturnURL: `${config.origin}/api/customer/payments/onepay/return`,
    vpc_CallbackURL: `${config.origin}/api/customer/payments/onepay/ipn`,
    AgainLink: `${config.origin}/gio-ve`,
    Title: "KumhoGo",
  }).toString();
  url.searchParams.set("vpc_SecureHash", onePayHash(url.searchParams, config.secret));
  return url.toString();
}

export function confirmedOnePayResult(params: URLSearchParams, config: OnePayConfig) {
  if (!onePayVerified(params, config) || params.get("vpc_Merchant") !== config.merchant) return null;
  const reference = params.get("vpc_MerchTxnRef") ?? "";
  const amount = params.get("vpc_Amount") ?? "";
  const transaction = params.get("vpc_TransactionNo") ?? "";
  const code = params.get("vpc_TxnResponseCode") ?? "";
  const currency = params.get("vpc_CurrencyCode") ?? params.get("vpc_Currency");
  if (!/^[A-F0-9]{32}$/u.test(reference) || !/^[0-9]{3,12}$/u.test(amount) ||
      !/^[A-Za-z0-9]{1,8}$/u.test(code) || (currency && currency !== "VND") ||
      (code === "0" && !/^[A-Za-z0-9-]{1,32}$/u.test(transaction))) return null;
  return { reference, amount, transaction, code, orderId: params.get("vpc_OrderInfo"), mode: config.mode };
}

export async function queryOnePay(config: OnePayConfig, reference: string) {
  const body = new URLSearchParams({
    vpc_Command: "queryDR",
    vpc_Version: "2",
    vpc_MerchTxnRef: reference,
    vpc_Merchant: config.merchant,
    vpc_AccessCode: config.accessCode,
    vpc_User: config.queryUser,
    vpc_Password: config.queryPassword,
  });
  body.set("vpc_SecureHash", onePayHash(body, config.secret));
  const response = await fetch(new URL("/msp/api/v1/vpc/invoices/queries", onePayHost(config)), {
    method: "POST", body, cache: "no-store", signal: AbortSignal.timeout(8_000), redirect: "error",
  });
  if (!response.ok) throw new Error("OnePay query failed");
  const raw = await response.text();
  return new URLSearchParams(raw);
}
