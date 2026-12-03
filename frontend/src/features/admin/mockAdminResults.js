/**
 * Data tiruan (stub) untuk fitur Admin: Hasil & Rekap Ujian.
 * Mengasumsikan kontrak REST (belum ada di tabel API PRD, diimplementasikan backend nanti):
 * - GET /api/admin/results/sessions                -> daftar sesi yang punya hasil
 * - GET /api/admin/sessions/:id/results            -> matriks hasil peserta x station
 * Skema mengikuti PRD Bagian 6: StationAttempt (status BELUM/BERJALAN/TERKUNCI/DINILAI) + Result
 * (nilai, catatan, dinilaiOleh, dinilaiAt).
 */

import { ADMIN_USER, SIMULATION_SCENARIO_LIBRARY } from "./mockAdminExams";
import { MOCK_PARTICIPANT_DIRECTORY, MOCK_SUPERVISOR_DIRECTORY } from "./mockAdminSessions";

/** Ambang kelulusan per station (asumsi tiruan sampai aturan penilaian final ditetapkan). */
export const PASSING_SCORE = 70;

export const RESULT_STATIONS = SIMULATION_SCENARIO_LIBRARY.slice(0, 10).map((scn, idx) => ({
  id: `stn-res-${String(idx + 1).padStart(2, "0")}`,
  urutan: idx + 1,
  nama: scn.judul,
  kodeSkenario: scn.kodeSkenario,
}));

export const RESULT_SESSION_OPTIONS = [
  {
    id: "ses-2026-g0",
    namaSesi: "Gelombang Uji Coba - Kemarin",
    examNama: "Ujian OSCE Apoteker Gelombang Nasional 2026",
    status: "SELESAI",
  },
  {
    id: "ses-2026-g1",
    namaSesi: "Gelombang 1 - Pagi",
    examNama: "Ujian OSCE Apoteker Gelombang Nasional 2026",
    status: "BERJALAN",
  },
];

/** Generator angka semu deterministik agar data tiruan stabil antar muat ulang. */
function seededScore(seed) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  const frac = x - Math.floor(x);
  return Math.round(55 + frac * 45); // 55..100
}

function buildAttempt(sessionIdx, participantIdx, station, { completedStations }) {
  const seed = sessionIdx * 1000 + participantIdx * 37 + station.urutan * 7;
  const grader = MOCK_SUPERVISOR_DIRECTORY[(participantIdx + station.urutan) % MOCK_SUPERVISOR_DIRECTORY.length];

  if (station.urutan > completedStations) {
    return { stationId: station.id, status: "BELUM", nilai: null, catatan: "", dinilaiOleh: null, dinilaiAt: null };
  }
  // Station terakhir yang dilalui pada sesi berjalan: terkunci tapi belum dinilai.
  if (completedStations < RESULT_STATIONS.length && station.urutan === completedStations) {
    return { stationId: station.id, status: "TERKUNCI", nilai: null, catatan: "", dinilaiOleh: null, dinilaiAt: null };
  }

  const nilai = seededScore(seed);
  return {
    stationId: station.id,
    status: "DINILAI",
    nilai,
    catatan:
      nilai < PASSING_SCORE
        ? "Langkah kritis terlewat; perlu penguatan prosedur."
        : nilai >= 90
          ? "Tindakan runtut dan komunikasi efektif."
          : "Sesuai prosedur dengan catatan minor.",
    dinilaiOleh: grader.nama,
    dinilaiAt: new Date(Date.now() - (RESULT_STATIONS.length - station.urutan + 1) * 11 * 60 * 1000).toISOString(),
  };
}

function buildSessionResults(sessionId) {
  const sessionIdx = RESULT_SESSION_OPTIONS.findIndex((s) => s.id === sessionId);
  const session = RESULT_SESSION_OPTIONS[sessionIdx];
  if (!session) return null;

  const isFinished = session.status === "SELESAI";
  const roster = isFinished ? MOCK_PARTICIPANT_DIRECTORY.slice(0, 6) : MOCK_PARTICIPANT_DIRECTORY.slice(0, 4);

  const participants = roster.map((person, pIdx) => {
    const completedStations = isFinished ? RESULT_STATIONS.length : 3 + (pIdx % 3);
    return {
      examParticipantId: `ep-${sessionId}-${pIdx + 1}`,
      userId: person.userId,
      nomorPeserta: person.nomorPeserta,
      nama: person.nama,
      email: person.email,
      attempts: RESULT_STATIONS.map((station) =>
        buildAttempt(sessionIdx + 1, pIdx + 1, station, { completedStations })
      ),
    };
  });

  return { session, stations: RESULT_STATIONS, participants, passingScore: PASSING_SCORE };
}

export async function fetchMockResultSessions({ simulateError = false } = {}) {
  await new Promise((resolve) => setTimeout(resolve, 180));
  if (simulateError) {
    throw new Error("Gagal memuat daftar sesi yang memiliki hasil ujian.");
  }
  return { serverTime: new Date().toISOString(), admin: ADMIN_USER, sessions: RESULT_SESSION_OPTIONS };
}

export async function fetchMockSessionResults(sessionId, { simulateError = false, empty = false } = {}) {
  await new Promise((resolve) => setTimeout(resolve, 240));
  if (simulateError) {
    throw new Error("Gagal memuat rekap hasil sesi dari server.");
  }
  const data = buildSessionResults(sessionId);
  if (!data) {
    throw new Error("Sesi tidak ditemukan atau belum memiliki hasil.");
  }
  return {
    serverTime: new Date().toISOString(),
    ...data,
    participants: empty ? [] : data.participants,
  };
}

/**
 * Validasi form penilaian station (nilai 0–100, maks 1 desimal; catatan wajib bila di bawah ambang).
 */
export function validateStationGrade(payload, { passingScore = PASSING_SCORE } = {}) {
  const errors = {};
  const rawNilai = String(payload?.nilai ?? "").trim().replace(",", ".");
  const nilai = Number(rawNilai);
  const catatan = String(payload?.catatan || "").trim();

  if (!rawNilai) {
    errors.nilai = "Nilai station wajib diisi.";
  } else if (Number.isNaN(nilai)) {
    errors.nilai = "Nilai harus berupa angka.";
  } else if (nilai < 0 || nilai > 100) {
    errors.nilai = "Nilai harus berada di rentang 0 sampai 100.";
  } else if (!/^\d+(\.\d)?$/.test(rawNilai)) {
    errors.nilai = "Nilai maksimal memiliki 1 angka desimal.";
  }

  if (!errors.nilai && nilai < passingScore && catatan.length < 10) {
    errors.catatan = `Nilai di bawah ambang ${passingScore}: tuliskan catatan alasan minimal 10 karakter.`;
  } else if (catatan.length > 500) {
    errors.catatan = "Catatan maksimal 500 karakter.";
  }

  return { isValid: Object.keys(errors).length === 0, errors, nilai, catatan };
}

/**
 * Stub simpan penilaian station (asumsi PUT /api/admin/attempts/:id/result).
 * Mengembalikan objek hasil sesi yang sudah diperbarui (immutable).
 */
export async function saveMockStationGrade(
  resultData,
  examParticipantId,
  stationId,
  payload,
  { graderName = ADMIN_USER.nama, simulateServerError = false } = {}
) {
  await new Promise((resolve) => setTimeout(resolve, 260));

  if (simulateServerError) {
    throw new Error("Server menolak penyimpanan nilai karena simulasi gangguan jaringan.");
  }
  const check = validateStationGrade(payload, { passingScore: resultData?.passingScore });
  if (!check.isValid) {
    const err = new Error("Form penilaian belum valid. Periksa kolom yang ditandai.");
    err.fieldErrors = check.errors;
    throw err;
  }

  const participant = resultData?.participants.find((p) => p.examParticipantId === examParticipantId);
  const attempt = participant?.attempts.find((a) => a.stationId === stationId);
  if (!attempt) {
    throw new Error("Pengerjaan station tidak ditemukan.");
  }
  if (attempt.status === "BELUM" || attempt.status === "BERJALAN") {
    throw new Error("Station belum terkunci sehingga belum dapat dinilai.");
  }

  const updatedAttempt = {
    ...attempt,
    status: "DINILAI",
    nilai: check.nilai,
    catatan: check.catatan,
    dinilaiOleh: graderName,
    dinilaiAt: new Date().toISOString(),
  };

  return {
    ...resultData,
    participants: resultData.participants.map((p) =>
      p.examParticipantId !== examParticipantId
        ? p
        : { ...p, attempts: p.attempts.map((a) => (a.stationId === stationId ? updatedAttempt : a)) }
    ),
  };
}

/** Escape satu sel CSV (RFC 4180) dan netralkan formula injection di spreadsheet. */
function toCsvCell(value) {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(rows) {
  return rows.map((row) => row.map(toCsvCell).join(",")).join("\r\n");
}

const VERDICT_CSV_LABEL = { LULUS: "Lulus", TIDAK_LULUS: "Tidak Lulus", PROSES: "Dalam Proses" };

/** CSV rekap per peserta: identitas, nilai S01..S10, rata-rata, jumlah lulus ambang, status. */
export function buildParticipantResultsCsv(resultData) {
  const { stations, participants, passingScore } = resultData;
  const header = [
    "No. Peserta",
    "Nama",
    "Email",
    ...stations.map((st) => `S${String(st.urutan).padStart(2, "0")}`),
    "Rata-rata",
    "Station Lulus Ambang",
    "Station Dinilai",
    "Status",
  ];
  const body = participants.map((p) => {
    const summary = summarizeParticipant(p, passingScore);
    return [
      p.nomorPeserta,
      p.nama,
      p.email,
      ...stations.map((st) => {
        const attempt = p.attempts.find((a) => a.stationId === st.id);
        if (!attempt || attempt.status === "BELUM" || attempt.status === "BERJALAN") return "";
        return attempt.status === "DINILAI" ? attempt.nilai : "Belum dinilai";
      }),
      summary.average ?? "",
      summary.passedStations,
      summary.gradedCount,
      VERDICT_CSV_LABEL[summary.verdict],
    ];
  });
  return toCsv([header, ...body]);
}

/** CSV ringkasan per station: rata-rata, min, maks, tingkat lulus, status penilaian. */
export function buildStationSummaryCsv(resultData) {
  const { stations, participants, passingScore } = resultData;
  const header = [
    "Station",
    "Nama Station",
    "Kode Skenario",
    "Rata-rata",
    "Nilai Min",
    "Nilai Maks",
    "Persen Lulus Ambang",
    "Di Bawah Ambang",
    "Dinilai",
    "Menunggu Nilai",
    "Belum Dikerjakan",
  ];
  const body = stations.map((st) => {
    const sum = summarizeStation(st.id, participants, passingScore);
    return [
      `S${String(st.urutan).padStart(2, "0")}`,
      st.nama,
      st.kodeSkenario,
      sum.average ?? "",
      sum.min ?? "",
      sum.max ?? "",
      sum.passRate ?? "",
      sum.belowPassing,
      sum.gradedCount,
      sum.pendingGrade,
      sum.notStarted,
    ];
  });
  return toCsv([header, ...body]);
}

/**
 * Stub ekspor rekap (asumsi GET /api/admin/sessions/:id/results/export?type=peserta|station).
 * Mengembalikan { filename, content } dengan BOM UTF-8 agar terbaca rapi di Excel.
 */
export async function exportMockResultsCsv(resultData, type = "peserta", { simulateServerError = false } = {}) {
  await new Promise((resolve) => setTimeout(resolve, 300));
  if (simulateServerError) {
    throw new Error("Server gagal menyiapkan berkas ekspor (simulasi). Coba lagi beberapa saat.");
  }
  if (!resultData || resultData.participants.length === 0) {
    throw new Error("Tidak ada hasil untuk diekspor pada sesi ini.");
  }
  const csv = type === "station" ? buildStationSummaryCsv(resultData) : buildParticipantResultsCsv(resultData);
  const slug = resultData.session.namaSesi
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const stamp = new Date().toISOString().slice(0, 10);
  return {
    filename: `rekap-${type}-${slug}-${stamp}.csv`,
    content: `﻿${csv}`,
    rowCount: type === "station" ? resultData.stations.length : resultData.participants.length,
  };
}

/** Ringkasan nilai per peserta: rata-rata station yang sudah dinilai, jumlah lulus, kelengkapan. */
export function summarizeParticipant(participant, passingScore = PASSING_SCORE) {
  const graded = participant.attempts.filter((a) => a.status === "DINILAI" && a.nilai !== null);
  const total = graded.reduce((sum, a) => sum + a.nilai, 0);
  const average = graded.length > 0 ? Math.round((total / graded.length) * 10) / 10 : null;
  const passedStations = graded.filter((a) => a.nilai >= passingScore).length;
  const isComplete = graded.length === participant.attempts.length;
  return {
    gradedCount: graded.length,
    average,
    passedStations,
    isComplete,
    verdict: !isComplete ? "PROSES" : average >= passingScore ? "LULUS" : "TIDAK_LULUS",
  };
}

/**
 * Ringkasan per station: rata-rata, min/maks, jumlah dinilai, di bawah ambang,
 * menunggu nilai (terkunci), belum dikerjakan, dan persentase lulus ambang.
 */
export function summarizeStation(stationId, participants, passingScore = PASSING_SCORE) {
  const attempts = participants
    .map((p) => p.attempts.find((a) => a.stationId === stationId))
    .filter(Boolean);
  const graded = attempts.filter((a) => a.status === "DINILAI" && a.nilai !== null);
  const scores = graded.map((a) => a.nilai);
  const total = scores.reduce((sum, v) => sum + v, 0);
  const belowPassing = graded.filter((a) => a.nilai < passingScore).length;
  return {
    gradedCount: graded.length,
    average: graded.length > 0 ? Math.round((total / graded.length) * 10) / 10 : null,
    min: scores.length > 0 ? Math.min(...scores) : null,
    max: scores.length > 0 ? Math.max(...scores) : null,
    belowPassing,
    pendingGrade: attempts.filter((a) => a.status === "TERKUNCI").length,
    notStarted: attempts.filter((a) => a.status === "BELUM" || a.status === "BERJALAN").length,
    passRate: graded.length > 0 ? Math.round(((graded.length - belowPassing) / graded.length) * 100) : null,
  };
}
