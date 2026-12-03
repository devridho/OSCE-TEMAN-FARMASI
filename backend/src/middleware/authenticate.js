import jwt from "jsonwebtoken";
import { prisma as defaultPrisma } from "../config/database.js";
import { env } from "../config/env.js";
import { recordAuditSafely } from "../services/auditService.js";
import { createHttpError } from "../utils/httpError.js";

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      nama: user.nama,
      nomorPeserta: user.nomorPeserta || null,
      // Versi token akun: dinaikkan saat logout/nonaktif agar token lama bisa ditolak.
      tv: user.tokenVersion ?? 0,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

/* ---------------------------------------------------------------------------
 * Cache status akun per proses (TTL pendek). Tanpa cache, 500 peserta yang mengirim aksi/heartbeat
 * akan menembak database di setiap permintaan. Logout / nonaktif / ubah peran memanggil
 * invalidateAuthCache(userId) sehingga perubahan berlaku seketika di proses ini.
 * ------------------------------------------------------------------------- */
export const AUTH_CACHE_TTL_MS = 5000;
const authCache = new Map();

export function invalidateAuthCache(userId) {
  if (userId) authCache.delete(userId);
  else authCache.clear();
}

const AUTH_USER_SELECT = {
  id: true,
  nama: true,
  email: true,
  role: true,
  nomorPeserta: true,
  kodePengawas: true,
  isActive: true,
  tokenVersion: true,
};

async function loadAuthUser(prisma, userId, now, cacheTtlMs) {
  const cached = authCache.get(userId);
  if (cached && cached.expiresAt > now) return cached.user;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: AUTH_USER_SELECT });
  if (user && cacheTtlMs > 0) authCache.set(userId, { user, expiresAt: now + cacheTtlMs });
  else authCache.delete(userId);
  return user;
}

/** Ambil token dari header `Authorization: Bearer <token>`. */
export function extractBearerToken(headerValue = "") {
  const [scheme, token] = String(headerValue).split(" ");
  return scheme === "Bearer" && token ? token.trim() : "";
}

/**
 * Inti autentikasi (dipakai HTTP & Socket.IO):
 *  - token tidak ada / rusak / kedaluwarsa  -> 401 UNAUTHORIZED / INVALID_TOKEN
 *  - akun sudah dihapus                       -> 401 INVALID_TOKEN
 *  - tokenVersion berbeda (sudah logout)      -> 401 TOKEN_REVOKED
 *  - akun dinonaktifkan setelah token terbit  -> 401 ACCOUNT_INACTIVE
 * Peran & nama diambil dari database (bukan klaim token) agar perubahan peran langsung berlaku.
 */
export async function resolveAuthUser(
  token,
  { prisma = defaultPrisma, now = Date.now(), secret = env.jwtSecret, cacheTtlMs = AUTH_CACHE_TTL_MS } = {}
) {
  if (!token) {
    throw createHttpError(401, "Autentikasi diperlukan. Sertakan Bearer token yang sah.", "UNAUTHORIZED");
  }

  let decoded;
  try {
    decoded = jwt.verify(token, secret, { clockTimestamp: Math.floor(now / 1000) });
  } catch {
    throw createHttpError(401, "Token autentikasi tidak valid atau sudah kedaluwarsa.", "INVALID_TOKEN");
  }
  if (!decoded?.sub || typeof decoded.sub !== "string") {
    throw createHttpError(401, "Token autentikasi tidak valid atau sudah kedaluwarsa.", "INVALID_TOKEN");
  }

  const user = await loadAuthUser(prisma, decoded.sub, now, cacheTtlMs);
  if (!user) {
    throw createHttpError(401, "Akun pada token ini tidak ditemukan.", "INVALID_TOKEN");
  }
  if ((decoded.tv ?? 0) !== (user.tokenVersion ?? 0)) {
    throw createHttpError(401, "Sesi masuk sudah berakhir. Silakan masuk kembali.", "TOKEN_REVOKED");
  }
  if (!user.isActive) {
    throw createHttpError(401, "Akun Anda telah dinonaktifkan. Hubungi panitia ujian.", "ACCOUNT_INACTIVE");
  }

  return {
    id: user.id,
    email: user.email,
    role: user.role,
    nama: user.nama,
    nomorPeserta: user.nomorPeserta || null,
    kodePengawas: user.kodePengawas || null,
    tokenVersion: user.tokenVersion ?? 0,
    tokenExpiresAt: decoded.exp ? new Date(decoded.exp * 1000).toISOString() : null,
  };
}

/** Pabrik middleware autentikasi (dependensi bisa diganti untuk pengujian). */
export function createAuthenticate(deps = {}) {
  return async function authenticateMiddleware(req, _res, next) {
    try {
      const token = extractBearerToken(req.headers?.authorization || "");
      req.user = await resolveAuthUser(token, { ...deps, now: deps.now ?? Date.now() });
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export const authenticate = createAuthenticate();

/** Catat percobaan akses lintas peran; tidak pernah menggagalkan permintaan bila log gagal ditulis. */
function recordAccessDenied(prisma, req, allowedRoles) {
  recordAuditSafely(prisma, {
    userId: req.user.id,
    aksi: "ACCESS_DENIED",
    entitas: "Route",
    entitasId: `${req.method} ${(req.baseUrl || "") + (req.path || "")}`,
    metadata: { peran: req.user.role, diizinkan: allowedRoles, path: (req.originalUrl || "").slice(0, 200) },
    ip: String(req.ip || "").slice(0, 45) || undefined,
    userAgent: String(req.headers?.["user-agent"] || "").slice(0, 300) || undefined,
  });
}

/**
 * Otorisasi per peran. Wajib dipasang setelah `authenticate`.
 * Peran di luar daftar -> 403 FORBIDDEN dan dicatat sebagai ACCESS_DENIED di log audit.
 */
export function authorize(...allowedRoles) {
  const { prisma = defaultPrisma, audit = true } =
    typeof allowedRoles.at(-1) === "object" && allowedRoles.at(-1) !== null ? allowedRoles.pop() : {};

  return (req, _res, next) => {
    if (!req.user) {
      return next(createHttpError(401, "Autentikasi diperlukan.", "UNAUTHORIZED"));
    }

    if (!allowedRoles.includes(req.user.role)) {
      if (audit) recordAccessDenied(prisma, req, allowedRoles);
      return next(
        createHttpError(403, "Anda tidak memiliki izin untuk mengakses sumber daya ini.", "FORBIDDEN", {
          requiredRoles: allowedRoles,
        })
      );
    }

    return next();
  };
}
