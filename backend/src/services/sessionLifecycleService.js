import { prisma as defaultPrisma } from "../config/database.js";
import { getRealtimeEmitter } from "../realtime/socketServer.js";
import { createHttpError } from "../utils/httpError.js";
import { SESSION_INCLUDE, serializeSession } from "./adminSessionService.js";
import { buildStationAttemptBlueprints, resolveStationDurationSeconds } from "./rotationPlanService.js";
import { getServerClockSnapshot } from "./timerService.js";
import { recordAudit } from "./auditService.js";

const START_INCLUDE = {
  exam: {
    select: {
      id: true,
      nama: true,
      jumlahStation: true,
      durasiStationDetik: true,
      status: true,
      stations: { where: { isActive: true }, orderBy: { urutan: "asc" }, select: { id: true, urutan: true, isActive: true, nama: true } },
    },
  },
  participants: {
    select: {
      id: true,
      userId: true,
      status: true,
      nomorRotasiAwal: true,
      startedAt: true,
      _count: { select: { stationAttempts: true } },
    },
  },
  supervisors: { select: { id: true } },
};

/**
 * Evaluasi syarat mulai sesi (sama dengan panel admin + pemeriksaan sisi server):
 * status TERJADWAL, ujian SIAP/BERJALAN, station aktif tersedia, >=1 peserta, >=1 pengawas,
 * dan jadwal selesai belum lewat.
 */
export function evaluateSessionStartChecks(session, nowMs = Date.now()) {
  const exam = session?.exam;
  const activeStations = exam?.stations?.length || 0;
  const checks = [
    { id: "status", label: "Sesi berstatus Terjadwal", passed: session?.status === "TERJADWAL" },
    {
      id: "exam",
      label: "Paket ujian Siap/Berjalan",
      passed: Boolean(exam) && (exam.status === "SIAP" || exam.status === "BERJALAN"),
    },
    {
      id: "stations",
      label: "Paket ujian memiliki station aktif",
      passed: activeStations > 0,
    },
    { id: "participants", label: "Minimal 1 peserta terdaftar", passed: (session?.participants?.length || 0) > 0 },
    { id: "supervisors", label: "Minimal 1 pengawas ditugaskan", passed: (session?.supervisors?.length || 0) > 0 },
    {
      id: "window",
      label: "Jadwal selesai sesi belum terlewati",
      passed: Boolean(session?.selesaiAt) && new Date(session.selesaiAt).getTime() > nowMs,
    },
  ];
  return { canStart: checks.every((c) => c.passed), checks };
}

async function loadForStart(prisma, sessionId) {
  const session = await prisma.session.findUnique({ where: { id: sessionId }, include: START_INCLUDE });
  if (!session) throw createHttpError(404, "Sesi gelombang tidak ditemukan.", "SESSION_NOT_FOUND");
  return session;
}

/** Pratinjau syarat mulai: GET /api/admin/sessions/:id/start-checks */
export async function getSessionStartChecks(sessionId, { prisma = defaultPrisma, nowMs = Date.now() } = {}) {
  const session = await loadForStart(prisma, sessionId);
  return { sessionId: session.id, status: session.status, ...evaluateSessionStartChecks(session, nowMs) };
}

/**
 * Mulai sesi secara manual: POST /api/admin/sessions/:id/start
 *
 * - Syarat tidak terpenuhi -> 422 SESSION_NOT_READY + details.checks (yang gagal).
 * - Transisi atomik & aman-balapan: hanya sesi yang masih TERJADWAL yang diubah (409 bila sudah berubah).
 * - Sesi -> BERJALAN (dimulaiAt = jam server), ujian -> BERJALAN.
 * - Peserta TERDAFTAR -> BERJALAN di rotasi #1; attempt station dibuat dari rencana rotasi siklik
 *   (mulai dari nomorRotasiAwal) bila belum ada, dan attempt rotasi #1 langsung BERJALAN.
 * - AuditLog SESSION_STARTED, lalu memancarkan `session:status` & `rotation:next` (realtime).
 */
export async function startSession(
  user,
  sessionId,
  { prisma = defaultPrisma, emitter = getRealtimeEmitter(), nowMs = Date.now() } = {}
) {
  const clock = getServerClockSnapshot(nowMs);
  const nowDate = new Date(clock.serverEpochMs);

  const startedIds = await prisma.$transaction(async (tx) => {
    const session = await loadForStart(tx, sessionId);
    const { canStart, checks } = evaluateSessionStartChecks(session, clock.serverEpochMs);
    if (!canStart) {
      const failed = checks.filter((c) => !c.passed);
      throw createHttpError(
        422,
        `Sesi belum dapat dimulai: ${failed.map((c) => c.label).join(", ")}.`,
        "SESSION_NOT_READY",
        { checks: failed }
      );
    }

    const claimed = await tx.session.updateMany({
      where: { id: session.id, status: "TERJADWAL" },
      data: { status: "BERJALAN", dimulaiAt: nowDate },
    });
    if (claimed.count === 0) {
      throw createHttpError(409, "Status sesi sudah berubah. Muat ulang data sesi.", "SESSION_STATE_CHANGED");
    }

    if (session.exam.status !== "BERJALAN") {
      await tx.exam.update({ where: { id: session.exam.id }, data: { status: "BERJALAN" } });
    }

    const durationSec = resolveStationDurationSeconds(session, session.exam);
    const toStart = session.participants.filter((p) => p.status === "TERDAFTAR");

    const newAttempts = toStart
      .filter((p) => p._count.stationAttempts === 0)
      .flatMap((p) =>
        buildStationAttemptBlueprints({
          stations: session.exam.stations,
          nomorRotasiAwal: p.nomorRotasiAwal,
          durationSeconds: durationSec,
        }).map((bp) => ({
          ...bp,
          examParticipantId: p.id,
          ...(bp.urutanRotasi === 1 ? { status: "BERJALAN", mulaiAt: nowDate } : {}),
        }))
      );
    if (newAttempts.length) {
      await tx.stationAttempt.createMany({ data: newAttempts });
    }

    const ids = toStart.map((p) => p.id);
    if (ids.length) {
      // Attempt rotasi #1 yang sudah ada sebelumnya (mis. dari seed) ikut dimulai.
      await tx.stationAttempt.updateMany({
        where: { examParticipantId: { in: ids }, urutanRotasi: 1, status: "BELUM" },
        data: { status: "BERJALAN", mulaiAt: nowDate, sisaWaktuDetik: durationSec },
      });
      await tx.examParticipant.updateMany({
        where: { id: { in: ids }, status: "TERDAFTAR" },
        data: { status: "BERJALAN", currentStationIndex: 1, startedAt: nowDate },
      });
    }

    await recordAudit(tx, {
      userId: user.id,
      aksi: "SESSION_STARTED",
      entitas: "Session",
      entitasId: session.id,
      metadata: {
        dimulaiAt: nowDate.toISOString(),
        pesertaDimulai: ids.length,
        attemptDibuat: newAttempts.length,
        durasiRotasiDetik: durationSec,
      },
    });

    return ids;
  });

  const [session, firstAttempts] = await Promise.all([
    prisma.session.findUnique({ where: { id: sessionId }, include: SESSION_INCLUDE }),
    startedIds.length
      ? prisma.stationAttempt.findMany({
          where: { examParticipantId: { in: startedIds }, urutanRotasi: 1 },
          select: {
            id: true,
            stationId: true,
            sisaWaktuDetik: true,
            station: { select: { nama: true } },
            examParticipant: { select: { userId: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  emitter?.emitSessionStatus?.({
    sessionId,
    examId: session?.examId,
    status: "BERJALAN",
    serverTime: clock.serverTime,
  });
  for (const attempt of firstAttempts) {
    emitter?.emitRotationNext?.({
      attemptId: attempt.id,
      userId: attempt.examParticipant.userId,
      stationBerikutnya: {
        attemptId: attempt.id,
        stationId: attempt.stationId,
        urutanRotasi: 1,
        nama: attempt.station?.nama || "",
        sisaWaktuDetik: attempt.sisaWaktuDetik,
      },
      serverTime: clock.serverTime,
    });
  }

  return {
    serverTime: clock.serverTime,
    session: serializeSession(session),
    pesertaDimulai: startedIds.length,
  };
}
