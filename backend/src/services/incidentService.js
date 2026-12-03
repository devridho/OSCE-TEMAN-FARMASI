import { prisma as defaultPrisma } from "../config/database.js";
import { getRealtimeEmitter } from "../realtime/socketServer.js";
import { createHttpError } from "../utils/httpError.js";
import { validateIncidentPayload } from "../validators/incidentValidator.js";
import { assertSupervisorCanAccessSession } from "./supervisorMonitorService.js";
import { getServerClockSnapshot } from "./timerService.js";
import { recordAudit } from "./auditService.js";

/**
 * Mencatat insiden oleh pengawas/admin pada satu StationAttempt:
 * POST /api/supervisor/attempts/:id/incidents
 *
 * - Memvalidasi catatan insiden (Zod).
 * - Memastikan pengawas benar-benar ditugaskan pada sesi tersebut (403 jika tidak).
 * - Menyimpan Incident + AuditLog dengan waktu resmi server secara atomik.
 * - Memancarkan event real-time `incident:created` ke ruang sesi & ujian.
 */
export async function createSupervisorIncident(
  user,
  attemptId,
  rawBody,
  { prisma = defaultPrisma, emitter = getRealtimeEmitter(), nowMs = Date.now() } = {}
) {
  const input = validateIncidentPayload(rawBody);
  const clock = getServerClockSnapshot(nowMs);
  const nowDate = new Date(clock.serverEpochMs);

  const attempt = await prisma.stationAttempt.findUnique({
    where: { id: attemptId },
    include: {
      station: { select: { id: true, urutan: true, nama: true } },
      examParticipant: {
        include: {
          user: { select: { id: true, nama: true, nomorPeserta: true } },
          session: { select: { id: true, examId: true, nama: true, status: true } },
        },
      },
    },
  });

  if (!attempt) {
    throw createHttpError(404, "Attempt station tidak ditemukan.", "ATTEMPT_NOT_FOUND");
  }

  const session = attempt.examParticipant?.session;
  if (!session) {
    throw createHttpError(404, "Sesi terkait attempt ini tidak ditemukan.", "SESSION_NOT_FOUND");
  }

  await assertSupervisorCanAccessSession(user, session.id, { prisma });

  const created = await prisma.$transaction(async (tx) => {
    const incident = await tx.incident.create({
      data: {
        stationAttemptId: attempt.id,
        reportedBy: user.id,
        catatan: input.catatan,
        createdAt: nowDate,
      },
      include: {
        reporter: { select: { id: true, nama: true, role: true } },
      },
    });

    if (tx.auditLog?.create) {
      await recordAudit(tx, {
        userId: user.id,
        aksi: "CREATE_INCIDENT",
        entitas: "Incident",
        entitasId: incident.id,
        metadata: {
          sessionId: session.id,
          stationAttemptId: attempt.id,
          participantId: attempt.examParticipant.id,
          urutanRotasi: attempt.urutanRotasi,
        },
        createdAt: nowDate,
      });
    }

    return incident;
  });

  const formatted = {
    id: created.id,
    attemptId: attempt.id,
    stationId: attempt.stationId,
    stationIndex: attempt.urutanRotasi,
    stationName: attempt.station?.nama || "",
    participantId: attempt.examParticipant.id,
    participantName: attempt.examParticipant.user?.nama || "",
    nomorPeserta: attempt.examParticipant.user?.nomorPeserta || "-",
    catatan: created.catatan,
    reportedBy: created.reporter?.nama || user.nama || user.id,
    reportedById: user.id,
    createdAt: new Date(created.createdAt).toISOString(),
  };

  emitter?.emitIncidentCreated?.({
    sessionId: session.id,
    examId: session.examId,
    incidentId: formatted.id,
    attemptId: attempt.id,
    participantId: attempt.examParticipant.id,
    stationIndex: attempt.urutanRotasi,
    catatan: formatted.catatan,
    reportedBy: formatted.reportedBy,
    serverTime: clock.serverTime,
  });

  return {
    serverTime: clock.serverTime,
    incident: formatted,
  };
}

/**
 * Mengambil riwayat insiden dalam satu sesi dengan filter peserta, nomor station / stationId,
 * dan kata kunci pencarian (GET /api/supervisor/sessions/:id/incidents).
 */
export async function listSessionIncidents(
  user,
  sessionId,
  { filters = {}, prisma = defaultPrisma, nowMs = Date.now() } = {}
) {
  await assertSupervisorCanAccessSession(user, sessionId, { prisma });
  const clock = getServerClockSnapshot(nowMs);

  const rawIncidents = await prisma.incident.findMany({
    where: {
      stationAttempt: {
        examParticipant: {
          sessionId,
        },
      },
    },
    include: {
      reporter: { select: { id: true, nama: true, role: true } },
      stationAttempt: {
        include: {
          station: { select: { id: true, urutan: true, nama: true } },
          examParticipant: {
            include: {
              user: { select: { id: true, nama: true, nomorPeserta: true } },
            },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const formattedAll = rawIncidents.map((inc) => {
    const attempt = inc.stationAttempt;
    const ep = attempt?.examParticipant;
    return {
      id: inc.id,
      attemptId: inc.stationAttemptId,
      stationId: attempt?.stationId || null,
      stationIndex: attempt?.urutanRotasi ?? 0,
      stationName: attempt?.station?.nama || "",
      participantId: ep?.id || null,
      participantName: ep?.user?.nama || "",
      nomorPeserta: ep?.user?.nomorPeserta || "-",
      catatan: inc.catatan,
      reportedBy: inc.reporter?.nama || inc.reportedBy,
      reportedById: inc.reportedBy,
      createdAt: new Date(inc.createdAt).toISOString(),
    };
  });

  const participantFilter = String(filters.participantId || "ALL").trim();
  const stationIndexFilter = String(filters.stationIndex || "ALL").trim();
  const stationIdFilter = String(filters.stationId || "ALL").trim();
  const query = String(filters.q || "").trim().toLowerCase();

  const filtered = formattedAll.filter((item) => {
    if (participantFilter && participantFilter !== "ALL" && item.participantId !== participantFilter) {
      return false;
    }
    if (
      stationIndexFilter &&
      stationIndexFilter !== "ALL" &&
      String(item.stationIndex) !== stationIndexFilter
    ) {
      return false;
    }
    if (stationIdFilter && stationIdFilter !== "ALL" && item.stationId !== stationIdFilter) {
      return false;
    }
    if (query) {
      const hay = `${item.catatan} ${item.participantName} ${item.nomorPeserta} ${item.stationName}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  return {
    serverTime: clock.serverTime,
    sessionId,
    totalCount: formattedAll.length,
    filteredCount: filtered.length,
    filters: {
      participantId: participantFilter || "ALL",
      stationIndex: stationIndexFilter || "ALL",
      stationId: stationIdFilter || "ALL",
      q: query,
    },
    incidents: filtered,
  };
}
