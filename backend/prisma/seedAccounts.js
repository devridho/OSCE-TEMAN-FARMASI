/**
 * Data akun awal untuk seed (dipisah agar bisa diuji tanpa database).
 * Nama, email, nomor peserta, dan kode pengawas diselaraskan dengan data tiruan frontend
 * (halaman Masuk & Akun Pengguna) agar alur tetap sama saat API tersambung.
 */

/** Kata sandi demo — HANYA untuk pengembangan. Di production wajib SEED_DEFAULT_PASSWORD. */
export const DEMO_SEED_PASSWORD = "OsceFarma123!";

export const SEED_ADMIN = { nama: "Administrator OSCE", email: "admin@osce.id", role: "ADMIN" };

export const SEED_PENGAWAS = [
  { nama: "apt. Hendra Wijaya", email: "pengawas@osce.id", kodePengawas: "PGW-001" },
  { nama: "apt. Ratna Dewi, M.Farm", email: "ratna.dewi@osce.id", kodePengawas: "PGW-002" },
  { nama: "apt. Budi Hartono, M.Clin.Pharm", email: "budi.hartono@osce.id", kodePengawas: "PGW-003" },
  { nama: "apt. Sari Wulandari, M.Si", email: "sari.wulandari@osce.id", kodePengawas: "PGW-004" },
  { nama: "apt. Dimas Prasetyo, M.Farm", email: "dimas.prasetyo@osce.id", kodePengawas: "PGW-005" },
];

export const SEED_PESERTA = [
  { nama: "Nadia Kartika, S.Farm.", email: "peserta@osce.id", nomorPeserta: "OSCE-2026-0142" },
  { nama: "Devana Ayu Lestari, S.Farm", email: "devana.ayu@apoteker.id", nomorPeserta: "OSCE-2026-0101" },
  { nama: "Rizky Mahendra Putra, S.Farm", email: "rizky.mahendra@apoteker.id", nomorPeserta: "OSCE-2026-0102" },
  { nama: "Nabila Khairunnisa, S.Farm", email: "nabila.khairunnisa@apoteker.id", nomorPeserta: "OSCE-2026-0103" },
  { nama: "Bagas Adi Nugroho, S.Farm", email: "bagas.nugroho@apoteker.id", nomorPeserta: "OSCE-2026-0104" },
  { nama: "Siti Rahma Hidayati, S.Farm", email: "siti.rahma@apoteker.id", nomorPeserta: "OSCE-2026-0105" },
  { nama: "Fajar Kurniawan, S.Farm", email: "fajar.kurniawan@apoteker.id", nomorPeserta: "OSCE-2026-0106" },
  { nama: "Citra Permata Sari, S.Farm", email: "citra.permata@apoteker.id", nomorPeserta: "OSCE-2026-0107" },
  { nama: "Hendra Wijaya Kusuma, S.Farm", email: "hendra.wijaya@apoteker.id", nomorPeserta: "OSCE-2026-0108" },
  // Akun nonaktif untuk menguji penolakan login 403 ACCOUNT_INACTIVE.
  { nama: "Akun Peserta Nonaktif", email: "nonaktif@osce.id", nomorPeserta: "OSCE-2026-0199", isActive: false },
];

/** Semua akun awal dalam bentuk seragam (role + isActive eksplisit). */
export function listSeedAccounts() {
  return [
    { ...SEED_ADMIN, nomorPeserta: null, kodePengawas: null, isActive: true },
    ...SEED_PENGAWAS.map((p) => ({ ...p, role: "PENGAWAS", nomorPeserta: null, isActive: p.isActive !== false })),
    ...SEED_PESERTA.map((p) => ({ ...p, role: "PESERTA", kodePengawas: null, isActive: p.isActive !== false })),
  ];
}

/**
 * Kata sandi awal seed. Di production tidak boleh memakai kata sandi demo (yang tertulis di repo):
 * wajib SEED_DEFAULT_PASSWORD minimal 12 karakter memuat huruf & angka.
 */
export function resolveSeedPassword(env = process.env) {
  const fromEnv = env.SEED_DEFAULT_PASSWORD;
  const isProduction = env.NODE_ENV === "production";
  if (fromEnv) {
    if (fromEnv.length < (isProduction ? 12 : 8) || !/[A-Za-z]/.test(fromEnv) || !/\d/.test(fromEnv)) {
      throw new Error(
        `SEED_DEFAULT_PASSWORD minimal ${isProduction ? 12 : 8} karakter dan wajib memuat huruf serta angka.`
      );
    }
    return fromEnv;
  }
  if (isProduction) {
    throw new Error("Seed di production wajib menyetel SEED_DEFAULT_PASSWORD (kata sandi demo ditolak).");
  }
  return DEMO_SEED_PASSWORD;
}
