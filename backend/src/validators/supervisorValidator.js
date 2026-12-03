import { z } from "zod";
import { createHttpError } from "../utils/httpError.js";
import { parseParticipantNumbers } from "./participantValidator.js";

const assignSchema = z.object({
  userIds: z
    .array(z.string().trim().min(1).max(64), { invalid_type_error: "userIds harus berupa daftar ID akun." })
    .max(50, "Maksimal 50 pengawas per penugasan.")
    .optional()
    .default([]),
  kodePengawas: z
    .array(z.string().max(20, "Kode pengawas maksimal 20 karakter."))
    .max(50, "Maksimal 50 kode pengawas per penugasan.")
    .optional()
    .default([]),
});

/**
 * Validasi body POST /api/admin/sessions/:id/supervisors  { userIds?, kodePengawas? }.
 * `kodePengawas` boleh teks bebas (pisah koma/spasi/baris) atau array; dinormalisasi kapital.
 */
export function validateAssignSupervisorsPayload(body = {}) {
  const parsed = assignSchema.safeParse({
    userIds: body?.userIds,
    kodePengawas:
      body?.kodePengawas === undefined || body?.kodePengawas === null
        ? undefined
        : parseParticipantNumbers(body.kodePengawas),
  });
  if (!parsed.success) {
    throw createHttpError(
      400,
      "Data penugasan pengawas tidak valid.",
      "INVALID_SUPERVISOR_PAYLOAD",
      parsed.error.flatten().fieldErrors
    );
  }
  return parsed.data;
}
