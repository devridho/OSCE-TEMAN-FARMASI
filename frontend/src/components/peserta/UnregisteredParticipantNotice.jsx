import React from "react";

function formatClock(isoDate) {
  if (!isoDate) return "--:--:--";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

/**
 * Tampilan khusus saat akun peserta login tetapi belum terdaftar pada sesi/gelombang
 * ujian aktif, atau status kehadirannya tidak aktif.
 */
export default function UnregisteredParticipantNotice({
  user,
  lastSyncedAt,
  isChecking = false,
  onRecheck,
}) {
  return (
    <section
      className="unregistered-card"
      role="region"
      aria-label="Informasi peserta belum terdaftar sesi ujian"
    >
      <div className="unregistered-main">
        <span className="status-badge status-badge--scheduled">Peserta Belum Terdaftar Sesi</span>
        <h1>Anda belum terdaftar pada sesi ujian aktif</h1>
        <p className="active-station-desc">
          Server tidak menemukan penugasan sesi atau gelombang OSCE untuk akun Anda saat ini.
          Jadwal 10 station akan tampil otomatis segera setelah Admin mendaftarkan akun Anda ke
          gelombang ujian yang sesuai.
        </p>

        <div className="unregistered-steps">
          <h2>Langkah yang dapat dilakukan sekarang</h2>
          <ol>
            <li>Pastikan Anda masuk menggunakan akun email peserta ujian yang resmi.</li>
            <li>
              Laporkan <strong>Nomor Peserta</strong> dan <strong>Email Akun</strong> di samping
              kepada Pengawas ruang atau Admin OSCE.
            </li>
            <li>
              Setelah pendaftaran dikonfirmasi oleh Admin, tekan tombol{" "}
              <strong>Periksa Ulang Jadwal</strong> di bawah ini.
            </li>
          </ol>
        </div>

        <div className="unregistered-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={isChecking}
            onClick={onRecheck}
          >
            {isChecking ? "Memeriksa Jadwal..." : "Periksa Ulang Jadwal"}
          </button>
          <span className="unregistered-sync-meta">
            Pemeriksaan server terakhir: {formatClock(lastSyncedAt)} WIB
          </span>
        </div>
      </div>

      <aside className="unregistered-identity" aria-label="Ringkasan identitas akun peserta">
        <h2>Identitas Akun Anda</h2>
        <p className="unregistered-identity-note">
          Tunjukkan detail berikut kepada pengawas untuk mempercepat verifikasi pendaftaran sesi.
        </p>

        <dl className="unregistered-dl">
          <div className="station-detail-item">
            <dt className="station-detail-label">Nama Peserta</dt>
            <dd className="station-detail-value" style={{ margin: 0 }}>
              {user?.nama || "-"}
            </dd>
          </div>
          <div className="station-detail-item">
            <dt className="station-detail-label">Nomor Peserta</dt>
            <dd className="station-detail-value participant-id" style={{ margin: 0 }}>
              {user?.nomorPeserta || "-"}
            </dd>
          </div>
          <div className="station-detail-item">
            <dt className="station-detail-label">Email Akun</dt>
            <dd className="station-detail-value" style={{ margin: 0 }}>
              {user?.email || "-"}
            </dd>
          </div>
          <div className="station-detail-item">
            <dt className="station-detail-label">Status Pendaftaran Sesi</dt>
            <dd className="station-detail-value" style={{ margin: 0 }}>
              Belum ada gelombang aktif
            </dd>
          </div>
        </dl>
      </aside>
    </section>
  );
}
