import { prisma as defaultPrisma } from "../config/database.js";
import { getRealtimeEmitter } from "../realtime/socketServer.js";
import { getServerClockSnapshot } from "./timerService.js";

/**
 * Mengunci satu StationAttempt secara atomik dan memancarkan event Socket.IO `station:locked`
 * ke ruang peserta (`participant:{attemptId}`, `user:{userId}`) dan ruang pengawas (`session:{sessionId}`).
 * Bersifat idempoten: jika attempt sudah TERKUNCI/DINILAI, tidak menulis ulang DB.
 */
export async function lockStationAttemptAndNotify(
  attempt,
  {
    reason = "TIME_EXPIRED",
    prisma = defaultPrisma,
    emitter = getRealtimeEmitter(),
    nowMs = Date.now(),
  } = {}
) {
  const clock = getServerClockSnapshot(nowMs);
  const nowDate = new Date(clock.serverEpochMs);

  if (!attempt || !attempt.id) {
    return { locked: false, alreadyLocked: false, serverTime: clock.serverTime };
  }

  const alreadyLocked = attempt.status === "TERKUNCI" || attempt.status === "DINILAI";
  let lockedAtIso = attempt.selesaiAt ? new Date(attempt.selesaiAt).toISOString() : clock.serverTime;

  if (!alreadyLocked) {
    const updated = await prisma.stationAttempt.update({
      where: { id: attempt.id },
      data: {
        status: "TERKUNCI",
        selesaiAt: nowDate,
        sisaWaktuDetik: 0,
        lockedReason: reason,
      },
    });
    lockedAtIso = updated?.selesaiAt
      ? new Date(updated.selesaiAt).toISOString()
      : clock.serverTime;
  }

  emitter?.emitStationLocked?.({
    attemptId: attempt.id,
    stationId: attempt.stationId,
    urutanRotasi: attempt.urutanRotasi ?? null,
    userId: attempt.examParticipant?.userId || null,
    sessionId: attempt.examParticipant?.sessionId || attempt.examParticipant?.session?.id || null,
    lockedAt: lockedAtIso,
    reason,
    serverTime: clock.serverTime,
  });

  return {
    locked: true,
    alreadyLocked,
    lockedAt: lockedAtIso,
    reason,
    serverTime: clock.serverTime,
  };
}
