import { z } from "zod";
import { createHttpError } from "../utils/httpError.js";

const stationIdentitySchema = z.object({
  urutan: z.coerce
    .number({ invalid_type_error: "Urutan station harus berupa angka." })
    .int("Urutan station harus bilangan bulat.")
    .min(1, "Urutan station minimal 1."),
  nama: z
    .string({ required_error: "Nama station wajib diisi." })
    .trim()
    .min(4, "Nama station minimal 4 karakter.")
    .max(100, "Nama station maksimal 100 karakter."),
  deskripsi: z
    .string({ required_error: "Deskripsi kompetensi station wajib diisi." })
    .trim()
    .min(10, "Deskripsi station minimal 10 karakter.")
    .max(300, "Deskripsi station maksimal 300 karakter."),
  isActive: z.boolean().optional().default(true),
});

const reorderSchema = z.union([
  z.object({
    orderedIds: z
      .array(z.string().trim().min(1), { invalid_type_error: "orderedIds harus berupa array id station." })
      .min(1, "orderedIds minimal berisi satu station."),
  }),
  z.object({
    stationId: z.string({ required_error: "stationId wajib diisi." }).trim().min(1),
    direction: z.enum(["up", "down"], {
      errorMap: () => ({ message: "direction harus 'up' atau 'down'." }),
    }),
  }),
]);

const scenarioAssignmentSchema = z.object({
  skenarioPath: z
    .string({ required_error: "Path skenario simulasi wajib diisi." })
    .trim()
    .min(1, "Path skenario simulasi wajib diisi.")
    .max(300, "Path skenario maksimal 300 karakter.")
    .regex(
      /^(\/simulations\/[a-zA-Z0-9/_-]+|https:\/\/[^\s]+)$/,
      "Path skenario harus diawali '/simulations/...' atau URL 'https://...' yang valid."
    ),
  versiSkenario: z
    .string({ required_error: "Versi skenario wajib diisi." })
    .trim()
    .regex(/^\d+\.\d+\.\d+$/, "Gunakan format semver tiga angka, misalnya 1.0.0 atau 1.2.1."),
});

function throwInvalid(message, code, error) {
  const flattened = error.flatten();
  throw createHttpError(400, message, code, {
    ...flattened.fieldErrors,
    ...(flattened.formErrors.length ? { _form: flattened.formErrors } : {}),
  });
}

/**
 * Validasi identitas station (POST/PUT /api/admin/exams/:id/stations[/:stationId]).
 * Batas atas `urutan` bergantung pada jumlahStation ujian sehingga dicek di service.
 */
export function validateStationIdentityPayload(body = {}) {
  const parsed = stationIdentitySchema.safeParse(body ?? {});
  if (!parsed.success) {
    throwInvalid("Identitas station belum valid.", "INVALID_STATION_PAYLOAD", parsed.error);
  }
  return parsed.data;
}

/**
 * Validasi penetapan skenario 3D (PUT /api/admin/exams/:id/stations/:stationId/scenario).
 */
export function validateScenarioAssignmentPayload(body = {}) {
  const parsed = scenarioAssignmentSchema.safeParse(body ?? {});
  if (!parsed.success) {
    throwInvalid("Konfigurasi skenario simulasi belum valid.", "INVALID_SCENARIO_PAYLOAD", parsed.error);
  }
  return parsed.data;
}

/**
 * Validasi body pengurutan: { orderedIds: [...] } atau { stationId, direction: 'up'|'down' }.
 */
export function validateStationReorderPayload(body = {}) {
  const parsed = reorderSchema.safeParse(body ?? {});
  if (!parsed.success) {
    throwInvalid(
      "Data pengurutan station tidak valid. Kirim orderedIds atau stationId + direction.",
      "INVALID_STATION_ORDER",
      parsed.error
    );
  }
  return parsed.data;
}
