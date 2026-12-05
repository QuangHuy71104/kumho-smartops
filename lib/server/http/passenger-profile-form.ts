import "server-only";

import sharp from "sharp";
import { z } from "zod";
import { avatarTypes, genderOptions, MAX_AVATAR_BYTES } from "../../../app/(public)/_lib/account-profile.ts";
import { operatingDate } from "../../../app/_lib/operating-time.ts";
import { isTravelDate } from "../../../app/dat-ve/_lib/booking-search.ts";
import { ApplicationError } from "../../../modules/shared/application/errors.ts";

const maxRequestBytes = MAX_AVATAR_BYTES + 16 * 1024;
const uploadLimitMessage = "Ảnh đại diện phải có dung lượng tối đa 1 MB.";
const invalidImageMessage = "Hãy chọn ảnh JPEG hoặc PNG hợp lệ.";

const profileSchema = z.object({
  name: z.string().trim().min(2, "Họ và tên cần ít nhất 2 ký tự.").max(100, "Họ và tên quá dài."),
  phone: z.string().trim().max(32, "Số điện thoại không hợp lệ.").refine(
    (value) => !value || (/^\+?[\d ().-]+$/u.test(value) && /^\d{7,15}$/u.test(value.replace(/\D/gu, ""))),
    "Số điện thoại không hợp lệ.",
  ),
  gender: z.enum(["", ...genderOptions], { error: "Giới tính không hợp lệ." }),
  birthDate: z.string().refine((value) => !value || (isTravelDate(value) && value >= "0001-01-01" && value <= operatingDate()),
    "Ngày sinh phải là ngày hợp lệ và không ở tương lai."),
  address: z.string().trim().max(300, "Địa chỉ quá dài."),
  occupation: z.string().trim().max(100, "Nghề nghiệp quá dài."),
});

async function boundedForm(request: Request) {
  const contentType = request.headers.get("content-type");
  if (contentType?.split(";", 1)[0].trim().toLowerCase() !== "multipart/form-data" || !request.body) {
    throw new ApplicationError("BAD_REQUEST", "Biểu mẫu hồ sơ không hợp lệ.");
  }
  if (Number(request.headers.get("content-length")) > maxRequestBytes) {
    throw new ApplicationError("VALIDATION_FAILED", uploadLimitMessage);
  }
  let total = 0;
  const body = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      total += chunk.byteLength;
      if (total > maxRequestBytes) throw new Error("Profile body limit exceeded");
      controller.enqueue(chunk);
    },
  }));
  try {
    return await new Response(body, { headers: { "content-type": contentType } }).formData();
  } catch {
    throw new ApplicationError("VALIDATION_FAILED", total > maxRequestBytes ? uploadLimitMessage : "Biểu mẫu hồ sơ không hợp lệ.");
  }
}

async function decodeAvatar(file: FormDataEntryValue | null) {
  if (file === null || (file instanceof File && !file.name && file.size === 0)) return null;
  if (!(file instanceof File) || !file.size || !avatarTypes.includes(file.type)) {
    throw new ApplicationError("VALIDATION_FAILED", invalidImageMessage);
  }
  if (file.size > MAX_AVATAR_BYTES) throw new ApplicationError("VALIDATION_FAILED", uploadLimitMessage);
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 32_000_000 });
    const { format } = await image.metadata();
    if (format !== "jpeg" && format !== "png") throw new Error("Unsupported image format");
    return await image.rotate().resize(320, 320, { fit: "cover", withoutEnlargement: true }).webp({ quality: 84 }).toBuffer();
  } catch {
    throw new ApplicationError("VALIDATION_FAILED", invalidImageMessage);
  }
}

export async function readPassengerProfileForm(request: Request) {
  const form = await boundedForm(request);
  const fields = Object.fromEntries(Object.keys(profileSchema.shape).map((key) => [key, form.get(key) ?? ""]));
  const parsed = profileSchema.safeParse(fields);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new ApplicationError("VALIDATION_FAILED", issue?.code === "invalid_type" ? "Biểu mẫu hồ sơ không hợp lệ." : issue?.message ?? "Biểu mẫu hồ sơ không hợp lệ.");
  }
  return { fields: parsed.data, avatar: await decodeAvatar(form.get("avatar")) };
}
