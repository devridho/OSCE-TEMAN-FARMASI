import { prisma as defaultPrisma } from "../config/database.js";
import { createHttpError } from "../utils/httpError.js";
import { resolveStationDurationSeconds } from "./rotationPlanService.js";
import {
  computeAttemptTimeSnapshot,
  computeTotalExamRemainingSeconds,
  getServerClockSnapshot,
} from "./timerService.js";

const DONE_ATTEMPT = new Set(["TERKUNCI", "DINILAI"]);
const PARTICIPANT_STATUS_OUT = { TERDAFTAR: "TERDAFTAR", BERJALAN: "SEDANG_UJIAN", SELESAI: "SELESAI", TIDAK_HADIR: "TIDAK_HADIR" };

/**
 * Bentuk papan station sesi dari data mentah + jam server (fungsi murni, mudah diuji).
 * Sisa waktu dihitung dari `mulaiAt` attempt aktif + durasi rotasi, bukan dari jam klien.
 */
export function buildSessionStationBoard(session, nowMs = Date.now()) {
  const clock = getServerClockSnapshot(nowMs);
  const durationSec = resolveStationDurationSeconds(session, session.exam);
  const stations = [...(session.exam?.stations || [])].sort((a, b) => a.urutan - b.urutan);
  const totalStations = stations.length || session.exam?.jumlahStation || 0;
  const stationById = new Map(stations.map((st) => [st.id, st]));

  const participants = (session.participants || []).map((ep) => {
    const attempts = [...(ep.stationAttempts || [])].sort((a, b) => a.urutanRotasi - b.urutanRotasi);
    const active = ep.status === "BERJALAN" ? attempts.find((a) => a.status === "BERJALAN") || null : null;
    const snapshot = active ? computeAttemptTimeSnapshot(active, durationSec, clock.serverEpochMs) : null;
    const completed = ep.status === "SELESAI" ? totalStations : attempts.filter((a) => DONE_ATTEMPT.has(a.status)).length;
    const activeStation = active ? stationById.get(active.stationId) : null;
    const sisaWaktuDetik = snapshot ? snapshot.sisaWaktuDetik : ep.status === "TERDAFTAR" ? durationSec : 0;

    return {
      participantId: ep.id,
      userId: ep.userId,
      nomorPeserta: ep.user?.nomorPeserta || null,
      nama: ep.user?.nama || null,
      status: PARTICIPANT_STATUS_OUT[ep.status] || ep.status,
      urutanMulaiStation: ep.nomorRotasiAwal,
      rotasiKe: ep.currentStationIndex,
      stationAktif: activeStation
        ? { stationId: activeStation.id, nomor: activeStation.urutan, nama: activeStation.nama, attemptId: active.id }
        : null,
      sisaWaktuDetik,
      berakhirAt: snapshot?.endsAt || null,
      waktuHabis: Boolean(snapshot?.isExpired),
      sisaTotalDetik:
        ep.status === "BERJALAN"
          ? computeTotalExamRemainingSeconds({
              activeRemainingSeconds: sisaWaktuDetik,
              currentStationIndex: ep.currentStationIndex || 1,
              totalStations,
              durationSeconds: durationSec,
            })
          : ep.status === "TERDAFTAR"
            ? totalStations * durationSec
            : 0,
      stationSelesai: completed,
      persen: totalStations > 0 ? Math.round((completed / totalStations) * 100) : 0,
    };
  });

  const board = stations.map((st) => {
    const occupants = participants.filter((p) => p.stationAktif?.stationId === st.id);
    return {
      stationId: st.id,
      nomor: st.urutan,
      nama: st.nama,
      isActive: st.isActive !== false,
      pesertaAktif: occupants.map((p) => ({
        participantId: p.participantId,
        nomorPeserta: p.nomorPeserta,
        nama: p.nama,
        sisaWaktuDetik: p.sisaWaktuDetik,
        berakhirAt: p.berakhirAt,
      })),
      jumlahAktif: occupants.length,
      mulaiDiSini: participants.filter((p) => p.urutanMulaiStation === st.urutan).length,
      sisaWaktuMinDetik: occupants.length ? Math.min(...occupants.map((p) => p.sisaWaktuDetik)) : null,
    };
  });

  const totalSlots = participants.length * totalStations;
  const selesaiAtMs = new Date(session.selesaiAt).getTime();
  return {
    serverTime: clock.serverTime,
    serverEpochMs: clock.serverEpochMs,
    session: {
      id: session.id,
      examId: session.examId,
      namaSesi: session.nama,
      status: session.status,
      waktuMulai: new Date(session.mulaiAt).toISOString(),
      waktuSelesai: new Date(session.selesaiAt).toISOString(),
      dimulaiAt: session.dimulaiAt ? new Date(session.dimulaiAt).toISOString() : null,
      durasiRotasiDetik: durationSec,
      sisaWaktuSesiDetik:
        session.status === "BERJALAN" || session.status === "TERJADWAL"
          ? Math.max(0, Math.floor((selesaiAtMs - clock.serverEpochMs) / 1000))
          : 0,
    },
    totalStations,
    summary: {
      total: participants.length,
      belumMulai: participants.filter((p) => p.status === "TERDAFTAR").length,
      sedangUjian: participants.filter((p) => p.status === "SEDANG_UJIAN").length,
      selesai: participants.filter((p) => p.status === "SELESAI").length,
      tidakHadir: participants.filter((p) => p.status === "TIDAK_HADIR").length,
      persenKeseluruhan:
        totalSlots > 0 ? Math.round((participants.reduce((s, p) => s + p.stationSelesai, 0) / totalSlots) * 100) : 0,
    },
    stations: board,
    participants,
  };
}

/**
 * Station aktif & sisa waktu per peserta untuk panel admin: GET /api/admin/sessions/:id/stations
 * (dipakai tab "Station & Papan Pantau"; polling ringan atau dipadukan dengan event realtime).
 */
export async function getSessionStationBoard(sessionId, { prisma = defaultPrisma, nowMs = Date.now() } = {}) {
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: {
      exam: {
        select: {
          id: true,
          jumlahStation: true,
          durasiStationDetik: true,
          stations: { orderBy: { urutan: "asc" }, select: { id: true, urutan: true, nama: true, isActive: true } },
        },
      },
      participants: {
        orderBy: { nomorRotasiAwal: "asc" },
        include: {
          user: { select: { nama: true, nomorPeserta: true } },
          stationAttempts: {
            select: { id: true, stationId: true, urutanRotasi: true, status: true, mulaiAt: true, selesaiAt: true },
          },
        },
      },
    },
  });
  if (!session) throw createHttpError(404, "Sesi gelombang tidak ditemukan.", "SESSION_NOT_FOUND");
  return buildSessionStationBoard(session, nowMs);
}
