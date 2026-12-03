import { z } from "zod";
import { createHttpError } from "../utils/httpError.js";

/** Pecah daftar nomor peserta dari teks bebas (koma, titik koma, spasi, baris baru) dan kapitalkan. */
export function parseParticipantNumbers(raw = "") {
  const list = Array.isArray(raw) ? raw : [raw];
  return list
    .flatMap((item) => String(item ?? "").split(/[\s,;]+/))
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean);
}

const registerSchema = z.object({
  userIds: z
    .array(z.string().trim().min(1).max(64), { invalid_type_error: "userIds harus berupa daftar ID akun." })
    .max(500, "Maksimal 500 akun per pendaftaran.")
    .optional()
    .default([]),
  nomorPeserta: z
    .array(z.string().max(40, "Nomor peserta maksimal 40 karakter."))
    .max(500, "Maksimal 500 nomor peserta per pendaftaran.")
    .optional()
    .default([]),
});

/**
 * Validasi body POST /api/admin/sessions/:id/participants.
 * `nomorPeserta` boleh berupa teks bebas atau array; hasilnya dinormalisasi menjadi array kapital.
 */
export function validateRegisterParticipantsPayload(body = {}) {
  const normalized = {
    userIds: body?.userIds,
    nomorPeserta:
      body?.nomorPeserta === undefined || body?.nomorPeserta === null
        ? undefined
        : parseParticipantNumbers(body.nomorPeserta),
  };
  const parsed = registerSchema.safeParse(normalized);
  if (!parsed.success) {
    throw createHttpError(
      400,
      "Data pendaftaran peserta tidak valid.",
      "INVALID_PARTICIPANT_PAYLOAD",
      parsed.error.flatten().fieldErrors
    );
  }
  if (parsed.data.userIds.length + parsed.data.nomorPeserta.length > 500) {
    throw createHttpError(400, "Maksimal 500 peserta per pendaftaran.", "INVALID_PARTICIPANT_PAYLOAD", {
      userIds: ["Maksimal 500 peserta per pendaftaran."],
    });
  }
  return parsed.data;
}

const directoryQuerySchema = z.object({
  q: z.string().trim().max(80, "Kata kunci pencarian maksimal 80 karakter.").optional().default(""),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
});

/** Validasi query GET /api/admin/participants/directory (?q=&limit=). */
export function validateDirectoryQuery(query = {}) {
  const parsed = directoryQuerySchema.safeParse({
    q: typeof query.q === "string" ? query.q : undefined,
    limit: query.limit,
  });
  if (!parsed.success) {
    throw createHttpError(
      400,
      "Parameter pencarian direktori tidak valid.",
      "INVALID_DIRECTORY_QUERY",
      parsed.error.flatten().fieldErrors
    );
  }
  return parsed.data;
}
