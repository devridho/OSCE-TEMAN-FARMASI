import React from "react";
import ServerCountdownTimer from "../common/ServerCountdownTimer";
import EnterStationButton from "./EnterStationButton";

function formatClockRange(startIso, endIso) {
  if (!startIso || !endIso) return "-";
  try {
    const fmt = new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    return `${fmt.format(new Date(startIso))} s.d. ${fmt.format(new Date(endIso))} WIB`;
  } catch {
    return `${startIso} - ${endIso}`;
  }
}

function formatDateLong(isoDate) {
  if (!isoDate) return "-";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

export default function SessionWaitingPanel({
  exam,
  session,
  participant,
  firstAttempt,
  waitRemainingSeconds = 0,
  waitTotalSeconds = 900,
  waitUrgency = "normal",
  lastSyncedAt = null,
  onRefreshStatus,
}) {
  if (!exam || !session) return null;

  const totalMinutes = Math.round(((exam.jumlahStation || 10) * (exam.durasiStationDetik || 600)) / 60);
  const perStationMinutes = Math.round((exam.durasiStationDetik || 600) / 60);

  return (
    <section className="waiting-grid" aria-label="Jadwal sesi dan waktu tunggu ujian">
      <div className="waiting-main-card">
        <div className="active-station-top">
          <span className="status-badge status-badge--scheduled">Menunggu Sesi Dimulai</span>
          <span className="station-sequence-label">
            ROTASI AWAL: STATION #{participant?.nomorRotasiAwal || 1}
          </span>
        </div>

        <h2 className="active-station-title">Jadwal Sesi Anda Terdaftar</h2>
        <p className="active-station-desc">
          Sesi <strong>{session.nama}</strong> belum dimulai oleh server. Tetap berada di halaman
          ini agar sistem otomatis membuka Station pertama Anda begitu waktu tunggu berakhir.
        </p>

        <dl className="waiting-schedule-details">
          <div className="station-detail-item">
            <dt className="station-detail-label">Tanggal Pelaksanaan</dt>
            <dd className="station-detail-value" style={{ margin: 0 }}>
              {formatDateLong(exam.tanggal)}
            </dd>
          </div>
          <div className="station-detail-item">
            <dt className="station-detail-label">Jam Sesi (Server)</dt>
            <dd className="station-detail-value" style={{ margin: 0 }}>
              {formatClockRange(session.mulaiAt, session.selesaiAt)}
            </dd>
          </div>
          <div className="station-detail-item">
            <dt className="station-detail-label">Rangkaian Station</dt>
            <dd className="station-detail-value" style={{ margin: 0 }}>
              {exam.jumlahStation} station ({perStationMinutes} menit / station, total{" "}
              {totalMinutes} menit)
            </dd>
          </div>
          <div className="station-detail-item">
            <dt className="station-detail-label">Station Pertama Anda</dt>
            <dd className="station-detail-value" style={{ margin: 0 }}>
              {firstAttempt?.station?.nama || "Menunggu penugasan rotasi"}
            </dd>
          </div>
        </dl>

        <div className="waiting-readiness-box">
          <h3>Persiapan Sebelum Memulai</h3>
          <ul>
            <li>Pastikan koneksi internet stabil selama 100 menit pelaksanaan ujian.</li>
            <li>Perhitungan sisa waktu dan rotasi station dikendalikan penuh oleh jam server.</li>
            <li>
              Jangan menutup tab browser; tombol <strong>Masuk Station</strong> akan terbuka otomatis
              saat sesi berstatus aktif.
            </li>
          </ul>
        </div>

        <div className="waiting-actions-row">
          <EnterStationButton status="waiting" />
          {onRefreshStatus && (
            <button type="button" className="btn btn-secondary" onClick={onRefreshStatus}>
              Periksa Status Sesi
            </button>
          )}
        </div>
      </div>

      <div className="waiting-timer-column">
        <ServerCountdownTimer
          label="Waktu Tunggu Menuju Mulai Sesi"
          remainingSeconds={waitRemainingSeconds}
          totalSeconds={waitTotalSeconds}
          urgency={waitUrgency}
          lastSyncedAt={lastSyncedAt}
          syncSourceLabel="Penjadwal server (stub)"
          helperText={
            waitRemainingSeconds === 0
              ? "Waktu mulai tercapai. Mengaktifkan sesi ujian Anda..."
              : "Halaman ini akan beralih ke kartu Station Aktif saat hitungan mundur mencapai 00:00."
          }
          variant="panel"
        />
      </div>
    </section>
  );
}
