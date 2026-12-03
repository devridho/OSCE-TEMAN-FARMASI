import { prisma as defaultPrisma } from "../config/database.js";
import { createHttpError } from "../utils/httpError.js";
import { loadSessionResults } from "./sessionResultService.js";
import { buildStationStatistics } from "./stationStatisticsService.js";
import { recordAudit } from "./auditService.js";

export const EXPORT_TYPES = ["peserta", "station"];
const VERDICT_CSV_LABEL = { LULUS: "Lulus", TIDAK_LULUS: "Tidak Lulus", PROSES: "Dalam Proses" };
const BOM = "﻿";

/** Escape satu sel CSV (RFC 4180) dan netralkan formula injection spreadsheet (=, +, -, @, tab, CR). */
export function toCsvCell(value) {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows) {
  return rows.map((row) => row.map(toCsvCell).join(",")).join("\r\n");
}

const stationCode = (st) => `S${String(st.urutan).padStart(2, "0")}`;

/** CSV rekap per peserta (kolom sama dengan ekspor panel): identitas, S01..Sn, rata-rata, lulus ambang, dinilai, status. */
export function buildParticipantResultsCsv(resultData) {
  const { stations, participants } = resultData;
  const header = [
    "No. Peserta",
    "Nama",
    "Email",
    ...stations.map(stationCode),
    "Rata-rata",
    "Station Lulus Ambang",
    "Station Dinilai",
    "Status",
  ];
  const body = participants.map((p) => [
    p.nomorPeserta,
    p.nama,
    p.email,
    ...stations.map((st) => {
      const attempt = p.attempts.find((a) => a.stationId === st.id);
      if (!attempt || attempt.status === "BELUM" || attempt.status === "BERJALAN") return "";
      return attempt.status === "DINILAI" ? attempt.nilai : "Belum dinilai";
    }),
    p.summary.average ?? "",
    p.summary.passedStations,
    p.summary.gradedCount,
    VERDICT_CSV_LABEL[p.summary.verdict],
  ]);
  return toCsv([header, ...body]);
}

/** CSV ringkasan per station: rata-rata, min, maks, median, tingkat lulus, status penilaian. */
export function buildStationSummaryCsv(resultData) {
  const { stations } = buildStationStatistics(resultData);
  const header = [
    "Station",
    "Nama Station",
    "Kode Skenario",
    "Rata-rata",
    "Nilai Min",
    "Nilai Maks",
    "Median",
    "Persen Lulus Ambang",
    "Di Bawah Ambang",
    "Dinilai",
    "Menunggu Nilai",
    "Belum Dikerjakan",
  ];
  const body = stations.map((st) => [
    stationCode(st),
    st.nama,
    st.kodeSkenario,
    st.average ?? "",
    st.min ?? "",
    st.max ?? "",
    st.median ?? "",
    st.passRate ?? "",
    st.belowPassing,
    st.gradedCount,
    st.pendingGrade,
    st.notStarted,
  ]);
  return toCsv([header, ...body]);
}

/** Nama berkas aman (ASCII, tanpa karakter khusus header) untuk Content-Disposition. */
export function buildExportFilename(type, namaSesi, nowMs = Date.now()) {
  const slug =
    String(namaSesi || "sesi")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "sesi";
  return `rekap-${type}-${slug}-${new Date(nowMs).toISOString().slice(0, 10)}.csv`;
}

/**
 * Ekspor CSV rekap sesi: GET /api/admin/sessions/:id/results/export?type=peserta|station
 * - BOM UTF-8 agar terbaca rapi di Excel; sel dinetralkan dari formula injection.
 * - 422 NO_RESULTS bila sesi belum punya peserta; setiap ekspor dicatat di AuditLog (jejak unduhan data nilai).
 * Mengembalikan { filename, content, rowCount } — controller yang menulis header unduhan.
 */
export async function exportSessionResultsCsv(user, sessionId, rawQuery = {}, { prisma = defaultPrisma, nowMs = Date.now() } = {}) {
  const type = typeof rawQuery.type === "string" && rawQuery.type.trim() ? rawQuery.type.trim().toLowerCase() : "peserta";
  if (!EXPORT_TYPES.includes(type)) {
    throw createHttpError(400, "Jenis ekspor harus 'peserta' atau 'station'.", "INVALID_EXPORT_TYPE", {
      type: ["Jenis ekspor harus 'peserta' atau 'station'."],
    });
  }

  const data = await loadSessionResults(sessionId, { prisma, nowMs });
  if (data.participants.length === 0) {
    throw createHttpError(422, "Tidak ada hasil untuk diekspor pada sesi ini.", "NO_RESULTS");
  }

  const csv = type === "station" ? buildStationSummaryCsv(data) : buildParticipantResultsCsv(data);
  const rowCount = type === "station" ? data.stations.length : data.participants.length;

  await recordAudit(prisma, {
    userId: user.id,
    aksi: "RESULTS_EXPORTED",
    entitas: "Session",
    entitasId: sessionId,
    metadata: { type, rowCount },
  });

  return { filename: buildExportFilename(type, data.session.namaSesi, nowMs), content: `${BOM}${csv}`, rowCount };
}
