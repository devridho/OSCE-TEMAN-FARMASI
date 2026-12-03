import { createHttpError } from "../utils/httpError.js";

/** Ambang lulus bawaan (asumsi PRD: 70) bila ujian belum mengatur `ambangLulus`. */
export const DEFAULT_PASSING_SCORE = 70;

/**
 * Validasi body simpan nilai station  { nilai, catatan?, revisi? } — sama dengan form penilaian panel:
 * - nilai 0..100, maksimal 1 angka desimal (koma diterima sebagai pemisah desimal).
 * - catatan maks 500 karakter; wajib >= 10 karakter bila nilai di bawah ambang lulus.
 * - revisi (opsional) = revisi hasil yang terakhir dilihat penilai, untuk mencegah tulis-timpa.
 * Error 400 INVALID_GRADE_PAYLOAD dengan details per kolom (array pesan).
 */
export function validateStationGradePayload(body = {}, { passingScore = DEFAULT_PASSING_SCORE } = {}) {
  const errors = {};
  const rawNilai = String(body?.nilai ?? "").trim().replace(",", ".");
  const nilai = Number(rawNilai);
  const catatan = String(body?.catatan ?? "").trim();

  if (!rawNilai) {
    errors.nilai = ["Nilai station wajib diisi."];
  } else if (!Number.isFinite(nilai)) {
    errors.nilai = ["Nilai harus berupa angka."];
  } else if (nilai < 0 || nilai > 100) {
    errors.nilai = ["Nilai harus berada di rentang 0 sampai 100."];
  } else if (!/^\d+(\.\d)?$/.test(rawNilai)) {
    errors.nilai = ["Nilai maksimal memiliki 1 angka desimal."];
  }

  if (catatan.length > 500) {
    errors.catatan = ["Catatan maksimal 500 karakter."];
  } else if (!errors.nilai && nilai < passingScore && catatan.length < 10) {
    errors.catatan = [`Nilai di bawah ambang ${passingScore}: tuliskan catatan alasan minimal 10 karakter.`];
  }

  let revisi = null;
  if (body?.revisi !== undefined && body?.revisi !== null && body?.revisi !== "") {
    revisi = Number(body.revisi);
    if (!Number.isInteger(revisi) || revisi < 0) {
      errors.revisi = ["Nomor revisi tidak valid."];
    }
  }

  if (Object.keys(errors).length > 0) {
    throw createHttpError(400, "Form penilaian belum valid. Periksa kolom yang ditandai.", "INVALID_GRADE_PAYLOAD", errors);
  }
  return { nilai, catatan, revisi };
}
