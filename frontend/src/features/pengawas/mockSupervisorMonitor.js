/**
 * Data tiruan (stub) untuk kontrak REST API Pengawas:
 * - GET /api/supervisor/sessions
 * - GET /api/supervisor/sessions/:id/monitor
 * - POST /api/supervisor/attempts/:id/incidents
 */

const SUPERVISOR_USER = {
  id: "usr-pengawas-001",
  nama: "apt. Hendra Wijaya",
  email: "pengawas@osce.id",
  role: "PENGAWAS",
};

const STATION_TITLES = [
  "Skrining Resep & Pengkajian Administratif",
  "Peracikan Sediaan Pulveres Pediatri",
  "Konseling Obat Pasien Hipertensi",
  "Swamedikasi Keluhan Saluran Cerna",
  "Penyerahan & Etiket Obat Antibiotik",
  "Edukasi Penggunaan Inhaler Asma",
  "Penyimpanan Obat Rantai Dingin (Cold Chain)",
  "Pemantauan Terapi Obat Diabetes Melitus",
  "Pengelolaan Obat Narkotika & Psikotropika",
  "Pelaporan Efek Samping Obat (MESO)",
];

function createInitialSessions(nowMs) {
  return [
    {
      id: "ses-gel-1-pagi",
      nama: "Gelombang 1 (Sesi Pagi)",
      examName: "Ujian OSCE Apoteker Gelombang Nasional 2026",
      status: "BERJALAN",
      mulaiAt: new Date(nowMs - 24 * 60 * 1000).toISOString(),
      selesaiAt: new Date(nowMs + 76 * 60 * 1000).toISOString(),
      kapasitas: 500,
      participants: [
        {
          participantId: "ep-101",
          nomorPeserta: "OSCE-2026-0142",
          nama: "Nadia Kartika, S.Farm.",
          nomorRotasiAwal: 1,
          currentStationIndex: 3,
          activeAttemptId: "att-101-03",
          activeStationName: STATION_TITLES[2],
          sisaWaktuDetik: 412,
          status: "BERJALAN",
          actionCount: 6,
          lastActivityAt: new Date(nowMs - 14 * 1000).toISOString(),
          incidents: [],
        },
        {
          participantId: "ep-102",
          nomorPeserta: "OSCE-2026-0143",
          nama: "Rizky Darmawan, S.Farm.",
          nomorRotasiAwal: 2,
          currentStationIndex: 4,
          activeAttemptId: "att-102-04",
          activeStationName: STATION_TITLES[3],
          sisaWaktuDetik: 24,
          status: "BERJALAN",
          actionCount: 4,
          lastActivityAt: new Date(nowMs - 45 * 1000).toISOString(),
          incidents: [
            {
              id: "inc-001",
              attemptId: "att-102-04",
              stationIndex: 4,
              catatan: "Koneksi Wi-Fi peserta sempat terputus 20 detik, berhasil tersambung ulang via REST.",
              reportedBy: SUPERVISOR_USER.nama,
              createdAt: new Date(nowMs - 3 * 60 * 1000).toISOString(),
            },
          ],
        },
        {
          participantId: "ep-103",
          nomorPeserta: "OSCE-2026-0144",
          nama: "Putri Amalia, S.Farm.",
          nomorRotasiAwal: 3,
          currentStationIndex: 5,
          activeAttemptId: "att-103-05",
          activeStationName: STATION_TITLES[4],
          sisaWaktuDetik: 530,
          status: "BERJALAN",
          actionCount: 2,
          lastActivityAt: new Date(nowMs - 8 * 1000).toISOString(),
          incidents: [],
        },
        {
          participantId: "ep-104",
          nomorPeserta: "OSCE-2026-0145",
          nama: "Fajar Nugroho, S.Farm.",
          nomorRotasiAwal: 4,
          currentStationIndex: 6,
          activeAttemptId: "att-104-06",
          activeStationName: STATION_TITLES[5],
          sisaWaktuDetik: 95,
          status: "BERJALAN",
          actionCount: 5,
          lastActivityAt: new Date(nowMs - 22 * 1000).toISOString(),
          incidents: [],
        },
        {
          participantId: "ep-105",
          nomorPeserta: "OSCE-2026-0146",
          nama: "Sinta Permatasari, S.Farm.",
          nomorRotasiAwal: 1,
          currentStationIndex: 10,
          activeAttemptId: "att-105-10",
          activeStationName: STATION_TITLES[9],
          sisaWaktuDetik: 0,
          status: "SELESAI",
          actionCount: 31,
          lastActivityAt: new Date(nowMs - 4 * 60 * 1000).toISOString(),
          incidents: [],
        },
        {
          participantId: "ep-106",
          nomorPeserta: "OSCE-2026-0147",
          nama: "Bagas Pradipta, S.Farm.",
          nomorRotasiAwal: 5,
          currentStationIndex: 0,
          activeAttemptId: "att-106-01",
          activeStationName: STATION_TITLES[4],
          sisaWaktuDetik: 600,
          status: "TERDAFTAR",
          actionCount: 0,
          lastActivityAt: null,
          incidents: [],
        },
        {
          participantId: "ep-107",
          nomorPeserta: "OSCE-2026-0148",
          nama: "Dina Rahmawati, S.Farm.",
          nomorRotasiAwal: 6,
          currentStationIndex: 0,
          activeAttemptId: "att-107-01",
          activeStationName: STATION_TITLES[5],
          sisaWaktuDetik: 0,
          status: "TIDAK_HADIR",
          actionCount: 0,
          lastActivityAt: null,
          incidents: [
            {
              id: "inc-002",
              attemptId: "att-107-01",
              stationIndex: 0,
              catatan: "Peserta tidak hadir sampai batas waktu registrasi ruang ujian.",
              reportedBy: SUPERVISOR_USER.nama,
              createdAt: new Date(nowMs - 20 * 60 * 1000).toISOString(),
            },
          ],
        },
      ],
    },
    {
      id: "ses-gel-2-siang",
      nama: "Gelombang 2 (Sesi Siang)",
      examName: "Ujian OSCE Apoteker Gelombang Nasional 2026",
      status: "TERJADWAL",
      mulaiAt: new Date(nowMs + 90 * 60 * 1000).toISOString(),
      selesaiAt: new Date(nowMs + 190 * 60 * 1000).toISOString(),
      kapasitas: 500,
      participants: [
        {
          participantId: "ep-201",
          nomorPeserta: "OSCE-2026-0201",
          nama: "Aulia Rahman, S.Farm.",
          nomorRotasiAwal: 1,
          currentStationIndex: 0,
          activeAttemptId: "att-201-01",
          activeStationName: STATION_TITLES[0],
          sisaWaktuDetik: 600,
          status: "TERDAFTAR",
          actionCount: 0,
          lastActivityAt: null,
          incidents: [],
        },
        {
          participantId: "ep-202",
          nomorPeserta: "OSCE-2026-0202",
          nama: "Clara Wijaya, S.Farm.",
          nomorRotasiAwal: 2,
          currentStationIndex: 0,
          activeAttemptId: "att-202-01",
          activeStationName: STATION_TITLES[1],
          sisaWaktuDetik: 600,
          status: "TERDAFTAR",
          actionCount: 0,
          lastActivityAt: null,
          incidents: [],
        },
      ],
    },
  ];
}

export async function fetchMockSupervisorSessions({ simulateError = false } = {}) {
  await new Promise((resolve) => setTimeout(resolve, 220));
  if (simulateError) {
    throw new Error("Gagal memuat daftar sesi pengawasan dari server.");
  }

  const nowMs = Date.now();
  const sessions = createInitialSessions(nowMs);
  return {
    serverTime: new Date(nowMs).toISOString(),
    supervisor: SUPERVISOR_USER,
    sessions,
  };
}

export async function submitMockIncident({
  attemptId,
  stationIndex,
  catatan,
  reportedBy = SUPERVISOR_USER.nama,
}) {
  await new Promise((resolve) => setTimeout(resolve, 200));
  const cleanNote = String(catatan || "").trim();
  if (cleanNote.length < 5) {
    throw new Error("Catatan insiden minimal 5 karakter.");
  }

  const nowIso = new Date().toISOString();
  return {
    id: `inc-${Date.now()}`,
    attemptId,
    stationIndex,
    catatan: cleanNote,
    reportedBy,
    createdAt: nowIso,
  };
}

export { STATION_TITLES };
