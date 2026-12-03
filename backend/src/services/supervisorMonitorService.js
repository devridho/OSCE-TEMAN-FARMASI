import { prisma as defaultPrisma } from "../config/database.js";
import { createHttpError } from "../utils/httpError.js";
import { resolveStationDurationSeconds } from "./rotationPlanService.js";
import { computeAttemptTimeSnapshot, getServerClockSnapshot } from "./timerService.js";

export async function assertSupervisorCanAccessSession(
  user,
  sessionId,
  { prisma = defaultPrisma } = {}
) {
  if (!user) {
    throw createHttpError(401, "Autentikasi diperlukan.", "UNAUTHORIZED");
  }
  if (user.role === "ADMIN") return true;

  const assignment = await prisma.supervisorAssignment.findUnique({
    where: {
      sessionId_userId: {
        sessionId,
        userId: user.id,
      },
    },
  });

  if (!assignment) {
    throw createHttpError(
      403,
      "Anda tidak ditugaskan sebagai pengawas pada sesi ujian ini.",
      "SUPERVISOR_NOT_ASSIGNED"
    );
  }

  return true;
}

export async function listSupervisorAssignedSessions(
  user,
  { prisma = defaultPrisma, nowMs = Date.now() } = {}
) {
  const clock = getServerClockSnapshot(nowMs);
  const whereClause =
    user.role === "ADMIN"
      ? {}
      : {
          supervisors: {
            some: { userId: user.id },
          },
        };

  const sessions = await prisma.session.findMany({
    where: whereClause,
    include: {
      exam: {
        select: {
          id: true,
          nama: true,
          tanggal: true,
          jumlahStation: true,
          durasiStationDetik: true,
          status: true,
        },
      },
      _count: {
        select: { participants: true },
      },
    },
    orderBy: [{ status: "asc" }, { mulaiAt: "desc" }],
  });

  return {
    serverTime: clock.serverTime,
    sessions: sessions.map((ses) => ({
      id: ses.id,
      nama: ses.nama,
      status: ses.status,
      mulaiAt: new Date(ses.mulaiAt).toISOString(),
      selesaiAt: new Date(ses.selesaiAt).toISOString(),
      kapasitas: ses.kapasitas,
      participantCount: ses._count?.participants ?? 0,
      exam: ses.exam,
    })),
  };
}

export function formatSessionMonitorSnapshot({ session, filters = {}, nowMs = Date.now() }) {
  const clock = getServerClockSnapshot(nowMs);
  const durationSec = resolveStationDurationSeconds(session, session.exam);

  const allParticipants = (session.participants || []).map((ep) => {
    const attempts = [...(ep.stationAttempts || [])].sort(
      (a, b) => a.urutanRotasi - b.urutanRotasi
    );
    const activeAttempt =
      attempts.find((a) => a.status === "BERJALAN") ||
      attempts.find((a) => a.urutanRotasi === ep.currentStationIndex) ||
      attempts[0] ||
      null;

    const timeSnapshot = activeAttempt
      ? computeAttemptTimeSnapshot(activeAttempt, durationSec, clock.serverEpochMs)
      : null;

    const incidents = attempts.flatMap((a) =>
      (a.incidents || []).map((inc) => ({
        id: inc.id,
        attemptId: a.id,
        stationId: a.stationId,
        stationIndex: a.urutanRotasi,
        catatan: inc.catatan,
        reportedBy: inc.reporter?.nama || inc.reportedBy,
        createdAt: new Date(inc.createdAt).toISOString(),
      }))
    );

    const totalActionCount = attempts.reduce(
      (sum, a) => sum + (a._count?.actionLogs ?? a.actionLogs?.length ?? 0),
      0
    );

    return {
      participantId: ep.id,
      userId: ep.userId,
      nomorPeserta: ep.user?.nomorPeserta || "-",
      nama: ep.user?.nama || "Peserta",
      email: ep.user?.email || null,
      nomorRotasiAwal: ep.nomorRotasiAwal,
      currentStationIndex: ep.currentStationIndex,
      activeAttemptId: activeAttempt?.id || null,
      activeStationId: activeAttempt?.stationId || null,
      activeStationName: activeAttempt?.station?.nama || "-",
      sisaWaktuDetik:
        ep.status === "BERJALAN" && timeSnapshot
          ? timeSnapshot.sisaWaktuDetik
          : ep.status === "TERDAFTAR"
            ? durationSec
            : 0,
      status: ep.status,
      actionCount: totalActionCount,
      incidentCount: incidents.length,
      incidents: incidents.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ),
      startedAt: ep.startedAt ? new Date(ep.startedAt).toISOString() : null,
      rotasiTerakhirAt: ep.rotasiTerakhirAt ? new Date(ep.rotasiTerakhirAt).toISOString() : null,
      finishedAt: ep.finishedAt ? new Date(ep.finishedAt).toISOString() : null,
    };
  });

  const summary = {
    total: allParticipants.length,
    running: allParticipants.filter((p) => p.status === "BERJALAN").length,
    registered: allParticipants.filter((p) => p.status === "TERDAFTAR").length,
    completed: allParticipants.filter((p) => p.status === "SELESAI").length,
    absent: allParticipants.filter((p) => p.status === "TIDAK_HADIR").length,
    withIncidents: allParticipants.filter((p) => p.incidentCount > 0).length,
    totalIncidents: allParticipants.reduce((sum, p) => sum + p.incidentCount, 0),
  };

  const statusFilter = String(filters.status || "ALL").toUpperCase();
  const stationFilter = String(filters.station || "ALL");
  const query = String(filters.q || "").trim().toLowerCase();

  const filteredParticipants = allParticipants.filter((p) => {
    if (statusFilter === "INCIDENT") {
      if (p.incidentCount === 0) return false;
    } else if (statusFilter !== "ALL" && p.status !== statusFilter) {
      return false;
    }

    if (stationFilter !== "ALL" && String(p.currentStationIndex) !== stationFilter) {
      return false;
    }

    if (query) {
      const hay = `${p.nama} ${p.nomorPeserta} ${p.activeStationName}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }

    return true;
  });

  return {
    serverTime: clock.serverTime,
    session: {
      id: session.id,
      examId: session.examId,
      nama: session.nama,
      status: session.status,
      mulaiAt: new Date(session.mulaiAt).toISOString(),
      selesaiAt: new Date(session.selesaiAt).toISOString(),
      kapasitas: session.kapasitas,
      durasiStationDetik: durationSec,
    },
    exam: session.exam
      ? {
          id: session.exam.id,
          nama: session.exam.nama,
          jumlahStation: session.exam.jumlahStation,
          durasiStationDetik: session.exam.durasiStationDetik,
          status: session.exam.status,
        }
      : null,
    summary,
    participants: filteredParticipants,
  };
}

export async function getSupervisorSessionMonitor(
  user,
  sessionId,
  { filters = {}, prisma = defaultPrisma, nowMs = Date.now() } = {}
) {
  await assertSupervisorCanAccessSession(user, sessionId, { prisma });

  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: {
      exam: true,
      participants: {
        include: {
          user: {
            select: {
              id: true,
              nama: true,
              email: true,
              nomorPeserta: true,
            },
          },
          stationAttempts: {
            include: {
              station: {
                select: { id: true, urutan: true, nama: true },
              },
              incidents: {
                include: {
                  reporter: { select: { id: true, nama: true } },
                },
                orderBy: { createdAt: "desc" },
              },
              _count: {
                select: { actionLogs: true },
              },
            },
            orderBy: { urutanRotasi: "asc" },
          },
        },
        orderBy: { nomorRotasiAwal: "asc" },
      },
    },
  });

  if (!session) {
    throw createHttpError(404, "Sesi ujian tidak ditemukan.", "SESSION_NOT_FOUND");
  }

  return formatSessionMonitorSnapshot({ session, filters, nowMs });
}
