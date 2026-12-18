import "server-only";

import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { isStaffRole, staffCan, storedAppRole, type AppUserRole, type StaffPermission } from "../staff-access.ts";
import { cookies } from "next/headers";
import { cache } from "react";
import { bookingBasePath } from "../booking-demo-path.ts";
import { getWorkspacePool } from "../server/db/workspace-pool.ts";
import { isOnlineGoogleEmail, ONLINE_GOOGLE_SESSION_COOKIE } from "../server/payments/vnpay-google-session.ts";
import { ApplicationError } from "../../modules/shared/application/errors.ts";
import { getSupabasePublicConfig } from "./config.ts";

export type { AppUserRole } from "../staff-access.ts";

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
  if (bookingBasePath) return "customer";
  const result = await getWorkspacePool().query(
    `SELECT p.role FROM public.app_user_profiles p LEFT JOIN public.staff_members m ON p.auth_user_id=m.user_id
       WHERE p.auth_user_id=$1 AND (p.role='manager' OR (m.enabled AND EXISTS(SELECT FROM public.branches b WHERE b.id=m.branch_id AND b.status='active')))`,
    [user.id],
  );
  return storedAppRole(result.rows[0]?.role);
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

export async function requireStaffPage(permission: StaffPermission) {
  const user = await getCurrentAppUser();
  if (!user || !isStaffRole(user.role)) redirect("/quan-tri/dang-nhap");
  if (!staffCan(user.role, permission)) redirect("/quan-tri?loi=phan-quyen");
  return { ...user, role: user.role };
}

// Without an explicit permission the caller is restricted to the general manager.
export async function requireManager(permission?: StaffPermission) {
  const user = await getCurrentAppUser();
  if (!user) throw new ApplicationError("AUTHENTICATION_REQUIRED", "Vui lòng đăng nhập tài khoản quản lý.");
  if (permission === undefined ? user.role !== "manager" : !staffCan(user.role, permission)) {
    throw new ApplicationError("FORBIDDEN", "Tài khoản không có quyền thực hiện thao tác này.");
  }
  return user;
}
