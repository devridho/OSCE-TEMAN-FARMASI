/**
 * Menu navigasi berbasis peran (tiruan, selaras dengan otorisasi backend `authorize(role)`):
 * - ADMIN    -> /admin/*     (dashboard, ujian & station, sesi & peserta, rekap hasil, akun pengguna, log audit)
 * - PENGAWAS -> /pengawas/*  (dashboard, papan pantau)
 * - PESERTA  -> /peserta/*   (dashboard, ujian station)
 * Halaman detail (mis. /peserta/station/:id) tidak tampil di menu tetapi tetap milik prefiks perannya.
 */

export const ROLE_PREFIX = {
  ADMIN: "/admin",
  PENGAWAS: "/pengawas",
  PESERTA: "/peserta",
};

export const ROLE_MENU = {
  ADMIN: [
    { to: "/admin/dashboard", label: "Dashboard", description: "Ringkasan ujian, sesi, dan nilai" },
    { to: "/admin/ujian", label: "Ujian & Station", description: "Paket ujian, station, skenario 3D" },
    { to: "/admin/sesi", label: "Sesi & Peserta", description: "Gelombang, peserta, pengawas" },
    { to: "/admin/rekap", label: "Rekap Hasil", description: "Nilai station & ekspor CSV" },
    { to: "/admin/akun", label: "Akun Pengguna", description: "Admin, pengawas, dan peserta" },
    { to: "/admin/audit", label: "Log Audit", description: "Jejak aksi & aktivitas keamanan" },
  ],
  PENGAWAS: [
    { to: "/pengawas/dashboard", label: "Dashboard", description: "Sesi yang ditugaskan" },
    { to: "/pengawas/pantau", label: "Papan Pantau", description: "Peserta per station secara realtime" },
  ],
  PESERTA: [
    { to: "/peserta/dashboard", label: "Dashboard", description: "Jadwal station & sisa waktu" },
    { to: "/peserta/ujian", label: "Ujian Station", description: "Pelaksanaan 10 station" },
  ],
};

export function getMenuForRole(role) {
  return ROLE_MENU[role] || [];
}

/** Peran pemilik suatu path berdasarkan prefiks (null untuk halaman publik seperti /masuk). */
export function getRoleForPath(pathname = "") {
  const entry = Object.entries(ROLE_PREFIX).find(
    ([, prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  return entry ? entry[0] : null;
}

/** Apakah peran boleh membuka path (path publik selalu boleh). */
export function isPathAllowedForRole(role, pathname = "") {
  const owner = getRoleForPath(pathname);
  return owner === null || owner === role;
}

/** Item menu yang sedang aktif untuk path (cocok persis atau sebagai prefiks halaman detail). */
export function findActiveMenuItem(role, pathname = "") {
  return (
    getMenuForRole(role).find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`)) || null
  );
}
