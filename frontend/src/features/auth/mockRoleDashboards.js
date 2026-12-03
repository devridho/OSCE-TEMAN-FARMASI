/**
 * Data tiruan dashboard per peran (Akun & Keamanan Akses).
 * Diasumsikan kelak dilayani GET /api/auth/me + ringkasan per peran:
 * - Admin: ringkasan ujian, sesi, peserta, dan nilai yang menunggu (dari data tiruan panel admin).
 * - Pengawas: sesi yang ditugaskan beserta peserta aktif, waktu kritis, dan insiden.
 * Data peserta tetap memakai Dashboard Peserta yang sudah ada.
 */

import { createInitialMockExams, evaluateExamReadiness } from "../admin/mockAdminExams";
import { createInitialMockSessions } from "../admin/mockAdminSessions";
import { fetchMockSessionResults, RESULT_SESSION_OPTIONS } from "../admin/mockAdminResults";
import { fetchMockSupervisorSessions } from "../pengawas/mockSupervisorMonitor";
import { MOCK_ACCOUNTS } from "./mockAuth";

/** Ambang "waktu kritis" peserta (detik) pada papan pengawas. */
export const CRITICAL_SECONDS = 60;


/** Akun contoh untuk suatu peran (dipakai bila belum ada sesi masuk pada mode tiruan). */
export function getDemoUser(role) {
  const account = MOCK_ACCOUNTS.find((a) => a.role === role && a.isActive);
  if (!account) return null;
  const { isActive, ...user } = account;
  return user;
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isSameLocalDay(iso, nowMs) {
  const a = new Date(iso);
  const b = new Date(nowMs);
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** Ringkasan dashboard admin dari data tiruan panel ujian, sesi, dan rekap. */
export async function fetchMockAdminDashboard({ simulateError = false, nowMs = Date.now() } = {}) {
  await delay(260);
  if (simulateError) throw new Error("Gagal memuat ringkasan dashboard admin dari server.");

  const exams = createInitialMockExams();
  const sessions = createInitialMockSessions();
  const resultSets = await Promise.all(
    RESULT_SESSION_OPTIONS.map((s) => fetchMockSessionResults(s.id).catch(() => null))
  );

  const examStatusCount = ["DRAFT", "SIAP", "BERJALAN", "SELESAI"].reduce(
    (acc, status) => ({ ...acc, [status]: exams.filter((e) => e.status === status).length }),
    {}
  );
  const draftNeedingWork = exams
    .filter((e) => e.status === "DRAFT")
    .map((e) => ({ id: e.id, nama: e.nama, readiness: evaluateExamReadiness(e) }));

  const pendingGrades = resultSets.filter(Boolean).map((data) => ({
    sessionId: data.session.id,
    namaSesi: data.session.namaSesi,
    count: data.participants.reduce((sum, p) => sum + p.attempts.filter((a) => a.status === "TERKUNCI").length, 0),
  }));

  const activeSessions = sessions.filter((s) => s.status === "BERJALAN" || s.status === "TERJADWAL");
  return {
    serverTime: new Date(nowMs).toISOString(),
    stats: {
      totalUjian: exams.length,
      ujianPerStatus: examStatusCount,
      sesiBerjalan: sessions.filter((s) => s.status === "BERJALAN").length,
      sesiHariIni: sessions.filter((s) => isSameLocalDay(s.waktuMulai, nowMs)).length,
      pesertaTerdaftar: activeSessions.reduce((sum, s) => sum + s.participants.length, 0),
      pesertaSedangUjian: sessions.reduce((sum, s) => sum + s.participants.filter((p) => p.status === "SEDANG_UJIAN").length, 0),
      nilaiMenunggu: pendingGrades.reduce((sum, g) => sum + g.count, 0),
    },
    upcomingSessions: activeSessions
      .slice()
      .sort((a, b) => Date.parse(a.waktuMulai) - Date.parse(b.waktuMulai))
      .map((s) => ({
        id: s.id,
        namaSesi: s.namaSesi,
        examNama: s.examNama,
        status: s.status,
        waktuMulai: s.waktuMulai,
        waktuSelesai: s.waktuSelesai,
        peserta: s.participants.length,
        kapasitas: s.kapasitasMaksimal,
        pengawas: s.supervisors.length,
      })),
    draftNeedingWork,
    pendingGrades: pendingGrades.filter((g) => g.count > 0),
  };
}

/** Ringkasan dashboard pengawas dari data tiruan papan pantau. */
export async function fetchMockSupervisorDashboard({ simulateError = false, nowMs = Date.now() } = {}) {
  if (simulateError) {
    await delay(220);
    throw new Error("Gagal memuat sesi yang Anda awasi dari server.");
  }
  const { serverTime, sessions } = await fetchMockSupervisorSessions();

  const mapped = sessions.map((s) => {
    const participants = s.participants || [];
    const running = participants.filter((p) => p.status === "BERJALAN");
    const incidents = participants.flatMap((p) => p.incidents || []);
    return {
      id: s.id,
      nama: s.nama,
      examName: s.examName,
      status: s.status,
      mulaiAt: s.mulaiAt,
      selesaiAt: s.selesaiAt,
      totalPeserta: participants.length,
      sedangUjian: running.length,
      selesai: participants.filter((p) => p.status === "SELESAI").length,
      waktuKritis: running
        .filter((p) => p.sisaWaktuDetik <= CRITICAL_SECONDS)
        .map((p) => ({ nomorPeserta: p.nomorPeserta, nama: p.nama, station: p.activeStationName, sisaWaktuDetik: p.sisaWaktuDetik })),
      insiden: incidents.length,
      insidenTerakhir: incidents
        .slice()
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .slice(0, 3),
    };
  });

  return {
    serverTime: serverTime || new Date(nowMs).toISOString(),
    sessions: mapped,
    totals: {
      sesi: mapped.length,
      sesiBerjalan: mapped.filter((s) => s.status === "BERJALAN").length,
      pesertaDiawasi: mapped.reduce((sum, s) => sum + s.totalPeserta, 0),
      waktuKritis: mapped.reduce((sum, s) => sum + s.waktuKritis.length, 0),
      insiden: mapped.reduce((sum, s) => sum + s.insiden, 0),
    },
  };
}
