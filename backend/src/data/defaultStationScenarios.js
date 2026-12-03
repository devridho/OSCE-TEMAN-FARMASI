/**
 * Katalog konfigurasi skenario 3D default untuk 10 station OSCE Apoteker.
 * Disimpan pada kolom `Station.skenarioConfig` (Json) dan dipakai sebagai fallback
 * apabila suatu station belum memiliki konfigurasi khusus di database.
 */

export const DEFAULT_STATIONS_DATA = [
  {
    urutan: 1,
    nama: "Skrining Resep & Pengkajian Administratif",
    deskripsi:
      "Memeriksa kelengkapan resep, dosis lazim, dan potensi interaksi obat pada pasien rawat jalan.",
    skenarioPath: "/simulations/station-01",
    versiSkenario: "1.0.0",
    skenarioConfig: {
      kodeSkenario: "SCN-01-SKRINING",
      webExportUrl: "/godot-exports/station-01/index.html",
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
  },
  {
    urutan: 2,
    nama: "Peracikan Sediaan Pulveres Pediatri",
    deskripsi:
      "Menghitung kebutuhan bahan aktif, menimbang, dan meracik sediaan puyer sesuai resep dokter anak.",
    skenarioPath: "/simulations/station-02",
    versiSkenario: "1.0.0",
    skenarioConfig: {
      kodeSkenario: "SCN-02-PULVERES",
      webExportUrl: "/godot-exports/station-02/index.html",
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
  },
  {
    urutan: 3,
    nama: "Konseling Obat Pasien Hipertensi",
    deskripsi:
      "Memberikan edukasi aturan pakai, efek samping, dan kepatuhan terapi antihipertensi oral.",
    skenarioPath: "/simulations/station-03",
    versiSkenario: "1.0.0",
    skenarioConfig: {
      kodeSkenario: "SCN-03-KONSELING-HT",
      webExportUrl: "/godot-exports/station-03/index.html",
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
  },
  {
    urutan: 4,
    nama: "Swamedikasi Keluhan Saluran Cerna",
    deskripsi:
      "Menggali keluhan pasien dengan metode WWHAM serta memilihkan terapi obat bebas yang aman.",
    skenarioPath: "/simulations/station-04",
    versiSkenario: "1.0.0",
    skenarioConfig: {
      kodeSkenario: "SCN-04-SWAMEDIKASI",
      webExportUrl: "/godot-exports/station-04/index.html",
      ruangan: "Konter Layanan Obat Bebas",
      vignette:
        "Pasien wanita datang dengan keluhan nyeri ulu hati dan kembung setelah makan pedas sejak 2 hari. Gali gejala dengan WWHAM, pastikan tidak ada tanda bahaya, lalu pilihkan terapi obat bebas yang tepat.",
      pasien: {
        nama: "Ny. R. Lestari (Simulasi)",
        usia: "34 tahun",
        keluhanUtama: "Nyeri ulu hati, kembung, dan mual ringan",
        riwayatAlergi: "Tidak ada alergi obat diketahui",
      },
      objekInteraktif: [
        { id: "obj-pasien", nama: "Pasien Swamedikasi", kategori: "Interaksi" },
        { id: "obj-rak-otc", nama: "Rak Obat Bebas & Bebas Terbatas", kategori: "Sediaan" },
        { id: "obj-brosur", nama: "Brosur Edukasi Gaya Hidup", kategori: "Dokumen" },
      ],
      aksiTersedia: [
        {
          tipeAksi: "GALI_WWHAM",
          label: "Gali Keluhan dengan WWHAM",
          detail: "Tanyakan siapa pasien, gejala, durasi, tindakan yang sudah dilakukan, dan obat lain yang diminum.",
          objekId: "obj-pasien",
        },
        {
          tipeAksi: "CEK_TANDA_BAHAYA",
          label: "Skrining Tanda Bahaya (Red Flag)",
          detail: "Pastikan tidak ada muntah darah, BAB hitam, atau penurunan berat badan sebelum swamedikasi.",
          objekId: "obj-pasien",
        },
        {
          tipeAksi: "PILIH_OTC",
          label: "Pilih Antasida/Terapi OTC",
          detail: "Pilih antasida kombinasi atau simetikon sesuai keluhan dan kondisi pasien.",
          objekId: "obj-rak-otc",
        },
        {
          tipeAksi: "EDUKASI_GAYA_HIDUP",
          label: "Edukasi Pola Makan & Kapan ke Dokter",
          detail: "Sampaikan aturan pakai, hindari pemicu, dan rujuk bila keluhan > 7 hari.",
          objekId: "obj-brosur",
        },
      ],
    },
  },
  {
    urutan: 5,
    nama: "Penyerahan & Etiket Obat Antibiotik",
    deskripsi:
      "Menyiapkan etiket lengkap dan memastikan pasien memahami durasi konsumsi antibiotik hingga habis.",
    skenarioPath: "/simulations/station-05",
    versiSkenario: "1.0.0",
    skenarioConfig: {
      kodeSkenario: "SCN-05-ANTIBIOTIK",
      webExportUrl: "/godot-exports/station-05/index.html",
      ruangan: "Loket Penyerahan Resep",
      vignette:
        "Ibu pasien anak menerima resep Amoksisilin sirup kering 125 mg/5 mL. Siapkan rekonstitusi, tulis etiket putih yang lengkap, dan pastikan ibu memahami antibiotik harus dihabiskan.",
      pasien: {
        nama: "An. D. Pratama (Simulasi)",
        usia: "5 tahun",
        keluhanUtama: "Faringitis bakterial",
        riwayatAlergi: "Tidak ada riwayat alergi penisilin",
      },
      objekInteraktif: [
        { id: "obj-sirup-kering", nama: "Botol Amoksisilin Sirup Kering", kategori: "Sediaan" },
        { id: "obj-air-matang", nama: "Air Matang & Gelas Ukur", kategori: "Alat" },
        { id: "obj-etiket", nama: "Etiket Putih & Label Kocok Dahulu", kategori: "Dokumen" },
      ],
      aksiTersedia: [
        {
          tipeAksi: "CEK_ALERGI",
          label: "Konfirmasi Riwayat Alergi Penisilin",
          detail: "Tanyakan riwayat alergi antibiotik sebelum penyerahan.",
          objekId: "obj-sirup-kering",
        },
        {
          tipeAksi: "REKONSTITUSI",
          label: "Rekonstitusi Sirup Kering",
          detail: "Tambahkan air matang sampai garis tanda dan kocok hingga homogen.",
          objekId: "obj-air-matang",
        },
        {
          tipeAksi: "TULIS_ETIKET",
          label: "Tulis Etiket Putih Lengkap",
          detail: "Cantumkan dosis 3x1 sendok takar, label 'Kocok Dahulu', dan batas penggunaan 7 hari.",
          objekId: "obj-etiket",
        },
        {
          tipeAksi: "EDUKASI_HABISKAN",
          label: "Edukasi Antibiotik Dihabiskan",
          detail: "Tekankan durasi terapi penuh dan penyimpanan setelah rekonstitusi.",
          objekId: "obj-etiket",
        },
      ],
    },
  },
  {
    urutan: 6,
    nama: "Edukasi Penggunaan Inhaler Asma",
    deskripsi:
      "Memperagakan langkah penggunaan metered-dose inhaler (MDI) dan evaluasi teknik pasien.",
    skenarioPath: "/simulations/station-06",
    versiSkenario: "1.0.0",
    skenarioConfig: {
      kodeSkenario: "SCN-06-INHALER",
      webExportUrl: "/godot-exports/station-06/index.html",
      ruangan: "Ruang Konseling Alat Kesehatan",
      vignette:
        "Pasien asma baru mendapat inhaler Salbutamol MDI dan Budesonid. Peragakan teknik penggunaan, minta pasien mempraktikkan ulang, dan koreksi kesalahan teknik.",
      pasien: {
        nama: "Sdr. A. Nugraha (Simulasi)",
        usia: "22 tahun",
        keluhanUtama: "Asma persisten ringan",
        riwayatAlergi: "Alergi debu rumah",
      },
      objekInteraktif: [
        { id: "obj-mdi", nama: "Inhaler MDI Salbutamol", kategori: "Alat" },
        { id: "obj-mdi-placebo", nama: "Inhaler Placebo untuk Demonstrasi", kategori: "Alat" },
        { id: "obj-checklist", nama: "Checklist Teknik Inhalasi", kategori: "Dokumen" },
      ],
      aksiTersedia: [
        {
          tipeAksi: "DEMO_KOCOK_HIRUP",
          label: "Demonstrasi Kocok-Buang Napas-Hirup",
          detail: "Kocok inhaler, buang napas, tekan sambil menghirup perlahan dan dalam.",
          objekId: "obj-mdi-placebo",
        },
        {
          tipeAksi: "TAHAN_NAPAS",
          label: "Instruksikan Tahan Napas 10 Detik",
          detail: "Tahan napas 10 detik lalu hembuskan perlahan; jeda 1 menit antar semprotan.",
          objekId: "obj-mdi-placebo",
        },
        {
          tipeAksi: "EVALUASI_TEKNIK",
          label: "Evaluasi Teknik Pasien (Teach-back)",
          detail: "Minta pasien memperagakan ulang dan tandai checklist.",
          objekId: "obj-checklist",
        },
        {
          tipeAksi: "EDUKASI_KUMUR",
          label: "Edukasi Berkumur Setelah Kortikosteroid",
          detail: "Ingatkan berkumur setelah Budesonid untuk mencegah kandidiasis oral.",
          objekId: "obj-mdi",
        },
      ],
    },
  },
  {
    urutan: 7,
    nama: "Penyimpanan Obat Rantai Dingin (Cold Chain)",
    deskripsi:
      "Menata produk vaksin dan insulin pada suhu 2 sampai 8 derajat Celsius serta memantau indikator suhu.",
    skenarioPath: "/simulations/station-07",
    versiSkenario: "1.0.0",
    skenarioConfig: {
      kodeSkenario: "SCN-07-COLDCHAIN",
      webExportUrl: "/godot-exports/station-07/index.html",
      ruangan: "Ruang Penyimpanan Vaksin & Insulin",
      vignette:
        "Kiriman vaksin dan insulin baru tiba. Periksa indikator suhu dan VVM, tata pada refrigerator farmasi 2-8 C, lalu catat suhu pada kartu pemantauan.",
      pasien: {
        nama: "Tidak ada pasien (tugas manajerial)",
        usia: "-",
        keluhanUtama: "Penerimaan barang rantai dingin",
        riwayatAlergi: "-",
      },
      objekInteraktif: [
        { id: "obj-coolbox", nama: "Cool Box Pengiriman", kategori: "Sediaan" },
        { id: "obj-kulkas", nama: "Refrigerator Farmasi 2-8 C", kategori: "Alat" },
        { id: "obj-termometer", nama: "Termometer Digital & Kartu Suhu", kategori: "Dokumen" },
      ],
      aksiTersedia: [
        {
          tipeAksi: "CEK_VVM",
          label: "Periksa VVM & Indikator Beku",
          detail: "Tolak vial dengan VVM melewati batas atau indikator beku terpapar.",
          objekId: "obj-coolbox",
        },
        {
          tipeAksi: "CEK_SUHU",
          label: "Verifikasi Suhu Refrigerator",
          detail: "Pastikan suhu tercatat di rentang 2-8 C sebelum penataan.",
          objekId: "obj-termometer",
        },
        {
          tipeAksi: "TATA_RAK",
          label: "Tata Produk di Rak Tengah",
          detail: "Simpan insulin dan vaksin di rak tengah, jauh dari dinding evaporator dan pintu.",
          objekId: "obj-kulkas",
        },
        {
          tipeAksi: "CATAT_SUHU",
          label: "Catat Suhu pada Kartu Pemantauan",
          detail: "Dokumentasikan suhu pagi dan sore serta paraf petugas.",
          objekId: "obj-termometer",
        },
      ],
    },
  },
  {
    urutan: 8,
    nama: "Pemantauan Terapi Obat Diabetes Melitus",
    deskripsi:
      "Mengevaluasi profil glukosa darah pasien dan mengidentifikasi risiko hipoglikemia terkait terapi.",
    skenarioPath: "/simulations/station-08",
    versiSkenario: "1.0.0",
    skenarioConfig: {
      kodeSkenario: "SCN-08-DIABETES",
      webExportUrl: "/godot-exports/station-08/index.html",
      ruangan: "Klinik Pemantauan Terapi Obat (PTO)",
      vignette:
        "Pasien DM tipe 2 dengan Glimepirid dan Metformin mengeluh sering lemas dan berkeringat dingin menjelang siang. Evaluasi profil glukosa, identifikasi risiko hipoglikemia, dan susun rekomendasi.",
      pasien: {
        nama: "Tn. S. Hadi (Simulasi)",
        usia: "61 tahun",
        keluhanUtama: "Lemas dan keringat dingin sebelum makan siang",
        riwayatAlergi: "Tidak ada alergi obat diketahui",
      },
      objekInteraktif: [
        { id: "obj-rekam-medis", nama: "Rekam Medis & Hasil Lab (HbA1c, GDP)", kategori: "Dokumen" },
        { id: "obj-glukometer", nama: "Glukometer", kategori: "Alat" },
        { id: "obj-form-pto", nama: "Formulir Rekomendasi PTO", kategori: "Dokumen" },
      ],
      aksiTersedia: [
        {
          tipeAksi: "TELAAH_LAB",
          label: "Telaah HbA1c & Glukosa Darah Puasa",
          detail: "Bandingkan nilai lab dengan target terapi dan riwayat gejala.",
          objekId: "obj-rekam-medis",
        },
        {
          tipeAksi: "IDENTIFIKASI_DRP",
          label: "Identifikasi Risiko Hipoglikemia",
          detail: "Kaitkan gejala dengan sulfonilurea dan pola makan pasien.",
          objekId: "obj-rekam-medis",
        },
        {
          tipeAksi: "CEK_GLUKOSA",
          label: "Lakukan Cek Glukosa Sewaktu",
          detail: "Ukur glukosa darah sewaktu dengan glukometer.",
          objekId: "obj-glukometer",
        },
        {
          tipeAksi: "SUSUN_REKOMENDASI",
          label: "Susun Rekomendasi kepada Dokter",
          detail: "Usulkan penyesuaian dosis Glimepirid dan edukasi aturan 15-15.",
          objekId: "obj-form-pto",
        },
      ],
    },
  },
  {
    urutan: 9,
    nama: "Pengelolaan Obat Narkotika & Psikotropika",
    deskripsi:
      "Melakukan pencatatan kartu stok, verifikasi resep khusus, dan penyimpanan pada lemari terkunci.",
    skenarioPath: "/simulations/station-09",
    versiSkenario: "1.0.0",
    skenarioConfig: {
      kodeSkenario: "SCN-09-NARKOTIKA",
      webExportUrl: "/godot-exports/station-09/index.html",
      ruangan: "Lemari Khusus Ganda Terkunci",
      vignette:
        "Resep Kodein 10 mg diterima dari dokter. Verifikasi keaslian resep narkotika, ambil dari lemari khusus berkunci ganda, perbarui kartu stok, dan siapkan data pelaporan SIPNAP.",
      pasien: {
        nama: "Ny. M. Wulandari (Simulasi)",
        usia: "45 tahun",
        keluhanUtama: "Batuk kering kronis",
        riwayatAlergi: "Tidak ada alergi obat diketahui",
      },
      objekInteraktif: [
        { id: "obj-resep-asli", nama: "Resep Asli Narkotika", kategori: "Dokumen" },
        { id: "obj-lemari", nama: "Lemari Narkotika Berkunci Ganda", kategori: "Sediaan" },
        { id: "obj-kartu-stok", nama: "Kartu Stok & Register SIPNAP", kategori: "Dokumen" },
      ],
      aksiTersedia: [
        {
          tipeAksi: "VERIFIKASI_RESEP",
          label: "Verifikasi Resep Asli & Identitas",
          detail: "Pastikan resep asli, tanda tangan dokter, dan alamat pasien lengkap; tidak boleh copy resep.",
          objekId: "obj-resep-asli",
        },
        {
          tipeAksi: "AMBIL_LEMARI_KHUSUS",
          label: "Ambil dari Lemari Khusus",
          detail: "Buka lemari dengan dua kunci berbeda dan kunci kembali setelah pengambilan.",
          objekId: "obj-lemari",
        },
        {
          tipeAksi: "UPDATE_KARTU_STOK",
          label: "Perbarui Kartu Stok",
          detail: "Catat tanggal, nomor resep, jumlah keluar, dan sisa stok.",
          objekId: "obj-kartu-stok",
        },
        {
          tipeAksi: "SIAPKAN_SIPNAP",
          label: "Siapkan Data Pelaporan SIPNAP",
          detail: "Rekap pemakaian bulanan untuk pelaporan narkotika.",
          objekId: "obj-kartu-stok",
        },
      ],
    },
  },
  {
    urutan: 10,
    nama: "Pelaporan Efek Samping Obat (MESO)",
    deskripsi:
      "Mengidentifikasi dugaan reaksi obat yang tidak dikehendaki dan menyusun dokumentasi laporan MESO.",
    skenarioPath: "/simulations/station-10",
    versiSkenario: "1.0.0",
    skenarioConfig: {
      kodeSkenario: "SCN-10-MESO",
      webExportUrl: "/godot-exports/station-10/index.html",
      ruangan: "Unit Farmakovigilans Apotek",
      vignette:
        "Pasien melaporkan ruam kemerahan gatal 2 hari setelah mulai minum Kotrimoksazol. Nilai kausalitas dengan algoritma Naranjo dan lengkapi formulir kuning MESO.",
      pasien: {
        nama: "Sdri. F. Anjani (Simulasi)",
        usia: "27 tahun",
        keluhanUtama: "Ruam makulopapular setelah antibiotik",
        riwayatAlergi: "Belum pernah alergi obat sebelumnya",
      },
      objekInteraktif: [
        { id: "obj-pasien-meso", nama: "Wawancara Pasien", kategori: "Interaksi" },
        { id: "obj-naranjo", nama: "Lembar Algoritma Naranjo", kategori: "Dokumen" },
        { id: "obj-form-kuning", nama: "Formulir Kuning MESO", kategori: "Dokumen" },
      ],
      aksiTersedia: [
        {
          tipeAksi: "GALI_KRONOLOGI",
          label: "Gali Kronologi Reaksi",
          detail: "Tanyakan onset, obat yang dicurigai, obat lain, dan perjalanan gejala.",
          objekId: "obj-pasien-meso",
        },
        {
          tipeAksi: "NILAI_NARANJO",
          label: "Nilai Kausalitas Naranjo",
          detail: "Hitung skor Naranjo dan tetapkan kategori kemungkinan.",
          objekId: "obj-naranjo",
        },
        {
          tipeAksi: "SARAN_HENTIKAN",
          label: "Sarankan Penghentian & Rujuk Dokter",
          detail: "Rekomendasikan hentikan obat tersangka dan konsultasi ke dokter.",
          objekId: "obj-pasien-meso",
        },
        {
          tipeAksi: "ISI_FORM_MESO",
          label: "Lengkapi Formulir Kuning MESO",
          detail: "Isi identitas pasien, obat, reaksi, dan hasil penilaian kausalitas.",
          objekId: "obj-form-kuning",
        },
      ],
    },
  },
];

export function buildFallbackScenarioConfig(station) {
  const urutan = station?.urutan || 1;
  const code = `SCN-${String(urutan).padStart(2, "0")}-OSCE`;
  return {
    kodeSkenario: code,
    webExportUrl: `/godot-exports/station-${String(urutan).padStart(2, "0")}/index.html`,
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

/**
 * Template station awal (1..jumlahStation) dari skenario bawaan; urutan di luar 10 preset
 * memakai station generik dengan konfigurasi fallback. Dipakai oleh POST /api/admin/exams
 * (autoPopulateStations) dan seed data.
 */
export function buildTemplateStations(jumlahStation) {
  return Array.from({ length: jumlahStation }, (_, idx) => {
    const urutan = idx + 1;
    const tpl = DEFAULT_STATIONS_DATA.find((st) => st.urutan === urutan);
    const base = tpl || {
      urutan,
      nama: `Station Farmasi #${urutan}`,
      deskripsi: `Skenario praktik kefarmasian standar OSCE station ke-${urutan}.`,
      skenarioPath: `/simulations/station-${String(urutan).padStart(2, "0")}`,
      versiSkenario: "1.0.0",
      skenarioConfig: null,
    };
    return {
      urutan,
      nama: base.nama,
      deskripsi: base.deskripsi,
      skenarioPath: base.skenarioPath,
      versiSkenario: base.versiSkenario || "1.0.0",
      skenarioConfig: base.skenarioConfig || buildFallbackScenarioConfig(base),
      isActive: true,
    };
  });
}
