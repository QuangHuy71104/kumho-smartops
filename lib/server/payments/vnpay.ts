import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { BOOKING_DEMO_PATH } from "../../booking-demo-path.ts";
import { ORDER_CODE } from "../../customer-orders.ts";
import { demoPaymentsEnabled } from "../../demo-payments.ts";

const gateway = "https://sandbox.vnpayment.vn";
const orderPrefix = "Thanh toan ve ";
const responseFields = [
  "vnp_ResponseId", "vnp_Command", "vnp_ResponseCode", "vnp_Message", "vnp_TmnCode", "vnp_TxnRef",
  "vnp_Amount", "vnp_BankCode", "vnp_PayDate", "vnp_TransactionNo", "vnp_TransactionType",
  "vnp_TransactionStatus", "vnp_OrderInfo", "vnp_PromotionCode", "vnp_PromotionAmount",
] as const;

export type VNPayConfig = { terminal: string; secret: string; origin: string };
export type VNPayResult = {
  reference: string;
  orderId: string;
  amount: string;
  transaction: string;
  code: string;
  status: "pending" | "paid" | "failed" | "review";
  paidAt: number;
};

export function vnPayConfig(env = process.env): VNPayConfig | null {
  if (!demoPaymentsEnabled(env) || env.NEXT_PUBLIC_KUMHOGO_MOUNT_DEMO !== "1") return null;
  const { VNPAY_TMN_CODE: terminal, VNPAY_HASH_SECRET: secret } = env;
  const origin = env.VNPAY_ORIGIN ?? "https://kumho-smartops.vercel.app";
  if (!terminal || !/^[A-Za-z0-9]{8}$/u.test(terminal) || !secret || !/^[\x21-\x7e]{16,128}$/u.test(secret)
      || !origin.startsWith("https://") || URL.parse(origin)?.origin !== origin) return null;
  return { terminal, secret, origin };
}

function sign(value: string, secret: string) {
  return createHmac("sha512", secret).update(value).digest("hex");
}

function authentic(value: string, signature: string, config: VNPayConfig) {
  return /^[\da-f]{128}$/iu.test(signature)
    && timingSafeEqual(Buffer.from(sign(value, config.secret), "hex"), Buffer.from(signature, "hex"));
}

function formFields(input: URLSearchParams) {
  const fields = new URLSearchParams([...input].filter(([key]) => key.startsWith("vnp_")
    && key !== "vnp_SecureHash" && key !== "vnp_SecureHashType"));
  fields.sort();
  return fields;
}

export function vnPayDate(date: Date) {
  const vietnamTime = new Date(date.getTime() + 7 * 60 * 60_000);
  return vietnamTime.toISOString().slice(0, 19).replace(/\D/gu, "");
}

function parseVNPayDate(value: string) {
  const parts = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/u.exec(value);
  if (!parts) return NaN;
  const [, year, month, day, hour, minute, second] = parts;
  const time = Date.parse(`${year}-${month}-${day}T${hour}:${minute}:${second}+07:00`);
  return Number.isFinite(time) && vnPayDate(new Date(time)) === value ? time : NaN;
}

export function vnPayCheckoutUrl(config: VNPayConfig, payment: {
  reference: string; orderId: string; amount: string; ip: string; locale: "vn" | "en"; createdAt: Date; expiresAt: Date;
}) {
  const fields = formFields(new URLSearchParams({
    vnp_Version: "2.1.0",
    vnp_Command: "pay",
    vnp_TmnCode: config.terminal,
    vnp_Amount: `${payment.amount}00`,
    vnp_CurrCode: "VND",
    vnp_TxnRef: payment.reference,
    vnp_OrderInfo: orderPrefix + payment.orderId,
    vnp_OrderType: "other",
    vnp_Locale: payment.locale,
    vnp_ReturnUrl: `${config.origin}${BOOKING_DEMO_PATH}/api/customer/payments/vnpay/return`,
    vnp_IpAddr: payment.ip,
    vnp_CreateDate: vnPayDate(payment.createdAt),
    vnp_ExpireDate: vnPayDate(payment.expiresAt),
  }));
  fields.set("vnp_SecureHash", sign(fields.toString(), config.secret));
  return `${gateway}/paymentv2/vpcpay.html?${fields}`;
}

function resultFields(get: (key: string) => string, viaQuery: boolean): VNPayResult | null {
  const reference = get("vnp_TxnRef");
  const amount = get("vnp_Amount");
  const info = get("vnp_OrderInfo");
  const orderId = info.slice(orderPrefix.length);
  const code = get("vnp_ResponseCode");
  const transactionStatus = get("vnp_TransactionStatus");
  const transaction = get("vnp_TransactionNo");
  const paidAt = parseVNPayDate(get("vnp_PayDate"));
  if (!/^[A-F0-9]{32}$/u.test(reference) || !/^[1-9]\d{0,9}00$/u.test(amount) ||
      !info.startsWith(orderPrefix) || !ORDER_CODE.test(orderId) ||
      !/^\d{2}$/u.test(code) || !/^\d{2}$/u.test(transactionStatus)) return null;

  const status = code === "07" || ["04", "07"].includes(transactionStatus) ? "review"
    : code === "00" && transactionStatus === "00" ? "paid"
      : transactionStatus === "01" && (code === "00" || viaQuery) ? "pending"
        : "failed";
  if (status === "paid" && (!/^[1-9]\d{0,14}$/u.test(transaction) || !Number.isFinite(paidAt))) return null;
  return { reference, orderId, amount, transaction, code: viaQuery && transactionStatus !== "00" ? transactionStatus : code, status, paidAt };
}

export function vnPayCallback(params: URLSearchParams, config: VNPayConfig) {
  const keys = [...params.keys()];
  if (new Set(keys).size !== keys.length || params.get("vnp_TmnCode") !== config.terminal
      || !authentic(formFields(params).toString(), params.get("vnp_SecureHash") ?? "", config)) return null;
  return resultFields((key) => params.get(key) ?? "", false);
}

export async function queryVNPay(config: VNPayConfig, attempt: { reference: string; orderId: string; createdAt: Date; ip: string }) {
  const request = {
    vnp_RequestId: randomBytes(16).toString("hex"),
    vnp_Version: "2.1.0",
    vnp_Command: "querydr",
    vnp_TmnCode: config.terminal,
    vnp_TxnRef: attempt.reference,
    vnp_TransactionDate: vnPayDate(attempt.createdAt),
    vnp_CreateDate: vnPayDate(new Date()),
    vnp_IpAddr: attempt.ip,
    vnp_OrderInfo: orderPrefix + attempt.orderId,
  };
  const response = await fetch(`${gateway}/merchant_webapi/api/transaction`, {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8_000),
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...request, vnp_SecureHash: sign(Object.values(request).join("|"), config.secret) }),
  });
  if (!response.ok) throw new Error("VNPay query failed");
  const data: unknown = await response.json();
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const fields = data as Record<string, unknown>;
  const get = (key: string) => typeof fields[key] === "string" || typeof fields[key] === "number" ? String(fields[key]) : "";
  if (!authentic(responseFields.map(get).join("|"), get("vnp_SecureHash"), config) ||
      get("vnp_Command") !== "querydr" || get("vnp_TmnCode") !== config.terminal ||
      get("vnp_TxnRef") !== attempt.reference) return null;
  if (get("vnp_ResponseCode") === "91") return "not-found";
  if (get("vnp_ResponseCode") !== "00" || get("vnp_TransactionType") !== "01") return null;
  return resultFields(get, true);
}
