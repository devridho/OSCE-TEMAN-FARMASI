import { prisma as defaultPrisma } from "../config/database.js";
import { getRequestContext } from "../utils/requestContext.js";

/**
 * Service log audit terpusat. Semua aksi penting ditulis lewat `recordAudit` agar:
 *  - kode aksi konsisten (katalog di bawah = sumber kebenaran, selaras dengan halaman Log Audit frontend),
 *  - metadata disanitasi (tidak pernah menyimpan kata sandi / token / hash; ukuran dibatasi),
 *  - IP & user agent terisi otomatis dari konteks permintaan HTTP (AsyncLocalStorage),
 *  - bisa dipanggil di dalam transaksi Prisma (`recordAudit(tx, ...)`) sehingga log ikut di-rollback.
 */

export const AUDIT_CATEGORIES = ["KEAMANAN", "AKUN", "UJIAN", "SESI", "NILAI", "INSIDEN"];

export const AUDIT_ACTIONS = {
  LOGIN_SUCCESS: { kategori: "KEAMANAN" },
  LOGIN_FAILED: { kategori: "KEAMANAN", warn: true },
  LOGIN_LOCKED: { kategori: "KEAMANAN", warn: true },
  LOGOUT: { kategori: "KEAMANAN" },
  ACCESS_DENIED: { kategori: "KEAMANAN", warn: true },
  USER_CREATED: { kategori: "AKUN" },
  USER_UPDATED: { kategori: "AKUN" },
  USER_DEACTIVATED: { kategori: "AKUN", warn: true },
  EXAM_CREATED: { kategori: "UJIAN" },
  EXAM_STATUS_CHANGED: { kategori: "UJIAN" },
  SESSION_CREATED: { kategori: "SESI" },
  SESSION_PARTICIPANTS_REGISTERED: { kategori: "SESI" },
  SESSION_PARTICIPANT_REMOVED: { kategori: "SESI" },
  SESSION_SUPERVISORS_ASSIGNED: { kategori: "SESI" },
  SESSION_SUPERVISOR_REMOVED: { kategori: "SESI" },
  SESSION_STARTED: { kategori: "SESI" },
  SESSION_AUTO_STARTED: { kategori: "SESI" },
  SESSION_AUTO_FINISHED: { kategori: "SESI" },
  RESULT_GRADED: { kategori: "NILAI" },
  RESULT_REVISED: { kategori: "NILAI", warn: true },
  RESULTS_EXPORTED: { kategori: "NILAI" },
  CREATE_INCIDENT: { kategori: "INSIDEN", warn: true },
};

export function actionsForCategory(kategori) {
  return Object.keys(AUDIT_ACTIONS).filter((aksi) => AUDIT_ACTIONS[aksi].kategori === kategori);
}

// Kunci yang mengandung kata kunci rahasia, atau persis bernama token/hash (bukan mis. "tokenDicabut").
const SENSITIVE_KEY = /(password|sandi|secret|authorization|cookie)|^(token|accesstoken|refreshtoken|jwt|hash)$/i;
const MAX_STRING = 500;
const MAX_ARRAY = 500;
const MAX_DEPTH = 4;

/** Salinan metadata yang aman disimpan: kunci sensitif dibuang, string/array/kedalaman dibatasi. */
export function sanitizeAuditMetadata(value, depth = 0) {
  if (value === null || value === undefined) return value ?? null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "bigint") return value.toString();
  if (typeof value?.toNumber === "function") return value.toNumber(); // Prisma Decimal
  if (depth >= MAX_DEPTH) return "[terlalu dalam]";
  if (Array.isArray(value)) {
    const items = value.slice(0, MAX_ARRAY).map((v) => sanitizeAuditMetadata(v, depth + 1));
    return value.length > MAX_ARRAY ? [...items, `…(+${value.length - MAX_ARRAY})`] : items;
  }
  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !SENSITIVE_KEY.test(key))
        .map(([key, v]) => [key, sanitizeAuditMetadata(v, depth + 1)])
    );
  }
  return String(value);
}

/**
 * Tulis satu catatan audit.
 * @param db     klien Prisma atau `tx` transaksi
 * @param entry  { userId?, aksi, entitas, entitasId, metadata?, ip?, userAgent? }
 */
export async function recordAudit(db, { userId = null, aksi, entitas, entitasId, metadata = {}, ip, userAgent }) {
  if (!aksi || !entitas) throw new Error("recordAudit: aksi dan entitas wajib diisi.");
  if (!AUDIT_ACTIONS[aksi]) console.warn(`[OSCE Audit] Kode aksi belum terdaftar di katalog: ${aksi}`);

  const ctx = getRequestContext();
  const resolvedIp = ip !== undefined ? ip : ctx?.ip ?? null;
  const resolvedUa = userAgent !== undefined ? userAgent : ctx?.userAgent ?? null;

  const data = {
    userId: userId || null,
    aksi,
    entitas,
    entitasId: String(entitasId ?? "").slice(0, 200),
    metadata: sanitizeAuditMetadata(metadata ?? {}),
    // Hanya disertakan bila ada, agar catatan dari pekerjaan latar tetap ringkas.
    ...(resolvedIp ? { ip: String(resolvedIp).slice(0, 45) } : {}),
    ...(resolvedUa ? { userAgent: String(resolvedUa).slice(0, 300) } : {}),
  };
  return db.auditLog.create({ data });
}

/** Versi "jangan pernah gagal": untuk log tambahan di luar transaksi yang tidak boleh memblokir respons. */
export function recordAuditSafely(db = defaultPrisma, entry) {
  return recordAudit(db, entry).catch((err) => {
    console.warn(`[OSCE Audit] Gagal mencatat ${entry?.aksi}:`, err?.message);
    return null;
  });
}
