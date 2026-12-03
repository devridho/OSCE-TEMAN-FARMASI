/**
 * Data tiruan (stub) untuk fitur Akun & Keamanan Akses — halaman masuk.
 * Mengikuti kontrak REST PRD:
 * - POST /api/auth/login  { email, password } -> { token, expiresAt, user: { id, nama, email, role, nomorPeserta } }
 * - Galat: 400 (validasi), 401 (email/kata sandi salah), 403 (akun nonaktif), 429 (terlalu banyak percobaan).
 * Akun & kata sandi contoh disamakan dengan backend/prisma/seed.js agar alur tetap sama saat API tersambung.
 */

export const DEMO_PASSWORD = "OsceFarma123!";

/** Halaman awal tiap peran setelah berhasil masuk. */
export const ROLE_HOME = {
  ADMIN: "/admin/dashboard",
  PENGAWAS: "/pengawas/dashboard",
  PESERTA: "/peserta/dashboard",
};

export const ROLE_LABEL = {
  ADMIN: "Admin",
  PENGAWAS: "Pengawas",
  PESERTA: "Peserta",
};

export const MOCK_ACCOUNTS = [
  { id: "usr-admin-001", nama: "Administrator OSCE", email: "admin@osce.id", role: "ADMIN", nomorPeserta: null, isActive: true },
  { id: "usr-pgw-01", nama: "apt. Hendra Wijaya", email: "pengawas@osce.id", role: "PENGAWAS", nomorPeserta: null, isActive: true },
  { id: "usr-pst-142", nama: "Nadia Kartika, S.Farm.", email: "peserta@osce.id", role: "PESERTA", nomorPeserta: "OSCE-2026-0142", isActive: true },
  { id: "usr-pst-199", nama: "Akun Peserta Nonaktif", email: "nonaktif@osce.id", role: "PESERTA", nomorPeserta: "OSCE-2026-0199", isActive: false },
];

/** Akun yang ditampilkan sebagai pintasan "isi otomatis" di halaman masuk (mode tiruan). */
export const DEMO_SHORTCUTS = MOCK_ACCOUNTS.filter((a) => a.isActive).map((a) => ({
  role: a.role,
  label: ROLE_LABEL[a.role],
  email: a.email,
}));

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_SECONDS = 60;
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;
const STORAGE_KEY = "osce.auth";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Validasi form masuk di sisi klien (sama dengan aturan Zod yang akan dipakai backend). */
export function validateLoginForm({ email = "", password = "" } = {}) {
  const errors = {};
  const cleanEmail = String(email).trim().toLowerCase();
  if (!cleanEmail) errors.email = "Email wajib diisi.";
  else if (cleanEmail.length > 120) errors.email = "Email maksimal 120 karakter.";
  else if (!EMAIL_PATTERN.test(cleanEmail)) errors.email = "Format email tidak valid (contoh: nama@osce.id).";

  if (!password) errors.password = "Kata sandi wajib diisi.";
  else if (String(password).length < 8) errors.password = "Kata sandi minimal 8 karakter.";
  else if (String(password).length > 128) errors.password = "Kata sandi maksimal 128 karakter.";

  return { isValid: Object.keys(errors).length === 0, errors, email: cleanEmail };
}

/** Penghitung percobaan gagal per email (tiruan rate limit server: 5 gagal -> kunci 60 detik). */
const failedAttempts = new Map();

export function getLockoutRemainingSeconds(email, nowMs = Date.now()) {
  const entry = failedAttempts.get(String(email).trim().toLowerCase());
  if (!entry?.lockedUntil) return 0;
  return Math.max(0, Math.ceil((entry.lockedUntil - nowMs) / 1000));
}

function registerFailure(email, nowMs) {
  const entry = failedAttempts.get(email) || { count: 0, lockedUntil: 0 };
  entry.count += 1;
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    entry.lockedUntil = nowMs + LOCKOUT_SECONDS * 1000;
    entry.count = 0;
  }
  failedAttempts.set(email, entry);
  return entry;
}

export function resetMockLoginAttempts() {
  failedAttempts.clear();
}

function authError(status, code, message, extra = {}) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  Object.assign(err, extra);
  return err;
}

/**
 * Stub POST /api/auth/login. Pesan galat 401 sengaja tidak membedakan email vs kata sandi
 * (mencegah enumerasi akun).
 */
export async function mockLogin({ email, password } = {}, { simulateServerError = false, delayMs = 450, nowMs } = {}) {
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  const now = nowMs ?? Date.now();

  if (simulateServerError) {
    throw authError(503, "SERVICE_UNAVAILABLE", "Server autentikasi sedang tidak dapat dihubungi. Coba lagi beberapa saat.");
  }

  const check = validateLoginForm({ email, password });
  if (!check.isValid) {
    throw authError(400, "INVALID_LOGIN_PAYLOAD", "Periksa kembali email dan kata sandi.", { fieldErrors: check.errors });
  }

  const lockedFor = getLockoutRemainingSeconds(check.email, now);
  if (lockedFor > 0) {
    throw authError(429, "TOO_MANY_ATTEMPTS", `Terlalu banyak percobaan masuk. Coba lagi dalam ${lockedFor} detik.`, {
      retryAfterSeconds: lockedFor,
    });
  }

  const account = MOCK_ACCOUNTS.find((a) => a.email === check.email);
  if (!account || password !== DEMO_PASSWORD) {
    const entry = registerFailure(check.email, now);
    if (entry.lockedUntil > now) {
      throw authError(429, "TOO_MANY_ATTEMPTS", `Terlalu banyak percobaan masuk. Coba lagi dalam ${LOCKOUT_SECONDS} detik.`, {
        retryAfterSeconds: LOCKOUT_SECONDS,
      });
    }
    throw authError(401, "INVALID_CREDENTIALS", "Email atau kata sandi salah.", {
      attemptsLeft: MAX_FAILED_ATTEMPTS - entry.count,
    });
  }

  if (!account.isActive) {
    throw authError(403, "ACCOUNT_INACTIVE", "Akun Anda dinonaktifkan. Hubungi admin ujian untuk mengaktifkan kembali.");
  }

  failedAttempts.delete(check.email);
  const { isActive, ...user } = account;
  return {
    token: `mock.${btoa(`${user.id}:${now}`)}`,
    expiresAt: new Date(now + TOKEN_TTL_MS).toISOString(),
    user,
  };
}

/** Simpan sesi masuk (tiruan) di sessionStorage — hilang saat tab ditutup. */
export function saveAuthSession(session) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    /* penyimpanan tidak tersedia (mode privat) — abaikan pada mode tiruan */
  }
}

export function readAuthSession(nowMs = Date.now()) {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (!session?.token || !session?.user?.role) return null;
    if (session.expiresAt && Date.parse(session.expiresAt) <= nowMs) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function clearAuthSession() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* abaikan */
  }
}

/** Tujuan setelah masuk: `from` (halaman yang tadi diminta) bila sesuai peran, selain itu beranda peran. */
export function resolvePostLoginPath(role, from) {
  const home = ROLE_HOME[role] || "/masuk";
  if (typeof from !== "string" || !from.startsWith("/") || from.startsWith("//")) return home;
  const prefix = { ADMIN: "/admin", PENGAWAS: "/pengawas", PESERTA: "/peserta" }[role];
  return prefix && from.startsWith(prefix) ? from : home;
}

/**
 * Status sesi masuk untuk penjaga rute: "none" (belum masuk), "expired" (token kedaluwarsa),
 * atau "active".
 */
export function getAuthSessionState(nowMs = Date.now()) {
  let raw = null;
  try {
    raw = sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return { status: "none", session: null };
  }
  if (!raw) return { status: "none", session: null };
  try {
    const parsed = JSON.parse(raw);
    // Murni (tanpa efek samping) agar aman dipanggil saat render (StrictMode merender dua kali).
    // Sesi kedaluwarsa dihapus oleh readAuthSession() di halaman /masuk.
    if (parsed?.expiresAt && Date.parse(parsed.expiresAt) <= nowMs) {
      return { status: "expired", session: null };
    }
    if (!parsed?.token || !parsed?.user?.role) return { status: "none", session: null };
    return { status: "active", session: parsed };
  } catch {
    return { status: "none", session: null };
  }
}

/**
 * Stub POST /api/auth/logout (mencabut token di server). Sesi lokal SELALU dihapus walau server
 * gagal dihubungi, agar perangkat bersama tidak tertinggal dalam keadaan masuk.
 */
export async function mockLogout({ simulateServerError = false, delayMs = 300 } = {}) {
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  clearAuthSession();
  if (simulateServerError) {
    return { ok: false, warning: "Server tidak merespons; sesi di perangkat ini tetap sudah dihapus." };
  }
  return { ok: true };
}
