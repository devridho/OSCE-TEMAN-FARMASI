import { z } from "zod";
import { createHttpError } from "../utils/httpError.js";

const isoDateString = z
  .string({ required_error: "Tanggal pelaksanaan wajib dipilih." })
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid (YYYY-MM-DD).")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Tanggal pelaksanaan tidak valid.");

const createExamSchema = z.object({
  nama: z
    .string({ required_error: "Nama ujian wajib diisi." })
    .trim()
    .min(5, "Nama ujian minimal 5 karakter.")
    .max(120, "Nama ujian maksimal 120 karakter."),
  tanggal: isoDateString,
  jumlahStation: z.coerce
    .number({ invalid_type_error: "Jumlah station harus berupa angka." })
    .int("Jumlah station harus bilangan bulat.")
    .min(1, "Jumlah station minimal 1.")
    .max(20, "Jumlah station maksimal 20.")
    .default(10),
  durasiStationDetik: z.coerce
    .number({ invalid_type_error: "Durasi per station harus berupa angka." })
    .int("Durasi per station harus bilangan bulat (detik).")
    .min(60, "Durasi per station minimal 60 detik.")
    .max(3600, "Durasi per station maksimal 3600 detik.")
    .default(600),
  autoPopulateStations: z.boolean().optional().default(false),
});

const listExamQuerySchema = z.object({
  q: z.string().trim().max(120, "Kata kunci pencarian maksimal 120 karakter.").optional().default(""),
  status: z
    .enum(["ALL", "DRAFT", "SIAP", "BERJALAN", "SELESAI"], {
      errorMap: () => ({ message: "Filter status harus ALL, DRAFT, SIAP, BERJALAN, atau SELESAI." }),
    })
    .optional()
    .default("ALL"),
});

/**
 * Validasi query GET /api/admin/exams (?q=nama&status=DRAFT|SIAP|BERJALAN|SELESAI|ALL).
 */
export function validateListExamQuery(query = {}) {
  const normalized = {
    q: typeof query.q === "string" ? query.q : undefined,
    status: typeof query.status === "string" ? query.status.trim().toUpperCase() || undefined : undefined,
  };
  const parsed = listExamQuerySchema.safeParse(normalized);
  if (!parsed.success) {
    throw createHttpError(
      400,
      "Parameter pencarian ujian tidak valid.",
      "INVALID_EXAM_QUERY",
      parsed.error.flatten().fieldErrors
    );
  }
  return parsed.data;
}

const examStatusSchema = z.object({
  status: z.enum(["DRAFT", "SIAP"], {
    errorMap: () => ({ message: "Status hanya dapat diubah menjadi DRAFT atau SIAP." }),
  }),
});

/**
 * Validasi body PATCH /api/admin/exams/:id/status ({ status: 'DRAFT' | 'SIAP' }).
 */
export function validateExamStatusPayload(body = {}) {
  const parsed = examStatusSchema.safeParse(body ?? {});
  if (!parsed.success) {
    throw createHttpError(
      400,
      "Status ujian tidak valid.",
      "INVALID_EXAM_STATUS",
      parsed.error.flatten().fieldErrors
    );
  }
  return parsed.data;
}

/**
 * Validasi body POST /api/admin/exams. Melempar HttpError 400 berisi fieldErrors per kolom.
 */
export function validateCreateExamPayload(body = {}) {
  const parsed = createExamSchema.safeParse(body ?? {});
  if (!parsed.success) {
    throw createHttpError(
      400,
      "Data ujian belum valid. Periksa kolom yang ditandai.",
      "INVALID_EXAM_PAYLOAD",
      parsed.error.flatten().fieldErrors
    );
  }
  return parsed.data;
}
