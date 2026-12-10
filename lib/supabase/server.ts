import "server-only";

import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";
import { bookingBasePath } from "../booking-demo-path.ts";
import { getWorkspacePool } from "../server/db/workspace-pool.ts";
import { isOnlineGoogleEmail, ONLINE_GOOGLE_SESSION_COOKIE } from "../server/payments/vnpay-google-session.ts";
import { ApplicationError } from "../../modules/shared/application/errors.ts";
import { getSupabasePublicConfig } from "./config.ts";

export type AppUserRole = "customer" | "manager";

export type AppUser = {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  role: AppUserRole;
  isGuest?: boolean;
  isLinkedGoogle?: boolean;
  isGoogle?: boolean;
};

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const config = getSupabasePublicConfig();
  if (!config) return null;

  return createServerClient(config.url, config.publishableKey, {
    cookieOptions: { path: bookingBasePath || "/" },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components cannot write cookies; proxy.ts performs token refreshes.
        }
      },
    },
  });
}

export async function profileRole(user: Pick<User, "id">): Promise<AppUserRole> {
  const result = await getWorkspacePool().query(
    "SELECT role FROM public.app_user_profiles WHERE auth_user_id = $1",
    [user.id],
  );
  const storedRole = result.rows[0]?.role;
  return storedRole === "manager" || storedRole === "admin" ? "manager" : "customer";
}

export const getCurrentAppUser = cache(async (): Promise<AppUser | null> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;

  const metadata = data.user.user_metadata ?? {};
  const onlineGoogle = !!bookingBasePath && isOnlineGoogleEmail(data.user.email);
  if (onlineGoogle && (await cookies()).get(ONLINE_GOOGLE_SESSION_COOKIE)?.value !== data.user.id) return null;
  const fullName = data.user.is_anonymous && metadata.full_name === "Khách dùng thử" ? "Khách hàng" : metadata.full_name;
  const email = onlineGoogle ? metadata.contact_email : data.user.email;
  return {
    id: data.user.id,
    email: typeof email === "string" ? email : "",
    displayName: typeof fullName === "string"
      ? fullName
      : typeof metadata.name === "string" ? metadata.name : data.user.email?.split("@")[0] ?? "Khách hàng",
    avatarUrl: typeof metadata.avatar_url === "string" ? metadata.avatar_url : null,
    role: await profileRole(data.user),
    isGuest: data.user.is_anonymous,
    isLinkedGoogle: onlineGoogle,
    isGoogle: data.user.app_metadata.provider === "google" || !!data.user.identities?.some(({ provider }) => provider === "google"),
  };
});

export async function requireManager() {
  const user = await getCurrentAppUser();
  if (!user) throw new ApplicationError("AUTHENTICATION_REQUIRED", "Vui lòng đăng nhập tài khoản quản lý.");
  if (user.role !== "manager") throw new ApplicationError("FORBIDDEN", "Tài khoản chưa được cấp quyền quản lý.");
  return user;
}
