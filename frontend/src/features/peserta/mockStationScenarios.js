/**
 * Data tiruan (stub) untuk kontrak REST API:
 * GET /api/simulation/scenarios/:stationId
 *
 * Menyediakan konfigurasi skenario 3D Godot 4.3, lembar kasus klinis,
 * daftar objek 3D yang dapat diinteraksikan, dan daftar tindakan yang sah.
 */

const SCENARIO_CATALOG = {
  "st-01": {
    stationId: "st-01",
    kodeSkenario: "SCN-01-SKRINING",
    skenarioPath: "/simulations/station-01",
    webExportUrl: "/godot-exports/station-01/index.html",
    versiSkenario: "1.0.0",
    ruangan: "Meja Penerimaan Resep Rawat Jalan",
    vignette:
      "Pasien dewasa menyerahkan resep berisi Amlodipin 10 mg, Simvastatin 20 mg, dan Klaritromisin 500 mg. Lakukan skrining administratif, farmasetis, dan klinis sebelum obat diserahkan.",
    pasien: {
      nama: "Tn. B. Santoso (Simulasi)",
      usia: "58 tahun",
      keluhanUtama: "Kontrol tekanan darah dan keluhan infeksi saluran napas atas",
      riwayatAlergi: "Tidak ada alergi obat diketahui",
    },
    objekInteraktif: [
      { id: "obj-resep", nama: "Lembar Resep Dokter", kategori: "Dokumen" },
      { id: "obj-komputer", nama: "Terminal Referensi Interaksi Obat", kategori: "Referensi" },
      { id: "obj-telepon", nama: "Telepon Konfirmasi Dokter", kategori: "Komunikasi" },
      { id: "obj-rak-obat", nama: "Rak Obat Oral", kategori: "Sediaan" },
    ],
    aksiTersedia: [
      {
        tipeAksi: "PERIKSA_RESEP",
        label: "Periksa Kelengkapan Resep",
        detail: "Verifikasi SIP dokter, tanggal resep, identitas pasien, dan aturan pakai.",
        objekId: "obj-resep",
      },
      {
        tipeAksi: "CEK_INTERAKSI",
        label: "Cek Interaksi Simvastatin + Klaritromisin",
        detail: "Identifikasi interaksi mayor penghambatan CYP3A4 yang meningkatkan risiko miopati.",
        objekId: "obj-komputer",
      },
      {
        tipeAksi: "KONFIRMASI_DOKTER",
        label: "Hubungi Dokter Penulis Resep",
        detail: "Usulkan penundaan sementara Simvastatin atau alternatif antibiotik yang aman.",
        objekId: "obj-telepon",
      },
      {
        tipeAksi: "CATAT_REKOMENDASI",
        label: "Simpan Catatan Skrining Klinis",
        detail: "Dokumentasikan hasil skrining pada lembar kerja apoteker.",
        objekId: "obj-resep",
      },
    ],
  },
  "st-02": {
    stationId: "st-02",
    kodeSkenario: "SCN-02-PULVERES",
    skenarioPath: "/simulations/station-02",
    webExportUrl: "/godot-exports/station-02/index.html",
    versiSkenario: "1.0.0",
    ruangan: "Meja Peracikan Non-Steril",
    vignette:
      "Siapkan 10 bungkus sediaan pulveres pediatri sesuai resep dokter anak dengan memperhatikan perhitungan dosis dan homogenitas serbuk.",
    pasien: {
      nama: "An. R. Pratama (Simulasi)",
      usia: "6 tahun (BB 20 kg)",
      keluhanUtama: "Demam dan batuk berdahak sejak 2 hari",
      riwayatAlergi: "Tidak ada",
    },
    objekInteraktif: [
      { id: "obj-timbangan", nama: "Timbangan Analitik Gram", kategori: "Alat" },
      { id: "obj-mortir", nama: "Mortir & Stamper Porselen", kategori: "Alat" },
      { id: "obj-kertas", nama: "Kertas Perkamen & Klip Etiket", kategori: "Kemasan" },
    ],
    aksiTersedia: [
      {
        tipeAksi: "HITUNG_BAHAN",
        label: "Hitung Kebutuhan Bahan Aktif",
        detail: "Kalkulasi jumlah tablet dan bahan pengisi sesuai jumlah bungkus.",
        objekId: "obj-timbangan",
      },
      {
        tipeAksi: "GERUS_HOMOGEN",
        label: "Gerus & Campur Homogen di Mortir",
        detail: "Lakukan pencampuran geometris hingga serbuk halus dan merata.",
        objekId: "obj-mortir",
      },
      {
        tipeAksi: "KEMAS_ETIKET",
        label: "Bagi Serbuk & Tempel Etiket Putih",
        detail: "Bungkus 10 pulveres sama rata dan lengkapi etiket penggunaan oral.",
        objekId: "obj-kertas",
      },
    ],
  },
  "st-03": {
    stationId: "st-03",
    kodeSkenario: "SCN-03-KONSELING-HT",
    skenarioPath: "/simulations/station-03",
    webExportUrl: "/godot-exports/station-03/index.html",
    versiSkenario: "1.0.0",
    ruangan: "Ruang Konseling Apotek",
    vignette:
      "Pasien hipertensi baru menerima Amlodipin 5 mg sekali sehari pagi hari. Sampaikan konseling aturan pakai, pemantauan tekanan darah, dan efek samping edema perifer.",
    pasien: {
      nama: "Ny. S. Rahayu (Simulasi)",
      usia: "52 tahun",
      keluhanUtama: "Terapi hipertensi pertama kali (TD 152/94 mmHg)",
      riwayatAlergi: "Tidak ada alergi obat",
    },
    objekInteraktif: [
      { id: "obj-obat-ht", nama: "Box Amlodipin 5 mg", kategori: "Sediaan" },
      { id: "obj-leaflet", nama: "Leaflet Kepatuhan Hipertensi", kategori: "Edukasi" },
      { id: "obj-pasien-npc", nama: "Pasien Simulasi (NPC)", kategori: "Interaksi" },
    ],
    aksiTersedia: [
      {
        tipeAksi: "GALIAN_THREE_PRIME",
        label: "Lakukan Three Prime Questions",
        detail: "Tanyakan pemahaman awal pasien mengenai obat, cara pakai, dan harapan terapi.",
        objekId: "obj-pasien-npc",
      },
      {
        tipeAksi: "JELASKAN_ATURAN_PAKAI",
        label: "Jelaskan Aturan Pakai Amlodipin 5 mg",
        detail: "Minum 1 tablet tiap pagi secara teratur pada jam yang sama setiap hari.",
        objekId: "obj-obat-ht",
      },
      {
        tipeAksi: "EDUKASI_EFEK_SAMPING",
        label: "Edukasi Efek Samping & Modifikasi Gaya Hidup",
        detail: "Jelaskan potensi bengkak pergelangan kaki serta pembatasan asupan natrium.",
        objekId: "obj-leaflet",
      },
      {
        tipeAksi: "VERIFIKASI_PAHAM",
        label: "Verifikasi Pemahaman Akhir (Final Check)",
        detail: "Minta pasien mengulang kembali jadwal minum obat dengan bahasanya sendiri.",
        objekId: "obj-pasien-npc",
      },
    ],
  },
};

function createFallbackScenario(station) {
  const id = station?.id || "st-default";
  return {
    stationId: id,
    kodeSkenario: `SCN-${String(station?.urutan || 1).padStart(2, "0")}-OSCE`,
    skenarioPath: station?.skenarioPath || `/simulations/${id}`,
    webExportUrl: `/godot-exports/${id}/index.html`,
    versiSkenario: station?.versiSkenario || "1.0.0",
    ruangan: "Ruang Praktik Apoteker OSCE",
    vignette:
      station?.deskripsi ||
      "Lakukan pengkajian kasus kefarmasian, pilih objek simulasi yang sesuai, dan dokumentasikan tindakan klinis Anda sebelum waktu berakhir.",
    pasien: {
      nama: "Pasien Simulasi OSCE",
      usia: "Dewasa",
      keluhanUtama: station?.nama || "Konsultasi kefarmasian",
      riwayatAlergi: "Periksa pada dokumen kasus",
    },
    objekInteraktif: [
      { id: "obj-kasus", nama: "Lembar Kasus Klinis", kategori: "Dokumen" },
      { id: "obj-sediaan", nama: "Rak Sediaan Farmasi", kategori: "Sediaan" },
      { id: "obj-konseling", nama: "Meja Penyerahan & Edukasi", kategori: "Interaksi" },
    ],
    aksiTersedia: [
      {
        tipeAksi: "KAJI_KASUS",
        label: "Baca & Verifikasi Kasus Klinis",
        detail: "Identifikasi masalah terkait obat (DRP) dari data pasien dan resep.",
        objekId: "obj-kasus",
      },
      {
        tipeAksi: "PILIH_SEDIAAN",
        label: "Siapkan Sediaan & Etiket",
        detail: "Ambil obat yang tepat dan lengkapi informasi aturan pakai pada etiket.",
        objekId: "obj-sediaan",
      },
      {
        tipeAksi: "SERAHKAN_EDUKASI",
        label: "Lakukan Penyerahan & Konseling",
        detail: "Sampaikan informasi terapi utama serta pastikan pasien memahami instruksi.",
        objekId: "obj-konseling",
      },
    ],
  };
}

export async function fetchMockStationScenario(stationId, stationFallback = null) {
  await new Promise((resolve) => setTimeout(resolve, 180));
  if (SCENARIO_CATALOG[stationId]) {
    return SCENARIO_CATALOG[stationId];
  }
  return createFallbackScenario(stationFallback || { id: stationId });
}
