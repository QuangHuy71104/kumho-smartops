import "server-only";

import { cache } from "react";
import { avatarPath, type PassengerProfile, type ProfileFields, type ProfileGender } from "../../../app/(public)/_lib/account-profile.ts";
import { ApplicationError } from "../../../modules/shared/application/errors.ts";
import type { MapPoint } from "../../passenger-contact.ts";
import { getWorkspacePool } from "./workspace-pool.ts";
import { lockCustomerRegistry, syncGoogleCustomer } from "./customer-identity.ts";

type ProfileRow = {
  preferred_name: string | null;
  phone: string | null;
  gender: ProfileGender | null;
  birth_date: string | null;
  address: string | null;
  address_point: MapPoint | null;
  checkout_profile_confirmed: boolean;
  occupation: string | null;
  avatar_revision: string | null;
};

export const readPassengerProfile = cache(async (userId: string, accountName: string): Promise<PassengerProfile | null> => {
  const result = await getWorkspacePool().query<ProfileRow>(
    `SELECT preferred_name, phone, gender, to_char(birth_date, 'YYYY-MM-DD') AS birth_date, address, address_point, occupation,
            checkout_profile_confirmed,
            CASE WHEN avatar_webp IS NOT NULL THEN updated_at::text END AS avatar_revision
       FROM public.app_user_profiles WHERE auth_user_id = $1`,
    [userId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    name: row.preferred_name ?? accountName,
    phone: row.phone ?? "",
    gender: row.gender ?? "",
    birthDate: row.birth_date ?? "",
    address: row.address ?? "",
    addressPoint: row.address_point,
    checkoutConfirmed: row.checkout_profile_confirmed,
    occupation: row.occupation ?? "",
    avatarUrl: row.avatar_revision ? `${avatarPath}?v=${encodeURIComponent(row.avatar_revision)}` : null,
  };
});

export async function updatePassengerProfile(userId: string, fields: ProfileFields, avatar: Buffer | null) {
  const client = await getWorkspacePool().connect();
  try {
    await client.query("BEGIN");
    await lockCustomerRegistry(client);
    await syncGoogleCustomer(client, userId, fields);
    const result = await client.query(
      `UPDATE public.app_user_profiles
          SET preferred_name = $2, phone = $3, gender = $4, birth_date = $5,
              address = $6, occupation = $7, avatar_webp = COALESCE($8, avatar_webp), address_point = $9,
              checkout_profile_confirmed = true, updated_at = now()
        WHERE auth_user_id = $1`,
      [userId, fields.name, fields.phone, fields.gender || null, fields.birthDate || null,
        fields.address || null, fields.occupation || null, avatar, fields.addressPoint],
    );
    if (!result.rowCount) throw new ApplicationError("NOT_FOUND", "Không tìm thấy hồ sơ tài khoản.");
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function confirmLinkedBookingProfile(userId: string) {
  await getWorkspacePool().query(
    "UPDATE public.app_user_profiles SET checkout_profile_confirmed = true WHERE auth_user_id = $1",
    [userId],
  );
}

export async function readPassengerAvatar(userId: string) {
  const result = await getWorkspacePool().query<{ avatar_webp: Buffer | null }>(
    "SELECT avatar_webp FROM public.app_user_profiles WHERE auth_user_id = $1",
    [userId],
  );
  return result.rows[0]?.avatar_webp ?? null;
}
