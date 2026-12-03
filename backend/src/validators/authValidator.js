import { z } from "zod";
import { createHttpError } from "../utils/httpError.js";

/** Aturan sama dengan validasi form Masuk di frontend (features/auth/mockAuth.js). */
const loginSchema = z.object({
  email: z
    .string({ required_error: "Email wajib diisi.", invalid_type_error: "Email wajib diisi." })
    .trim()
    .toLowerCase()
    .min(1, "Email wajib diisi.")
    .max(120, "Email maksimal 120 karakter.")
    .email("Format email tidak valid (contoh: nama@osce.id)."),
  password: z
    .string({ required_error: "Kata sandi wajib diisi.", invalid_type_error: "Kata sandi wajib diisi." })
    .min(1, "Kata sandi wajib diisi.")
    .min(8, "Kata sandi minimal 8 karakter.")
    .max(128, "Kata sandi maksimal 128 karakter."),
});

/** Validasi body POST /api/auth/login -> { email (lowercase), password }. */
export function validateLoginPayload(body) {
  const parsed = loginSchema.safeParse(body ?? {});
  if (!parsed.success) {
    throw createHttpError(400, "Periksa kembali email dan kata sandi.", "VALIDATION_ERROR", {
      fieldErrors: Object.fromEntries(
        Object.entries(parsed.error.flatten().fieldErrors).map(([key, messages]) => [key, messages?.[0]])
      ),
    });
  }
  return parsed.data;
}
