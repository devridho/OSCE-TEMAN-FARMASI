import React from "react";

/**
 * Tombol Masuk Station dengan penanganan status lengkap sesuai kontrak PRD:
 * - ready / active -> dapat ditekan untuk memanggil POST /api/participant/attempts/:id/start
 * - loading -> nonaktif sementara dengan indikator progres
 * - locked -> nonaktif permanen saat waktu habis atau status TERKUNCI/DINILAI
 * - waiting -> nonaktif saat sesi belum dimulai
 * - error -> menampilkan pesan kesalahan dan memungkinkan percobaan ulang
 */
export default function EnterStationButton({
  status = "ready", // ready | active | loading | entered | locked | waiting | error
  disabled = false,
  stationNumber,
  statusHint = "",
  onClick,
}) {
  const isLoading = status === "loading";
  const isLocked = status === "locked";
  const isWaiting = status === "waiting";
  const isDisabled = disabled || isLoading || isLocked || isWaiting;

  const labelByStatus = {
    ready: "Mulai & Masuk Station",
    active: "Masuk Station",
    loading: "Menyiapkan Station...",
    entered: "Lanjutkan Station",
    locked: "Station Terkunci",
    waiting: "Menunggu Sesi Dimulai",
    error: "Coba Masuk Lagi",
  };

  const defaultHintByStatus = {
    ready: "Waktu mulai station akan dicatat oleh server saat tombol ditekan.",
    active: "Station sedang aktif. Tekan untuk membuka ruang simulasi 3D.",
    loading: "Menghubungi server untuk mencatat mulai station dan memuat konfigurasi skenario.",
    entered: "Konfigurasi skenario 3D siap. Anda dapat masuk kembali selama waktu masih tersedia.",
    locked: "Waktu station habis atau sudah dikunci oleh server.",
    waiting: "Tombol akan terbuka otomatis saat sesi ujian dimulai.",
    error: "Gagal membuka station. Periksa koneksi lalu tekan tombol untuk mencoba lagi.",
  };

  const variantClass = isLocked
    ? "enter-station-btn--locked"
    : status === "error"
      ? "enter-station-btn--error"
      : status === "entered"
        ? "enter-station-btn--entered"
        : "";

  const resolvedLabel = labelByStatus[status] || "Masuk Station";
  const resolvedHint = statusHint || defaultHintByStatus[status] || "";

  return (
    <div className="enter-station-control">
      <button
        type="button"
        className={`btn btn-primary enter-station-btn ${variantClass}`}
        disabled={isDisabled}
        aria-busy={isLoading || undefined}
        aria-label={
          stationNumber ? `${resolvedLabel} ${stationNumber}` : resolvedLabel
        }
        onClick={onClick}
      >
        {isLoading && <span className="btn-spinner" aria-hidden="true" />}
        <span>{resolvedLabel}</span>
      </button>
      {resolvedHint && (
        <p
          className={`enter-station-hint ${
            isLocked || status === "error" ? "enter-station-hint--alert" : ""
          }`}
          role={status === "error" ? "alert" : undefined}
        >
          {resolvedHint}
        </p>
      )}
    </div>
  );
}
