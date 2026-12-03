import { prisma as defaultPrisma } from "../config/database.js";
import { createHttpError } from "../utils/httpError.js";
import { DEFAULT_PASSING_SCORE, validateStationGradePayload } from "../validators/resultValidator.js";
import { assertSupervisorCanAccessSession } from "./supervisorMonitorService.js";
import { recordAudit } from "./auditService.js";

const GRADABLE_STATUSES = new Set(["TERKUNCI", "DINILAI"]);

/** Decimal Prisma / string / number -> number (atau null). */
export function toNumber(value) {
  if (value === null || value === undefined) return null;
  const n = Number(typeof value === "object" ? String(value) : value);
  return Number.isFinite(n) ? n : null;
}

/** Ambang lulus efektif suatu ujian (asumsi default 70). */
export function resolvePassingScore(exam) {
  return toNumber(exam?.ambangLulus) ?? DEFAULT_PASSING_SCORE;
}

/** Bentuk hasil station untuk respons API (kontrak sel rekap hasil di panel admin). */
export function serializeStationResult(attempt, result) {
  return {
    attemptId: attempt.id,
    examParticipantId: attempt.examParticipantId,
    stationId: attempt.stationId,
    status: result ? "DINILAI" : attempt.status,
    nilai: result ? toNumber(result.nilai) : null,
    catatan: result?.catatan || "",
    lulus: result ? Boolean(result.lulus) : null,
    ambangLulus: result ? toNumber(result.ambangLulus) : null,
    dinilaiOleh: result ? result.grader?.nama || result.dinilaiOleh : null,
    dinilaiAt: result?.dinilaiAt ? new Date(result.dinilaiAt).toISOString() : null,
    revisi: result ? result.revisi ?? 0 : null,
  };
}

/**
 * Simpan / ubah nilai station:
 *   PUT /api/admin/attempts/:id/result       (ADMIN, semua sesi)
 *   PUT /api/supervisor/attempts/:id/result  (PENGAWAS, hanya sesi yang ditugaskan kepadanya)
 *
 * - Attempt harus TERKUNCI/DINILAI (409 ATTEMPT_NOT_LOCKED bila masih BELUM/BERJALAN).
 * - Sesi DIBATALKAN tidak dapat dinilai (409).
 * - `revisi` opsional untuk kontrol konkurensi: bila tidak cocok dengan revisi tersimpan -> 409 RESULT_CONFLICT.
 * - Menyimpan salinan ambang lulus ujian & status lulus; attempt menjadi DINILAI; AuditLog atomik.
 */
export async function saveStationResult(user, attemptId, rawBody, { prisma = defaultPrisma, nowMs = Date.now() } = {}) {
  if (!user) throw createHttpError(401, "Autentikasi diperlukan.", "UNAUTHORIZED");
  if (user.role !== "ADMIN" && user.role !== "PENGAWAS") {
    throw createHttpError(403, "Hanya admin atau pengawas yang dapat menilai station.", "FORBIDDEN");
  }

  return prisma.$transaction(async (tx) => {
    const attempt = await tx.stationAttempt.findUnique({
      where: { id: attemptId },
      include: {
        result: { include: { grader: { select: { nama: true } } } },
        examParticipant: {
          select: {
            id: true,
            sessionId: true,
            session: { select: { id: true, status: true, exam: { select: { id: true, ambangLulus: true } } } },
          },
        },
      },
    });
    if (!attempt) {
      throw createHttpError(404, "Pengerjaan station tidak ditemukan.", "ATTEMPT_NOT_FOUND");
    }

    const session = attempt.examParticipant?.session;
    if (user.role === "PENGAWAS") {
      await assertSupervisorCanAccessSession(user, attempt.examParticipant.sessionId, { prisma: tx });
    }
    if (session?.status === "DIBATALKAN") {
      throw createHttpError(409, "Sesi yang dibatalkan tidak dapat dinilai.", "SESSION_CANCELLED");
    }
    if (!GRADABLE_STATUSES.has(attempt.status)) {
      throw createHttpError(409, "Station belum terkunci sehingga belum dapat dinilai.", "ATTEMPT_NOT_LOCKED");
    }

    const passingScore = resolvePassingScore(session?.exam);
    const input = validateStationGradePayload(rawBody, { passingScore });

    const existing = attempt.result;
    if (input.revisi !== null && existing && input.revisi !== existing.revisi) {
      throw createHttpError(
        409,
        "Nilai station ini sudah diubah penilai lain. Muat ulang rekap sebelum menyimpan.",
        "RESULT_CONFLICT",
        { revisiTersimpan: existing.revisi }
      );
    }

    const now = new Date(nowMs);
    const data = {
      nilai: input.nilai.toFixed(1),
      ambangLulus: passingScore.toFixed(2),
      lulus: input.nilai >= passingScore,
      catatan: input.catatan || null,
      dinilaiOleh: user.id,
      dinilaiAt: now,
    };

    const result = existing
      ? await tx.result.update({
          where: { id: existing.id },
          data: { ...data, revisi: { increment: 1 } },
          include: { grader: { select: { nama: true } } },
        })
      : await tx.result.create({
          data: { ...data, stationAttemptId: attempt.id },
          include: { grader: { select: { nama: true } } },
        });

    if (attempt.status !== "DINILAI") {
      await tx.stationAttempt.update({ where: { id: attempt.id }, data: { status: "DINILAI" } });
    }

    await recordAudit(tx, {
      userId: user.id,
      aksi: existing ? "RESULT_REVISED" : "RESULT_GRADED",
      entitas: "Result",
      entitasId: result.id,
      metadata: {
        attemptId: attempt.id,
        sessionId: attempt.examParticipant.sessionId,
        nilaiLama: existing ? toNumber(existing.nilai) : null,
        nilaiBaru: input.nilai,
        lulus: data.lulus,
        role: user.role,
      },
    });

    return { result: serializeStationResult({ ...attempt, status: "DINILAI" }, result) };
  });
}
