/**
 * Data tiruan (stub) untuk kontrak REST API:
 * GET /api/participant/sessions/active
 *
 * Struktur field mengikuti PRD Bagian 5 & 6 (User, Exam, Session, ExamParticipant, Station, StationAttempt).
 * Akan digantikan panggilan REST asli saat fase backend diimplementasikan.
 */

import { buildRotatedStations } from "./stationRotation";

const BASE_STATIONS = [
  {
    id: "st-01",
    urutan: 1,
    nama: "Skrining Resep & Pengkajian Administratif",
    deskripsi: "Memeriksa kelengkapan resep, dosis lazim, dan potensi interaksi obat pada pasien rawat jalan.",
    skenarioPath: "/simulations/station-01",
    versiSkenario: "1.0.0",
  },
  {
    id: "st-02",
    urutan: 2,
    nama: "Peracikan Sediaan Pulveres Pediatri",
    deskripsi: "Menghitung kebutuhan bahan aktif, menimbang, dan meracik sediaan puyer sesuai resep dokter anak.",
    skenarioPath: "/simulations/station-02",
    versiSkenario: "1.0.0",
  },
  {
    id: "st-03",
    urutan: 3,
    nama: "Konseling Obat Pasien Hipertensi",
    deskripsi: "Memberikan edukasi aturan pakai, efek samping, dan kepatuhan terapi antihipertensi oral.",
    skenarioPath: "/simulations/station-03",
    versiSkenario: "1.0.0",
  },
  {
    id: "st-04",
    urutan: 4,
    nama: "Swamedikasi Keluhan Saluran Cerna",
    deskripsi: "Menggali keluhan pasien dengan metode WWHAM serta memilihkan terapi obat bebas yang aman.",
    skenarioPath: "/simulations/station-04",
    versiSkenario: "1.0.0",
  },
  {
    id: "st-05",
    urutan: 5,
    nama: "Penyerahan & Etiket Obat Antibiotik",
    deskripsi: "Menyiapkan etiket lengkap dan memastikan pasien memahami durasi konsumsi antibiotik hingga habis.",
    skenarioPath: "/simulations/station-05",
    versiSkenario: "1.0.0",
  },
  {
    id: "st-06",
    urutan: 6,
    nama: "Edukasi Penggunaan Inhaler Asma",
    deskripsi: "Memperagakan langkah penggunaan metered-dose inhaler (MDI) dan evaluasi teknik pasien.",
    skenarioPath: "/simulations/station-06",
    versiSkenario: "1.0.0",
  },
  {
    id: "st-07",
    urutan: 7,
    nama: "Penyimpanan Obat Rantai Dingin (Cold Chain)",
    deskripsi: "Menata produk vaksin dan insulin pada suhu 2 sampai 8 derajat Celsius serta memantau indikator suhu.",
    skenarioPath: "/simulations/station-07",
    versiSkenario: "1.0.0",
  },
  {
    id: "st-08",
    urutan: 8,
    nama: "Pemantauan Terapi Obat Diabetes Melitus",
    deskripsi: "Mengevaluasi profil glukosa darah pasien dan mengidentifikasi risiko hipoglikemia terkait terapi.",
    skenarioPath: "/simulations/station-08",
    versiSkenario: "1.0.0",
  },
  {
    id: "st-09",
    urutan: 9,
    nama: "Pengelolaan Obat Narkotika & Psikotropika",
    deskripsi: "Melakukan pencatatan kartu stok, verifikasi resep khusus, dan penyimpanan pada lemari terkunci.",
    skenarioPath: "/simulations/station-09",
    versiSkenario: "1.0.0",
  },
  {
    id: "st-10",
    urutan: 10,
    nama: "Pelaporan Efek Samping Obat (MESO)",
    deskripsi: "Mengidentifikasi dugaan reaksi obat yang tidak dikehendaki dan menyusun dokumentasi laporan MESO.",
    skenarioPath: "/simulations/station-10",
    versiSkenario: "1.0.0",
  },
];

const MOCK_USER = {
  id: "usr-peserta-001",
  nama: "Nadia Kartika, S.Farm.",
  email: "nadia.kartika@peserta.osce.id",
  role: "PESERTA",
  nomorPeserta: "OSCE-2026-0142",
  isActive: true,
};

function buildAttempts(mode, nowMs, nomorRotasiAwal = 1) {
  const durationSec = 600;
  const orderedStations = buildRotatedStations(BASE_STATIONS, nomorRotasiAwal);

  return orderedStations.map((station, idx) => {
    const rotationOrder = idx + 1;

    if (mode === "SELESAI") {
      const startMs = nowMs - (10 - idx) * durationSec * 1000;
      return {
        id: `att-${String(rotationOrder).padStart(2, "0")}`,
        stationId: station.id,
        urutanRotasi: rotationOrder,
        mulaiAt: new Date(startMs).toISOString(),
        selesaiAt: new Date(startMs + durationSec * 1000).toISOString(),
        status: "TERKUNCI",
        sisaWaktuDetik: 0,
        station,
      };
    }

    if (mode === "TERJADWAL") {
      return {
        id: `att-${String(rotationOrder).padStart(2, "0")}`,
        stationId: station.id,
        urutanRotasi: rotationOrder,
        mulaiAt: null,
        selesaiAt: null,
        status: "BELUM",
        sisaWaktuDetik: durationSec,
        station,
      };
    }

    // Default: BERJALAN (station 1-2 selesai/terkunci, station 3 aktif dengan sisa 07:42)
    if (rotationOrder < 3) {
      const startMs = nowMs - (3 - rotationOrder) * durationSec * 1000 - 138 * 1000;
      return {
        id: `att-${String(rotationOrder).padStart(2, "0")}`,
        stationId: station.id,
        urutanRotasi: rotationOrder,
        mulaiAt: new Date(startMs).toISOString(),
        selesaiAt: new Date(startMs + durationSec * 1000).toISOString(),
        status: "TERKUNCI",
        sisaWaktuDetik: 0,
        station,
      };
    }

    if (rotationOrder === 3) {
      const remainingSec = 462; // 07:42 tersisa dari 10:00
      const startMs = nowMs - (durationSec - remainingSec) * 1000;
      return {
        id: `att-${String(rotationOrder).padStart(2, "0")}`,
        stationId: station.id,
        urutanRotasi: rotationOrder,
        mulaiAt: new Date(startMs).toISOString(),
        selesaiAt: null,
        status: "BERJALAN",
        sisaWaktuDetik: remainingSec,
        station,
      };
    }

    return {
      id: `att-${String(rotationOrder).padStart(2, "0")}`,
      stationId: station.id,
      urutanRotasi: rotationOrder,
      mulaiAt: null,
      selesaiAt: null,
      status: "BELUM",
      sisaWaktuDetik: durationSec,
      station,
    };
  });
}

export async function fetchMockActiveParticipantSession(scenario = "BERJALAN", options = {}) {
  const nomorRotasiAwal = options.nomorRotasiAwal ?? 1;
  // Simulasi jeda jaringan singkat agar loading state teruji
  await new Promise((resolve) => setTimeout(resolve, 260));

  if (scenario === "ERROR") {
    throw new Error("Koneksi ke server jadwal ujian gagal. Periksa jaringan lalu muat ulang data.");
  }

  const nowMs = Date.now();
  const serverTime = new Date(nowMs).toISOString();

  if (scenario === "EMPTY") {
    return {
      serverTime,
      user: MOCK_USER,
      session: null,
      exam: null,
      participant: null,
      activeAttempt: null,
      attempts: [],
    };
  }

  const attempts = buildAttempts(scenario, nowMs, nomorRotasiAwal);

  const exam = {
    id: "exm-2026-ukmppai-01",
    nama: "Ujian OSCE Apoteker Gelombang Nasional 2026",
    tanggal: new Date(nowMs).toISOString().slice(0, 10),
    jumlahStation: 10,
    durasiStationDetik: 600,
    status: scenario === "SELESAI" ? "SELESAI" : scenario === "TERJADWAL" ? "SIAP" : "BERJALAN",
  };

  const sessionStartMs =
    scenario === "TERJADWAL"
      ? nowMs + 15 * 60 * 1000 // mulai 15 menit lagi
      : nowMs - 22 * 60 * 1000;
  const sessionEndMs = sessionStartMs + 100 * 60 * 1000;

  const session = {
    id: "ses-gel-1-pagi",
    examId: exam.id,
    nama: "Gelombang 1 (Sesi Pagi)",
    mulaiAt: new Date(sessionStartMs).toISOString(),
    selesaiAt: new Date(sessionEndMs).toISOString(),
    status: scenario,
    kapasitas: 500,
  };

  const participant = {
    id: "ep-00142",
    sessionId: session.id,
    userId: MOCK_USER.id,
    nomorRotasiAwal,
    currentStationIndex: scenario === "SELESAI" ? 10 : scenario === "TERJADWAL" ? 0 : 3,
    status: scenario === "SELESAI" ? "SELESAI" : scenario === "TERJADWAL" ? "TERDAFTAR" : "BERJALAN",
    startedAt: scenario === "TERJADWAL" ? null : new Date(sessionStartMs).toISOString(),
    finishedAt: scenario === "SELESAI" ? serverTime : null,
  };

  const activeAttempt =
    scenario === "BERJALAN" ? attempts.find((item) => item.status === "BERJALAN") || null : null;

  return {
    serverTime,
    user: MOCK_USER,
    exam,
    session,
    participant,
    activeAttempt,
    attempts,
  };
}

/**
 * Stub untuk fallback REST API:
 * GET /api/participant/attempts/:id/time
 * Menghitung sisa waktu resmi dari mulaiAt + durasiStationDetik berdasarkan jam server.
 */
export async function fetchMockAttemptRemainingTime(attempt, durationSec = 600) {
  await new Promise((resolve) => setTimeout(resolve, 120));

  if (!attempt) {
    throw new Error("Attempt tidak ditemukan untuk sinkronisasi waktu.");
  }

  const nowMs = Date.now();
  const serverTime = new Date(nowMs).toISOString();

  if (attempt.status === "TERKUNCI" || attempt.status === "DINILAI") {
    return {
      attemptId: attempt.id,
      stationId: attempt.stationId,
      status: attempt.status,
      sisaWaktuDetik: 0,
      serverTime,
    };
  }

  if (!attempt.mulaiAt) {
    return {
      attemptId: attempt.id,
      stationId: attempt.stationId,
      status: attempt.status,
      sisaWaktuDetik: durationSec,
      serverTime,
    };
  }

  const startedMs = new Date(attempt.mulaiAt).getTime();
  const elapsedSec = Math.max(0, Math.floor((nowMs - startedMs) / 1000));
  const remainingSec = Math.max(0, durationSec - elapsedSec);

  return {
    attemptId: attempt.id,
    stationId: attempt.stationId,
    status: remainingSec === 0 ? "TERKUNCI" : attempt.status,
    sisaWaktuDetik: remainingSec,
    serverTime,
  };
}

/**
 * Stub untuk REST API:
 * POST /api/participant/attempts/:id/start
 * Mencatat waktu mulai station (waktu server) dan mengembalikan konfigurasi skenario 3D.
 */
export async function startMockStationAttempt(attempt, durationSec = 600) {
  await new Promise((resolve) => setTimeout(resolve, 350));

  if (!attempt) {
    throw new Error("Station tidak valid untuk dimulai.");
  }

  if (attempt.status === "TERKUNCI" || attempt.status === "DINILAI") {
    throw new Error("Station sudah terkunci oleh server dan tidak dapat dimasuki lagi.");
  }

  const nowMs = Date.now();
  const serverTime = new Date(nowMs).toISOString();
  const mulaiAt = attempt.mulaiAt || serverTime;
  const elapsedSec = Math.max(0, Math.floor((nowMs - new Date(mulaiAt).getTime()) / 1000));
  const sisaWaktuDetik = Math.max(0, durationSec - elapsedSec);

  if (sisaWaktuDetik === 0) {
    throw new Error("Waktu station telah habis. Server mengunci station ini.");
  }

  return {
    serverTime,
    attempt: {
      ...attempt,
      status: "BERJALAN",
      mulaiAt,
      sisaWaktuDetik,
    },
    scenarioConfig: {
      stationId: attempt.station.id,
      skenarioPath: attempt.station.skenarioPath,
      versiSkenario: attempt.station.versiSkenario,
      durasiStationDetik: durationSec,
    },
  };
}
