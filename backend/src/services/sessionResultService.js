import { prisma as defaultPrisma } from "../config/database.js";
import { createHttpError } from "../utils/httpError.js";
import { resolvePassingScore, serializeStationResult, toNumber } from "./resultService.js";
import { getServerClockSnapshot } from "./timerService.js";

const VERDICTS = ["ALL", "LULUS", "TIDAK_LULUS", "PROSES"];

const round1 = (n) => Math.round(n * 10) / 10;

/**
 * Ringkasan nilai satu peserta (selaras dengan panel): rata-rata station yang sudah dinilai,
 * jumlah station lulus ambang, kelengkapan, dan vonis LULUS/TIDAK_LULUS (atau PROSES bila belum lengkap).
 */
export function summarizeParticipantResults(attempts, passingScore) {
  const graded = attempts.filter((a) => a.status === "DINILAI" && a.nilai !== null);
  const total = graded.reduce((sum, a) => sum + a.nilai, 0);
  const average = graded.length > 0 ? round1(total / graded.length) : null;
  const isComplete = attempts.length > 0 && graded.length === attempts.length;
  return {
    gradedCount: graded.length,
    totalStations: attempts.length,
    average,
    passedStations: graded.filter((a) => a.nilai >= passingScore).length,
    pendingGrade: attempts.filter((a) => a.status === "TERKUNCI").length,
    isComplete,
    verdict: !isComplete ? "PROSES" : average >= passingScore ? "LULUS" : "TIDAK_LULUS",
  };
}

function serializeStation(st) {
  const config = st.skenarioConfig && typeof st.skenarioConfig === "object" ? st.skenarioConfig : {};
  return { id: st.id, urutan: st.urutan, nama: st.nama, kodeSkenario: config.kodeSkenario || null };
}

/** Selaraskan attempt peserta ke urutan station ujian; station tanpa attempt = BELUM. */
function alignAttempts(ep, stations) {
  const byStation = new Map((ep.stationAttempts || []).map((a) => [a.stationId, a]));
  return stations.map((st) => {
    const attempt = byStation.get(st.id);
    if (!attempt) {
      return {
        attemptId: null,
        examParticipantId: ep.id,
        stationId: st.id,
        status: "BELUM",
        nilai: null,
        catatan: "",
        lulus: null,
        ambangLulus: null,
        dinilaiOleh: null,
        dinilaiAt: null,
        revisi: null,
      };
    }
    return { ...serializeStationResult({ ...attempt, examParticipantId: ep.id }, attempt.result), urutanRotasi: attempt.urutanRotasi };
  });
}

/** Bangun matriks hasil sesi dari data mentah (fungsi murni). */
export function buildSessionResults(session, nowMs = Date.now()) {
  const passingScore = resolvePassingScore(session.exam);
  const stations = [...(session.exam?.stations || [])].sort((a, b) => a.urutan - b.urutan).map(serializeStation);
  const participants = (session.participants || []).map((ep) => {
    const attempts = alignAttempts(ep, stations);
    return {
      examParticipantId: ep.id,
      userId: ep.userId,
      nomorPeserta: ep.user?.nomorPeserta || null,
      nama: ep.user?.nama || null,
      email: ep.user?.email || null,
      statusPeserta: ep.status,
      attempts,
      summary: summarizeParticipantResults(attempts, passingScore),
    };
  });

  return {
    serverTime: getServerClockSnapshot(nowMs).serverTime,
    session: {
      id: session.id,
      namaSesi: session.nama,
      examId: session.examId,
      examNama: session.exam?.nama || null,
      status: session.status,
      waktuMulai: session.mulaiAt ? new Date(session.mulaiAt).toISOString() : null,
      waktuSelesai: session.selesaiAt ? new Date(session.selesaiAt).toISOString() : null,
    },
    passingScore,
    stations,
    participants,
  };
}

const RESULTS_INCLUDE = {
  exam: {
    select: {
      id: true,
      nama: true,
      ambangLulus: true,
      stations: { orderBy: { urutan: "asc" }, select: { id: true, urutan: true, nama: true, skenarioConfig: true } },
    },
  },
  participants: {
    orderBy: { nomorRotasiAwal: "asc" },
    include: {
      user: { select: { nama: true, email: true, nomorPeserta: true } },
      stationAttempts: {
        orderBy: { urutanRotasi: "asc" },
        include: { result: { include: { grader: { select: { nama: true } } } } },
      },
    },
  },
};

/** Muat data hasil satu sesi (dipakai rekap peserta, ringkasan station, dan ekspor CSV). */
export async function loadSessionResults(sessionId, { prisma = defaultPrisma, nowMs = Date.now(), participantId } = {}) {
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: participantId
      ? { ...RESULTS_INCLUDE, participants: { ...RESULTS_INCLUDE.participants, where: { id: participantId } } }
      : RESULTS_INCLUDE,
  });
  if (!session) throw createHttpError(404, "Sesi tidak ditemukan atau belum memiliki hasil.", "SESSION_NOT_FOUND");
  return buildSessionResults(session, nowMs);
}

function parseResultsQuery(query = {}) {
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 80).toLowerCase() : "";
  const verdict = typeof query.verdict === "string" ? query.verdict.trim().toUpperCase() || "ALL" : "ALL";
  if (!VERDICTS.includes(verdict)) {
    throw createHttpError(400, "Filter vonis harus ALL, LULUS, TIDAK_LULUS, atau PROSES.", "INVALID_RESULTS_QUERY", {
      verdict: ["Filter vonis harus ALL, LULUS, TIDAK_LULUS, atau PROSES."],
    });
  }
  return { q, verdict };
}

/**
 * Rekap hasil per peserta: GET /api/admin/sessions/:id/results?q=&verdict=
 * Matriks peserta x station (nilai, status, penilai) + ringkasan per peserta dan agregat sesi.
 */
export async function getSessionResults(sessionId, rawQuery = {}, { prisma = defaultPrisma, nowMs = Date.now() } = {}) {
  const filters = parseResultsQuery(rawQuery);
  const data = await loadSessionResults(sessionId, { prisma, nowMs });

  const participants = data.participants.filter((p) => {
    if (filters.verdict !== "ALL" && p.summary.verdict !== filters.verdict) return false;
    if (filters.q && !`${p.nama || ""} ${p.nomorPeserta || ""}`.toLowerCase().includes(filters.q)) return false;
    return true;
  });

  const all = data.participants;
  const averages = all.map((p) => p.summary.average).filter((v) => v !== null);
  return {
    ...data,
    filters,
    participants,
    totals: {
      peserta: all.length,
      lulus: all.filter((p) => p.summary.verdict === "LULUS").length,
      tidakLulus: all.filter((p) => p.summary.verdict === "TIDAK_LULUS").length,
      proses: all.filter((p) => p.summary.verdict === "PROSES").length,
      menungguNilai: all.reduce((s, p) => s + p.summary.pendingGrade, 0),
      rataRataSesi: averages.length ? round1(averages.reduce((s, v) => s + v, 0) / averages.length) : null,
    },
  };
}

/** Detail hasil satu peserta: GET /api/admin/sessions/:id/results/participants/:participantId */
export async function getParticipantResult(sessionId, participantId, { prisma = defaultPrisma, nowMs = Date.now() } = {}) {
  const data = await loadSessionResults(sessionId, { prisma, nowMs, participantId });
  const participant = data.participants.find((p) => p.examParticipantId === participantId);
  if (!participant) {
    throw createHttpError(404, "Peserta tidak terdaftar pada sesi ini.", "PARTICIPANT_NOT_FOUND");
  }
  return { serverTime: data.serverTime, session: data.session, passingScore: data.passingScore, stations: data.stations, participant };
}

/**
 * Daftar sesi yang memiliki hasil (BERJALAN/SELESAI): GET /api/admin/results/sessions
 */
export async function listResultSessions(user, { prisma = defaultPrisma, nowMs = Date.now() } = {}) {
  const sessions = await prisma.session.findMany({
    where: { status: { in: ["BERJALAN", "SELESAI"] } },
    orderBy: [{ mulaiAt: "desc" }],
    select: {
      id: true,
      nama: true,
      status: true,
      mulaiAt: true,
      exam: { select: { nama: true, ambangLulus: true } },
      _count: { select: { participants: true } },
    },
  });
  return {
    serverTime: getServerClockSnapshot(nowMs).serverTime,
    admin: user ? { id: user.id, nama: user.nama, email: user.email, role: user.role } : null,
    sessions: sessions.map((s) => ({
      id: s.id,
      namaSesi: s.nama,
      examNama: s.exam?.nama || null,
      status: s.status,
      waktuMulai: s.mulaiAt ? new Date(s.mulaiAt).toISOString() : null,
      jumlahPeserta: s._count?.participants ?? 0,
      passingScore: toNumber(s.exam?.ambangLulus) ?? 70,
    })),
  };
}
