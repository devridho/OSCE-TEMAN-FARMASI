/**
 * Data tiruan (stub) untuk fitur Admin: Kelola Sesi & Peserta.
 * Mengikuti kontrak REST API & skema PRD Bagian 5 & 6:
 * - GET /api/admin/sessions
 * - POST /api/admin/sessions
 * - POST /api/admin/sessions/:id/participants
 * - POST /api/admin/sessions/:id/supervisors
 * - POST /api/admin/sessions/:id/start
 */

import { ADMIN_USER } from "./mockAdminExams";

export const AVAILABLE_EXAM_OPTIONS = [
  {
    id: "exm-2026-02",
    nama: "Tryout OSCE Apoteker Periode Desember 2026",
    jumlahStation: 10,
    durasiStationDetik: 600,
    status: "SIAP",
  },
  {
    id: "exm-2026-01",
    nama: "Ujian OSCE Apoteker Gelombang Nasional 2026",
    jumlahStation: 10,
    durasiStationDetik: 600,
    status: "BERJALAN",
  },
  {
    id: "exm-2026-03",
    nama: "Ujian OSCE Remedial Semester Ganjil",
    jumlahStation: 10,
    durasiStationDetik: 600,
    status: "DRAFT",
  },
];

export const MOCK_PARTICIPANT_DIRECTORY = [
  {
    userId: "usr-pst-101",
    nomorPeserta: "OSCE-2026-0101",
    nama: "Devana Ayu Lestari, S.Farm",
    email: "devana.ayu@apoteker.id",
  },
  {
    userId: "usr-pst-102",
    nomorPeserta: "OSCE-2026-0102",
    nama: "Rizky Mahendra Putra, S.Farm",
    email: "rizky.mahendra@apoteker.id",
  },
  {
    userId: "usr-pst-103",
    nomorPeserta: "OSCE-2026-0103",
    nama: "Nabila Khairunnisa, S.Farm",
    email: "nabila.khairunnisa@apoteker.id",
  },
  {
    userId: "usr-pst-104",
    nomorPeserta: "OSCE-2026-0104",
    nama: "Bagas Adi Nugroho, S.Farm",
    email: "bagas.nugroho@apoteker.id",
  },
  {
    userId: "usr-pst-105",
    nomorPeserta: "OSCE-2026-0105",
    nama: "Siti Rahma Hidayati, S.Farm",
    email: "siti.rahma@apoteker.id",
  },
  {
    userId: "usr-pst-106",
    nomorPeserta: "OSCE-2026-0106",
    nama: "Fajar Kurniawan, S.Farm",
    email: "fajar.kurniawan@apoteker.id",
  },
  {
    userId: "usr-pst-107",
    nomorPeserta: "OSCE-2026-0107",
    nama: "Citra Permata Sari, S.Farm",
    email: "citra.permata@apoteker.id",
  },
  {
    userId: "usr-pst-108",
    nomorPeserta: "OSCE-2026-0108",
    nama: "Hendra Wijaya Kusuma, S.Farm",
    email: "hendra.wijaya@apoteker.id",
  },
];

export const MOCK_SUPERVISOR_DIRECTORY = [
  {
    userId: "usr-pgw-01",
    nama: "apt. Ratna Dewi, M.Farm",
    email: "ratna.dewi@osce.id",
    kodePengawas: "PGW-001",
  },
  {
    userId: "usr-pgw-02",
    nama: "apt. Budi Hartono, M.Clin.Pharm",
    email: "budi.hartono@osce.id",
    kodePengawas: "PGW-002",
  },
  {
    userId: "usr-pgw-03",
    nama: "apt. Sari Wulandari, M.Si",
    email: "sari.wulandari@osce.id",
    kodePengawas: "PGW-003",
  },
  {
    userId: "usr-pgw-04",
    nama: "apt. Dimas Prasetyo, M.Farm",
    email: "dimas.prasetyo@osce.id",
    kodePengawas: "PGW-004",
  },
];

export function createInitialMockSessions() {
  const now = Date.now();
  return [
    {
      id: "ses-2026-g1",
      examId: "exm-2026-01",
      examNama: "Ujian OSCE Apoteker Gelombang Nasional 2026",
      namaSesi: "Gelombang 1 - Pagi",
      waktuMulai: new Date(now - 25 * 60 * 1000).toISOString(),
      waktuSelesai: new Date(now + 75 * 60 * 1000).toISOString(),
      durasiRotasiDetik: 600,
      kapasitasMaksimal: 500,
      status: "BERJALAN",
      participants: [
        {
          id: "ep-g1-01",
          userId: "usr-pst-101",
          nomorPeserta: "OSCE-2026-0101",
          nama: "Devana Ayu Lestari, S.Farm",
          email: "devana.ayu@apoteker.id",
          urutanMulaiStation: 1,
          stationAktifIndex: 3,
          status: "SEDANG_UJIAN",
        },
        {
          id: "ep-g1-02",
          userId: "usr-pst-102",
          nomorPeserta: "OSCE-2026-0102",
          nama: "Rizky Mahendra Putra, S.Farm",
          email: "rizky.mahendra@apoteker.id",
          urutanMulaiStation: 2,
          stationAktifIndex: 4,
          status: "SEDANG_UJIAN",
        },
        {
          id: "ep-g1-03",
          userId: "usr-pst-103",
          nomorPeserta: "OSCE-2026-0103",
          nama: "Nabila Khairunnisa, S.Farm",
          email: "nabila.khairunnisa@apoteker.id",
          urutanMulaiStation: 3,
          stationAktifIndex: 5,
          status: "SEDANG_UJIAN",
        },
        {
          id: "ep-g1-04",
          userId: "usr-pst-104",
          nomorPeserta: "OSCE-2026-0104",
          nama: "Bagas Adi Nugroho, S.Farm",
          email: "bagas.nugroho@apoteker.id",
          urutanMulaiStation: 4,
          stationAktifIndex: 6,
          status: "SEDANG_UJIAN",
        },
      ],
      supervisors: [
        {
          id: "sup-g1-01",
          userId: "usr-pgw-01",
          nama: "apt. Ratna Dewi, M.Farm",
          email: "ratna.dewi@osce.id",
          kodePengawas: "PGW-001",
          assignedAt: "2026-12-02T14:00:00.000Z",
        },
        {
          id: "sup-g1-02",
          userId: "usr-pgw-02",
          nama: "apt. Budi Hartono, M.Clin.Pharm",
          email: "budi.hartono@osce.id",
          kodePengawas: "PGW-002",
          assignedAt: "2026-12-02T14:05:00.000Z",
        },
      ],
    },
    {
      id: "ses-2026-g2",
      examId: "exm-2026-02",
      examNama: "Tryout OSCE Apoteker Periode Desember 2026",
      namaSesi: "Gelombang 2 - Siang",
      waktuMulai: new Date(now + 120 * 60 * 1000).toISOString(),
      waktuSelesai: new Date(now + 220 * 60 * 1000).toISOString(),
      durasiRotasiDetik: 600,
      kapasitasMaksimal: 500,
      status: "TERJADWAL",
      participants: [
        {
          id: "ep-g2-01",
          userId: "usr-pst-105",
          nomorPeserta: "OSCE-2026-0105",
          nama: "Siti Rahma Hidayati, S.Farm",
          email: "siti.rahma@apoteker.id",
          urutanMulaiStation: 1,
          stationAktifIndex: 0,
          status: "TERDAFTAR",
        },
        {
          id: "ep-g2-02",
          userId: "usr-pst-106",
          nomorPeserta: "OSCE-2026-0106",
          nama: "Fajar Kurniawan, S.Farm",
          email: "fajar.kurniawan@apoteker.id",
          urutanMulaiStation: 2,
          stationAktifIndex: 0,
          status: "TERDAFTAR",
        },
      ],
      supervisors: [
        {
          id: "sup-g2-01",
          userId: "usr-pgw-03",
          nama: "apt. Sari Wulandari, M.Si",
          email: "sari.wulandari@osce.id",
          kodePengawas: "PGW-003",
          assignedAt: "2026-12-02T16:15:00.000Z",
        },
      ],
    },
    {
      id: "ses-2026-g0",
      examId: "exm-2026-01",
      examNama: "Ujian OSCE Apoteker Gelombang Nasional 2026",
      namaSesi: "Gelombang Uji Coba - Kemarin",
      waktuMulai: new Date(now - 24 * 60 * 60 * 1000).toISOString(),
      waktuSelesai: new Date(now - 22 * 60 * 60 * 1000).toISOString(),
      durasiRotasiDetik: 600,
      kapasitasMaksimal: 500,
      status: "SELESAI",
      participants: [
        {
          id: "ep-g0-01",
          userId: "usr-pst-107",
          nomorPeserta: "OSCE-2026-0107",
          nama: "Citra Permata Sari, S.Farm",
          email: "citra.permata@apoteker.id",
          urutanMulaiStation: 1,
          stationAktifIndex: 10,
          status: "SELESAI",
        },
      ],
      supervisors: [
        {
          id: "sup-g0-01",
          userId: "usr-pgw-01",
          nama: "apt. Ratna Dewi, M.Farm",
          email: "ratna.dewi@osce.id",
          kodePengawas: "PGW-001",
          assignedAt: "2026-12-01T10:00:00.000Z",
        },
      ],
    },
  ];
}

export async function fetchMockAdminSessions({ simulateError = false, empty = false } = {}) {
  await new Promise((resolve) => setTimeout(resolve, 220));
  if (simulateError) {
    throw new Error("Gagal memuat daftar sesi gelombang dari server.");
  }

  return {
    serverTime: new Date().toISOString(),
    admin: ADMIN_USER,
    exams: AVAILABLE_EXAM_OPTIONS,
    sessions: empty ? [] : createInitialMockSessions(),
  };
}

/**
 * Validasi input pembuatan sesi gelombang dan status awal sesi sesuai POST /api/admin/sessions.
 */
export function validateSessionForm(payload, { exams = AVAILABLE_EXAM_OPTIONS, existingSessions = [] } = {}) {
  const errors = {};
  const examId = String(payload?.examId || "").trim();
  const namaSesi = String(payload?.namaSesi || "").trim();
  const waktuMulaiRaw = String(payload?.waktuMulai || "").trim();
  const waktuSelesaiRaw = String(payload?.waktuSelesai || "").trim();
  const durasiRotasiDetik = Number(payload?.durasiRotasiDetik);
  const kapasitasMaksimal = Number(payload?.kapasitasMaksimal);
  const status = String(payload?.status || "TERJADWAL").trim();

  const selectedExam = exams.find((item) => item.id === examId);
  if (!examId || !selectedExam) {
    errors.examId = "Pilih paket ujian OSCE yang valid.";
  } else if (selectedExam.status === "DRAFT") {
    errors.examId =
      "Paket ujian berstatus Draft belum melengkapi 10 station. Ubah menjadi Siap terlebih dahulu.";
  } else if (selectedExam.status === "SELESAI") {
    errors.examId = "Paket ujian yang sudah selesai tidak dapat dibuatkan sesi baru.";
  }

  if (!namaSesi) {
    errors.namaSesi = "Nama sesi/gelombang wajib diisi.";
  } else if (namaSesi.length < 4) {
    errors.namaSesi = "Nama sesi minimal 4 karakter.";
  } else if (namaSesi.length > 80) {
    errors.namaSesi = "Nama sesi maksimal 80 karakter.";
  } else if (
    existingSessions.some(
      (s) =>
        s.examId === examId &&
        s.status !== "DIBATALKAN" &&
        s.namaSesi.trim().toLowerCase() === namaSesi.toLowerCase()
    )
  ) {
    errors.namaSesi = "Nama sesi sudah digunakan pada paket ujian yang sama.";
  }

  const startDate = waktuMulaiRaw ? new Date(waktuMulaiRaw) : null;
  const endDate = waktuSelesaiRaw ? new Date(waktuSelesaiRaw) : null;

  if (!waktuMulaiRaw || !startDate || Number.isNaN(startDate.getTime())) {
    errors.waktuMulai = "Waktu mulai sesi wajib diisi.";
  }

  if (!waktuSelesaiRaw || !endDate || Number.isNaN(endDate.getTime())) {
    errors.waktuSelesai = "Waktu selesai sesi wajib diisi.";
  } else if (startDate && !Number.isNaN(startDate.getTime())) {
    const diffSeconds = Math.floor((endDate.getTime() - startDate.getTime()) / 1000);
    const minNeededSeconds =
      (selectedExam?.jumlahStation || 10) *
      (Number.isInteger(durasiRotasiDetik) && durasiRotasiDetik > 0 ? durasiRotasiDetik : 600);

    if (diffSeconds <= 0) {
      errors.waktuSelesai = "Waktu selesai harus lebih akhir daripada waktu mulai.";
    } else if (diffSeconds < minNeededSeconds) {
      errors.waktuSelesai = `Rentang waktu sesi (${Math.round(diffSeconds / 60)} mnt) lebih singkat dari total ${selectedExam?.jumlahStation || 10} rotasi (${Math.round(minNeededSeconds / 60)} mnt).`;
    }
  }

  if (!Number.isInteger(durasiRotasiDetik) || durasiRotasiDetik < 60 || durasiRotasiDetik > 3600) {
    errors.durasiRotasiDetik = "Durasi rotasi per station harus antara 60 hingga 3600 detik.";
  }

  if (!Number.isInteger(kapasitasMaksimal) || kapasitasMaksimal < 1 || kapasitasMaksimal > 500) {
    errors.kapasitasMaksimal = "Kapasitas maksimal sesi harus antara 1 sampai 500 peserta.";
  }

  if (status !== "TERJADWAL") {
    errors.status =
      status === "BERJALAN"
        ? "Sesi baru harus berstatus Terjadwal terlebih dahulu sebelum peserta & pengawas didaftarkan."
        : "Status awal sesi baru hanya dapat berupa Terjadwal.";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

function windowsOverlap(a, b) {
  const aStart = new Date(a.waktuMulai).getTime();
  const aEnd = new Date(a.waktuSelesai).getTime();
  const bStart = new Date(b.waktuMulai).getTime();
  const bEnd = new Date(b.waktuSelesai).getTime();
  if ([aStart, aEnd, bStart, bEnd].some(Number.isNaN)) return false;
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Cari sesi lain (aktif & belum selesai) yang sudah memuat peserta tsb dan bentrok:
 * paket ujian sama atau rentang waktunya beririsan dengan sesi target.
 */
export function findConflictingSession(session, userId, allSessions = []) {
  return (
    allSessions.find(
      (other) =>
        other.id !== session?.id &&
        (other.status === "TERJADWAL" || other.status === "BERJALAN") &&
        other.participants?.some((p) => p.userId === userId) &&
        (other.examId === session?.examId || windowsOverlap(other, session))
    ) || null
  );
}

/**
 * Parse daftar nomor peserta dari teks bebas (pisah koma, spasi, atau baris baru).
 */
export function parseParticipantNumbers(raw = "") {
  return String(raw)
    .split(/[\s,;]+/)
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean);
}

/**
 * Validasi pendaftaran peserta: cek duplikat (dalam input, di sesi ini, bentrok sesi lain),
 * nomor tidak dikenal, status sesi, dan sisa kapasitas.
 * Mengembalikan { isValid, acceptedIds, issues[], remainingSeats, overflow }.
 */
export function validateParticipantRegistration(
  session,
  { userIds = [], nomorPeserta = [] } = {},
  { allSessions = [], directory = MOCK_PARTICIPANT_DIRECTORY } = {}
) {
  const issues = [];
  const capacity = Number(session?.kapasitasMaksimal) || 0;
  const currentCount = session?.participants?.length || 0;
  const remainingSeats = Math.max(capacity - currentCount, 0);

  if (!session) {
    return { isValid: false, acceptedIds: [], issues: [{ type: "session", message: "Sesi gelombang tidak ditemukan." }], remainingSeats: 0, overflow: 0 };
  }
  if (session.status !== "TERJADWAL") {
    issues.push({
      type: "session",
      message: "Peserta hanya dapat didaftarkan ketika sesi masih berstatus Terjadwal.",
    });
  }

  const candidates = [];
  const seen = new Set();

  userIds.forEach((userId) => {
    const person = directory.find((item) => item.userId === userId);
    if (!person) {
      issues.push({ type: "unknown", message: `Akun peserta ${userId} tidak ditemukan.` });
      return;
    }
    candidates.push(person);
  });

  nomorPeserta.forEach((nomor) => {
    const person = directory.find((item) => item.nomorPeserta.toUpperCase() === nomor);
    if (!person) {
      issues.push({ type: "unknown", ref: nomor, message: `Nomor peserta ${nomor} tidak terdaftar di direktori.` });
      return;
    }
    candidates.push(person);
  });

  const acceptedIds = [];
  candidates.forEach((person) => {
    if (seen.has(person.userId)) {
      issues.push({
        type: "duplicate-input",
        ref: person.nomorPeserta,
        message: `${person.nomorPeserta} dimasukkan lebih dari sekali.`,
      });
      return;
    }
    seen.add(person.userId);

    if (session.participants.some((p) => p.userId === person.userId)) {
      issues.push({
        type: "duplicate-session",
        ref: person.nomorPeserta,
        message: `${person.nomorPeserta} (${person.nama}) sudah terdaftar di sesi ini.`,
      });
      return;
    }

    const conflict = findConflictingSession(session, person.userId, allSessions);
    if (conflict) {
      issues.push({
        type: "duplicate-other",
        ref: person.nomorPeserta,
        message: `${person.nomorPeserta} (${person.nama}) sudah terdaftar di "${conflict.namaSesi}" yang ${
          conflict.examId === session.examId ? "memakai paket ujian sama" : "jadwalnya bentrok"
        }.`,
      });
      return;
    }

    acceptedIds.push(person.userId);
  });

  const overflow = Math.max(acceptedIds.length - remainingSeats, 0);
  if (overflow > 0) {
    issues.push({
      type: "capacity",
      message: `Kuota sesi terlampaui: ${acceptedIds.length} peserta dipilih, tersisa ${remainingSeats} kursi dari ${capacity}. Kurangi ${overflow} peserta.`,
    });
  }

  if (candidates.length === 0 && issues.length === 0) {
    issues.push({ type: "empty", message: "Pilih minimal satu peserta untuk didaftarkan." });
  }

  return {
    isValid: issues.length === 0 && acceptedIds.length > 0,
    acceptedIds,
    issues,
    remainingSeats,
    overflow,
  };
}

/**
 * Stub pendaftaran peserta ke sesi (POST /api/admin/sessions/:id/participants).
 * Mengembalikan sesi yang sudah diperbarui; station awal dibagi bergilir 1..jumlahStation.
 */
export async function registerMockSessionParticipants(
  session,
  userIds = [],
  { jumlahStation = 10, allSessions = [], simulateServerError = false } = {}
) {
  await new Promise((resolve) => setTimeout(resolve, 260));

  if (simulateServerError) {
    throw new Error("Server menolak pendaftaran peserta karena simulasi gangguan jaringan.");
  }

  const check = validateParticipantRegistration(session, { userIds }, { allSessions });
  if (!check.isValid) {
    const err = new Error(check.issues[0]?.message || "Pendaftaran peserta belum valid.");
    err.issues = check.issues;
    throw err;
  }

  const stamp = Date.now().toString(36);
  const added = check.acceptedIds
    .map((userId) => MOCK_PARTICIPANT_DIRECTORY.find((item) => item.userId === userId))
    .filter(Boolean)
    .map((person, idx) => {
      const order = session.participants.length + idx;
      return {
        id: `ep-${stamp}-${idx}`,
        userId: person.userId,
        nomorPeserta: person.nomorPeserta,
        nama: person.nama,
        email: person.email,
        urutanMulaiStation: (order % Math.max(jumlahStation, 1)) + 1,
        stationAktifIndex: 0,
        status: "TERDAFTAR",
      };
    });

  return { ...session, participants: [...session.participants, ...added] };
}

/**
 * Stub pembatalan pendaftaran peserta dari sesi yang masih Terjadwal.
 */
export async function removeMockSessionParticipant(session, participantId) {
  await new Promise((resolve) => setTimeout(resolve, 200));
  if (!session || session.status !== "TERJADWAL") {
    throw new Error("Peserta hanya dapat dikeluarkan dari sesi yang masih Terjadwal.");
  }
  return {
    ...session,
    participants: session.participants.filter((p) => p.id !== participantId),
  };
}

/**
 * Cari sesi lain (Terjadwal/Berjalan) yang jadwalnya beririsan dan sudah menugaskan pengawas tsb.
 */
export function findSupervisorConflict(session, userId, allSessions = []) {
  return (
    allSessions.find(
      (other) =>
        other.id !== session?.id &&
        (other.status === "TERJADWAL" || other.status === "BERJALAN") &&
        other.supervisors?.some((s) => s.userId === userId) &&
        windowsOverlap(other, session)
    ) || null
  );
}

/**
 * Validasi penugasan pengawas: duplikat dalam input, sudah ditugaskan di sesi ini,
 * bentrok jadwal dengan sesi lain, kode tidak dikenal, dan status sesi.
 * Mengembalikan { isValid, acceptedIds, issues[] }.
 */
export function validateSupervisorAssignment(
  session,
  { userIds = [], kodePengawas = [] } = {},
  { allSessions = [], directory = MOCK_SUPERVISOR_DIRECTORY } = {}
) {
  const issues = [];
  if (!session) {
    return {
      isValid: false,
      acceptedIds: [],
      issues: [{ type: "session", message: "Sesi gelombang tidak ditemukan." }],
    };
  }
  if (session.status !== "TERJADWAL" && session.status !== "BERJALAN") {
    issues.push({
      type: "session",
      message: "Pengawas hanya dapat ditugaskan pada sesi Terjadwal atau Berjalan.",
    });
  }

  const candidates = [];
  userIds.forEach((userId) => {
    const person = directory.find((item) => item.userId === userId);
    if (!person) {
      issues.push({ type: "unknown", ref: userId, message: `Akun pengawas ${userId} tidak ditemukan.` });
      return;
    }
    candidates.push(person);
  });
  kodePengawas.forEach((kode) => {
    const person = directory.find((item) => item.kodePengawas.toUpperCase() === kode);
    if (!person) {
      issues.push({ type: "unknown", ref: kode, message: `Kode pengawas ${kode} tidak terdaftar di direktori.` });
      return;
    }
    candidates.push(person);
  });

  const seen = new Set();
  const acceptedIds = [];
  candidates.forEach((person) => {
    if (seen.has(person.userId)) {
      issues.push({
        type: "duplicate-input",
        ref: person.kodePengawas,
        message: `${person.kodePengawas} dipilih lebih dari sekali.`,
      });
      return;
    }
    seen.add(person.userId);

    if (session.supervisors.some((s) => s.userId === person.userId)) {
      issues.push({
        type: "duplicate-session",
        ref: person.kodePengawas,
        message: `${person.kodePengawas} (${person.nama}) sudah ditugaskan di sesi ini.`,
      });
      return;
    }

    const conflict = findSupervisorConflict(session, person.userId, allSessions);
    if (conflict) {
      issues.push({
        type: "duplicate-other",
        ref: person.kodePengawas,
        message: `${person.kodePengawas} (${person.nama}) sudah mengawasi "${conflict.namaSesi}" pada jam yang bentrok.`,
      });
      return;
    }
    acceptedIds.push(person.userId);
  });

  if (candidates.length === 0 && issues.length === 0) {
    issues.push({ type: "empty", message: "Pilih minimal satu pengawas untuk ditugaskan." });
  }

  return { isValid: issues.length === 0 && acceptedIds.length > 0, acceptedIds, issues };
}

/**
 * Stub penugasan pengawas ke sesi (POST /api/admin/sessions/:id/supervisors).
 * Pengawas dapat ditambahkan selama sesi Terjadwal atau Berjalan.
 */
export async function assignMockSessionSupervisors(
  session,
  userIds = [],
  { allSessions = [], simulateServerError = false } = {}
) {
  await new Promise((resolve) => setTimeout(resolve, 240));

  if (simulateServerError) {
    throw new Error("Server menolak penugasan pengawas karena simulasi gangguan jaringan.");
  }

  const check = validateSupervisorAssignment(session, { userIds }, { allSessions });
  if (!check.isValid) {
    const err = new Error(check.issues[0]?.message || "Penugasan pengawas belum valid.");
    err.issues = check.issues;
    throw err;
  }

  const stamp = Date.now().toString(36);
  const assignedAt = new Date().toISOString();
  const added = check.acceptedIds
    .map((userId) => MOCK_SUPERVISOR_DIRECTORY.find((item) => item.userId === userId))
    .filter(Boolean)
    .map((person, idx) => ({
      id: `sup-${stamp}-${idx}`,
      userId: person.userId,
      nama: person.nama,
      email: person.email,
      kodePengawas: person.kodePengawas,
      assignedAt,
    }));

  return { ...session, supervisors: [...session.supervisors, ...added] };
}

/**
 * Stub pencabutan penugasan pengawas (hanya saat sesi masih Terjadwal).
 */
export async function removeMockSessionSupervisor(session, assignmentId) {
  await new Promise((resolve) => setTimeout(resolve, 200));
  if (!session || session.status !== "TERJADWAL") {
    throw new Error("Penugasan pengawas hanya dapat dicabut saat sesi masih Terjadwal.");
  }
  return {
    ...session,
    supervisors: session.supervisors.filter((s) => s.id !== assignmentId),
  };
}

/**
 * Daftar syarat sebelum sesi boleh dimulai (POST /api/admin/sessions/:id/start).
 */
export function getSessionStartChecks(session, exam) {
  if (!session) return { canStart: false, checks: [] };
  const checks = [
    {
      id: "status",
      label: "Sesi berstatus Terjadwal",
      passed: session.status === "TERJADWAL",
    },
    {
      id: "exam",
      label: "Paket ujian Siap/Berjalan",
      passed: Boolean(exam) && (exam.status === "SIAP" || exam.status === "BERJALAN"),
    },
    {
      id: "participants",
      label: "Minimal 1 peserta terdaftar",
      passed: (session.participants?.length || 0) > 0,
    },
    {
      id: "supervisors",
      label: "Minimal 1 pengawas ditugaskan",
      passed: (session.supervisors?.length || 0) > 0,
    },
  ];
  return { canStart: checks.every((item) => item.passed), checks };
}

const SESSION_TRANSITIONS = {
  start: { from: ["TERJADWAL"], to: "BERJALAN" },
  finish: { from: ["BERJALAN"], to: "SELESAI" },
  cancel: { from: ["TERJADWAL"], to: "DIBATALKAN" },
};

/**
 * Stub perubahan status sesi: start (TERJADWAL→BERJALAN, POST /start), finish (BERJALAN→SELESAI),
 * cancel (TERJADWAL→DIBATALKAN). Saat mulai, peserta Terdaftar menjadi Sedang Ujian di station awalnya.
 */
export async function changeMockSessionStatus(
  session,
  action,
  { exams = AVAILABLE_EXAM_OPTIONS, simulateServerError = false } = {}
) {
  await new Promise((resolve) => setTimeout(resolve, 280));

  if (simulateServerError) {
    throw new Error("Server menolak perubahan status sesi karena simulasi gangguan penjadwal.");
  }
  const rule = SESSION_TRANSITIONS[action];
  if (!session || !rule) {
    throw new Error("Aksi status sesi tidak dikenal.");
  }
  if (!rule.from.includes(session.status)) {
    throw new Error(`Sesi berstatus ${session.status} tidak dapat diubah dengan aksi ini.`);
  }

  if (action === "start") {
    const exam = exams.find((item) => item.id === session.examId);
    const { canStart, checks } = getSessionStartChecks(session, exam);
    if (!canStart) {
      const missing = checks.filter((item) => !item.passed).map((item) => item.label);
      throw new Error(`Sesi belum dapat dimulai: ${missing.join(", ")}.`);
    }
    return {
      ...session,
      status: rule.to,
      dimulaiAt: new Date().toISOString(),
      participants: session.participants.map((p) =>
        p.status === "TERDAFTAR"
          ? { ...p, status: "SEDANG_UJIAN", stationAktifIndex: p.urutanMulaiStation }
          : p
      ),
    };
  }

  if (action === "finish") {
    return {
      ...session,
      status: rule.to,
      participants: session.participants.map((p) => ({ ...p, status: "SELESAI" })),
    };
  }

  return { ...session, status: rule.to };
}

/**
 * Stub pembuatan sesi gelombang baru (POST /api/admin/sessions).
 */
export async function createMockAdminSession(
  payload,
  { exams = AVAILABLE_EXAM_OPTIONS, existingSessions = [], simulateServerError = false } = {}
) {
  await new Promise((resolve) => setTimeout(resolve, 240));

  if (simulateServerError) {
    const err = new Error("Server menolak pembuatan sesi gelombang karena simulasi gangguan jadwal.");
    err.fieldErrors = {
      waktuMulai: "Terdeteksi bentrok jadwal gelombang ruang simulasi pada rentang waktu ini.",
    };
    throw err;
  }

  const check = validateSessionForm(payload, { exams, existingSessions });
  if (!check.isValid) {
    const err = new Error("Form sesi gelombang belum valid. Periksa kolom yang ditandai.");
    err.fieldErrors = check.errors;
    throw err;
  }

  const selectedExam = exams.find((item) => item.id === payload.examId);
  return {
    id: `ses-${Date.now().toString(36)}`,
    examId: selectedExam.id,
    examNama: selectedExam.nama,
    namaSesi: String(payload.namaSesi).trim(),
    waktuMulai: new Date(payload.waktuMulai).toISOString(),
    waktuSelesai: new Date(payload.waktuSelesai).toISOString(),
    durasiRotasiDetik: Number(payload.durasiRotasiDetik),
    kapasitasMaksimal: Number(payload.kapasitasMaksimal),
    status: "TERJADWAL",
    participants: [],
    supervisors: [],
  };
}
