import { resolveStationDurationSeconds } from "./rotationPlanService.js";

/**
 * Layanan waktu resmi server untuk perhitungan hitung mundur station dan waktu tunggu sesi.
 * Prinsip PRD:
 * - Backend adalah satu-satunya sumber kebenaran waktu.
 * - Sisa waktu dihitung dari `mulaiAt + durasiStationDetik` terhadap jam server (`Date.now()`).
 * - Nilai `sisaWaktuDetik` di DB hanyalah cadangan; perhitungan resmi selalu diturunkan dari server.
 */

export const DEFAULT_STATION_DURATION_SEC = 600;

export function getServerClockSnapshot(nowMs = Date.now()) {
  const safeNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  return {
    serverEpochMs: safeNowMs,
    serverTime: new Date(safeNowMs).toISOString(),
  };
}

export function computeAttemptTimeSnapshot(
  attempt,
  durationSeconds = DEFAULT_STATION_DURATION_SEC,
  nowMs = Date.now()
) {
  const clock = getServerClockSnapshot(nowMs);
  const safeDuration = Math.max(1, Math.floor(Number(durationSeconds) || DEFAULT_STATION_DURATION_SEC));

  if (!attempt) {
    return {
      attemptId: null,
      stationId: null,
      status: "BELUM",
      effectiveStatus: "BELUM",
      durasiStationDetik: safeDuration,
      elapsedDetik: 0,
      sisaWaktuDetik: 0,
      isExpired: true,
      mulaiAt: null,
      endsAt: null,
      serverTime: clock.serverTime,
      serverEpochMs: clock.serverEpochMs,
    };
  }

  if (attempt.status === "TERKUNCI" || attempt.status === "DINILAI") {
    return {
      attemptId: attempt.id,
      stationId: attempt.stationId,
      status: attempt.status,
      effectiveStatus: attempt.status,
      durasiStationDetik: safeDuration,
      elapsedDetik: safeDuration,
      sisaWaktuDetik: 0,
      isExpired: true,
      mulaiAt: attempt.mulaiAt ? new Date(attempt.mulaiAt).toISOString() : null,
      endsAt: attempt.selesaiAt ? new Date(attempt.selesaiAt).toISOString() : null,
      serverTime: clock.serverTime,
      serverEpochMs: clock.serverEpochMs,
    };
  }

  if (!attempt.mulaiAt || attempt.status === "BELUM") {
    return {
      attemptId: attempt.id,
      stationId: attempt.stationId,
      status: attempt.status,
      effectiveStatus: "BELUM",
      durasiStationDetik: safeDuration,
      elapsedDetik: 0,
      sisaWaktuDetik: safeDuration,
      isExpired: false,
      mulaiAt: null,
      endsAt: null,
      serverTime: clock.serverTime,
      serverEpochMs: clock.serverEpochMs,
    };
  }

  const startedMs = new Date(attempt.mulaiAt).getTime();
  const endsMs = startedMs + safeDuration * 1000;
  const elapsedSec = Math.max(0, Math.floor((clock.serverEpochMs - startedMs) / 1000));
  const remainingSec = Math.max(0, safeDuration - elapsedSec);
  const isExpired = remainingSec === 0;

  return {
    attemptId: attempt.id,
    stationId: attempt.stationId,
    status: attempt.status,
    effectiveStatus: isExpired ? "TERKUNCI" : "BERJALAN",
    durasiStationDetik: safeDuration,
    elapsedDetik: Math.min(safeDuration, elapsedSec),
    sisaWaktuDetik: remainingSec,
    isExpired,
    mulaiAt: new Date(startedMs).toISOString(),
    endsAt: new Date(endsMs).toISOString(),
    serverTime: clock.serverTime,
    serverEpochMs: clock.serverEpochMs,
  };
}

export function computeSessionWaitSnapshot(session, nowMs = Date.now()) {
  const clock = getServerClockSnapshot(nowMs);
  if (!session || !session.mulaiAt) {
    return {
      sessionId: session?.id || null,
      status: session?.status || "TERJADWAL",
      waitSeconds: 0,
      shouldHaveStarted: false,
      serverTime: clock.serverTime,
      serverEpochMs: clock.serverEpochMs,
    };
  }

  const startMs = new Date(session.mulaiAt).getTime();
  const diffSec = Math.ceil((startMs - clock.serverEpochMs) / 1000);
  const waitSeconds = session.status === "TERJADWAL" ? Math.max(0, diffSec) : 0;

  return {
    sessionId: session.id,
    status: session.status,
    waitSeconds,
    shouldHaveStarted: session.status === "TERJADWAL" && clock.serverEpochMs >= startMs,
    serverTime: clock.serverTime,
    serverEpochMs: clock.serverEpochMs,
  };
}

/**
 * Menghitung sisa waktu terpusat untuk seluruh kelompok attempt (mis. 500 peserta serentak)
 * menggunakan satu pembacaan jam server yang identik agar semua peserta sinkron.
 */
export function computeBatchAttemptTimeSnapshots(attempts = [], nowMs = Date.now()) {
  const clock = getServerClockSnapshot(nowMs);
  const activeSnapshots = [];
  const expiredAttempts = [];
  const groupedByStation = new Map();

  for (const attempt of attempts) {
    const session = attempt.examParticipant?.session;
    const exam = session?.exam;
    const durationSec = resolveStationDurationSeconds(session, exam);
    const snapshot = computeAttemptTimeSnapshot(attempt, durationSec, clock.serverEpochMs);

    if (snapshot.isExpired) {
      expiredAttempts.push({ attempt, snapshot, durationSec });
    } else {
      activeSnapshots.push({ attempt, snapshot, durationSec });
      const bucket = groupedByStation.get(attempt.stationId) || [];
      bucket.push(snapshot);
      groupedByStation.set(attempt.stationId, bucket);
    }
  }

  return {
    serverTime: clock.serverTime,
    serverEpochMs: clock.serverEpochMs,
    totalChecked: attempts.length,
    activeSnapshots,
    expiredAttempts,
    groupedByStation,
  };
}

export function computeTotalExamRemainingSeconds({
  activeRemainingSeconds = 0,
  currentStationIndex = 1,
  totalStations = 10,
  durationSeconds = DEFAULT_STATION_DURATION_SEC,
}) {
  const safeRemaining = Math.max(0, Math.floor(Number(activeRemainingSeconds) || 0));
  const upcomingStations = Math.max(0, totalStations - Math.max(1, currentStationIndex));
  return safeRemaining + upcomingStations * Math.max(1, durationSeconds);
}
