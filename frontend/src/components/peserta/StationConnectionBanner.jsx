import React from "react";
import { Link } from "react-router-dom";

/**
 * Spanduk peringatan khusus ketika koneksi ke server/jaringan terputus atau
 * saat pemuatan konfigurasi skenario station gagal.
 * Menyediakan penjelasan dampak dan langkah pemulihan tanpa memblokir alur ujian.
 */
export default function StationConnectionBanner({
  variant = "disconnected", // disconnected | load_error
  title,
  detail,
  queuedActionCount = 0,
  isRetrying = false,
  onRetry,
  showDashboardLink = false,
}) {
  const defaultTitle =
    variant === "load_error"
      ? "Konfigurasi skenario station gagal dimuat"
      : "Koneksi ke server terputus";

  const defaultDetail =
    variant === "load_error"
      ? "Server tidak dapat mengirim data skenario 3D untuk station ini. Timer ujian tetap dikendalikan server, silakan muat ulang skenario atau hubungi pengawas."
      : queuedActionCount > 0
        ? `Perangkat sedang terputus dari server. ${queuedActionCount} tindakan tersimpan aman di antrean lokal dan akan dikirim ulang begitu koneksi kembali.`
        : "Perangkat sedang terputus dari server. Tindakan baru akan disimpan di antrean lokal dengan kunci idempotensi, dan sisa waktu sementara mengikuti snapshot server terakhir.";

  return (
    <section
      className="connection-alert-banner"
      role="alert"
      aria-live="assertive"
      aria-label={title || defaultTitle}
    >
      <div className="connection-alert-content">
        <div className="connection-alert-head">
          <span className="status-badge status-badge--expired">
            {variant === "load_error" ? "Gagal Muat Skenario" : "Koneksi Terputus"}
          </span>
          <strong>{title || defaultTitle}</strong>
        </div>
        <p className="connection-alert-detail">{detail || defaultDetail}</p>
      </div>

      <div className="connection-alert-actions">
        {onRetry && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={isRetrying}
            onClick={onRetry}
          >
            {isRetrying
              ? "Menyambungkan..."
              : variant === "load_error"
                ? "Muat Ulang Skenario"
                : "Sambungkan Ulang"}
          </button>
        )}
        {showDashboardLink && (
          <Link to="/peserta/dashboard" className="btn btn-secondary btn-sm">
            Kembali ke Dashboard
          </Link>
        )}
      </div>
    </section>
  );
}
