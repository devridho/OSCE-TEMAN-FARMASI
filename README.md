# OSCE Farma 3D — pengembangan lokal

Aplikasi aktif memakai PostgreSQL, REST Express, dan Socket.IO. Route aplikasi tidak lagi memuat halaman/data mock. Modul mock lama tetap disimpan sebagai referensi prototipe dan tidak masuk ke bundle route aktif.

## Menjalankan

Node.js diperlukan. Pada dua terminal terpisah dari folder proyek:

```powershell
npm --prefix backend install
npm --prefix frontend install
npm --prefix backend run local
```

Terminal kedua:

```powershell
npm --prefix frontend run dev
```

Buka http://127.0.0.1:5173. `backend/scripts/local.js` menjalankan PostgreSQL 17 pada `127.0.0.1:55432`, menerapkan migrasi, menjalankan seed idempoten, lalu membuka API pada port 4000. Jalankan satu instance layanan lokal saja. Ctrl+C pada terminal backend menghentikan API dan database; data tetap tersimpan.

Data PostgreSQL persisten berada di `.local/postgres`. Kredensial database dan kunci JWT dibuat acak saat pertama kali menjalankan, disimpan di `.local/database.json`, dan tidak ditampilkan. `.local` diabaikan Git dan BikinPakeAI. Jangan hapus folder ini untuk me-restart aplikasi. Tidak ada layanan Windows global atau database lain yang diubah.

Akun lokal dari seed:

| Peran | Email | Kata sandi pengembangan |
| --- | --- | --- |
| Admin | admin@osce.id | OsceFarma123! |
| Pengawas | pengawas@osce.id | OsceFarma123! |
| Peserta | peserta@osce.id | OsceFarma123! |

Akun contoh tersebut merupakan record PostgreSQL sungguhan. Untuk ujian baru, buat akun peserta/pengawas lewat panel admin, buat ujian 10 station, tandai **Siap**, buat sesi, daftarkan peserta, tugaskan pengawas, lalu **Mulai Sesi**. Penjadwal juga memulai sesi yang jadwalnya tiba jika seluruh prasyarat terpenuhi. Sesudah sesi selesai, buat sesi baru untuk ujian berikutnya; restart tidak mereset ujian.

Vite meneruskan `/api` dan `/socket.io` ke backend. Untuk deployment, reverse proxy harus meneruskan kedua path tersebut (termasuk upgrade WebSocket). Runner PostgreSQL portabel hanya untuk pengembangan; deployment tetap memakai PostgreSQL dan variabel lingkungan yang dikelola server.

## Pengujian

```powershell
npm --prefix backend test
npm --prefix frontend run build
node backend/tests/live.integration.mjs
node backend/tests/live.rotation.mjs
```

Dua tes terakhir memerlukan backend lokal aktif dan membuat record berawalan **QA** di database lokal. Tes integrasi memeriksa login/peran, pembuatan ujian/sesi, pendaftaran, REST, Socket.IO, idempotensi tindakan, insiden, nilai, CSV, audit dan logout. Tes rotasi dijalankan setelah tes integrasi dan mempercepat timestamp hanya pada record QA miliknya untuk memverifikasi sepuluh station, start otomatis dan penutupan sesi. Ini bukan uji beban 500 koneksi dan bukan uji tunggu 100 menit secara real-time.

Artefak pengujian browser ada di `.qa`: `live-ui-results.json`, `live-browser-integration.json`, screenshot `live-*.png`, dan runner Playwright. Folder ini tidak diunggah ke indeks proyek. Build dan 159 unit test lulus; tes integrasi memakai PostgreSQL nyata.

## Sepuluh station Godot 3D

Seluruh sepuluh preset station memakai scene Godot 4.3 asli dalam iframe. Sumbernya di `simulation/`; ruangan dan objek dibuat dari mesh 3D prosedural. Klik objek atau gunakan tombol bernomor untuk memilih tindakan. Klik ulang objek yang memiliki beberapa tindakan untuk berpindah pilihan. Tombol **Catat tindakan ke server** mengirim HTTPRequest langsung dari Godot ke REST. Label dan detail tindakan berasal dari konfigurasi station di backend.

| Station | Objek interaktif | Jenis tindakan |
| --- | --- | --- |
| 1. Skrining resep | Resep, komputer referensi, telepon, catatan | 4 |
| 2. Pulveres pediatri | Timbangan analitik, mortir, kertas dan etiket | 3 |
| 3. Konseling hipertensi | Pasien simulasi, kotak obat, leaflet | 4 |
| 4. Swamedikasi | Pasien simulasi, rak obat bebas, brosur | 4 |
| 5. Penyerahan antibiotik | Botol sirup, gelas ukur, etiket | 4 |
| 6. Edukasi inhaler | MDI demonstrasi, checklist, inhaler obat | 4 |
| 7. Rantai dingin | Cool box, termometer dan kartu suhu, refrigerator | 4 |
| 8. Pemantauan diabetes | Rekam medis, glukometer, formulir PTO | 4 |
| 9. Obat khusus | Resep asli, lemari dua kunci, stok dan SIPNAP | 4 |
| 10. MESO | Pasien simulasi, lembar Naranjo, formulir kuning | 4 |

Scene dipilih melalui manifest lokal berdasarkan kode skenario dari server, bukan URL eksternal yang bebas. Definisi per station berada di `simulation/scenes/`; `publish.mjs` memvalidasi kode skenario, daftar aksi, cakupan objek dan jenis model terhadap sumber backend sebelum ekspor. Godot menolak menjalankan tindakan bila kode scene berbeda dari skenario attempt. Skenario kustom di luar sepuluh preset tetap memakai alternatif tindakan HTML sampai scene khususnya ditambahkan.

Token sesi diteruskan lewat `postMessage` hanya kepada iframe lokal yang dipercaya, dengan verifikasi origin dan sumber pesan di kedua sisi. Token tidak dimasukkan ke URL maupun build. Godot memverifikasi attempt dan waktu setiap tiga detik; halaman React meneruskan penguncian yang diterimanya dari Socket.IO/REST. Backend tetap menentukan apakah tindakan diterima. Retry setelah respons hilang memakai kunci idempotensi yang sama. Reload memulihkan riwayat dari PostgreSQL.

Build lokal tersedia di `frontend/public/godot-exports/station-01` sampai `station-10`. Halaman tersebut berbagi satu mesin WASM dan paket scene di `godot-exports/shared`, sehingga browser tidak perlu mengunduh sepuluh salinan mesin. Untuk membangun ulang setelah mengedit scene:

```powershell
./simulation/build.ps1
npm --prefix frontend run build
```

Pada checkout baru, ambil editor Windows Godot 4.3 dan export templates dari [rilis resmi Godot 4.3](https://github.com/godotengine/godot-builds/releases/tag/4.3-stable). Ekstrak editor ke `.local/tools/godot/`. Dari arsip template `.tpz` (format ZIP), salin `templates/web_nothreads_release.zip` dan `templates/web_nothreads_debug.zip` ke folder yang sama. Bila editor berada di lokasi lain, berikan `-Godot 'C:/path/Godot_v4.3-stable_win64_console.exe'` kepada skrip build. Folder `.godot`, alat lokal, dan hasil ekspor diabaikan dari Git/sync; source scene dan preset ekspor tetap tersedia.

Preset menggunakan renderer Compatibility/WebGL 2, tanpa thread. Build WASM sekitar 35 MB sebelum kompresi; deployment perlu menyajikan seluruh folder `godot-exports`, termasuk aset bersama `.wasm`, `.pck`, dan `bridge.js`, serta proxy API/WebSocket. Jalankan build Godot **sebelum** build frontend. Vite mengabaikan file `.tmp` saat ekspor untuk menghindari kesalahan watcher Windows, tetapi tetap mendeteksi halaman station baru. Lihat [ketentuan ekspor web Godot 4.3](https://docs.godotengine.org/en/4.3/tutorials/export/exporting_for_web.html). Alternatif tindakan HTML tetap tersedia untuk aksesibilitas atau perangkat tanpa WebGL 2.

Pengujian browser nyata menggunakan Edge, PostgreSQL lokal, dan sesi QA baru:

```powershell
npm install --prefix .qa --no-save playwright
node backend/tests/godot.setup.cjs 7
node backend/tests/godot.station.cjs
```

Ganti `7` dengan nomor station 1–10. Jalankan kedua skrip berurutan dari root ketika frontend dan backend aktif. Setup membuat akun dan sesi QA baru lalu menunggu scheduler merotasi attempt hingga station tujuan. Tes memeriksa raycast setiap objek, semua tindakan yang tersedia, respons hilang/retry tanpa duplikasi, riwayat halaman, reload, penolakan pesan asing, dan penguncian waktu di klien serta server. Tes hanya mempercepat waktu pada attempt QA yang dibuatnya. Hasil per station berada di `.qa/godot-NN-results.json`, dengan screenshot `godot-NN-working.png` dan `godot-NN-locked.png`. Status HTTP 409 pada laporan adalah penolakan yang diharapkan pada uji tindakan setelah waktu habis.

Station 2–10 telah dibangun dan diuji satu per satu menggunakan Edge dan PostgreSQL nyata, mencakup 35 jenis tindakan baru. Station 1 diuji ulang sebagai regresi mesin bersama. Tambahkan `--routing` pada runner untuk memeriksa bahwa scene station lain tidak dapat menjalankan attempt yang salah. Runner awal `godot.browser.cjs` tetap tersedia khusus station 1.

## Batas yang masih ada

Model yang tersedia adalah mesh prosedural; belum ada aset Blender atau animasi prosedur klinis yang rinci. Interaksi mencatat pilihan tindakan sesuai kontrak backend yang ada; belum mencakup percakapan NPC bebas, simulasi fisika peracikan, atau input formulir klinis terstruktur. Belum dilakukan uji beban 500 peserta maupun validasi seluruh perangkat/browser. Timer resmi, rotasi, monitoring, hasil, dan audit memakai backend.

## Referensi implementasi

PostgreSQL portabel mengikuti [embedded-postgres](https://github.com/leinelissen/embedded-postgres). Autentikasi dan reconnection klien mengikuti [opsi klien Socket.IO](https://socket.io/docs/v4/client-options/). Permintaan REST memakai deadline `AbortSignal.timeout()` dan cancellation saat halaman/filter berganti.
# OSCE-TEMAN-FARMASI
# OSCE-TEMAN-FARMASI
"# OSCE-TEMAN-FARMASI" 
