import { z } from "zod";
import { createHttpError } from "../utils/httpError.js";

/**
 * Validasi API admin kelola akun — aturan sama dengan form Akun Pengguna di frontend
 * (features/admin/mockAdminUsers.js: validateUserForm / normalizeUserQuery).
 */

export const USER_ROLES = ["ADMIN", "PENGAWAS", "PESERTA"];
export const NOMOR_PESERTA_PATTERN = /^OSCE-\d{4}-\d{4}$/;
export const KODE_PENGAWAS_PATTERN = /^PGW-\d{3}$/;
export const USER_PAGE_SIZE = 10;
export const MAX_USER_PAGE_SIZE = 50;

const nama = z
  .string({ required_error: "Nama lengkap wajib diisi.", invalid_type_error: "Nama lengkap wajib diisi." })
  .transform((v) => v.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(1, "Nama lengkap wajib diisi.").min(3, "Nama minimal 3 karakter.").max(100, "Nama maksimal 100 karakter."));

const email = z
  .string({ required_error: "Email wajib diisi.", invalid_type_error: "Email wajib diisi." })
  .trim()
  .toLowerCase()
  .min(1, "Email wajib diisi.")
  .max(120, "Email maksimal 120 karakter.")
  .email("Format email tidak valid (contoh: nama@osce.id).");

const role = z.enum(USER_ROLES, { errorMap: () => ({ message: "Pilih peran akun." }) });

const optionalCode = z
  .union([z.string(), z.null()])
  .optional()
  .transform((v) => (typeof v === "string" && v.trim() ? v.trim().toUpperCase() : null));

const password = z
  .string({ required_error: "Kata sandi awal wajib diisi.", invalid_type_error: "Kata sandi awal wajib diisi." })
  .min(1, "Kata sandi awal wajib diisi.")
  .max(128, "Kata sandi maksimal 128 karakter.")
  .refine((v) => v.length >= 8 && /[A-Za-z]/.test(v) && /\d/.test(v), "Kata sandi minimal 8 karakter dan memuat huruf serta angka.");

const isActive = z.boolean({ invalid_type_error: "Status aktif harus true atau false." });

/** Nomor peserta wajib untuk PESERTA, kode pengawas wajib untuk PENGAWAS; selain itu dikosongkan. */
function checkRoleCodes(data, ctx) {
  if (data.role === "PESERTA") {
    if (!data.nomorPeserta) ctx.addIssue({ code: "custom", path: ["nomorPeserta"], message: "Nomor peserta wajib diisi untuk akun Peserta." });
    else if (!NOMOR_PESERTA_PATTERN.test(data.nomorPeserta))
      ctx.addIssue({ code: "custom", path: ["nomorPeserta"], message: "Format nomor peserta: OSCE-TTTT-NNNN (contoh OSCE-2026-0150)." });
  }
  if (data.role === "PENGAWAS") {
    if (!data.kodePengawas) ctx.addIssue({ code: "custom", path: ["kodePengawas"], message: "Kode pengawas wajib diisi untuk akun Pengawas." });
    else if (!KODE_PENGAWAS_PATTERN.test(data.kodePengawas))
      ctx.addIssue({ code: "custom", path: ["kodePengawas"], message: "Format kode pengawas: PGW-NNN (contoh PGW-006)." });
  }
}

function normalizeCodes(data) {
  return {
    ...data,
    nomorPeserta: data.role === "PESERTA" ? data.nomorPeserta : null,
    kodePengawas: data.role === "PENGAWAS" ? data.kodePengawas : null,
  };
}

const createUserSchema = z
  .object({ nama, email, role, nomorPeserta: optionalCode, kodePengawas: optionalCode, password, isActive: isActive.optional().default(true) })
  .strip()
  .superRefine(checkRoleCodes)
  .transform(normalizeCodes);

function firstMessages(error) {
  return Object.fromEntries(Object.entries(error.flatten().fieldErrors).map(([key, messages]) => [key, messages?.[0]]));
}

function invalid(message, error) {
  return createHttpError(400, message, "VALIDATION_ERROR", { fieldErrors: firstMessages(error) });
}

/** Body POST /api/admin/users. Field yang tidak dikenal (mis. passwordHash, tokenVersion) dibuang. */
export function validateCreateUserPayload(body) {
  const parsed = createUserSchema.safeParse(body ?? {});
  if (!parsed.success) throw invalid("Data akun tidak valid. Periksa isian yang ditandai.", parsed.error);
  return parsed.data;
}

const updateUserSchema = z
  .object({ nama, email, role, nomorPeserta: optionalCode, kodePengawas: optionalCode, isActive })
  .partial()
  .strip();

/**
 * Body PATCH /api/admin/users/:id — sebagian field boleh dikirim; digabung dengan data lama lalu
 * divalidasi ulang secara utuh agar aturan peran tetap konsisten. Kata sandi TIDAK diubah di sini.
 */
export function validateUpdateUserPayload(body, existing) {
  if (body && typeof body === "object" && ("password" in body || "passwordHash" in body)) {
    throw createHttpError(400, "Kata sandi tidak dapat diubah lewat endpoint ini.", "VALIDATION_ERROR", {
      fieldErrors: { password: "Gunakan fitur reset kata sandi." },
    });
  }
  const parsed = updateUserSchema.safeParse(body ?? {});
  if (!parsed.success) throw invalid("Data akun tidak valid. Periksa isian yang ditandai.", parsed.error);
  const provided = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
  if (Object.keys(provided).length === 0) {
    throw createHttpError(400, "Tidak ada perubahan yang dikirim.", "VALIDATION_ERROR", { fieldErrors: {} });
  }

  const merged = {
    nama: existing.nama,
    email: existing.email,
    role: existing.role,
    nomorPeserta: existing.nomorPeserta,
    kodePengawas: existing.kodePengawas,
    isActive: existing.isActive,
    ...provided,
  };
  const recheck = z
    .object({ nama: z.string(), email: z.string(), role, nomorPeserta: z.string().nullable(), kodePengawas: z.string().nullable(), isActive: z.boolean() })
    .superRefine(checkRoleCodes)
    .safeParse(merged);
  if (!recheck.success) throw invalid("Data akun tidak valid. Periksa isian yang ditandai.", recheck.error);
  return normalizeCodes(recheck.data);
}

/** Query GET /api/admin/users (nilai tak dikenal jatuh ke bawaan, seperti di frontend). */
export function validateListUserQuery(query = {}) {
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const roleValue = typeof query.role === "string" ? query.role.trim().toUpperCase() : "";
  const statusValue = typeof query.status === "string" ? query.status.trim().toUpperCase() : "";
  const pageRaw = Number.parseInt(query.page, 10);
  const sizeRaw = Number.parseInt(query.pageSize, 10);
  return {
    q,
    role: USER_ROLES.includes(roleValue) ? roleValue : null,
    status: ["AKTIF", "NONAKTIF"].includes(statusValue) ? statusValue : null,
    sort: query.sort === "terbaru" ? "terbaru" : "nama",
    page: Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1,
    pageSize: Number.isFinite(sizeRaw) && sizeRaw > 0 ? Math.min(sizeRaw, MAX_USER_PAGE_SIZE) : USER_PAGE_SIZE,
  };
}
