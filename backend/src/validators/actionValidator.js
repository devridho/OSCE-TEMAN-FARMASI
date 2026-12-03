import { z } from "zod";
import { createHttpError } from "../utils/httpError.js";

const MAX_PAYLOAD_BYTES = 16 * 1024; // 16 KB batas ukuran payload tindakan (PRD Bagian 5)

const actionBodySchema = z.object({
  tipeAksi: z
    .string({ required_error: "tipeAksi wajib diisi." })
    .trim()
    .min(2, "tipeAksi minimal 2 karakter.")
    .max(80, "tipeAksi maksimal 80 karakter.")
    .regex(/^[A-Za-z0-9_:-]+$/, "tipeAksi hanya boleh berisi huruf, angka, '_', ':', atau '-'."),
  payload: z.record(z.any()).optional().default({}),
  clientTimestamp: z
    .string({ required_error: "clientTimestamp wajib diisi." })
    .refine((val) => !Number.isNaN(Date.parse(val)), "clientTimestamp harus berformat ISO datetime yang sah."),
  idempotencyKey: z
    .string({ required_error: "idempotencyKey wajib diisi." })
    .trim()
    .min(8, "idempotencyKey minimal 8 karakter.")
    .max(128, "idempotencyKey maksimal 128 karakter."),
});

export function validateActionSubmission(body = {}, headerIdempotencyKey = "") {
  const candidate = {
    ...body,
    idempotencyKey: body?.idempotencyKey || headerIdempotencyKey || "",
  };

  const parsed = actionBodySchema.safeParse(candidate);
  if (!parsed.success) {
    throw createHttpError(
      400,
      "Payload tindakan tidak valid.",
      "INVALID_ACTION_PAYLOAD",
      parsed.error.flatten().fieldErrors
    );
  }

  const serializedSize = Buffer.byteLength(JSON.stringify(parsed.data.payload), "utf8");
  if (serializedSize > MAX_PAYLOAD_BYTES) {
    throw createHttpError(
      413,
      `Ukuran payload tindakan melebihi batas maksimal (${MAX_PAYLOAD_BYTES} byte).`,
      "PAYLOAD_TOO_LARGE"
    );
  }

  return parsed.data;
}
