import React, { useMemo } from "react";
import { formatSecondsToClock } from "../../hooks/useServerCountdown";

function formatSyncTime(isoDate) {
  if (!isoDate) return null;
  try {
    return new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(isoDate));
  } catch {
    return null;
  }
}

/**
 * Komponen hitung mundur berbasis waktu server.
 * Mendukung dua variasi:
 * - "panel": blok timer utama untuk kartu station aktif (dilengkapi bilah progres & indikator urgensi).
 * - "compact": tampilan ringkas untuk ruang tunggu sesi atau bar monitoring.
 */
export default function ServerCountdownTimer({
  label = "Sisa Waktu Resmi Server",
  remainingSeconds = 0,
  totalSeconds = 600,
  urgency = "normal",
  isLocked = false,
  lastSyncedAt = null,
  syncSourceLabel = "",
  variant = "panel",
  helperText,
}) {
  const formattedClock = formatSecondsToClock(remainingSeconds);
  const syncLabel = formatSyncTime(lastSyncedAt);

  const progressPercent = useMemo(() => {
    if (!totalSeconds || totalSeconds <= 0) return 0;
    return Math.min(100, Math.max(0, (remainingSeconds / totalSeconds) * 100));
  }, [remainingSeconds, totalSeconds]);

  const resolvedTone =
    isLocked || urgency === "expired" || urgency === "critical"
      ? "critical"
      : urgency === "warning"
        ? "warning"
        : "normal";

  if (variant === "compact") {
    return (
      <div
        className={`waiting-countdown-box waiting-countdown-box--${resolvedTone}`}
        role="timer"
        aria-live="off"
        aria-label={`${label}: ${formattedClock}`}
      >
        <span>{label}</span>
        <span className="waiting-countdown-value">{formattedClock}</span>
        {syncLabel && <span className="waiting-sync-note">Sinkron {syncLabel}</span>}
      </div>
    );
  }

  const defaultHelperText = isLocked
    ? "Waktu pengerjaan telah berakhir. Tindakan pada station ini ditutup."
    : resolvedTone === "critical"
      ? "Kurang dari 30 detik tersisa. Selesaikan tindakan Anda segera."
      : resolvedTone === "warning"
        ? "Kurang dari 2 menit tersisa sebelum rotasi otomatis oleh server."
        : "Rotasi ke station berikutnya berjalan otomatis saat timer mencapai 00:00.";

  const panelToneClass =
    resolvedTone === "critical"
      ? "active-station-timer--critical"
      : resolvedTone === "warning"
        ? "active-station-timer--warning"
        : "";

  return (
    <div className={`active-station-timer ${panelToneClass}`}>
      <div>
        <div className="timer-eyebrow">{label}</div>
        <div
          className="timer-readout"
          role="timer"
          aria-live="off"
          aria-label={`${label} ${formattedClock}`}
        >
          {formattedClock}
        </div>
        <div className="timer-subtext">{helperText || defaultHelperText}</div>
      </div>

      <div>
        <div
          className="timer-progress-track"
          role="progressbar"
          aria-label="Persentase sisa waktu station"
          aria-valuenow={Math.round(progressPercent)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="timer-progress-fill" style={{ width: `${progressPercent}%` }} />
        </div>
        <p className="timer-server-note">
          Perhitungan waktu dikendalikan jam server
          {syncLabel ? ` (sinkron terakhir ${syncLabel})` : ""}.
          {syncSourceLabel ? ` Kanal aktif: ${syncSourceLabel}.` : ""}
        </p>
      </div>
    </div>
  );
}
