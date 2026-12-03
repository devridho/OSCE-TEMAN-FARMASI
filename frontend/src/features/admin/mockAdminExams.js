/**
 * Data tiruan (stub) untuk fitur Admin: Kelola Ujian & Station.
 * Mengikuti kontrak REST API & skema PRD Bagian 5 & 6:
 * - GET /api/admin/exams
 * - POST /api/admin/exams
 * - POST /api/admin/exams/:id/stations
 */

export const ADMIN_USER = {
  id: "usr-admin-001",
  nama: "Administrator OSCE",
  email: "admin@osce.id",
  role: "ADMIN",
};

export const SIMULATION_SCENARIO_LIBRARY = [
  {
    kodeSkenario: "SCN-01-SKRINING",
    judul: "Skrining Resep & Interaksi Obat Rawat Jalan",
    skenarioPath: "/simulations/station-01",
    webExportUrl: "/godot-exports/station-01/index.html",
    versiSkenario: "1.0.0",
    ruangan: "Meja Penerimaan Resep Rawat Jalan",
    jumlahObjek: 4,
    ringkasan: "Skrining administratif, farmasetis, dan klinis kasus interaksi Simvastatin + Klaritromisin.",
  },
  {
    kodeSkenario: "SCN-02-PULVERES",
    judul: "Peracikan Sediaan Pulveres Pediatri",
    skenarioPath: "/simulations/station-02",
    webExportUrl: "/godot-exports/station-02/index.html",
    versiSkenario: "1.0.0",
    ruangan: "Meja Peracikan Non-Steril",
    jumlahObjek: 3,
    ringkasan: "Penimbangan bahan aktif, penggerusan di mortir, dan pembagian 10 bungkus puyer.",
  },
  {
    kodeSkenario: "SCN-03-HIPERTENSI",
    judul: "Konseling Terapi Antihipertensi",
    skenarioPath: "/simulations/station-03",
    webExportUrl: "/godot-exports/station-03/index.html",
    versiSkenario: "1.0.0",
    ruangan: "Ruang Konseling Farmasi 1",
    jumlahObjek: 3,
    ringkasan: "Konseling waktu minum obat, pemantauan tekanan darah, dan efek samping Amlodipin.",
  },
  {
    kodeSkenario: "SCN-04-SWAMEDIKASI",
    judul: "Swamedikasi Keluhan Saluran Cerna",
    skenarioPath: "/simulations/station-04",
    webExportUrl: "/godot-exports/station-04/index.html",
    versiSkenario: "1.0.0",
    ruangan: "Konter Layanan Obat Bebas",
    jumlahObjek: 4,
    ringkasan: "Penggalian gejala dengan metode WWHAM serta pemilihan antasida/terapi OTC.",
  },
  {
    kodeSkenario: "SCN-05-ANTIBIOTIK",
    judul: "Penyerahan & Etiket Antibiotik",
    skenarioPath: "/simulations/station-05",
    webExportUrl: "/godot-exports/station-05/index.html",
    versiSkenario: "1.0.0",
    ruangan: "Loket Penyerahan Resep",
    jumlahObjek: 3,
    ringkasan: "Penulisan etiket putih antibiotik, aturan habiskan, dan rekonstitusi sirup kering.",
  },
  {
    kodeSkenario: "SCN-06-INHALER",
    judul: "Edukasi Penggunaan Metered-Dose Inhaler (MDI)",
    skenarioPath: "/simulations/station-06",
    webExportUrl: "/godot-exports/station-06/index.html",
    versiSkenario: "1.0.0",
    ruangan: "Ruang Konseling Alat Kesehatan",
    jumlahObjek: 3,
    ringkasan: "Demonstrasi kocok-hirup-tahan napas MDI serta berkumur setelah inhalasi kortikosteroid.",
  },
  {
    kodeSkenario: "SCN-07-COLDCHAIN",
    judul: "Pengelolaan Obat Rantai Dingin (2-8 C)",
    skenarioPath: "/simulations/station-07",
    webExportUrl: "/godot-exports/station-07/index.html",
    versiSkenario: "1.0.0",
    ruangan: "Ruang Penyimpanan Vaksin & Insulin",
    jumlahObjek: 4,
    ringkasan: "Pemantauan termometer digital, VVM vaksin, dan penataan rak refrigerator farmasi.",
  },
  {
    kodeSkenario: "SCN-08-DIABETES",
    judul: "Pemantauan Terapi Obat Diabetes Melitus",
    skenarioPath: "/simulations/station-08",
    webExportUrl: "/godot-exports/station-08/index.html",
    versiSkenario: "1.0.0",
    ruangan: "Klinik Pemantauan Terapi Obat (PTO)",
    jumlahObjek: 3,
    ringkasan: "Evaluasi profil HbA1c, kadar glukosa darah puasa, dan edukasi tanda hipoglikemia.",
  },
  {
    kodeSkenario: "SCN-09-NARKOTIKA",
    judul: "Pengelolaan Obat Narkotika & Psikotropika",
    skenarioPath: "/simulations/station-09",
    webExportUrl: "/godot-exports/station-09/index.html",
    versiSkenario: "1.0.0",
    ruangan: "Lemari Khusus Ganda Terkunci",
    jumlahObjek: 4,
    ringkasan: "Verifikasi resep asli narkotika, kartu stok ganda, dan pelaporan SIPNAP.",
  },
  {
    kodeSkenario: "SCN-10-MESO",
    judul: "Monitoring & Pelaporan Efek Samping Obat (MESO)",
    skenarioPath: "/simulations/station-10",
    webExportUrl: "/godot-exports/station-10/index.html",
    versiSkenario: "1.0.0",
    ruangan: "Unit Farmakovigilans Apotek",
    jumlahObjek: 3,
    ringkasan: "Penilaian kausalitas algoritma Naranjo dan pengisian formulir kuning MESO.",
  },
];

const TEMPLATE_STATIONS = [
  {
    urutan: 1,
    nama: "Skrining Resep & Pengkajian Administratif",
    deskripsi: "Memeriksa kelengkapan resep, dosis lazim, dan interaksi obat pasien rawat jalan.",
    skenarioPath: "/simulations/station-01",
    versiSkenario: "1.0.0",
    isActive: true,
  },
  {
    urutan: 2,
    nama: "Peracikan Sediaan Pulveres Pediatri",
    deskripsi: "Menghitung kebutuhan bahan aktif, menimbang, dan meracik sediaan puyer pediatri.",
    skenarioPath: "/simulations/station-02",
    versiSkenario: "1.0.0",
    isActive: true,
  },
  {
    urutan: 3,
    nama: "Konseling Obat Pasien Hipertensi",
    deskripsi: "Memberikan edukasi aturan pakai, efek samping, dan kepatuhan terapi antihipertensi.",
    skenarioPath: "/simulations/station-03",
    versiSkenario: "1.0.0",
    isActive: true,
  },
  {
    urutan: 4,
    nama: "Swamedikasi Keluhan Saluran Cerna",
    deskripsi: "Menggali keluhan pasien dengan metode WWHAM serta memilih terapi obat bebas yang aman.",
    skenarioPath: "/simulations/station-04",
    versiSkenario: "1.0.0",
    isActive: true,
  },
  {
    urutan: 5,
    nama: "Penyerahan & Etiket Obat Antibiotik",
    deskripsi: "Menyiapkan etiket lengkap dan memastikan pemahaman durasi konsumsi antibiotik.",
    skenarioPath: "/simulations/station-05",
    versiSkenario: "1.0.0",
    isActive: true,
  },
  {
    urutan: 6,
    nama: "Edukasi Penggunaan Inhaler Asma",
    deskripsi: "Memperagakan langkah penggunaan metered-dose inhaler (MDI) dan evaluasi teknik pasien.",
    skenarioPath: "/simulations/station-06",
    versiSkenario: "1.0.0",
    isActive: true,
  },
  {
    urutan: 7,
    nama: "Penyimpanan Obat Rantai Dingin (Cold Chain)",
    deskripsi: "Menata produk vaksin dan insulin pada suhu 2 sampai 8 derajat Celsius.",
    skenarioPath: "/simulations/station-07",
    versiSkenario: "1.0.0",
    isActive: true,
  },
  {
    urutan: 8,
    nama: "Pemantauan Terapi Obat Diabetes Melitus",
    deskripsi: "Mengevaluasi profil glukosa darah pasien dan risiko hipoglikemia terkait terapi.",
    skenarioPath: "/simulations/station-08",
    versiSkenario: "1.0.0",
    isActive: true,
  },
  {
    urutan: 9,
    nama: "Pengelolaan Obat Narkotika & Psikotropika",
    deskripsi: "Melakukan pencatatan kartu stok, verifikasi resep khusus, dan penyimpanan terkunci.",
    skenarioPath: "/simulations/station-09",
    versiSkenario: "1.0.0",
    isActive: true,
  },
  {
    urutan: 10,
    nama: "Pelaporan Efek Samping Obat (MESO)",
    deskripsi: "Mengidentifikasi dugaan reaksi obat tidak dikehendaki dan menyusun laporan MESO.",
    skenarioPath: "/simulations/station-10",
    versiSkenario: "1.0.0",
    isActive: true,
  },
];

function buildStationsForExam(examId, count = 10) {
  return TEMPLATE_STATIONS.slice(0, count).map((st, idx) => {
    const scenarioMeta = SIMULATION_SCENARIO_LIBRARY[idx];
    return {
      ...st,
      id: `${examId}-st-${String(st.urutan).padStart(2, "0")}`,
      examId,
      kodeSkenario: scenarioMeta?.kodeSkenario || `SCN-${String(st.urutan).padStart(2, "0")}`,
      webExportUrl: scenarioMeta?.webExportUrl || `${st.skenarioPath}/index.html`,
    };
  });
}

export function createInitialMockExams() {
  return [
    {
      id: "exm-2026-01",
      nama: "Ujian OSCE Apoteker Gelombang Nasional 2026",
      tanggal: "2026-12-03",
      jumlahStation: 10,
      durasiStationDetik: 600,
      status: "BERJALAN",
      createdBy: ADMIN_USER.nama,
      createdAt: "2026-11-28T08:00:00.000Z",
      stations: buildStationsForExam("exm-2026-01", 10),
    },
    {
      id: "exm-2026-02",
      nama: "Tryout OSCE Apoteker Periode Desember 2026",
      tanggal: "2026-12-10",
      jumlahStation: 10,
      durasiStationDetik: 600,
      status: "SIAP",
      createdBy: ADMIN_USER.nama,
      createdAt: "2026-11-30T09:15:00.000Z",
      stations: buildStationsForExam("exm-2026-02", 10),
    },
    {
      id: "exm-2026-03",
      nama: "Ujian OSCE Remedial Semester Ganjil",
      tanggal: "2026-12-18",
      jumlahStation: 10,
      durasiStationDetik: 600,
      status: "DRAFT",
      createdBy: ADMIN_USER.nama,
      createdAt: "2026-12-01T14:20:00.000Z",
      stations: buildStationsForExam("exm-2026-03", 4),
    },
  ];
}

export async function fetchMockAdminExams({ simulateError = false, empty = false } = {}) {
  await new Promise((resolve) => setTimeout(resolve, 220));
  if (simulateError) {
    throw new Error("Gagal memuat daftar ujian dari server.");
  }

  return {
    serverTime: new Date().toISOString(),
    admin: ADMIN_USER,
    exams: empty ? [] : createInitialMockExams(),
  };
}

/**
 * Validasi input ujian baru sesuai kontrak POST /api/admin/exams.
 * Mengembalikan objek error per field dan penanda validitas.
 */
export function validateExamPayload(payload, existingExams = []) {
  const errors = {};
  const nama = String(payload?.nama || "").trim();
  const tanggal = String(payload?.tanggal || "").trim();
  const jumlahStation = Number(payload?.jumlahStation);
  const durasiStationDetik = Number(payload?.durasiStationDetik);

  if (!nama) {
    errors.nama = "Nama ujian wajib diisi.";
  } else if (nama.length < 5) {
    errors.nama = "Nama ujian minimal 5 karakter.";
  } else if (nama.length > 120) {
    errors.nama = "Nama ujian maksimal 120 karakter.";
  } else if (
    existingExams.some((item) => item.nama.trim().toLowerCase() === nama.toLowerCase())
  ) {
    errors.nama = "Nama ujian sudah terdaftar pada daftar paket ujian.";
  }

  if (!tanggal) {
    errors.tanggal = "Tanggal pelaksanaan wajib dipilih.";
  } else if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || Number.isNaN(new Date(tanggal).getTime())) {
    errors.tanggal = "Format tanggal tidak valid.";
  }

  if (!Number.isInteger(jumlahStation) || jumlahStation < 1 || jumlahStation > 20) {
    errors.jumlahStation = "Jumlah station harus bilangan bulat antara 1 sampai 20.";
  }

  if (
    !Number.isInteger(durasiStationDetik) ||
    durasiStationDetik < 60 ||
    durasiStationDetik > 3600
  ) {
    errors.durasiStationDetik = "Durasi per station harus antara 60 hingga 3600 detik.";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Stub pembuatan ujian baru (mensimulasikan POST /api/admin/exams).
 */
export async function createMockAdminExam(
  payload,
  { existingExams = [], simulateServerError = false } = {}
) {
  await new Promise((resolve) => setTimeout(resolve, 260));

  if (simulateServerError) {
    const err = new Error("Server menolak penyimpanan ujian karena simulasi gangguan validasi.");
    err.fieldErrors = {
      nama: "Server gagal memverifikasi keunikan kode paket ujian. Coba ulangi.",
    };
    throw err;
  }

  const check = validateExamPayload(payload, existingExams);
  if (!check.isValid) {
    const err = new Error("Data ujian belum valid. Periksa kolom yang ditandai.");
    err.fieldErrors = check.errors;
    throw err;
  }

  const nowIso = new Date().toISOString();
  const examId = `exm-${Date.now().toString(36)}`;
  const jumlahStation = Number(payload.jumlahStation);
  const autoFill = Boolean(payload.autoPopulateStations);
  const stations = autoFill
    ? Array.from({ length: jumlahStation }, (_, idx) => {
        const urutan = idx + 1;
        const tpl = TEMPLATE_STATIONS[idx];
        return {
          id: `${examId}-st-${String(urutan).padStart(2, "0")}`,
          examId,
          urutan,
          nama: tpl ? tpl.nama : `Station Farmasi #${urutan}`,
          deskripsi: tpl
            ? tpl.deskripsi
            : `Skenario praktik kefarmasian standar OSCE station ke-${urutan}.`,
          skenarioPath: `/simulations/station-${String(urutan).padStart(2, "0")}`,
          versiSkenario: "1.0.0",
          isActive: true,
        };
      })
    : [];

  return {
    id: examId,
    nama: String(payload.nama).trim(),
    tanggal: String(payload.tanggal).trim(),
    jumlahStation,
    durasiStationDetik: Number(payload.durasiStationDetik),
    status: "DRAFT",
    createdBy: ADMIN_USER.nama,
    createdAt: nowIso,
    stations,
  };
}

/**
 * Validasi identitas dan urutan station sesuai kontrak POST /api/admin/exams/:id/stations.
 */
export function validateStationIdentity(payload, exam) {
  const errors = {};
  const maxStations = Number(exam?.jumlahStation || 10);
  const urutan = Number(payload?.urutan);
  const nama = String(payload?.nama || "").trim();
  const deskripsi = String(payload?.deskripsi || "").trim();

  if (!Number.isInteger(urutan) || urutan < 1 || urutan > maxStations) {
    errors.urutan = `Urutan station harus antara 1 sampai ${maxStations}.`;
  }

  if (!nama) {
    errors.nama = "Nama station wajib diisi.";
  } else if (nama.length < 4) {
    errors.nama = "Nama station minimal 4 karakter.";
  } else if (nama.length > 100) {
    errors.nama = "Nama station maksimal 100 karakter.";
  }

  if (!deskripsi) {
    errors.deskripsi = "Deskripsi kompetensi station wajib diisi.";
  } else if (deskripsi.length < 10) {
    errors.deskripsi = "Deskripsi station minimal 10 karakter.";
  } else if (deskripsi.length > 300) {
    errors.deskripsi = "Deskripsi station maksimal 300 karakter.";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Menyusun ulang nomor urutan station secara berurutan (1..N) setelah tambah/ubah/geser.
 */
export function normalizeStationSequence(stations) {
  return [...stations]
    .sort((a, b) => a.urutan - b.urutan)
    .map((station, index) => ({
      ...station,
      urutan: index + 1,
    }));
}

/**
 * Stub simpan / perbarui identitas dan urutan station pada suatu paket ujian.
 */
export async function upsertMockExamStation(exam, payload, editingStationId = null) {
  await new Promise((resolve) => setTimeout(resolve, 200));

  if (!exam) {
    throw new Error("Paket ujian tidak ditemukan.");
  }

  if (exam.status === "BERJALAN" || exam.status === "SELESAI") {
    throw new Error("Station tidak dapat diubah karena ujian sedang berjalan atau telah selesai.");
  }

  const check = validateStationIdentity(payload, exam);
  if (!check.isValid) {
    const err = new Error("Identitas station belum valid.");
    err.fieldErrors = check.errors;
    throw err;
  }

  const targetUrutan = Number(payload.urutan);
  const cleanName = String(payload.nama).trim();
  const cleanDesc = String(payload.deskripsi).trim();
  const isActive = payload.isActive !== false;

  const existingList = exam.stations || [];
  let updatedList;

  if (editingStationId) {
    const remaining = existingList.filter((item) => item.id !== editingStationId);
    const current = existingList.find((item) => item.id === editingStationId);
    if (!current) {
      throw new Error("Station yang akan disunting tidak ditemukan.");
    }
    const updatedItem = {
      ...current,
      nama: cleanName,
      deskripsi: cleanDesc,
      isActive,
    };
    const insertAt = Math.min(Math.max(targetUrutan - 1, 0), remaining.length);
    remaining.splice(insertAt, 0, updatedItem);
    updatedList = remaining.map((item, idx) => ({
      ...item,
      urutan: idx + 1,
    }));
  } else {
    if (existingList.length >= exam.jumlahStation) {
      throw new Error(`Kuota maksimal ${exam.jumlahStation} station sudah terpenuhi.`);
    }
    const padded = String(targetUrutan).padStart(2, "0");
    const newStation = {
      id: `${exam.id}-st-${Date.now().toString(36)}`,
      examId: exam.id,
      urutan: targetUrutan,
      nama: cleanName,
      deskripsi: cleanDesc,
      skenarioPath: `/simulations/station-${padded}`,
      versiSkenario: "1.0.0",
      isActive,
    };
    const next = [...existingList];
    const insertAt = Math.min(Math.max(targetUrutan - 1, 0), next.length);
    next.splice(insertAt, 0, newStation);
    updatedList = next.map((item, idx) => ({
      ...item,
      urutan: idx + 1,
    }));
  }

  return {
    ...exam,
    stations: updatedList,
  };
}

/**
 * Menggeser posisi station naik atau turun satu langkah dan menjaga urutan 1..N.
 */
export function moveMockExamStation(exam, stationId, direction) {
  if (!exam || exam.status === "BERJALAN" || exam.status === "SELESAI") {
    return exam;
  }

  const ordered = normalizeStationSequence(exam.stations || []);
  const index = ordered.findIndex((item) => item.id === stationId);
  if (index === -1) return exam;

  const swapIndex = direction === "up" ? index - 1 : index + 1;
  if (swapIndex < 0 || swapIndex >= ordered.length) return exam;

  const swapped = [...ordered];
  const temp = swapped[index];
  swapped[index] = swapped[swapIndex];
  swapped[swapIndex] = temp;

  return {
    ...exam,
    stations: swapped.map((item, idx) => ({
      ...item,
      urutan: idx + 1,
    })),
  };
}

/**
 * Validasi penetapan paket skenario simulasi 3D (Godot Web Export) per station.
 */
export function validateScenarioAssignment(payload) {
  const errors = {};
  const skenarioPath = String(payload?.skenarioPath || "").trim();
  const versiSkenario = String(payload?.versiSkenario || "").trim();

  if (!skenarioPath) {
    errors.skenarioPath = "Path skenario simulasi wajib diisi.";
  } else if (!/^(\/simulations\/[a-zA-Z0-9/_-]+|https?:\/\/.+)$/.test(skenarioPath)) {
    errors.skenarioPath =
      "Path skenario harus diawali '/simulations/...' atau URL 'https://...' yang valid.";
  }

  if (!versiSkenario) {
    errors.versiSkenario = "Versi skenario wajib diisi.";
  } else if (!/^\d+\.\d+\.\d+$/.test(versiSkenario)) {
    errors.versiSkenario = "Gunakan format semver tiga angka, misalnya 1.0.0 atau 1.2.1.";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Stub penetapan / pembaruan paket skenario 3D untuk sebuah station ujian.
 */
export async function assignMockStationScenario(exam, stationId, payload) {
  await new Promise((resolve) => setTimeout(resolve, 200));

  if (!exam) {
    throw new Error("Paket ujian tidak ditemukan.");
  }

  if (exam.status === "BERJALAN" || exam.status === "SELESAI") {
    throw new Error(
      "Skenario simulasi tidak dapat diubah saat ujian sedang berjalan atau sudah selesai."
    );
  }

  const check = validateScenarioAssignment(payload);
  if (!check.isValid) {
    const err = new Error("Konfigurasi skenario simulasi belum valid.");
    err.fieldErrors = check.errors;
    throw err;
  }

  const cleanPath = String(payload.skenarioPath).trim();
  const cleanVersion = String(payload.versiSkenario).trim();
  const matchedPreset = SIMULATION_SCENARIO_LIBRARY.find(
    (item) => item.skenarioPath === cleanPath
  );

  const nextStations = (exam.stations || []).map((st) => {
    if (st.id !== stationId) return st;
    return {
      ...st,
      skenarioPath: cleanPath,
      versiSkenario: cleanVersion,
      kodeSkenario: matchedPreset ? matchedPreset.kodeSkenario : "SCN-CUSTOM",
      webExportUrl: matchedPreset
        ? matchedPreset.webExportUrl
        : `${cleanPath.replace(/\/+$/, "")}/index.html`,
    };
  });

  return {
    ...exam,
    stations: nextStations,
  };
}

/**
 * Mengevaluasi kelengkapan paket ujian sebelum dinyatakan Siap Dijalankan.
 */
export function evaluateExamReadiness(exam) {
  if (!exam) {
    return {
      configuredCount: 0,
      targetCount: 10,
      activeCount: 0,
      scenarioCount: 0,
      percentage: 0,
      isReady: false,
      checks: [],
    };
  }

  const targetCount = Number(exam.jumlahStation || 10);
  const stations = exam.stations || [];
  const configuredCount = stations.length;
  const activeCount = stations.filter((st) => st.isActive !== false).length;
  const scenarioCount = stations.filter(
    (st) => Boolean(st.skenarioPath?.trim()) && Boolean(st.versiSkenario?.trim())
  ).length;

  const sortedOrders = [...stations].map((st) => st.urutan).sort((a, b) => a - b);
  const sequenceValid =
    configuredCount > 0 &&
    sortedOrders.every((order, index) => order === index + 1);

  const countMet = configuredCount >= targetCount;
  const activeMet = countMet && activeCount === configuredCount;
  const scenarioMet = countMet && scenarioCount === configuredCount;
  const sequenceMet = countMet && sequenceValid;

  const checks = [
    {
      id: "count",
      label: `Kelengkapan station (${configuredCount}/${targetCount})`,
      passed: countMet,
      detail: countMet
        ? `Seluruh ${targetCount} station sudah terdefinisi.`
        : `Masih kurang ${targetCount - configuredCount} station lagi.`,
    },
    {
      id: "active",
      label: `Station berstatus aktif (${activeCount}/${targetCount})`,
      passed: activeMet,
      detail: activeMet
        ? "Semua station aktif dan siap masuk rotasi."
        : "Pastikan seluruh station berstatus Aktif.",
    },
    {
      id: "scenario",
      label: `Skenario 3D terpasang (${scenarioCount}/${targetCount})`,
      passed: scenarioMet,
      detail: scenarioMet
        ? "Setiap station memiliki path skenario & versi semver."
        : "Pasangkan paket skenario Godot 4.3 di semua station.",
    },
    {
      id: "sequence",
      label: `Urutan station berurutan (#01 s.d. #${String(targetCount).padStart(2, "0")})`,
      passed: sequenceMet,
      detail: sequenceMet
        ? "Penomoran rotasi berurutan tanpa celah."
        : "Lengkapi dan susun nomor urutan station 1..N.",
    },
  ];

  // Skor progres proporsional: bobot station (70%) + syarat kualitas lain (30%)
  const countRatio = Math.min(configuredCount / Math.max(targetCount, 1), 1);
  const qualityPassed = [activeMet, scenarioMet, sequenceMet].filter(Boolean).length;
  const percentage = Math.round(countRatio * 70 + (qualityPassed / 3) * 30);
  const isReady = countMet && activeMet && scenarioMet && sequenceMet;

  return {
    configuredCount,
    targetCount,
    activeCount,
    scenarioCount,
    percentage,
    isReady,
    checks,
  };
}

/**
 * Stub transisi status kesiapan ujian (DRAFT <-> SIAP).
 */
export async function toggleMockExamReadyStatus(exam) {
  await new Promise((resolve) => setTimeout(resolve, 200));

  if (!exam) {
    throw new Error("Paket ujian tidak ditemukan.");
  }

  if (exam.status === "BERJALAN" || exam.status === "SELESAI") {
    throw new Error("Status ujian yang sedang berjalan atau selesai tidak dapat diubah.");
  }

  if (exam.status === "SIAP") {
    return {
      ...exam,
      status: "DRAFT",
    };
  }

  const readiness = evaluateExamReadiness(exam);
  if (!readiness.isReady) {
    throw new Error(
      `Ujian belum memenuhi syarat Siap (${readiness.configuredCount}/${readiness.targetCount} station siap).`
    );
  }

  return {
    ...exam,
    status: "SIAP",
  };
}
