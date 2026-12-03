import { z } from "zod";
import { createHttpError } from "../utils/httpError.js";

export const SESSION_STATUSES = ["TERJADWAL", "BERJALAN", "SELESAI", "DIBATALKAN"];

const dateTimeString = (requiredMessage) =>
  z
    .string({ required_error: requiredMessage, invalid_type_error: requiredMessage })
    .trim()
    .min(1, requiredMessage)
    .refine((value) => !Number.isNaN(new Date(value).getTime()), "Format tanggal & waktu tidak valid.");

const createSessionSchema = z
  .object({
    examId: z
      .string({ required_error: "Pilih paket ujian OSCE yang valid." })
      .trim()
      .min(1, "Pilih paket ujian OSCE yang valid.")
      .max(64, "ID paket ujian tidak valid."),
    namaSesi: z
      .string({ required_error: "Nama sesi/gelombang wajib diisi." })
      .trim()
      .min(1, "Nama sesi/gelombang wajib diisi.")
      .min(4, "Nama sesi minimal 4 karakter.")
      .max(80, "Nama sesi maksimal 80 karakter."),
    waktuMulai: dateTimeString("Waktu mulai sesi wajib diisi."),
    waktuSelesai: dateTimeString("Waktu selesai sesi wajib diisi."),
    durasiRotasiDetik: z.coerce
      .number({ invalid_type_error: "Durasi rotasi per station harus berupa angka." })
      .int("Durasi rotasi per station harus antara 60 hingga 3600 detik.")
      .min(60, "Durasi rotasi per station harus antara 60 hingga 3600 detik.")
      .max(3600, "Durasi rotasi per station harus antara 60 hingga 3600 detik.")
      .default(600),
    kapasitasMaksimal: z.coerce
      .number({ invalid_type_error: "Kapasitas maksimal harus berupa angka." })
      .int("Kapasitas maksimal sesi harus antara 1 sampai 500 peserta.")
      .min(1, "Kapasitas maksimal sesi harus antara 1 sampai 500 peserta.")
      .max(500, "Kapasitas maksimal sesi harus antara 1 sampai 500 peserta.")
      .default(500),
    status: z
      .string()
      .trim()
      .optional()
      .default("TERJADWAL")
      .refine((value) => value === "TERJADWAL", "Status awal sesi baru hanya dapat berupa Terjadwal."),
  })
  .superRefine((value, ctx) => {
    const start = new Date(value.waktuMulai).getTime();
    const end = new Date(value.waktuSelesai).getTime();
    if (!Number.isNaN(start) && !Number.isNaN(end) && end <= start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["waktuSelesai"],
        message: "Waktu selesai harus lebih akhir daripada waktu mulai.",
      });
    }
  });

const listSessionQuerySchema = z.object({
  q: z.string().trim().max(80, "Kata kunci pencarian maksimal 80 karakter.").optional().default(""),
  examId: z.string().trim().max(64, "ID paket ujian tidak valid.").optional().default(""),
  status: z
    .enum(["ALL", ...SESSION_STATUSES], {
      errorMap: () => ({
        message: "Filter status harus ALL, TERJADWAL, BERJALAN, SELESAI, atau DIBATALKAN.",
      }),
    })
    .optional()
    .default("ALL"),
});

/**
 * Validasi body POST /api/admin/sessions (kontrak sama dengan form "Buat Sesi Gelombang").
 * Mengembalikan payload ternormalisasi dengan `mulaiAt`/`selesaiAt` bertipe Date.
 */
export function validateCreateSessionPayload(body = {}) {
  const parsed = createSessionSchema.safeParse(body ?? {});
  if (!parsed.success) {
    throw createHttpError(
      400,
      "Form sesi gelombang belum valid. Periksa kolom yang ditandai.",
      "INVALID_SESSION_PAYLOAD",
      parsed.error.flatten().fieldErrors
    );
  }
  return {
    ...parsed.data,
    mulaiAt: new Date(parsed.data.waktuMulai),
    selesaiAt: new Date(parsed.data.waktuSelesai),
  };
}

/**
 * Validasi query GET /api/admin/sessions (?q=&examId=&status=ALL|TERJADWAL|BERJALAN|SELESAI|DIBATALKAN).
 */
export function validateListSessionQuery(query = {}) {
  const normalized = {
    q: typeof query.q === "string" ? query.q : undefined,
    examId: typeof query.examId === "string" ? query.examId : undefined,
    status: typeof query.status === "string" ? query.status.trim().toUpperCase() || undefined : undefined,
  };
  const parsed = listSessionQuerySchema.safeParse(normalized);
  if (!parsed.success) {
    throw createHttpError(
      400,
      "Parameter pencarian sesi tidak valid.",
      "INVALID_SESSION_QUERY",
      parsed.error.flatten().fieldErrors
    );
  }
  return parsed.data;
}
