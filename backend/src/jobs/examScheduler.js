import { startSession } from "../services/sessionLifecycleService.js";
import { prisma as defaultPrisma } from "../config/database.js";
import { getRealtimeEmitter } from "../realtime/socketServer.js";
import { resolveStationDurationSeconds } from "../services/rotationPlanService.js";
import {
  computeBatchAttemptTimeSnapshots,
  getServerClockSnapshot,
} from "../services/timerService.js";
import { recordAudit } from "../services/auditService.js";

const BACKUP_SYNC_INTERVAL_MS = 15_000;
const lastBackupSyncByAttempt = new Map();

const schedulerHealth = {
  isRunning: false,
  startedAt: null,
  lastTickAt: null,
  tickCount: 0,
  totalLocked: 0,
  totalRotated: 0,
  totalErrors: 0,
  lastError: null,
};

export function getSchedulerHealth() {
  return { ...schedulerHealth };
}

/**
 * Mengaktifkan sesi TERJADWAL yang waktu mulainya (`mulaiAt`) telah tercapai:
 * - Status sesi -> BERJALAN (dan status ujian -> BERJALAN).
 * - Seluruh peserta berstatus TERDAFTAR diaktifkan dan station rotasi #1 dimulai.
 * - Memancarkan `session:status` serta `rotation:next` ke peserta yang sedang menunggu.
 */
export async function processScheduledSessionTransitions({ prisma = defaultPrisma, emitter = getRealtimeEmitter(), nowMs = Date.now(), starter = startSession } = {}) {
  const due = await prisma.session.findMany({ where: { status: 'TERJADWAL', mulaiAt: { lte: new Date(nowMs) } }, select: { id: true } });
  let activatedSessions = 0;
  for (const session of due) {
    try { await starter({ id: null, role: 'ADMIN' }, session.id, { prisma, emitter, nowMs }); activatedSessions++; }
    catch (error) { if (!['SESSION_NOT_READY', 'SESSION_STATE_CHANGED'].includes(error.code)) throw error; }
  }
  return { activatedSessions };
}

/**
 * Menyelesaikan sesi BERJALAN yang sudah melewati `selesaiAt` atau seluruh pesertanya selesai.
 */
export async function processCompletedSessionTransitions({
  prisma = defaultPrisma,
  emitter = getRealtimeEmitter(),
  nowMs = Date.now(),
} = {}) {
  const clock = getServerClockSnapshot(nowMs);
  const nowDate = new Date(clock.serverEpochMs);

  const runningSessions = await prisma.session.findMany({
    where: { status: "BERJALAN" },
    include: {
      participants: {
        select: { id: true, status: true },
      },
    },
  });

  let completedSessions = 0;

  for (const session of runningSessions) {
    const participants = session.participants || [];
    const activeParticipants = participants.filter((p) => p.status !== "TIDAK_HADIR");
    const allFinished =
      activeParticipants.length > 0 && activeParticipants.every((p) => p.status === "SELESAI");
    const passedEndTime = new Date(session.selesaiAt).getTime() <= clock.serverEpochMs;

    if (!allFinished && !passedEndTime) continue;

    await prisma.$transaction(async (tx) => {
      await tx.stationAttempt.updateMany({
        where: {
          examParticipant: { sessionId: session.id },
          status: { in: ["BELUM", "BERJALAN"] },
        },
        data: {
          status: "TERKUNCI",
          selesaiAt: nowDate,
          sisaWaktuDetik: 0,
        },
      });

      await tx.examParticipant.updateMany({
        where: {
          sessionId: session.id,
          status: { in: ["TERDAFTAR", "BERJALAN"] },
        },
        data: {
          status: "SELESAI",
          finishedAt: nowDate,
        },
      });

      await tx.session.update({
        where: { id: session.id },
        data: { status: "SELESAI", diakhiriAt: nowDate },
      });
      await recordAudit(tx, {
        aksi: "SESSION_AUTO_FINISHED",
        entitas: "Session",
        entitasId: session.id,
        metadata: {
          sumber: "penjadwal",
          alasan: allFinished ? "Semua peserta selesai" : "Waktu sesi berakhir",
          diakhiriAt: nowDate.toISOString(),
        },
      });
    });

    completedSessions += 1;
    emitter.emitSessionStatus?.({
      sessionId: session.id,
      examId: session.examId,
      status: "SELESAI",
      serverTime: clock.serverTime,
    });
  }

  return { completedSessions };
}

/**
 * Memproses seluruh attempt BERJALAN dengan isolasi error per peserta:
 * - Memancarkan `timer:tick` berkala dari jam server (tanpa menulis DB tiap detik).
 * - Menyimpan cadangan `sisaWaktuDetik` ke DB secara periodik (tiap 15 detik).
 * - Mengunci otomatis attempt yang waktunya habis (`TERKUNCI`), merotasi ke station
 *   berikutnya, serta memancarkan `station:locked`, `rotation:next`, dan `participant:progress`.
 */
export async function lockExpiredStationAttempts({
  prisma = defaultPrisma,
  emitter = getRealtimeEmitter(),
  nowMs = Date.now(),
} = {}) {
  const clock = getServerClockSnapshot(nowMs);
  const nowDate = new Date(clock.serverEpochMs);

  const runningAttempts = await prisma.stationAttempt.findMany({
    where: {
      status: "BERJALAN",
      examParticipant: {
        session: {
          status: "BERJALAN",
        },
      },
    },
    include: {
      station: true,
      examParticipant: {
        include: {
          session: {
            include: { exam: true },
          },
        },
      },
    },
  });

  const summary = {
    checked: runningAttempts.length,
    ticked: 0,
    locked: 0,
    rotated: 0,
    finished: 0,
    errors: 0,
  };

  const batch = computeBatchAttemptTimeSnapshots(runningAttempts, clock.serverEpochMs);
  const monitorTicksBySession = new Map();

  // 1. Pancarkan timer:tick untuk seluruh attempt aktif dengan satu pembacaan jam server sinkron
  for (const { attempt, snapshot } of batch.activeSnapshots) {
    try {
      const sessionId = attempt.examParticipant?.session?.id || null;
      const examId = attempt.examParticipant?.session?.exam?.id || null;
      const participantId = attempt.examParticipant?.id || null;

      emitter.emitTimerTick({
        attemptId: attempt.id,
        stationId: attempt.stationId,
        urutanRotasi: attempt.urutanRotasi,
        participantId,
        sisaDetik: snapshot.sisaWaktuDetik,
        serverTime: clock.serverTime,
      });

      if (sessionId) {
        if (!monitorTicksBySession.has(sessionId)) {
          monitorTicksBySession.set(sessionId, { examId, participants: [] });
        }
        monitorTicksBySession.get(sessionId).participants.push({
          participantId,
          attemptId: attempt.id,
          stationId: attempt.stationId,
          urutanRotasi: attempt.urutanRotasi,
          sisaDetik: snapshot.sisaWaktuDetik,
          status: snapshot.effectiveStatus,
        });
      }

      const lastSyncMs = lastBackupSyncByAttempt.get(attempt.id) || 0;
      if (
        prisma.stationAttempt?.update &&
        clock.serverEpochMs - lastSyncMs >= BACKUP_SYNC_INTERVAL_MS
      ) {
        lastBackupSyncByAttempt.set(attempt.id, clock.serverEpochMs);
        await prisma.stationAttempt.update({
          where: { id: attempt.id },
          data: { sisaWaktuDetik: snapshot.sisaWaktuDetik },
        });
      }

      summary.ticked += 1;
    } catch (err) {
      summary.errors += 1;
      schedulerHealth.totalErrors += 1;
      schedulerHealth.lastError = err.message || "Gagal memproses tick attempt pada penjadwal.";
    }
  }

  // 1b. Siarkan satu paket teragregasi per sesi ke papan pantau pengawas (`session:monitor_tick`)
  for (const [sessionId, bucket] of monitorTicksBySession.entries()) {
    emitter.emitSessionMonitorTick?.({
      sessionId,
      examId: bucket.examId,
      serverTime: clock.serverTime,
      participants: bucket.participants,
    });
  }

  // 2. Kunci attempt yang waktunya habis dan rotasi otomatis ke urutan berikutnya
  for (const { attempt, durationSec } of batch.expiredAttempts) {
    try {
      const { examParticipant } = attempt;
      const session = examParticipant?.session;
      const exam = session?.exam;

      const nextAttempt = await prisma.$transaction(async (tx) => {
        await tx.stationAttempt.update({
          where: { id: attempt.id },
          data: {
            status: "TERKUNCI",
            selesaiAt: nowDate,
            sisaWaktuDetik: 0,
            lockedReason: "TIME_EXPIRED",
          },
        });

        const upcoming = await tx.stationAttempt.findFirst({
          where: {
            examParticipantId: examParticipant.id,
            urutanRotasi: attempt.urutanRotasi + 1,
            status: "BELUM",
          },
          include: { station: true },
        });

        if (upcoming) {
          const startedNext = await tx.stationAttempt.update({
            where: { id: upcoming.id },
            data: {
              status: "BERJALAN",
              mulaiAt: nowDate,
              sisaWaktuDetik: durationSec,
            },
            include: { station: true },
          });

          await tx.examParticipant.update({
            where: { id: examParticipant.id },
            data: {
              currentStationIndex: startedNext.urutanRotasi,
              status: "BERJALAN",
              rotasiTerakhirAt: nowDate,
            },
          });

          return startedNext;
        }

        await tx.examParticipant.update({
          where: { id: examParticipant.id },
          data: {
            status: "SELESAI",
            rotasiTerakhirAt: nowDate,
            finishedAt: nowDate,
          },
        });

        return null;
      });

      lastBackupSyncByAttempt.delete(attempt.id);
      summary.locked += 1;

      emitter.emitStationLocked({
        attemptId: attempt.id,
        stationId: attempt.stationId,
        urutanRotasi: attempt.urutanRotasi,
        userId: examParticipant.userId,
        sessionId: session.id,
        lockedAt: clock.serverTime,
        reason: "TIME_EXPIRED",
        serverTime: clock.serverTime,
      });

      if (nextAttempt) {
        summary.rotated += 1;
        emitter.emitRotationNext({
          attemptId: attempt.id,
          userId: examParticipant.userId,
          sessionId: session.id,
          stationBerikutnya: {
            attemptId: nextAttempt.id,
            stationId: nextAttempt.stationId,
            urutanRotasi: nextAttempt.urutanRotasi,
            nama: nextAttempt.station?.nama || "",
            sisaWaktuDetik: durationSec,
          },
          examFinished: false,
          serverTime: clock.serverTime,
        });

        emitter.emitParticipantProgress({
          sessionId: session.id,
          examId: exam.id,
          participantId: examParticipant.id,
          stationIndex: nextAttempt.urutanRotasi,
          status: "BERJALAN",
          attemptId: nextAttempt.id,
          serverTime: clock.serverTime,
        });
      } else {
        summary.finished += 1;
        emitter.emitRotationNext({
          attemptId: attempt.id,
          userId: examParticipant.userId,
          sessionId: session.id,
          stationBerikutnya: null,
          examFinished: true,
          serverTime: clock.serverTime,
        });

        emitter.emitParticipantProgress({
          sessionId: session.id,
          examId: exam.id,
          participantId: examParticipant.id,
          stationIndex: attempt.urutanRotasi,
          status: "SELESAI",
          attemptId: attempt.id,
          serverTime: clock.serverTime,
        });
      }
    } catch (err) {
      summary.errors += 1;
      schedulerHealth.totalErrors += 1;
      schedulerHealth.lastError = err.message || "Gagal memproses attempt pada penjadwal.";
    }
  }

  return summary;
}

/**
 * Memastikan tidak ada peserta yang tertahan di antara station bila attempt sebelumnya
 * sudah terkunci lebih dulu melalui jalur REST (lazy lock).
 */
export async function rotateStrandedParticipants({
  prisma = defaultPrisma,
  emitter = getRealtimeEmitter(),
  nowMs = Date.now(),
} = {}) {
  if (!prisma.examParticipant?.findMany) {
    return { rotated: 0, finished: 0 };
  }

  const clock = getServerClockSnapshot(nowMs);
  const nowDate = new Date(clock.serverEpochMs);

  const candidates = await prisma.examParticipant.findMany({
    where: {
      status: "BERJALAN",
      session: { status: "BERJALAN" },
      stationAttempts: {
        none: { status: "BERJALAN" },
      },
    },
    include: {
      session: { include: { exam: true } },
      stationAttempts: {
        include: { station: true },
        orderBy: { urutanRotasi: "asc" },
      },
    },
  });

  let rotated = 0;
  let finished = 0;

  for (const participant of candidates) {
    const durationSec = resolveStationDurationSeconds(
      participant.session,
      participant.session?.exam
    );
    const nextPending = (participant.stationAttempts || []).find((a) => a.status === "BELUM");

    if (nextPending) {
      await prisma.$transaction(async (tx) => {
        await tx.stationAttempt.update({
          where: { id: nextPending.id },
          data: {
            status: "BERJALAN",
            mulaiAt: nowDate,
            sisaWaktuDetik: durationSec,
          },
        });
        await tx.examParticipant.update({
          where: { id: participant.id },
          data: {
            currentStationIndex: nextPending.urutanRotasi,
            rotasiTerakhirAt: nowDate,
          },
        });
      });

      rotated += 1;
      emitter.emitRotationNext?.({
        attemptId: nextPending.id,
        userId: participant.userId,
        stationBerikutnya: {
          attemptId: nextPending.id,
          stationId: nextPending.stationId,
          urutanRotasi: nextPending.urutanRotasi,
          nama: nextPending.station?.nama || "",
          sisaWaktuDetik: durationSec,
        },
        serverTime: clock.serverTime,
      });
    } else {
      await prisma.examParticipant.update({
        where: { id: participant.id },
        data: {
          status: "SELESAI",
          rotasiTerakhirAt: nowDate,
          finishedAt: nowDate,
        },
      });
      finished += 1;
    }
  }

  return { rotated, finished };
}

/**
 * Penjadwal terpusat (single-process scheduler) sesuai strategi 500 peserta serentak di PRD.
 */
export async function runExamSchedulerTick({
  prisma = defaultPrisma,
  emitter = getRealtimeEmitter(),
  nowMs = Date.now(),
} = {}) {
  const clock = getServerClockSnapshot(nowMs);

  let activatedSessions = 0;
  if (prisma.session?.findMany) {
    const startRes = await processScheduledSessionTransitions({ prisma, emitter, nowMs });
    activatedSessions = startRes.activatedSessions;
  }

  const attemptSummary = await lockExpiredStationAttempts({ prisma, emitter, nowMs });
  const strandedSummary = await rotateStrandedParticipants({ prisma, emitter, nowMs });

  let completedSessions = 0;
  if (prisma.session?.findMany) {
    const endRes = await processCompletedSessionTransitions({ prisma, emitter, nowMs });
    completedSessions = endRes.completedSessions;
  }

  schedulerHealth.lastTickAt = clock.serverTime;
  schedulerHealth.tickCount += 1;
  schedulerHealth.totalLocked += attemptSummary.locked;
  schedulerHealth.totalRotated += attemptSummary.rotated + strandedSummary.rotated;

  return {
    activatedSessions,
    completedSessions,
    ...attemptSummary,
    rotated: attemptSummary.rotated + strandedSummary.rotated,
    finished: attemptSummary.finished + strandedSummary.finished,
  };
}

export function startExamScheduler({ intervalMs = 1000, prisma = defaultPrisma } = {}) {
  let isTicking = false;
  schedulerHealth.isRunning = true;
  schedulerHealth.startedAt = new Date().toISOString();

  const timerId = setInterval(async () => {
    if (isTicking) return;
    isTicking = true;
    try {
      await runExamSchedulerTick({ prisma, emitter: getRealtimeEmitter() });
    } catch (err) {
      schedulerHealth.totalErrors += 1;
      schedulerHealth.lastError = err.message;
      console.error("[ExamScheduler Error]", err.message);
    } finally {
      isTicking = false;
    }
  }, intervalMs);

  return () => {
    clearInterval(timerId);
    schedulerHealth.isRunning = false;
  };
}
