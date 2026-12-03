import { prisma as defaultPrisma } from "../config/database.js";
import { loadSessionResults } from "./sessionResultService.js";

const round1 = (n) => Math.round(n * 10) / 10;

/** Rentang distribusi nilai untuk grafik batang per station. */
export const SCORE_BUCKETS = [
  { label: "0-59", min: 0, max: 59.9 },
  { label: "60-69", min: 60, max: 69.9 },
  { label: "70-79", min: 70, max: 79.9 },
  { label: "80-89", min: 80, max: 89.9 },
  { label: "90-100", min: 90, max: 100 },
];

function median(sorted) {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : round1((sorted[mid - 1] + sorted[mid]) / 2);
}

/**
 * Statistik satu station (selaras dengan panel): rata-rata, min/maks, median, simpangan baku,
 * jumlah dinilai, di bawah ambang, menunggu nilai (TERKUNCI), belum dikerjakan, persentase lulus,
 * dan distribusi nilai per rentang.
 */
export function summarizeStationResults(stationId, participants, passingScore) {
  const attempts = participants.map((p) => p.attempts.find((a) => a.stationId === stationId)).filter(Boolean);
  const scores = attempts
    .filter((a) => a.status === "DINILAI" && a.nilai !== null)
    .map((a) => a.nilai)
    .sort((a, b) => a - b);
  const count = scores.length;
  const mean = count ? scores.reduce((s, v) => s + v, 0) / count : null;
  const belowPassing = scores.filter((v) => v < passingScore).length;
  const variance = count ? scores.reduce((s, v) => s + (v - mean) ** 2, 0) / count : null;

  return {
    gradedCount: count,
    average: mean === null ? null : round1(mean),
    min: count ? scores[0] : null,
    max: count ? scores[count - 1] : null,
    median: median(scores),
    stdDev: variance === null ? null : round1(Math.sqrt(variance)),
    belowPassing,
    pendingGrade: attempts.filter((a) => a.status === "TERKUNCI").length,
    notStarted: attempts.filter((a) => a.status === "BELUM" || a.status === "BERJALAN").length,
    passRate: count ? Math.round(((count - belowPassing) / count) * 100) : null,
    distribution: SCORE_BUCKETS.map((b) => ({
      label: b.label,
      count: scores.filter((v) => v >= b.min && v <= b.max).length,
    })),
  };
}

/** Bangun statistik semua station + sorotan (station tersulit/termudah) dari data hasil sesi. */
export function buildStationStatistics(resultData) {
  const stations = resultData.stations.map((st) => ({
    ...st,
    ...summarizeStationResults(st.id, resultData.participants, resultData.passingScore),
  }));
  const ranked = stations.filter((s) => s.average !== null).sort((a, b) => a.average - b.average);
  const totalGraded = stations.reduce((s, st) => s + st.gradedCount, 0);
  const totalBelow = stations.reduce((s, st) => s + st.belowPassing, 0);

  return {
    serverTime: resultData.serverTime,
    session: resultData.session,
    passingScore: resultData.passingScore,
    totalParticipants: resultData.participants.length,
    stations,
    highlights: {
      tersulit: ranked[0] ? { stationId: ranked[0].id, nama: ranked[0].nama, average: ranked[0].average } : null,
      termudah: ranked.length
        ? { stationId: ranked[ranked.length - 1].id, nama: ranked[ranked.length - 1].nama, average: ranked[ranked.length - 1].average }
        : null,
      totalDinilai: totalGraded,
      totalMenungguNilai: stations.reduce((s, st) => s + st.pendingGrade, 0),
      persenLulusKeseluruhan: totalGraded ? Math.round(((totalGraded - totalBelow) / totalGraded) * 100) : null,
    },
  };
}

/** Statistik rekap per station: GET /api/admin/sessions/:id/results/stations */
export async function getStationStatistics(sessionId, { prisma = defaultPrisma, nowMs = Date.now() } = {}) {
  const data = await loadSessionResults(sessionId, { prisma, nowMs });
  return buildStationStatistics(data);
}
