import { z } from "zod";
import { createHttpError } from "../utils/httpError.js";

const incidentBodySchema = z.object({
  catatan: z
    .string({ required_error: "Catatan insiden wajib diisi." })
    .trim()
    .min(5, "Catatan insiden minimal 5 karakter.")
    .max(1000, "Catatan insiden maksimal 1000 karakter."),
});

export function validateIncidentPayload(body = {}) {
  const parsed = incidentBodySchema.safeParse(body);
  if (!parsed.success) {
    throw createHttpError(
      400,
      "Data insiden tidak valid.",
      "INVALID_INCIDENT_PAYLOAD",
      parsed.error.flatten().fieldErrors
    );
  }
  return parsed.data;
}
