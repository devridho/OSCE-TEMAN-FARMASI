import { prisma as defaultPrisma } from "../config/database.js";
import { createHttpError } from "../utils/httpError.js";
import { resolveStationDurationSeconds } from "./rotationPlanService.js";
import { lockStationAttemptAndNotify } from "./stationLockService.js";
import {
  computeAttemptTimeSnapshot,
  computeSessionWaitSnapshot,
  computeTotalExamRemainingSeconds,
  getServerClockSnapshot,
} from "./timerService.js";

const SESSION_PRIORITY = {
  BERJALAN: 1,
  TERJADWAL: 2,
  SELESAI: 3,
};

function selectPrimaryParticipation(participations = []) {
  if (!participations.length) return null;
  const sorted = [...participations].sort((a, b) => {
    const prioA = SESSION_PRIORITY[a.session?.status] ?? 99;
    const prioB = SESSION_PRIORITY[b.session?.status] ?? 99;
    if (prioA !== prioB) return prioA - prioB;
    return new Date(b.session?.mulaiAt || 0).getTime() - new Date(a.session?.mulaiAt || 0).getTime();
  });
  return sorted[0];
}

export function formatParticipantSessionPayload({ user, participation, nowMs = Date.now() }) {
  const clock = getServerClockSnapshot(nowMs);

  const safeUser = user
    ? {
        id: user.id,
        nama: user.nama,
        email: user.email,
        role: user.role,
        nomorPeserta: user.nomorPeserta || null,
        isActive: user.isActive ?? true,
      }
    : null;

  if (!participation || !participation.session || !participation.session.exam) {
    return {
      serverTime: clock.serverTime,
      user: safeUser,
      exam: null,
      session: null,
      participant: null,
      waitSeconds: 0,
      activeAttempt: null,
      attempts: [],
    };
  }

  const { session } = participation;
  const { exam } = session;
  const durationSec = resolveStationDurationSeconds(session, exam);
  const waitSnapshot = computeSessionWaitSnapshot(session, nowMs);

  const attempts = [...(participation.stationAttempts || [])]
    .sort((a, b) => a.urutanRotasi - b.urutanRotasi)
    .map((attempt) => {
      const timeSnapshot = computeAttemptTimeSnapshot(attempt, durationSec, nowMs);
      return {
        id: attempt.id,
        stationId: attempt.stationId,
        urutanRotasi: attempt.urutanRotasi,
        mulaiAt: timeSnapshot.mulaiAt,
        selesaiAt: attempt.selesaiAt ? new Date(attempt.selesaiAt).toISOString() : null,
        endsAt: timeSnapshot.endsAt,
        status: timeSnapshot.effectiveStatus,
        rawStatus: attempt.status,
        sisaWaktuDetik: timeSnapshot.sisaWaktuDetik,
        isExpired: timeSnapshot.isExpired,
        station: attempt.station
          ? {
              id: attempt.station.id,
              urutan: attempt.station.urutan,
              nama: attempt.station.nama,
              deskripsi: attempt.station.deskripsi,
              skenarioPath: attempt.station.skenarioPath,
              versiSkenario: attempt.station.versiSkenario,
            }
          : null,
      };
    });

  let activeAttempt = null;
  if (session.status === "BERJALAN") {
    activeAttempt =
      attempts.find((item) => item.status === "BERJALAN") ||
      attempts.find((item) => item.status === "BELUM") ||
      null;
  }

  return {
    serverTime: clock.serverTime,
    user: safeUser,
    exam: {
      id: exam.id,
      nama: exam.nama,
      tanggal:
        exam.tanggal instanceof Date
          ? exam.tanggal.toISOString().slice(0, 10)
          : String(exam.tanggal).slice(0, 10),
      jumlahStation: exam.jumlahStation,
      durasiStationDetik: durationSec,
      status: exam.status,
    },
    session: {
      id: session.id,
      examId: session.examId,
      nama: session.nama,
      mulaiAt: new Date(session.mulaiAt).toISOString(),
      selesaiAt: new Date(session.selesaiAt).toISOString(),
      status: session.status,
      kapasitas: session.kapasitas,
    },
    participant: {
      id: participation.id,
      sessionId: participation.sessionId,
      userId: participation.userId,
      nomorRotasiAwal: participation.nomorRotasiAwal,
      currentStationIndex: participation.currentStationIndex,
      status: participation.status,
      startedAt: participation.startedAt ? new Date(participation.startedAt).toISOString() : null,
      finishedAt: participation.finishedAt ? new Date(participation.finishedAt).toISOString() : null,
    },
    waitSeconds: waitSnapshot.waitSeconds,
    activeAttempt,
    attempts,
  };
}

export async function getActiveParticipantSession(
  userId,
  { prisma = defaultPrisma, nowMs = Date.now() } = {}
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      nama: true,
      email: true,
      role: true,
      nomorPeserta: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    throw createHttpError(401, "Akun peserta tidak ditemukan atau tidak aktif.", "ACCOUNT_INACTIVE");
  }

  const participations = await prisma.examParticipant.findMany({
    where: {
      userId,
      status: { not: "TIDAK_HADIR" },
    },
    include: {
      session: {
        include: {
          exam: true,
        },
      },
      stationAttempts: {
        include: {
          station: true,
        },
        orderBy: { urutanRotasi: "asc" },
      },
    },
  });

  const primaryParticipation = selectPrimaryParticipation(participations);
  return formatParticipantSessionPayload({
    user,
    participation: primaryParticipation,
    nowMs,
  });
}

export function formatScheduleAndWaitPayload(activePayload, nowMs = Date.now()) {
  const { serverTime, user, exam, session, participant, attempts } = activePayload;

  if (!session || !exam || !participant) {
    return {
      serverTime,
      user,
      hasRegisteredSession: false,
      sessionState: "UNREGISTERED",
      waitSeconds: 0,
      shouldHaveStarted: false,
      exam: null,
      session: null,
      participant: null,
      firstStation: null,
      schedule: [],
    };
  }

  const waitSnapshot = computeSessionWaitSnapshot(session, nowMs);
  const sessionState =
    session.status === "TERJADWAL"
      ? "WAITING"
      : session.status === "BERJALAN"
        ? "ACTIVE"
        : "COMPLETED";

  const schedule = (attempts || []).map((attempt) => ({
    attemptId: attempt.id,
    urutanRotasi: attempt.urutanRotasi,
    stationId: attempt.stationId,
    namaStation: attempt.station?.nama || "",
    deskripsi: attempt.station?.deskripsi || "",
    durasiDetik: exam.durasiStationDetik,
    status: attempt.status,
    sisaWaktuDetik: attempt.sisaWaktuDetik,
  }));

  return {
    serverTime: waitSnapshot.serverTime,
    user,
    hasRegisteredSession: true,
    sessionState,
    waitSeconds: waitSnapshot.waitSeconds,
    shouldHaveStarted: waitSnapshot.shouldHaveStarted,
    exam,
    session,
    participant,
    firstStation: schedule[0] || null,
    schedule,
  };
}

export async function getParticipantScheduleAndWait(
  userId,
  { prisma = defaultPrisma, nowMs = Date.now() } = {}
) {
  const activePayload = await getActiveParticipantSession(userId, { prisma, nowMs });
  return formatScheduleAndWaitPayload(activePayload, nowMs);
}

export async function checkParticipantActiveEnrollment(
  userId,
  { prisma = defaultPrisma, nowMs = Date.now() } = {}
) {
  const clock = getServerClockSnapshot(nowMs);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      nama: true,
      email: true,
      role: true,
      nomorPeserta: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    throw createHttpError(401, "Akun peserta tidak ditemukan atau tidak aktif.", "ACCOUNT_INACTIVE");
  }

  const participations = await prisma.examParticipant.findMany({
    where: { userId },
    include: {
      session: {
        include: {
          exam: true,
        },
      },
    },
  });

  if (!participations.length) {
    return {
      serverTime: clock.serverTime,
      isRegistered: false,
      reasonCode: "NOT_ENROLLED",
      message: "Akun Anda belum terdaftar pada sesi ujian aktif mana pun.",
      user,
      enrollment: null,
    };
  }

  const eligible = participations.filter((item) => item.status !== "TIDAK_HADIR");
  const primary = selectPrimaryParticipation(eligible);

  if (!primary) {
    return {
      serverTime: clock.serverTime,
      isRegistered: false,
      reasonCode: "MARKED_ABSENT",
      message: "Status kepesertaan Anda tercatat tidak hadir. Hubungi pengawas ruang.",
      user,
      enrollment: null,
    };
  }

  const sessionStatus = primary.session?.status || "TERJADWAL";
  const reasonCode =
    sessionStatus === "BERJALAN"
      ? "REGISTERED_ACTIVE"
      : sessionStatus === "TERJADWAL"
        ? "REGISTERED_SCHEDULED"
        : "REGISTERED_COMPLETED";

  const messageByReason = {
    REGISTERED_ACTIVE: "Peserta terdaftar pada sesi ujian yang sedang berjalan.",
    REGISTERED_SCHEDULED: "Peserta terdaftar pada sesi ujian terjadwal.",
    REGISTERED_COMPLETED: "Seluruh rangkaian sesi ujian peserta telah selesai.",
  };

  return {
    serverTime: clock.serverTime,
    isRegistered: true,
    reasonCode,
    message: messageByReason[reasonCode],
    user,
    enrollment: {
      examParticipantId: primary.id,
      sessionId: primary.session.id,
      sessionName: primary.session.nama,
      sessionStatus,
      examId: primary.session.exam?.id || null,
      examName: primary.session.exam?.nama || null,
      nomorRotasiAwal: primary.nomorRotasiAwal,
      participantStatus: primary.status,
      mulaiAt: new Date(primary.session.mulaiAt).toISOString(),
      selesaiAt: new Date(primary.session.selesaiAt).toISOString(),
    },
  };
}

export function formatParticipantPollingStatus(activePayload, nowMs = Date.now()) {
  const clock = getServerClockSnapshot(nowMs);
  const { session, exam, participant, activeAttempt, attempts, waitSeconds } = activePayload;

  if (!session || !participant) {
    return {
      serverTime: clock.serverTime,
      serverEpochMs: clock.serverEpochMs,
      hasSession: false,
      sessionId: null,
      sessionStatus: null,
      waitSeconds: 0,
      participantStatus: null,
      currentStationIndex: 0,
      activeAttempt: null,
      completedCount: 0,
      totalStations: 0,
      recommendedPollIntervalMs: 15000,
    };
  }

  const completedCount = (attempts || []).filter(
    (item) => item.status === "TERKUNCI" || item.status === "DINILAI"
  ).length;

  let recommendedPollIntervalMs = 10000;
  if (session.status === "SELESAI") {
    recommendedPollIntervalMs = 30000;
  } else if (session.status === "TERJADWAL") {
    recommendedPollIntervalMs = waitSeconds <= 60 ? 3000 : 10000;
  } else if (activeAttempt && activeAttempt.sisaWaktuDetik <= 30) {
    recommendedPollIntervalMs = 3000;
  }

  return {
    serverTime: clock.serverTime,
    serverEpochMs: clock.serverEpochMs,
    hasSession: true,
    sessionId: session.id,
    sessionStatus: session.status,
    waitSeconds: waitSeconds || 0,
    participantStatus: participant.status,
    currentStationIndex: participant.currentStationIndex,
    activeAttempt: activeAttempt
      ? {
          id: activeAttempt.id,
          stationId: activeAttempt.stationId,
          urutanRotasi: activeAttempt.urutanRotasi,
          status: activeAttempt.status,
          sisaWaktuDetik: activeAttempt.sisaWaktuDetik,
          isExpired: activeAttempt.isExpired,
          endsAt: activeAttempt.endsAt,
        }
      : null,
    completedCount,
    totalStations: exam?.jumlahStation || (attempts || []).length,
    recommendedPollIntervalMs,
  };
}

export async function getParticipantPollingStatus(
  userId,
  { prisma = defaultPrisma, nowMs = Date.now() } = {}
) {
  const activePayload = await getActiveParticipantSession(userId, { prisma, nowMs });
  return formatParticipantPollingStatus(activePayload, nowMs);
}

export async function getParticipantAttemptTime(
  userId,
  attemptId,
  { prisma = defaultPrisma, emitter, nowMs = Date.now() } = {}
) {
  const attempt = await prisma.stationAttempt.findUnique({
    where: { id: attemptId },
    include: {
      examParticipant: {
        include: {
          session: {
            include: {
              exam: true,
            },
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
      "Anda tidak berhak melihat status waktu attempt peserta lain.",
      "FORBIDDEN_ATTEMPT"
    );
  }

  const session = attempt.examParticipant.session;
  const exam = session?.exam;
  const durationSec = resolveStationDurationSeconds(session, exam);
  const totalStations = exam?.jumlahStation || 10;
  const snapshot = computeAttemptTimeSnapshot(attempt, durationSec, nowMs);

  let lockedReason = attempt.lockedReason || null;
  if (attempt.status === "BERJALAN" && snapshot.isExpired) {
    lockedReason = "TIME_EXPIRED";
    if (prisma.stationAttempt?.update) {
      await lockStationAttemptAndNotify(attempt, {
        reason: "TIME_EXPIRED",
        prisma,
        ...(emitter ? { emitter } : {}),
        nowMs: snapshot.serverEpochMs,
      });
    }
  }

  const totalExamRemainingSeconds = computeTotalExamRemainingSeconds({
    activeRemainingSeconds: snapshot.sisaWaktuDetik,
    currentStationIndex: attempt.urutanRotasi,
    totalStations,
    durationSeconds: durationSec,
  });

  return {
    attemptId: attempt.id,
    stationId: attempt.stationId,
    urutanRotasi: attempt.urutanRotasi,
    totalStations,
    status: snapshot.effectiveStatus,
    sisaWaktuDetik: snapshot.sisaWaktuDetik,
    durasiStationDetik: snapshot.durasiStationDetik,
    totalExamRemainingSeconds,
    isExpired: snapshot.isExpired,
    shouldRotate: snapshot.isExpired && attempt.urutanRotasi < totalStations,
    lockedReason,
    recommendedPollIntervalMs: snapshot.sisaWaktuDetik <= 30 ? 3000 : 10000,
    mulaiAt: snapshot.mulaiAt,
    endsAt: snapshot.endsAt,
    serverTime: snapshot.serverTime,
    serverEpochMs: snapshot.serverEpochMs,
  };
}
