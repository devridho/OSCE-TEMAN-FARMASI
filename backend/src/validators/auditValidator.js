import { createHttpError } from "../utils/httpError.js";
import { AUDIT_ACTIONS, AUDIT_CATEGORIES } from "../services/auditService.js";

export const AUDIT_PAGE_SIZE = 15;
export const MAX_AUDIT_PAGE_SIZE = 100;
/** Tanggal filter ditafsirkan dalam WIB (UTC+7), zona waktu pelaksanaan ujian. */
export const AUDIT_TZ_OFFSET = "+07:00";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const PERAN = ["ADMIN", "PENGAWAS", "PESERTA", "SISTEM"];

function parseDay(value, field, fieldErrors) {
  if (value === undefined || value === null || value === "") return null;
  const text = String(value).trim();
  if (!DATE_PATTERN.test(text)) {
    fieldErrors[field] = "Format tanggal harus YYYY-MM-DD.";
    return null;
  }
  const [y, m, d] = text.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  // Tolak tanggal mustahil (mis. 2026-02-31) yang akan digeser otomatis oleh Date.
  if (utc.getUTCFullYear() !== y || utc.getUTCMonth() !== m - 1 || utc.getUTCDate() !== d) {
    fieldErrors[field] = "Tanggal tidak ada di kalender.";
    return null;
  }
  return { text, start: new Date(`${text}T00:00:00.000${AUDIT_TZ_OFFSET}`) };
}

/**
 * Query GET /api/admin/audit-logs — selaras dengan halaman Log Audit frontend:
 *   q, kategori, aksi, peran (ADMIN|PENGAWAS|PESERTA|SISTEM), pelaku (userId), dari, sampai (YYYY-MM-DD, WIB),
 *   page, pageSize (maks 100).
 * Nilai kategori/aksi/peran/pelaku yang tidak dikenal diabaikan (tautan lama tetap bisa dibuka);
 * tanggal yang salah format atau rentang terbalik ditolak 400.
 */
export function validateAuditLogQuery(query = {}) {
  const fieldErrors = {};
  const str = (v) => (typeof v === "string" ? v.trim() : "");

  const q = str(query.q).slice(0, 100);
  const kategoriRaw = str(query.kategori).toUpperCase();
  const aksiRaw = str(query.aksi).toUpperCase();
  const peranRaw = str(query.peran).toUpperCase();
  const pelakuRaw = str(query.pelaku);

  const dari = parseDay(query.dari, "dari", fieldErrors);
  const sampai = parseDay(query.sampai, "sampai", fieldErrors);
  if (dari && sampai && dari.text > sampai.text) {
    fieldErrors.dari = 'Tanggal "dari" tidak boleh setelah tanggal "sampai".';
  }
  if (Object.keys(fieldErrors).length) {
    throw createHttpError(400, "Filter tanggal log audit tidak valid.", "INVALID_AUDIT_QUERY", { fieldErrors });
  }

  const pageRaw = Number.parseInt(query.page, 10);
  const sizeRaw = Number.parseInt(query.pageSize, 10);

  return {
    q,
    kategori: AUDIT_CATEGORIES.includes(kategoriRaw) ? kategoriRaw : null,
    aksi: AUDIT_ACTIONS[aksiRaw] ? aksiRaw : null,
    peran: PERAN.includes(peranRaw) ? peranRaw : null,
    pelaku: ID_PATTERN.test(pelakuRaw) ? pelakuRaw : null,
    dari: dari?.start || null,
    // Batas atas eksklusif: awal hari berikutnya (WIB).
    sampaiEksklusif: sampai ? new Date(sampai.start.getTime() + 24 * 3600e3) : null,
    page: Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1,
    pageSize: Number.isFinite(sizeRaw) && sizeRaw > 0 ? Math.min(sizeRaw, MAX_AUDIT_PAGE_SIZE) : AUDIT_PAGE_SIZE,
  };
}
