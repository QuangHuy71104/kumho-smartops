import { z } from "zod";
import { ApplicationError } from "../../../modules/shared/application/errors.ts";

export const text = (n = 160) => z.string().trim().min(1).max(n);
export const money = z
  .string()
  .regex(/^\d{1,11}$/)
  .transform(Number);
export const id = z.string().regex(/^\d{1,16}$/);
export function demand(
  ok: unknown,
  message = "Dữ liệu đã thay đổi hoặc thao tác không hợp lệ. Vui lòng tải lại.",
): asserts ok {
  if (!ok) throw new ApplicationError("INVALID_TRANSITION", message);
}
