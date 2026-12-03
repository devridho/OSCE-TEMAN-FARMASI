import { resolveStationDurationSeconds } from "./rotationPlanService.js";
import { prisma as defaultPrisma } from "../config/database.js";
import { buildFallbackScenarioConfig } from "../data/defaultStationScenarios.js";
import { createHttpError } from "../utils/httpError.js";
import { computeAttemptTimeSnapshot, getServerClockSnapshot } from "./timerService.js";

export function buildScenarioPayload(station) {
  const baseConfig =
    station.skenarioConfig && typeof station.skenarioConfig === "object"
      ? station.skenarioConfig
      : buildFallbackScenarioConfig(station);

  return {
    stationId: station.id,
    urutan: station.urutan,
    nama: station.nama,
    deskripsi: station.deskripsi,
    skenarioPath: station.skenarioPath,
    versiSkenario: station.versiSkenario,
    kodeSkenario: baseConfig.kodeSkenario || `SCN-${String(station.urutan).padStart(2, "0")}`,
    webExportUrl: baseConfig.webExportUrl || `/godot-exports/station-${String(station.urutan).padStart(2, "0")}/index.html`,
    ruangan: baseConfig.ruangan || "Ruang Praktik Apoteker OSCE",
    vignette: baseConfig.vignette || station.deskripsi,
    pasien: baseConfig.pasien || null,
    objekInteraktif: Array.isArray(baseConfig.objekInteraktif) ? baseConfig.objekInteraktif : [],
    aksiTersedia: Array.isArray(baseConfig.aksiTersedia) ? baseConfig.aksiTersedia : [],
  };
}

/**
 * Mengambil konfigurasi skenario 3D untuk satu station (GET /api/simulation/scenarios/:stationId).
 * Mencegah peserta mengintip skenario station yang belum sampai giliran rotasinya.
 */
export async function getScenarioForParticipant(
  userId,
  stationId,
  { prisma = defaultPrisma, nowMs = Date.now() } = {}
) {
  const clock = getServerClockSnapshot(nowMs);
  const station = await prisma.station.findUnique({
    where: { id: stationId },
  });

  if (!station || !station.isActive) {
    throw createHttpError(404, "Skenario station tidak ditemukan atau nonaktif.", "STATION_NOT_FOUND");
  }

  const attempt = await prisma.stationAttempt.findFirst({
    where: {
      stationId,
      examParticipant: {
        userId,
      },
    },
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
    throw createHttpError(
      403,
      "Anda tidak terdaftar pada station ini.",
      "STATION_NOT_ASSIGNED"
    );
  }

  if (attempt.status === "BELUM") {
    throw createHttpError(
      403,
      "Skenario station ini belum terbuka. Mulai station sesuai urutan rotasi Anda terlebih dahulu.",
      "SCENARIO_NOT_YET_UNLOCKED"
    );
  }

  const durationSec = resolveStationDurationSeconds(attempt.examParticipant?.session, attempt.examParticipant?.session?.exam);
  const timeSnapshot = computeAttemptTimeSnapshot(attempt, durationSec, clock.serverEpochMs);

  return {
    serverTime: clock.serverTime,
    attemptId: attempt.id,
    attemptStatus: timeSnapshot.effectiveStatus,
    sisaWaktuDetik: timeSnapshot.sisaWaktuDetik,
    scenario: buildScenarioPayload(station),
  };
}

/**
 * Mengambil detail lengkap satu attempt aktif beserta skenario 3D dan riwayat aksinya
 * (GET /api/participant/attempts/:id).
 */
export async function getParticipantAttemptDetail(
  userId,
  attemptId,
  { prisma = defaultPrisma, nowMs = Date.now() } = {}
) {
  const clock = getServerClockSnapshot(nowMs);
  const attempt = await prisma.stationAttempt.findUnique({
    where: { id: attemptId },
    include: {
      station: true,
      actionLogs: {
        orderBy: { serverTimestamp: "desc" },
      },
      examParticipant: {
        include: {
          user: {
            select: {
              id: true,
              nama: true,
              email: true,
              role: true,
              nomorPeserta: true,
            },
          },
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
      "Anda tidak berhak membuka data station milik peserta lain.",
      "FORBIDDEN_ATTEMPT"
    );
  }

  if (attempt.status === "BELUM") {
    throw createHttpError(
      409,
      "Station ini belum dimulai. Mulai melalui dashboard peserta terlebih dahulu.",
      "STATION_NOT_STARTED"
    );
  }

  const session = attempt.examParticipant.session;
  const exam = session.exam;
  const durationSec = resolveStationDurationSeconds(session, exam);
  const timeSnapshot = computeAttemptTimeSnapshot(attempt, durationSec, clock.serverEpochMs);

  return {
    serverTime: clock.serverTime,
    user: attempt.examParticipant.user,
    exam: {
      id: exam.id,
      nama: exam.nama,
      jumlahStation: exam.jumlahStation,
      durasiStationDetik: durationSec,
      status: exam.status,
    },
    session: {
      id: session.id,
      nama: session.nama,
      status: session.status,
    },
    attempt: {
      id: attempt.id,
      stationId: attempt.stationId,
      urutanRotasi: attempt.urutanRotasi,
      mulaiAt: timeSnapshot.mulaiAt,
      selesaiAt: attempt.selesaiAt ? new Date(attempt.selesaiAt).toISOString() : null,
      endsAt: timeSnapshot.endsAt,
      status: timeSnapshot.effectiveStatus,
      sisaWaktuDetik: timeSnapshot.sisaWaktuDetik,
      isExpired: timeSnapshot.isExpired,
      station: {
        id: attempt.station.id,
        urutan: attempt.station.urutan,
        nama: attempt.station.nama,
        deskripsi: attempt.station.deskripsi,
        skenarioPath: attempt.station.skenarioPath,
        versiSkenario: attempt.station.versiSkenario,
      },
    },
    scenario: buildScenarioPayload(attempt.station),
    actionLogs: (attempt.actionLogs || []).map((log) => ({
      id: log.id,
      tipeAksi: log.tipeAksi,
      payload: log.payload,
      clientTimestamp: new Date(log.clientTimestamp).toISOString(),
      serverTimestamp: new Date(log.serverTimestamp).toISOString(),
      isValid: log.isValid,
      alasanValidasi: log.alasanValidasi || null,
      idempotencyKey: log.idempotencyKey,
    })),
  };
}
