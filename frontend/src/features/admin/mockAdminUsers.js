/**
 * Data tiruan (stub) daftar akun pengguna — Akun & Keamanan Akses.
 * Mengikuti kontrak PRD `GET /api/admin/users` (khusus Admin):
 *   query  : q (nama/email/nomor peserta/kode pengawas), role (ADMIN|PENGAWAS|PESERTA),
 *            status (AKTIF|NONAKTIF), sort (nama|terbaru), page (>=1), pageSize (<=50)
 *   respons: { users: [{ id, nama, email, role, nomorPeserta, kodePengawas, isActive, createdAt, updatedAt }],
 *             total, page, pageSize, totalPages, counts: { total, ADMIN, PENGAWAS, PESERTA, aktif, nonaktif } }
 * passwordHash TIDAK pernah dikirim ke klien.
 */

import { MOCK_ACCOUNTS } from "../auth/mockAuth";
import { MOCK_PARTICIPANT_DIRECTORY, MOCK_SUPERVISOR_DIRECTORY } from "./mockAdminSessions";

export const USER_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 50;
export const USER_ROLES = ["ADMIN", "PENGAWAS", "PESERTA"];
export const USER_STATUSES = ["AKTIF", "NONAKTIF"];

const BASE_MS = Date.parse("2026-11-02T08:00:00+07:00");
const DAY_MS = 24 * 60 * 60 * 1000;

/** Peserta tambahan agar daftar cukup panjang untuk menguji pencarian & halaman. */
const EXTRA_PARTICIPANTS = [
  ["Putri Ayuningtyas, S.Farm", "putri.ayuningtyas"],
  ["Gilang Ramadhan, S.Farm", "gilang.ramadhan"],
  ["Maya Anggraini, S.Farm", "maya.anggraini"],
  ["Yusuf Hakim, S.Farm", "yusuf.hakim"],
  ["Larasati Wibowo, S.Farm", "larasati.wibowo"],
  ["Andre Saputra, S.Farm", "andre.saputra"],
  ["Indah Purnamasari, S.Farm", "indah.purnamasari"],
  ["Rafi Pratama, S.Farm", "rafi.pratama"],
  ["Melati Kusumawardani, S.Farm", "melati.kusuma"],
  ["Taufik Hidayat, S.Farm", "taufik.hidayat"],
  ["Wulan Septiani, S.Farm", "wulan.septiani"],
  ["Dewi Lestari Ningsih, S.Farm", "dewi.ningsih"],
];
/** Indeks peserta tambahan yang dinonaktifkan (mis. mengundurkan diri). */
const INACTIVE_EXTRA = new Set([3, 9]);

function iso(dayOffset) {
  return new Date(BASE_MS + dayOffset * DAY_MS).toISOString();
}

/** Bangun direktori akun gabungan (akun masuk + direktori sesi + peserta tambahan) tanpa duplikat email. */
export function createInitialMockUsers() {
  const users = [];
  const seenEmail = new Set();
  const seenId = new Set();
  const push = (user) => {
    const email = user.email.toLowerCase();
    if (seenEmail.has(email)) return;
    let id = user.id;
    // Direktori tiruan lama bisa memakai id yang sama dengan akun masuk; beri akhiran agar tetap unik.
    while (seenId.has(id)) id = `${id}-b`;
    seenEmail.add(email);
    seenId.add(id);
    users.push({ ...user, id, email });
  };

  MOCK_ACCOUNTS.forEach((acc, i) =>
    push({
      id: acc.id,
      nama: acc.nama,
      email: acc.email,
      role: acc.role,
      nomorPeserta: acc.nomorPeserta || null,
      // PGW-001..004 sudah dipakai direktori pengawas tiruan panel sesi; akun masuk pengawas memakai kode berikutnya.
      kodePengawas: acc.role === "PENGAWAS" ? "PGW-005" : null,
      isActive: acc.isActive,
      createdAt: iso(i),
      updatedAt: iso(i + (acc.isActive ? 0 : 20)),
    })
  );

  MOCK_SUPERVISOR_DIRECTORY.forEach((p, i) =>
    push({
      id: p.userId,
      nama: p.nama,
      email: p.email,
      role: "PENGAWAS",
      nomorPeserta: null,
      kodePengawas: p.kodePengawas,
      isActive: true,
      createdAt: iso(5 + i),
      updatedAt: iso(5 + i),
    })
  );

  MOCK_PARTICIPANT_DIRECTORY.forEach((p, i) =>
    push({
      id: p.userId,
      nama: p.nama,
      email: p.email,
      role: "PESERTA",
      nomorPeserta: p.nomorPeserta,
      kodePengawas: null,
      isActive: true,
      createdAt: iso(10 + i),
      updatedAt: iso(10 + i),
    })
  );

  EXTRA_PARTICIPANTS.forEach(([nama, slug], i) => {
    const nomor = 109 + i;
    const inactive = INACTIVE_EXTRA.has(i);
    push({
      id: `usr-pst-${nomor}`,
      nama,
      email: `${slug}@apoteker.id`,
      role: "PESERTA",
      nomorPeserta: `OSCE-2026-${String(nomor).padStart(4, "0")}`,
      kodePengawas: null,
      isActive: !inactive,
      createdAt: iso(18 + i),
      updatedAt: iso(18 + i + (inactive ? 6 : 0)),
    });
  });

  return users;
}

/** Normalisasi query daftar akun (sama dengan validasi Zod yang akan dipakai backend). */
export function normalizeUserQuery(query = {}) {
  const q = String(query.q ?? "").trim().slice(0, 100);
  const role = USER_ROLES.includes(query.role) ? query.role : null;
  const status = USER_STATUSES.includes(query.status) ? query.status : null;
  const sort = query.sort === "terbaru" ? "terbaru" : "nama";
  const pageSizeRaw = Number.parseInt(query.pageSize, 10);
  const pageSize = Number.isFinite(pageSizeRaw) && pageSizeRaw > 0 ? Math.min(pageSizeRaw, MAX_PAGE_SIZE) : USER_PAGE_SIZE;
  const pageRaw = Number.parseInt(query.page, 10);
  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
  return { q, role, status, sort, page, pageSize };
}

function matchesSearch(user, q) {
  if (!q) return true;
  const needle = q.toLowerCase();
  return [user.nama, user.email, user.nomorPeserta, user.kodePengawas]
    .filter(Boolean)
    .some((field) => field.toLowerCase().includes(needle));
}

/** Filter, urutkan, dan potong per halaman (logika murni, mudah diuji). */
export function queryMockUsers(allUsers, rawQuery = {}) {
  const query = normalizeUserQuery(rawQuery);
  const counts = {
    total: allUsers.length,
    ADMIN: allUsers.filter((u) => u.role === "ADMIN").length,
    PENGAWAS: allUsers.filter((u) => u.role === "PENGAWAS").length,
    PESERTA: allUsers.filter((u) => u.role === "PESERTA").length,
    aktif: allUsers.filter((u) => u.isActive).length,
    nonaktif: allUsers.filter((u) => !u.isActive).length,
  };

  const filtered = allUsers
    .filter((u) => (query.role ? u.role === query.role : true))
    .filter((u) => (query.status ? u.isActive === (query.status === "AKTIF") : true))
    .filter((u) => matchesSearch(u, query.q))
    .sort((a, b) =>
      query.sort === "terbaru"
        ? Date.parse(b.createdAt) - Date.parse(a.createdAt)
        : a.nama.localeCompare(b.nama, "id", { sensitivity: "base" })
    );

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
  const page = Math.min(query.page, totalPages);
  const start = (page - 1) * query.pageSize;

  return {
    users: filtered.slice(start, start + query.pageSize),
    total,
    page,
    pageSize: query.pageSize,
    totalPages,
    counts,
    query: { ...query, page },
  };
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Stub GET /api/admin/users. `empty` mensimulasikan basis data tanpa akun lain. */
export async function fetchMockAdminUsers(query = {}, { simulateError = false, empty = false } = {}) {
  await delay(280);
  if (simulateError) {
    const err = new Error("Gagal memuat daftar akun dari server (503). Periksa koneksi lalu coba lagi.");
    err.status = 503;
    throw err;
  }
  const users = empty ? [] : getMockUserStore();
  return { serverTime: new Date().toISOString(), ...queryMockUsers(users, query) };
}

/* ---------------------------------------------------------------------------
 * Form akun: validasi + stub POST /api/admin/users dan PATCH /api/admin/users/:id
 *   POST  { nama, email, role, password, nomorPeserta?, kodePengawas?, isActive } -> 201 { user }
 *   PATCH { nama, email, role, nomorPeserta?, kodePengawas?, isActive }          -> 200 { user }
 *   Galat: 400 { fieldErrors }, 409 (email / nomor peserta / kode pengawas sudah dipakai), 503.
 * Kata sandi hanya diisi saat membuat akun; reset kata sandi akun lama di luar form ini.
 * ------------------------------------------------------------------------- */

export const NOMOR_PESERTA_PATTERN = /^OSCE-\d{4}-\d{4}$/;
export const KODE_PENGAWAS_PATTERN = /^PGW-\d{3}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Penyimpanan tiruan dalam memori agar akun baru / hasil ubah tetap tampil selama tab terbuka. */
let userStore = null;

export function getMockUserStore() {
  if (!userStore) userStore = createInitialMockUsers();
  return userStore;
}

export function resetMockUserStore() {
  userStore = createInitialMockUsers();
  return userStore;
}

/** Kode pengawas berikutnya yang belum dipakai (PGW-001, PGW-002, ...). */
export function suggestNextKodePengawas(users = []) {
  const used = new Set(users.map((u) => u.kodePengawas).filter(Boolean));
  for (let n = 1; n < 1000; n += 1) {
    const kode = `PGW-${String(n).padStart(3, "0")}`;
    if (!used.has(kode)) return kode;
  }
  return "";
}

/** Nomor peserta berikutnya untuk tahun berjalan (OSCE-2026-0001, ...). */
export function suggestNextNomorPeserta(users = [], year = new Date().getFullYear()) {
  const prefix = `OSCE-${year}-`;
  const max = users
    .map((u) => u.nomorPeserta)
    .filter((n) => n && n.startsWith(prefix))
    .reduce((acc, n) => Math.max(acc, Number(n.slice(prefix.length)) || 0), 0);
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

/** Syarat kata sandi untuk indikator di form. */
export function getPasswordChecks(password = "") {
  const value = String(password);
  return [
    { key: "length", label: "Minimal 8 karakter", ok: value.length >= 8 },
    { key: "letter", label: "Mengandung huruf", ok: /[A-Za-z]/.test(value) },
    { key: "digit", label: "Mengandung angka", ok: /\d/.test(value) },
  ];
}

/**
 * Validasi form akun di sisi klien (aturan disamakan dengan skema Zod backend nantinya).
 * @param payload  { nama, email, role, password?, konfirmasiPassword?, nomorPeserta?, kodePengawas?, isActive }
 * @param options  { existingUsers, editingId (null = buat baru), currentUserId (akun yang sedang masuk) }
 */
export function validateUserForm(payload = {}, { existingUsers = [], editingId = null, currentUserId = null } = {}) {
  const errors = {};
  const isCreate = !editingId;
  const others = existingUsers.filter((u) => u.id !== editingId);
  const editing = editingId ? existingUsers.find((u) => u.id === editingId) : null;
  const isSelf = Boolean(editing && currentUserId && editing.id === currentUserId);

  const nama = String(payload.nama ?? "").trim().replace(/\s+/g, " ");
  if (!nama) errors.nama = "Nama lengkap wajib diisi.";
  else if (nama.length < 3) errors.nama = "Nama minimal 3 karakter.";
  else if (nama.length > 100) errors.nama = "Nama maksimal 100 karakter.";

  const email = String(payload.email ?? "").trim().toLowerCase();
  if (!email) errors.email = "Email wajib diisi.";
  else if (email.length > 120) errors.email = "Email maksimal 120 karakter.";
  else if (!EMAIL_PATTERN.test(email)) errors.email = "Format email tidak valid (contoh: nama@osce.id).";
  else if (others.some((u) => u.email.toLowerCase() === email)) errors.email = "Email sudah dipakai akun lain.";

  const role = payload.role;
  if (!USER_ROLES.includes(role)) errors.role = "Pilih peran akun.";
  else if (isSelf && role !== editing.role) errors.role = "Anda tidak dapat mengubah peran akun Anda sendiri.";

  let nomorPeserta = null;
  if (role === "PESERTA") {
    nomorPeserta = String(payload.nomorPeserta ?? "").trim().toUpperCase();
    if (!nomorPeserta) errors.nomorPeserta = "Nomor peserta wajib diisi untuk akun Peserta.";
    else if (!NOMOR_PESERTA_PATTERN.test(nomorPeserta)) errors.nomorPeserta = "Format nomor peserta: OSCE-TTTT-NNNN (contoh OSCE-2026-0150).";
    else if (others.some((u) => u.nomorPeserta === nomorPeserta)) errors.nomorPeserta = "Nomor peserta sudah dipakai akun lain.";
  }

  let kodePengawas = null;
  if (role === "PENGAWAS") {
    kodePengawas = String(payload.kodePengawas ?? "").trim().toUpperCase();
    if (!kodePengawas) errors.kodePengawas = "Kode pengawas wajib diisi untuk akun Pengawas.";
    else if (!KODE_PENGAWAS_PATTERN.test(kodePengawas)) errors.kodePengawas = "Format kode pengawas: PGW-NNN (contoh PGW-006).";
    else if (others.some((u) => u.kodePengawas === kodePengawas)) errors.kodePengawas = "Kode pengawas sudah dipakai akun lain.";
  }

  if (isCreate) {
    const password = String(payload.password ?? "");
    if (!password) errors.password = "Kata sandi awal wajib diisi.";
    else if (password.length > 128) errors.password = "Kata sandi maksimal 128 karakter.";
    else if (getPasswordChecks(password).some((c) => !c.ok)) errors.password = "Kata sandi minimal 8 karakter dan memuat huruf serta angka.";
    if (!errors.password && payload.konfirmasiPassword !== password) errors.konfirmasiPassword = "Konfirmasi kata sandi tidak sama.";
  }

  const isActive = payload.isActive !== false;
  if (isSelf && !isActive) errors.isActive = "Anda tidak dapat menonaktifkan akun Anda sendiri.";

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    data: { nama, email, role, nomorPeserta, kodePengawas, isActive },
  };
}

function simulatedFailure(simulate) {
  if (simulate === "conflict") {
    const err = new Error("Server menolak: email sudah terdaftar (409). Data mungkin baru saja diubah admin lain.");
    err.status = 409;
    err.fieldErrors = { email: "Email sudah terdaftar di server." };
    return err;
  }
  if (simulate === "error") {
    const err = new Error("Server tidak dapat dihubungi (503). Data belum disimpan — coba lagi.");
    err.status = 503;
    return err;
  }
  return null;
}

function invalid(errors) {
  const err = new Error("Data akun tidak valid. Periksa isian yang ditandai.");
  err.status = 400;
  err.fieldErrors = errors;
  return err;
}

/** Stub POST /api/admin/users. `simulate`: null | "conflict" | "error". */
export async function createMockUser(payload, { currentUserId = null, simulate = null } = {}) {
  await delay(450);
  const failure = simulatedFailure(simulate);
  if (failure) throw failure;
  const store = getMockUserStore();
  const check = validateUserForm(payload, { existingUsers: store, currentUserId });
  if (!check.isValid) throw invalid(check.errors);
  const now = new Date().toISOString();
  const user = { id: `usr-new-${Date.now().toString(36)}`, ...check.data, createdAt: now, updatedAt: now };
  store.unshift(user);
  return { user };
}

/** Stub PATCH /api/admin/users/:id. */
export async function updateMockUser(id, payload, { currentUserId = null, simulate = null } = {}) {
  await delay(450);
  const store = getMockUserStore();
  const index = store.findIndex((u) => u.id === id);
  if (index === -1) {
    const err = new Error("Akun tidak ditemukan (404). Mungkin sudah dihapus.");
    err.status = 404;
    throw err;
  }
  const failure = simulatedFailure(simulate);
  if (failure) throw failure;
  const check = validateUserForm(payload, { existingUsers: store, editingId: id, currentUserId });
  if (!check.isValid) throw invalid(check.errors);
  const user = { ...store[index], ...check.data, updatedAt: new Date().toISOString() };
  store[index] = user;
  return { user };
}
