import { prisma as defaultPrisma } from "../config/database.js";
import { getRealtimeEmitter } from "../realtime/socketServer.js";
import { createHttpError } from "../utils/httpError.js";
import { validateActionSubmission } from "../validators/actionValidator.js";
import { resolveStationDurationSeconds } from "./rotationPlanService.js";
import { lockStationAttemptAndNotify } from "./stationLockService.js";
import { computeAttemptTimeSnapshot, getServerClockSnapshot } from "./timerService.js";

function formatActionLog(log) {
  return {
    id: log.id,
    stationAttemptId: log.stationAttemptId,
    tipeAksi: log.tipeAksi,
    payload: log.payload,
    clientTimestamp: new Date(log.clientTimestamp).toISOString(),
    serverTimestamp: new Date(log.serverTimestamp).toISOString(),
    isValid: log.isValid,
    alasanValidasi: log.alasanValidasi || null,
    idempotencyKey: log.idempotencyKey,
  };
}

/**
 * Memvalidasi dan mencatat tindakan simulasi peserta secara idempoten:
 * POST /api/participant/attempts/:id/actions
 *
 * Aturan PRD:
 * - idempotencyKey mencegah pencatatan ganda saat koneksi ulang.
 * - Backend mengecek status station & jam server; tindakan setelah waktu habis ditolak
 *   (tetap dicatat dengan isValid = false untuk keterlacakan audit).
 * - Memancarkan `participant:progress` ke pengawas melalui Socket.IO bila tindakan sah.
 */
export async function submitParticipantAction(
  userId,
  attemptId,
  rawBody,
  {
    headerIdempotencyKey = "",
    prisma = defaultPrisma,
    emitter = getRealtimeEmitter(),
    nowMs = Date.now(),
  } = {}
) {
  const input = validateActionSubmission(rawBody, headerIdempotencyKey);
  const clock = getServerClockSnapshot(nowMs);
  const nowDate = new Date(clock.serverEpochMs);

  const attempt = await prisma.stationAttempt.findUnique({
    where: { id: attemptId },
    include: {
      examParticipant: {
        include: {
          session: {
            include: { exam: true },
          },
        },
      },
    },
  });

  if (!attempt) {
    throw createHttpError(404, "Attempt station tidak ditemukan.", "ATTEMPT_NOT_FOUND");
  }

  if (attempt.examParticipant.userId !== userId) {
    throw createHttpError(
      403,
      "Anda tidak berhak mengirim tindakan untuk attempt peserta lain.",
      "FORBIDDEN_ATTEMPT"
    );
  }

  // 1. Cek idempotensi terlebih dahulu
  const existingLog = await prisma.actionLog.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
  });

  if (existingLog) {
    if (existingLog.stationAttemptId !== attempt.id) {
      throw createHttpError(
        409,
        "idempotencyKey sudah dipakai pada attempt lain.",
        "IDEMPOTENCY_KEY_CONFLICT"
      );
    }

    return {
      httpStatus: 200,
      accepted: existingLog.isValid,
      deduplicated: true,
      isValid: existingLog.isValid,
      reason: "Aksi duplikat dicegah (idempotencyKey sudah tercatat di server).",
      serverTime: clock.serverTime,
      action: formatActionLog(existingLog),
    };
  }

  // 2. Validasi status sesi, status attempt, dan sisa waktu resmi server
  // Catatan keamanan PRD: clientTimestamp TIDAK pernah dipakai menentukan batas waktu;
  // keputusan kedaluwarsa 100% mengacu pada jam server (`clock.serverEpochMs`).
  const session = attempt.examParticipant.session;
  const exam = session?.exam;
  const durationSec = resolveStationDurationSeconds(session, exam);
  const timeSnapshot = computeAttemptTimeSnapshot(attempt, durationSec, clock.serverEpochMs);
  const sessionEndedByClock =
    Boolean(session?.selesaiAt) && new Date(session.selesaiAt).getTime() <= clock.serverEpochMs;

  let rejectionCode = null;
  let rejectionReason = null;

  if (!session || session.status !== "BERJALAN") {
    rejectionCode = "SESSION_NOT_ACTIVE";
    rejectionReason = "Sesi ujian tidak sedang berjalan.";
  } else if (sessionEndedByClock) {
    rejectionCode = "SESSION_ENDED";
    rejectionReason = "Waktu sesi ujian telah berakhir di server.";
    await lockStationAttemptAndNotify(attempt, {
      reason: "SESSION_ENDED",
      prisma,
      emitter,
      nowMs: clock.serverEpochMs,
    });
  } else if (attempt.status === "BELUM") {
    rejectionCode = "STATION_NOT_STARTED";
    rejectionReason = "Station belum dimulai oleh peserta.";
  } else if (attempt.status === "TERKUNCI" || attempt.status === "DINILAI") {
    rejectionCode = "STATION_LOCKED";
    rejectionReason = "Station sudah terkunci dan tidak menerima tindakan lagi.";
  } else if (timeSnapshot.isExpired) {
    rejectionCode = "TIME_EXPIRED";
    rejectionReason = "Waktu station telah habis. Server mengunci station dan menolak tindakan.";
    await lockStationAttemptAndNotify(attempt, {
      reason: "TIME_EXPIRED",
      prisma,
      emitter,
      nowMs: clock.serverEpochMs,
    });
  }

  const isValid = rejectionReason === null;
  const validationReason = isValid
    ? "Tindakan divalidasi dan disimpan oleh server."
    : rejectionReason;

  let savedLog;
  try {
    savedLog = await prisma.actionLog.create({
      data: {
        stationAttemptId: attempt.id,
        tipeAksi: input.tipeAksi,
        payload: input.payload,
        clientTimestamp: new Date(input.clientTimestamp),
        serverTimestamp: nowDate,
        isValid,
        alasanValidasi: validationReason,
        idempotencyKey: input.idempotencyKey,
      },
    });
  } catch (err) {
    // Penanganan race condition idempotencyKey unik (Prisma P2002)
    if (err?.code === "P2002") {
      const concurrentLog = await prisma.actionLog.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (concurrentLog && concurrentLog.stationAttemptId === attempt.id) {
        return {
          httpStatus: 200,
          accepted: concurrentLog.isValid,
          deduplicated: true,
          isValid: concurrentLog.isValid,
          reason: "Aksi duplikat dicegah (idempotencyKey sudah tercatat di server).",
          serverTime: clock.serverTime,
          action: formatActionLog(concurrentLog),
        };
      }
    }
    throw err;
  }

  if (isValid) {
    emitter?.emitParticipantProgress?.({
      sessionId: session.id,
      examId: exam.id,
      participantId: attempt.examParticipant.id,
      stationIndex: attempt.urutanRotasi,
      status: "BERJALAN",
      attemptId: attempt.id,
      serverTime: clock.serverTime,
    });
  }

  return {
    httpStatus: isValid ? 201 : 409,
    accepted: isValid,
    deduplicated: false,
    isValid,
    ...(rejectionCode ? { rejectionCode } : {}),
    reason: validationReason,
    sisaWaktuDetik: isValid ? timeSnapshot.sisaWaktuDetik : 0,
    serverTime: clock.serverTime,
    action: formatActionLog(savedLog),
  };
}

export async function getParticipantAttemptActionHistory(
  userId,
  attemptId,
  { filter = "all", prisma = defaultPrisma, nowMs = Date.now() } = {}
) {
  const clock = getServerClockSnapshot(nowMs);
  const attempt = await prisma.stationAttempt.findUnique({
    where: { id: attemptId },
    include: {
      examParticipant: {
        include: {
          session: {
            include: { exam: true },
          },
        },
      },
      actionLogs: {
        orderBy: { serverTimestamp: "desc" },
      },
    },
  });

  if (!attempt) {
    throw createHttpError(404, "Attempt station tidak ditemukan.", "ATTEMPT_NOT_FOUND");
  }

  if (attempt.examParticipant.userId !== userId) {
    throw createHttpError(
      403,
      "Anda tidak berhak melihat riwayat tindakan peserta lain.",
      "FORBIDDEN_ATTEMPT"
    );
  }

  const allLogs = (attempt.actionLogs || []).map(formatActionLog);
  const validLogs = allLogs.filter((log) => log.isValid);
  const rejectedLogs = allLogs.filter((log) => !log.isValid);
  const distinctValidTypes = [...new Set(validLogs.map((log) => log.tipeAksi))];

  const normalizedFilter = String(filter || "all").toLowerCase();
  const filteredActions =
    normalizedFilter === "valid"
      ? validLogs
      : normalizedFilter === "rejected"
        ? rejectedLogs
        : allLogs;

  const durationSec = resolveStationDurationSeconds(attempt.examParticipant?.session, attempt.examParticipant?.session?.exam);
  const timeSnapshot = computeAttemptTimeSnapshot(attempt, durationSec, clock.serverEpochMs);

  return {
    serverTime: clock.serverTime,
    attemptId: attempt.id,
    stationId: attempt.stationId,
    attemptStatus: timeSnapshot.effectiveStatus,
    sisaWaktuDetik: timeSnapshot.sisaWaktuDetik,
    filter: normalizedFilter,
    summary: {
      total: allLogs.length,
      validCount: validLogs.length,
      rejectedCount: rejectedLogs.length,
      distinctValidCount: distinctValidTypes.length,
      distinctValidTypes,
    },
    actions: filteredActions,
  };
}
