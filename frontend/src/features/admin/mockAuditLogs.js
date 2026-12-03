/**
 * Data tiruan (stub) log audit — Akun & Keamanan Akses.
 * Kontrak yang diasumsikan (khusus Admin):
 *   GET /api/admin/audit-logs?q=&kategori=&aksi=&peran=&pelaku=<userId>&dari=YYYY-MM-DD&sampai=YYYY-MM-DD&page=&pageSize=
 *   -> { logs: [{ id, aksi, entitas, entitasId, metadata, createdAt, ip, user: { id, nama, role } | null }],
 *        total, page, pageSize, totalPages, counts: { total, peringatan, perKategori },
 *        facets: { pelaku: [{ id, nama, role, jumlah }], aksi: [{ aksi, label, kategori, jumlah }] } }
 *   `aksi` & `pelaku` tak dikenal diabaikan (parameter URL lama); semua filter digabung dengan AND.
 * Nama `aksi` disamakan dengan yang sudah ditulis service backend (EXAM_CREATED, SESSION_STARTED,
 * RESULT_GRADED, dst.); aksi autentikasi & akun (LOGIN_*, USER_*) adalah asumsi untuk backend berikutnya.
 * Log audit hanya-baca: tidak ada ubah / hapus dari UI.
 */

export const AUDIT_PAGE_SIZE = 15;

/** Kategori tampilan untuk mengelompokkan aksi. */
export const AUDIT_CATEGORIES = [
  { key: "KEAMANAN", label: "Keamanan" },
  { key: "AKUN", label: "Akun" },
  { key: "UJIAN", label: "Ujian" },
  { key: "SESI", label: "Sesi" },
  { key: "NILAI", label: "Nilai" },
  { key: "INSIDEN", label: "Insiden" },
];

/** Label & kategori per aksi. `warn` = perlu perhatian (ditandai di daftar). */
export const AUDIT_ACTIONS = {
  LOGIN_SUCCESS: { label: "Masuk berhasil", kategori: "KEAMANAN" },
  LOGIN_FAILED: { label: "Gagal masuk", kategori: "KEAMANAN", warn: true },
  LOGIN_LOCKED: { label: "Akun dikunci sementara", kategori: "KEAMANAN", warn: true },
  LOGOUT: { label: "Keluar", kategori: "KEAMANAN" },
  ACCESS_DENIED: { label: "Akses ditolak (403)", kategori: "KEAMANAN", warn: true },
  USER_CREATED: { label: "Akun dibuat", kategori: "AKUN" },
  USER_UPDATED: { label: "Akun diubah", kategori: "AKUN" },
  USER_DEACTIVATED: { label: "Akun dinonaktifkan", kategori: "AKUN", warn: true },
  EXAM_CREATED: { label: "Ujian dibuat", kategori: "UJIAN" },
  EXAM_STATUS_CHANGED: { label: "Status ujian berubah", kategori: "UJIAN" },
  SESSION_CREATED: { label: "Sesi dibuat", kategori: "SESI" },
  SESSION_PARTICIPANTS_REGISTERED: { label: "Peserta didaftarkan", kategori: "SESI" },
  SESSION_PARTICIPANT_REMOVED: { label: "Peserta dikeluarkan", kategori: "SESI" },
  SESSION_SUPERVISORS_ASSIGNED: { label: "Pengawas ditugaskan", kategori: "SESI" },
  SESSION_SUPERVISOR_REMOVED: { label: "Penugasan pengawas dicabut", kategori: "SESI" },
  SESSION_STARTED: { label: "Sesi dimulai", kategori: "SESI" },
  RESULT_GRADED: { label: "Nilai diberikan", kategori: "NILAI" },
  RESULT_REVISED: { label: "Nilai direvisi", kategori: "NILAI", warn: true },
  RESULTS_EXPORTED: { label: "Rekap nilai diekspor", kategori: "NILAI" },
  CREATE_INCIDENT: { label: "Insiden dicatat", kategori: "INSIDEN", warn: true },
};

const ACTORS = {
  admin: { id: "usr-admin-001", nama: "Administrator OSCE", role: "ADMIN" },
  pgw: { id: "usr-pgw-01", nama: "apt. Hendra Wijaya", role: "PENGAWAS" },
  pgw2: { id: "usr-pgw-02", nama: "apt. Budi Hartono, M.Clin.Pharm", role: "PENGAWAS" },
  pst: { id: "usr-pst-142", nama: "Nadia Kartika, S.Farm.", role: "PESERTA" },
  pst2: { id: "usr-pst-101", nama: "Devana Ayu Lestari, S.Farm", role: "PESERTA" },
};

/**
 * Skenario contoh, urut dari yang TERBARU. Tiap entri: [menitYangLalu, aktor|null, aksi, entitas, entitasId, metadata, ip].
 * Disusun agar menceritakan satu hari ujian: persiapan admin, sesi berjalan, insiden, penilaian, ekspor.
 */
const SEED = [
  [4, "admin", "RESULTS_EXPORTED", "Result", "ses-gel-1", { sesi: "Gelombang 1 - Pagi", format: "CSV", baris: 120 }],
  [11, "admin", "RESULT_REVISED", "Result", "res-0142-03", { peserta: "OSCE-2026-0142", station: 3, nilaiLama: 68, nilaiBaru: 74, alasan: "Koreksi rubrik komunikasi" }],
  [18, "pgw", "RESULT_GRADED", "Result", "res-0101-05", { peserta: "OSCE-2026-0101", station: 5, nilai: 82, lulus: true }],
  [26, "pgw", "RESULT_GRADED", "Result", "res-0142-03", { peserta: "OSCE-2026-0142", station: 3, nilai: 68, lulus: false }],
  [33, null, "LOGIN_LOCKED", "User", "nonaktif@osce.id", { email: "nonaktif@osce.id", percobaan: 5, kunciDetik: 60 }],
  [34, null, "LOGIN_FAILED", "User", "nonaktif@osce.id", { email: "nonaktif@osce.id", alasan: "Kata sandi salah", sisaPercobaan: 0 }],
  [35, null, "LOGIN_FAILED", "User", "nonaktif@osce.id", { email: "nonaktif@osce.id", alasan: "Kata sandi salah", sisaPercobaan: 1 }],
  [41, "pst", "ACCESS_DENIED", "Route", "/admin/rekap", { peran: "PESERTA", path: "/admin/rekap" }],
  [52, "pgw", "CREATE_INCIDENT", "Incident", "inc-0007", { peserta: "OSCE-2026-0103", station: 4, catatan: "Koneksi peserta terputus 40 detik" }],
  [64, "pst2", "LOGIN_SUCCESS", "User", "usr-pst-101", {}],
  [66, "pst", "LOGIN_SUCCESS", "User", "usr-pst-142", {}],
  [71, "admin", "SESSION_STARTED", "Session", "ses-gel-1", { sesi: "Gelombang 1 - Pagi", peserta: 8, attemptDibuat: 80 }],
  [78, "pgw", "LOGIN_SUCCESS", "User", "usr-pgw-01", {}],
  [96, "admin", "SESSION_SUPERVISORS_ASSIGNED", "Session", "ses-gel-1", { sesi: "Gelombang 1 - Pagi", pengawas: ["PGW-001", "PGW-002"] }],
  [102, "admin", "SESSION_PARTICIPANT_REMOVED", "Session", "ses-gel-1", { sesi: "Gelombang 1 - Pagi", peserta: "OSCE-2026-0112", alasan: "Mengundurkan diri" }],
  [110, "admin", "SESSION_PARTICIPANTS_REGISTERED", "Session", "ses-gel-1", { sesi: "Gelombang 1 - Pagi", jumlah: 9 }],
  [125, "admin", "USER_DEACTIVATED", "User", "usr-pst-112", { nama: "Yusuf Hakim, S.Farm", alasan: "Mengundurkan diri" }],
  [131, "admin", "USER_UPDATED", "User", "usr-pgw-02", { nama: "apt. Budi Hartono, M.Clin.Pharm", diubah: ["kodePengawas"] }],
  [140, "admin", "USER_CREATED", "User", "usr-pst-120", { nama: "Wulan Septiani, S.Farm", role: "PESERTA", nomorPeserta: "OSCE-2026-0119" }],
  [150, "admin", "SESSION_CREATED", "Session", "ses-gel-2", { sesi: "Gelombang 2 - Siang", kapasitas: 500 }],
  [158, "admin", "SESSION_CREATED", "Session", "ses-gel-1", { sesi: "Gelombang 1 - Pagi", kapasitas: 500 }],
  [170, "admin", "EXAM_STATUS_CHANGED", "Exam", "exam-2026-a", { dari: "DRAFT", ke: "SIAP" }],
  [185, "admin", "EXAM_CREATED", "Exam", "exam-2026-a", { nama: "OSCE Apoteker Periode Desember 2026", jumlahStation: 10 }],
  [190, "admin", "LOGIN_SUCCESS", "User", "usr-admin-001", {}],
  [1440 + 30, "admin", "LOGOUT", "User", "usr-admin-001", {}],
  [1440 + 45, "admin", "RESULTS_EXPORTED", "Result", "ses-simulasi", { sesi: "Simulasi Uji Coba", format: "CSV", baris: 40 }],
  [1440 + 60, "pgw2", "CREATE_INCIDENT", "Incident", "inc-0006", { peserta: "OSCE-2026-0105", station: 7, catatan: "Perangkat peserta dimuat ulang" }],
  [1440 + 75, "pgw2", "RESULT_GRADED", "Result", "res-sim-0105-07", { peserta: "OSCE-2026-0105", station: 7, nilai: 77, lulus: true }],
  [1440 + 120, null, "LOGIN_FAILED", "User", "peserta@osce.id", { email: "peserta@osce.id", alasan: "Kata sandi salah", sisaPercobaan: 4 }],
  [1440 + 180, "admin", "EXAM_STATUS_CHANGED", "Exam", "exam-sim", { dari: "SIAP", ke: "DRAFT", alasan: "Kelengkapan station tidak lagi terpenuhi." }],
  [1440 + 200, "admin", "USER_CREATED", "User", "usr-pgw-04", { nama: "apt. Dimas Prasetyo, M.Farm", role: "PENGAWAS", kodePengawas: "PGW-004" }],
  [2880 + 15, "admin", "EXAM_CREATED", "Exam", "exam-sim", { nama: "Simulasi Uji Coba OSCE", jumlahStation: 10 }],
  [2880 + 40, "admin", "LOGIN_SUCCESS", "User", "usr-admin-001", {}],
];

const IPS = ["10.20.1.15", "10.20.1.42", "10.20.3.7", "36.80.112.9"];

/** Bangun log contoh relatif terhadap `nowMs` agar filter "Hari ini" selalu berisi data. */
export function createInitialMockAuditLogs(nowMs = Date.now()) {
  return SEED.map(([minutesAgo, actorKey, aksi, entitas, entitasId, metadata], i) => ({
    id: `aud-${String(SEED.length - i).padStart(4, "0")}`,
    aksi,
    entitas,
    entitasId,
    metadata,
    createdAt: new Date(nowMs - minutesAgo * 60 * 1000).toISOString(),
    ip: IPS[i % IPS.length],
    user: actorKey ? { ...ACTORS[actorKey] } : null,
  }));
}

let auditStore = null;

export function getMockAuditStore() {
  if (!auditStore) auditStore = createInitialMockAuditLogs();
  return auditStore;
}

export function resetMockAuditStore() {
  auditStore = createInitialMockAuditLogs();
  return auditStore;
}

/** Catat aksi baru (dipakai stub lain, mis. form akun) agar muncul di halaman log audit. */
export function appendMockAuditLog({ user = null, aksi, entitas, entitasId, metadata = {} }) {
  const store = getMockAuditStore();
  const entry = {
    id: `aud-${String(store.length + 1).padStart(4, "0")}-${Date.now().toString(36)}`,
    aksi,
    entitas,
    entitasId,
    metadata,
    createdAt: new Date().toISOString(),
    ip: "127.0.0.1",
    user: user ? { id: user.id, nama: user.nama, role: user.role } : null,
  };
  store.unshift(entry);
  return entry;
}

export function getAuditActionMeta(aksi) {
  return AUDIT_ACTIONS[aksi] || { label: aksi, kategori: "LAINNYA" };
}

/** Ringkasan satu kalimat untuk kolom "Keterangan" (metadata lengkap tampil di rincian). */
export function describeAuditLog(log) {
  const m = log.metadata || {};
  switch (log.aksi) {
    case "LOGIN_SUCCESS":
      return "Masuk ke aplikasi.";
    case "LOGOUT":
      return "Keluar dari aplikasi.";
    case "LOGIN_FAILED":
      return `${m.email || "Email"}: ${m.alasan || "kredensial salah"} (sisa ${m.sisaPercobaan ?? "?"} percobaan).`;
    case "LOGIN_LOCKED":
      return `${m.email} dikunci ${m.kunciDetik || 60} detik setelah ${m.percobaan || 5} percobaan gagal.`;
    case "ACCESS_DENIED":
      return `Peran ${m.peran} mencoba membuka ${m.path}.`;
    case "USER_CREATED":
      return `${m.nama} (${m.role}${m.nomorPeserta ? ` · ${m.nomorPeserta}` : ""}${m.kodePengawas ? ` · ${m.kodePengawas}` : ""}).`;
    case "USER_UPDATED":
      return `${m.nama}: ${Array.isArray(m.diubah) && m.diubah.length ? `mengubah ${m.diubah.join(", ")}` : "tanpa perubahan data"}.`;
    case "USER_DEACTIVATED":
      return `${m.nama}${m.alasan ? ` — ${m.alasan}` : ""}.`;
    case "EXAM_CREATED":
      return `${m.nama} (${m.jumlahStation} station).`;
    case "EXAM_STATUS_CHANGED":
      return `${m.dari} → ${m.ke}${m.alasan ? ` — ${m.alasan}` : ""}`;
    case "SESSION_CREATED":
      return `${m.sesi} (kuota ${m.kapasitas}).`;
    case "SESSION_PARTICIPANTS_REGISTERED":
      return `${m.jumlah} peserta ke ${m.sesi}.`;
    case "SESSION_PARTICIPANT_REMOVED":
      return `${m.peserta} dari ${m.sesi}${m.alasan ? ` — ${m.alasan}` : ""}.`;
    case "SESSION_SUPERVISORS_ASSIGNED":
      return `${(m.pengawas || []).join(", ")} ke ${m.sesi}.`;
    case "SESSION_SUPERVISOR_REMOVED":
      return `${m.pengawas} dari ${m.sesi}.`;
    case "SESSION_STARTED":
      return `${m.sesi}: ${m.peserta} peserta, ${m.attemptDibuat} attempt station dibuat.`;
    case "RESULT_GRADED":
      return `${m.peserta} station ${m.station}: nilai ${m.nilai} (${m.lulus ? "lulus" : "belum lulus"}).`;
    case "RESULT_REVISED":
      return `${m.peserta} station ${m.station}: ${m.nilaiLama} → ${m.nilaiBaru}${m.alasan ? ` — ${m.alasan}` : ""}.`;
    case "RESULTS_EXPORTED":
      return `${m.sesi}: ${m.baris} baris ${m.format}.`;
    case "CREATE_INCIDENT":
      return `${m.peserta} station ${m.station}: ${m.catatan}`;
    default:
      return `${log.entitas} ${log.entitasId}`;
  }
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Normalisasi & validasi query (rentang tanggal yang terbalik ditolak, sama seperti nanti di Zod). */
export function normalizeAuditQuery(raw = {}) {
  const q = String(raw.q ?? "").trim().slice(0, 100);
  const kategori = AUDIT_CATEGORIES.some((c) => c.key === raw.kategori) ? raw.kategori : null;
  const peran = ["ADMIN", "PENGAWAS", "PESERTA", "SISTEM"].includes(raw.peran) ? raw.peran : null;
  const aksi = raw.aksi && AUDIT_ACTIONS[raw.aksi] ? raw.aksi : null;
  const pelaku = typeof raw.pelaku === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(raw.pelaku) ? raw.pelaku : null;
  const dari = DATE_PATTERN.test(raw.dari || "") ? raw.dari : null;
  const sampai = DATE_PATTERN.test(raw.sampai || "") ? raw.sampai : null;
  const pageRaw = Number.parseInt(raw.page, 10);
  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
  const pageSizeRaw = Number.parseInt(raw.pageSize, 10);
  const pageSize = Number.isFinite(pageSizeRaw) && pageSizeRaw > 0 ? Math.min(pageSizeRaw, 100) : AUDIT_PAGE_SIZE;
  const rangeError = dari && sampai && dari > sampai ? "Tanggal \"dari\" tidak boleh setelah tanggal \"sampai\"." : null;
  return { q, kategori, aksi, peran, pelaku, dari, sampai, page, pageSize, rangeError };
}

/** Tanggal lokal (YYYY-MM-DD) dari ISO, untuk membandingkan dengan filter tanggal. */
export function toLocalDateKey(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function matchesSearch(log, q) {
  if (!q) return true;
  const needle = q.toLowerCase();
  const meta = getAuditActionMeta(log.aksi);
  return [log.aksi, meta.label, log.entitas, log.entitasId, log.user?.nama, log.ip, describeAuditLog(log)]
    .filter(Boolean)
    .some((v) => String(v).toLowerCase().includes(needle));
}

/** Daftar pilihan filter: pelaku (akun yang pernah tercatat) & aksi yang muncul, beserta jumlahnya. */
export function buildAuditFacets(allLogs) {
  const actors = new Map();
  const actions = new Map();
  allLogs.forEach((log) => {
    if (log.user) {
      const prev = actors.get(log.user.id);
      actors.set(log.user.id, { ...log.user, jumlah: (prev?.jumlah || 0) + 1 });
    }
    actions.set(log.aksi, (actions.get(log.aksi) || 0) + 1);
  });
  const roleOrder = { ADMIN: 0, PENGAWAS: 1, PESERTA: 2 };
  return {
    pelaku: [...actors.values()].sort(
      (a, b) => (roleOrder[a.role] ?? 9) - (roleOrder[b.role] ?? 9) || a.nama.localeCompare(b.nama, "id")
    ),
    aksi: Object.keys(AUDIT_ACTIONS)
      .filter((code) => actions.has(code))
      .map((code) => ({ aksi: code, ...AUDIT_ACTIONS[code], jumlah: actions.get(code) })),
  };
}

/** Filter + halaman (logika murni). */
export function queryMockAuditLogs(allLogs, raw = {}) {
  const query = normalizeAuditQuery(raw);
  const perKategori = Object.fromEntries(AUDIT_CATEGORIES.map((c) => [c.key, 0]));
  allLogs.forEach((log) => {
    const k = getAuditActionMeta(log.aksi).kategori;
    if (k in perKategori) perKategori[k] += 1;
  });
  const counts = {
    total: allLogs.length,
    peringatan: allLogs.filter((l) => getAuditActionMeta(l.aksi).warn).length,
    perKategori,
  };

  const facets = buildAuditFacets(allLogs);

  if (query.rangeError) {
    const err = new Error(query.rangeError);
    err.status = 400;
    err.fieldErrors = { dari: query.rangeError };
    throw err;
  }

  const filtered = allLogs
    .filter((l) => (query.kategori ? getAuditActionMeta(l.aksi).kategori === query.kategori : true))
    .filter((l) => (query.aksi ? l.aksi === query.aksi : true))
    .filter((l) => (query.pelaku ? l.user?.id === query.pelaku : true))
    .filter((l) => {
      if (!query.peran) return true;
      if (query.peran === "SISTEM") return !l.user;
      return l.user?.role === query.peran;
    })
    .filter((l) => {
      const day = toLocalDateKey(l.createdAt);
      if (query.dari && day < query.dari) return false;
      if (query.sampai && day > query.sampai) return false;
      return true;
    })
    .filter((l) => matchesSearch(l, query.q))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
  const page = Math.min(query.page, totalPages);
  const start = (page - 1) * query.pageSize;
  return { logs: filtered.slice(start, start + query.pageSize), total, page, pageSize: query.pageSize, totalPages, counts, facets };
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Stub GET /api/admin/audit-logs. */
export async function fetchMockAuditLogs(query = {}, { simulateError = false, empty = false } = {}) {
  await delay(260);
  if (simulateError) {
    const err = new Error("Gagal memuat log audit dari server (503). Coba lagi beberapa saat.");
    err.status = 503;
    throw err;
  }
  return { serverTime: new Date().toISOString(), ...queryMockAuditLogs(empty ? [] : getMockAuditStore(), query) };
}
