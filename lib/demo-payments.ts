export const DEMO_PAYMENT_CODE = /^[A-F0-9]{32}$/u;
export const DEMO_PAYMENT_MINUTES = 10;

export function demoPaymentsEnabled(env: NodeJS.ProcessEnv = process.env) {
  const ref = env.KUMHOGO_DEMO_PROJECT_REF;
  if (env.VERCEL_ENV !== "preview" || !ref || !/^[a-z]{20}$/u.test(ref)) return false;
  const database = URL.parse(env.DATABASE_URL ?? "");
  const auth = URL.parse(env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  if (!database || !["postgres:", "postgresql:"].includes(database.protocol) || auth?.origin !== `https://${ref}.supabase.co`) return false;
  return database.hostname === `db.${ref}.supabase.co`
    || (database.hostname.endsWith(".pooler.supabase.com") && database.username.endsWith(`.${ref}`));
}

export type DemoPayment = {
  orderId: string;
  amount: string;
  code: string;
  status: "pending" | "failed" | "paid" | "expired";
};
