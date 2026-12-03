import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma as defaultPrisma } from "../config/database.js";
import { invalidateAuthCache, signAuthToken } from "../middleware/authenticate.js";
import { disconnectUserSockets } from "../realtime/socketServer.js";
import { recordAudit } from "./auditService.js";
import { createHttpError } from "../utils/httpError.js";
import { validateLoginPayload } from "../validators/authValidator.js";

/** Penguncian login: 5 kali gagal berturut-turut -> dikunci 60 detik (selaras dengan UI). */
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_SECONDS = 60;

/**
 * Hash bcrypt pengganti untuk email yang tidak terdaftar, agar waktu respons setara dengan
 * pengecekan kata sandi sungguhan (mencegah enumerasi email lewat selisih waktu).
 */
const DUMMY_PASSWORD_HASH = bcrypt.hashSync("osce-dummy-password-tidak-dipakai", 10);

const INVALID_CREDENTIALS_MESSAGE = "Email atau kata sandi salah.";

/** Data pengguna yang aman dikirim ke klien (tanpa passwordHash / field keamanan). */
export function toPublicUser(user) {
  return {
    id: user.id,
    nama: user.nama,
    email: user.email,
    role: user.role,
    nomorPeserta: user.nomorPeserta || null,
    kodePengawas: user.kodePengawas || null,
  };
}

/** Konteks permintaan untuk log audit (dipotong agar kolom tidak membengkak). */
export function requestContext(req) {
  return {
    ip: String(req?.ip || req?.socket?.remoteAddress || "").slice(0, 45) || null,
    userAgent: String(req?.headers?.["user-agent"] || "").slice(0, 300) || null,
  };
}

async function writeAudit(db, { userId = null, aksi, entitasId, metadata, ip, userAgent }) {
  // ip/userAgent null -> diambil dari konteks permintaan oleh auditService.
  await recordAudit(db, { userId, aksi, entitas: "User", entitasId, metadata, ip: ip ?? undefined, userAgent: userAgent ?? undefined });
}

function lockedError(retryAfterSeconds) {
  return createHttpError(
    429,
    `Terlalu banyak percobaan masuk. Coba lagi dalam ${retryAfterSeconds} detik.`,
    "TOO_MANY_ATTEMPTS",
    { retryAfterSeconds }
  );
}

/**
 * POST /api/auth/login
 * Urutan pemeriksaan:
 *  1. Validasi format (400 VALIDATION_ERROR).
 *  2. Akun terkunci sementara -> 429 TOO_MANY_ATTEMPTS (kata sandi tidak diperiksa).
 *  3. Kata sandi salah / email tak terdaftar -> 401 INVALID_CREDENTIALS (pesan sama; sisa percobaan
 *     hanya untuk akun yang ada). Gagal ke-5 mengunci akun -> 429.
 *  4. Kata sandi benar tetapi akun nonaktif -> 403 ACCOUNT_INACTIVE (dicek SETELAH kata sandi agar status
 *     akun tidak bisa ditebak tanpa kata sandi).
 *  5. Berhasil -> reset penghitung, catat lastLoginAt & LOGIN_SUCCESS, terbitkan JWT (memuat tokenVersion).
 */
export async function login(
  body,
  { prisma = defaultPrisma, now = Date.now(), ip = null, userAgent = null, compare = bcrypt.compare, signToken = signAuthToken } = {}
) {
  const { email, password } = validateLoginPayload(body);
  const ctx = { ip, userAgent };
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    await compare(password, DUMMY_PASSWORD_HASH);
    await writeAudit(prisma, {
      aksi: "LOGIN_FAILED",
      entitasId: email,
      metadata: { email, alasan: "Email tidak terdaftar" },
      ...ctx,
    });
    throw createHttpError(401, INVALID_CREDENTIALS_MESSAGE, "INVALID_CREDENTIALS");
  }

  const lockedUntilMs = user.lockedUntil ? new Date(user.lockedUntil).getTime() : 0;
  if (lockedUntilMs > now) {
    throw lockedError(Math.max(1, Math.ceil((lockedUntilMs - now) / 1000)));
  }

  const passwordOk = await compare(password, user.passwordHash);
  if (!passwordOk) {
    // Kunci sebelumnya sudah lewat: mulai hitungan baru.
    const previous = lockedUntilMs && lockedUntilMs <= now ? 0 : user.failedLoginCount || 0;
    const failedCount = previous + 1;

    if (failedCount >= MAX_FAILED_ATTEMPTS) {
      const lockedUntil = new Date(now + LOCKOUT_SECONDS * 1000);
      await prisma.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil } });
      await writeAudit(prisma, {
        userId: user.id,
        aksi: "LOGIN_LOCKED",
        entitasId: user.id,
        metadata: { email, percobaan: failedCount, kunciDetik: LOCKOUT_SECONDS },
        ...ctx,
      });
      throw lockedError(LOCKOUT_SECONDS);
    }

    await prisma.user.update({ where: { id: user.id }, data: { failedLoginCount: failedCount, lockedUntil: null } });
    const attemptsLeft = MAX_FAILED_ATTEMPTS - failedCount;
    await writeAudit(prisma, {
      userId: user.id,
      aksi: "LOGIN_FAILED",
      entitasId: user.id,
      metadata: { email, alasan: "Kata sandi salah", sisaPercobaan: attemptsLeft },
      ...ctx,
    });
    throw createHttpError(401, INVALID_CREDENTIALS_MESSAGE, "INVALID_CREDENTIALS", { attemptsLeft });
  }

  if (!user.isActive) {
    await writeAudit(prisma, {
      userId: user.id,
      aksi: "LOGIN_FAILED",
      entitasId: user.id,
      metadata: { email, alasan: "Akun nonaktif" },
      ...ctx,
    });
    throw createHttpError(
      403,
      "Akun Anda nonaktif. Hubungi panitia ujian untuk mengaktifkan kembali.",
      "ACCOUNT_INACTIVE"
    );
  }

  const loggedIn = await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date(now) },
  });
  await writeAudit(prisma, { userId: user.id, aksi: "LOGIN_SUCCESS", entitasId: user.id, metadata: {}, ...ctx });

  const token = signToken(loggedIn);
  const decoded = jwt.decode(token);
  return {
    token,
    expiresAt: decoded?.exp ? new Date(decoded.exp * 1000).toISOString() : null,
    user: toPublicUser(loggedIn),
  };
}

/**
 * POST /api/auth/logout (wajib terautentikasi).
 * Invalidasi token tanpa tabel blacklist: tokenVersion dinaikkan sehingga SEMUA token akun ini yang
 * terbit sebelumnya ditolak middleware (TOKEN_REVOKED). Konsekuensi: keluar dari satu perangkat juga
 * mengeluarkan perangkat lain — sesuai aturan ujian satu peserta satu perangkat.
 * Waktu station peserta TIDAK dihentikan: timer tetap dikendalikan server.
 */
export async function logout(
  authUser,
  { prisma = defaultPrisma, ip = null, userAgent = null, invalidateCache = invalidateAuthCache, disconnectSockets = disconnectUserSockets } = {}
) {
  if (!authUser?.id) throw createHttpError(401, "Autentikasi diperlukan.", "UNAUTHORIZED");

  // Kondisi tokenVersion memastikan dua logout bersamaan tidak saling menimpa (idempoten).
  const updated = await prisma.user.updateMany({
    where: { id: authUser.id, tokenVersion: authUser.tokenVersion ?? 0 },
    data: { tokenVersion: { increment: 1 } },
  });
  invalidateCache(authUser.id);

  if (updated.count > 0) {
    await writeAudit(prisma, {
      userId: authUser.id,
      aksi: "LOGOUT",
      entitasId: authUser.id,
      metadata: { peran: authUser.role },
      ip,
      userAgent,
    });
  }
  const socketsClosed = disconnectSockets(authUser.id, "LOGOUT");

  return {
    ok: true,
    message: "Anda telah keluar. Semua token sebelumnya tidak berlaku lagi.",
    socketsClosed,
    ...(authUser.role === "PESERTA"
      ? { warning: "Waktu station tetap berjalan di server. Masuk kembali secepatnya untuk melanjutkan ujian." }
      : {}),
  };
}

/** GET /api/auth/me — profil akun yang sedang masuk (dari database via middleware). */
export function getProfile(authUser) {
  return {
    user: {
      id: authUser.id,
      nama: authUser.nama,
      email: authUser.email,
      role: authUser.role,
      nomorPeserta: authUser.nomorPeserta || null,
      kodePengawas: authUser.kodePengawas || null,
    },
    tokenExpiresAt: authUser.tokenExpiresAt || null,
  };
}
