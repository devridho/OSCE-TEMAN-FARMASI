import { resolveStationDurationSeconds } from "./rotationPlanService.js";
import { prisma as defaultPrisma } from "../config/database.js";
import { getRealtimeEmitter } from "../realtime/socketServer.js";
import { createHttpError } from "../utils/httpError.js";
import { lockStationAttemptAndNotify } from "./stationLockService.js";
import { computeAttemptTimeSnapshot, getServerClockSnapshot } from "./timerService.js";

function buildStartResponse({ attempt, station, durationSec, nowMs }) {
  const snapshot = computeAttemptTimeSnapshot(attempt, durationSec, nowMs);
  return {
    serverTime: snapshot.serverTime,
    attempt: {
      id: attempt.id,
      stationId: attempt.stationId,
      urutanRotasi: attempt.urutanRotasi,
      mulaiAt: snapshot.mulaiAt,
      selesaiAt: attempt.selesaiAt ? new Date(attempt.selesaiAt).toISOString() : null,
      endsAt: snapshot.endsAt,
      status: snapshot.effectiveStatus,
      sisaWaktuDetik: snapshot.sisaWaktuDetik,
      station: station
        ? {
            id: station.id,
            urutan: station.urutan,
            nama: station.nama,
            deskripsi: station.deskripsi,
            skenarioPath: station.skenarioPath,
            versiSkenario: station.versiSkenario,
          }
        : null,
    },
    scenarioConfig: {
      stationId: station.id,
      skenarioPath: station.skenarioPath,
      versiSkenario: station.versiSkenario,
      durasiStationDetik: durationSec,
    },
  };
}

/**
 * Memulai atau melanjutkan pengerjaan satu station oleh peserta dengan validasi ketat:
 * 1. Kepemilikan attempt (403 jika milik peserta lain).
 * 2. Sesi harus berstatus BERJALAN dan peserta aktif (409).
 * 3. Station belum dikunci / belum dinilai / belum habis waktunya (409).
 * 4. Urutan rotasi sah: tidak ada station sebelumnya yang belum terkunci (409).
 * 5. Idempoten saat attempt sudah BERJALAN dan belum kedaluwarsa (mulaiAt tidak direset).
 */
export async function startParticipantStationAttempt(
  userId,
  attemptId,
  { prisma = defaultPrisma, nowMs = Date.now() } = {}
) {
  const attempt = await prisma.stationAttempt.findUnique({
    where: { id: attemptId },
    include: {
      station: true,
      examParticipant: {
        include: {
          session: {
            include: { exam: true },
          },
          stationAttempts: {
            select: {
              id: true,
              urutanRotasi: true,
              status: true,
            },
          },
        },
      },
    },
  });

  if (!attempt) {
    throw createHttpError(404, "Attempt station tidak ditemukan.", "ATTEMPT_NOT_FOUND");
  }

  const { examParticipant, station } = attempt;
  if (examParticipant.userId !== userId) {
    throw createHttpError(
      403,
      "Anda tidak berhak memulai station milik peserta lain.",
      "FORBIDDEN_ATTEMPT"
    );
  }

  const session = examParticipant.session;
  const exam = session?.exam;
  if (!session || !exam) {
    throw createHttpError(404, "Sesi ujian terkait attempt ini tidak ditemukan.", "SESSION_NOT_FOUND");
  }

  if (session.status !== "BERJALAN") {
    throw createHttpError(
      409,
      session.status === "TERJADWAL"
        ? "Sesi ujian belum dimulai oleh server."
        : "Sesi ujian sudah berakhir.",
      "SESSION_NOT_ACTIVE"
    );
  }

  if (examParticipant.status === "TIDAK_HADIR" || examParticipant.status === "SELESAI") {
    throw createHttpError(
      409,
      "Status kepesertaan Anda tidak memungkinkan untuk memulai station.",
      "PARTICIPANT_NOT_ELIGIBLE"
    );
  }

  if (attempt.status === "TERKUNCI" || attempt.status === "DINILAI") {
    throw createHttpError(
      409,
      "Station ini sudah terkunci dan tidak dapat dimasuki lagi.",
      "STATION_LOCKED"
    );
  }

  // Validasi urutan rotasi: semua station dengan urutanRotasi lebih kecil harus sudah terkunci/dinilai
  const unfinishedPrevious = (examParticipant.stationAttempts || []).find(
    (other) =>
      other.urutanRotasi < attempt.urutanRotasi &&
      other.status !== "TERKUNCI" &&
      other.status !== "DINILAI"
  );

  if (unfinishedPrevious) {
    throw createHttpError(
      409,
      `Station ${attempt.urutanRotasi} belum dapat dibuka sebelum Station ${unfinishedPrevious.urutanRotasi} selesai dan terkunci.`,
      "ROTATION_ORDER_VIOLATION"
    );
  }

  const durationSec = resolveStationDurationSeconds(session, exam);
  const clock = getServerClockSnapshot(nowMs);
  const nowDate = new Date(clock.serverEpochMs);

  // Jika sudah BERJALAN, cek apakah waktunya sudah habis
  if (attempt.status === "BERJALAN" && attempt.mulaiAt) {
    const currentSnapshot = computeAttemptTimeSnapshot(attempt, durationSec, clock.serverEpochMs);
    if (currentSnapshot.isExpired) {
      await lockStationAttemptAndNotify(attempt, {
        reason: "TIME_EXPIRED",
        prisma,
        nowMs: clock.serverEpochMs,
      });
      throw createHttpError(
        409,
        "Waktu station ini telah habis. Server telah mengunci station.",
        "STATION_EXPIRED"
      );
    }

    return buildStartResponse({
      attempt,
      station,
      durationSec,
      nowMs: clock.serverEpochMs,
    });
  }

  // Mulai pertama kali: catat mulaiAt resmi dari jam server secara atomik
  const updatedAttempt = await prisma.$transaction(async (tx) => {
    const started = await tx.stationAttempt.update({
      where: { id: attempt.id },
      data: {
        status: "BERJALAN",
        mulaiAt: nowDate,
        sisaWaktuDetik: durationSec,
      },
    });

    await tx.examParticipant.update({
      where: { id: examParticipant.id },
      data: {
        status: "BERJALAN",
        currentStationIndex: attempt.urutanRotasi,
        startedAt: examParticipant.startedAt || nowDate,
      },
    });

    return started;
  });

  getRealtimeEmitter().emitParticipantProgress({
    sessionId: session.id,
    examId: exam.id,
    participantId: examParticipant.id,
    stationIndex: attempt.urutanRotasi,
    status: "BERJALAN",
    attemptId: updatedAttempt.id,
    serverTime: clock.serverTime,
  });

  return buildStartResponse({
    attempt: updatedAttempt,
    station,
    durationSec,
    nowMs: clock.serverEpochMs,
  });
}
