import "server-only";

import { cache } from "react";
import { avatarPath, type PassengerProfile, type ProfileFields, type ProfileGender } from "../../../app/(public)/_lib/account-profile.ts";
import { ApplicationError } from "../../../modules/shared/application/errors.ts";
import { getWorkspacePool } from "./workspace-pool.ts";

type ProfileRow = {
  preferred_name: string | null;
  phone: string | null;
  gender: ProfileGender | null;
  birth_date: string | null;
  address: string | null;
  occupation: string | null;
  avatar_revision: string | null;
};

export const readPassengerProfile = cache(async (userId: string, accountName: string): Promise<PassengerProfile | null> => {
  const result = await getWorkspacePool().query<ProfileRow>(
    `SELECT preferred_name, phone, gender, to_char(birth_date, 'YYYY-MM-DD') AS birth_date, address, occupation,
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
    occupation: row.occupation ?? "",
    avatarUrl: row.avatar_revision ? `${avatarPath}?v=${encodeURIComponent(row.avatar_revision)}` : null,
  };
});

export async function updatePassengerProfile(userId: string, fields: ProfileFields, avatar: Buffer | null) {
  const result = await getWorkspacePool().query(
    `UPDATE public.app_user_profiles
        SET preferred_name = $2, phone = $3, gender = $4, birth_date = $5,
            address = $6, occupation = $7, avatar_webp = COALESCE($8, avatar_webp),
            updated_at = now()
      WHERE auth_user_id = $1`,
    [userId, fields.name, fields.phone || null, fields.gender || null, fields.birthDate || null,
      fields.address || null, fields.occupation || null, avatar],
  );
  if (!result.rowCount) throw new ApplicationError("NOT_FOUND", "Không tìm thấy hồ sơ tài khoản.");
}

export async function readPassengerAvatar(userId: string) {
  const result = await getWorkspacePool().query<{ avatar_webp: Buffer | null }>(
    "SELECT avatar_webp FROM public.app_user_profiles WHERE auth_user_id = $1",
    [userId],
  );
  return result.rows[0]?.avatar_webp ?? null;
}
