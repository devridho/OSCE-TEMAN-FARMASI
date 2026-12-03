import React, { useMemo } from "react";
import { formatSecondsToClock } from "../../hooks/useServerCountdown";
import ServerCountdownTimer from "../common/ServerCountdownTimer";

/**
 * Widget timer khusus halaman Waktu & Rotasi Otomatis.
 * Menampilkan sisa waktu station aktif sekaligus estimasi sisa total ujian 10 station,
 * kanal sinkronisasi (Socket.IO / Fallback REST), dan aksi sinkronisasi manual.
 */
export default function ExamRotationTimerWidget({
  stationNumber = 1,
  totalStations = 10,
  durationSeconds = 600,
  remainingSeconds = 0,
  urgency = "normal",
  isLocked = false,
  lastSyncedAt = null,
  socketConnected = false,
  isPolling = false,
  pollCount = 0,
  onToggleSocketMode,
  onManualSync,
}) {
  const remainingUpcomingStations = Math.max(0, totalStations - stationNumber);
  const totalExamRemainingSec = useMemo(
    () => remainingSeconds + remainingUpcomingStations * durationSeconds,
    [remainingSeconds, remainingUpcomingStations, durationSeconds]
  );

  const syncSourceLabel = socketConnected
    ? "Socket.IO real-time (stub)"
    : isPolling
      ? "Fallback polling REST (menyinkronkan...)"
      : `Fallback polling REST (#${pollCount})`;

  return (
    <section
      className="station-timer-card"
      aria-label={`Timer sisa waktu Station ${stationNumber} dari ${totalStations}`}
    >
      <div className="station-timer-header">
        <span className="station-sequence-label">
          STATION {stationNumber} / {totalStations}
        </span>
        <span className="status-badge status-badge--pending">
          {socketConnected ? "Socket.IO (Stub)" : "Polling REST"}
        </span>
      </div>

      <ServerCountdownTimer
        label="Sisa Waktu Station Aktif"
        remainingSeconds={remainingSeconds}
        totalSeconds={durationSeconds}
        urgency={urgency}
        isLocked={isLocked}
        lastSyncedAt={lastSyncedAt}
        syncSourceLabel={syncSourceLabel}
        variant="panel"
      />

      <div className="exam-total-timer-row">
        <div>
          <span className="station-detail-label">Estimasi Sisa Total Ujian</span>
          <div className="exam-total-timer-value">{formatSecondsToClock(totalExamRemainingSec)}</div>
        </div>
        <div className="exam-total-timer-right">
          <span className="station-detail-label">Station Tersisa</span>
          <div className="station-detail-value">{remainingUpcomingStations} station berikutnya</div>
        </div>
      </div>

      <div className="station-timer-footer">
        {onToggleSocketMode && (
          <button type="button" className="stub-btn" onClick={onToggleSocketMode}>
            {socketConnected ? "Uji Putus Socket" : "Aktifkan Socket (Stub)"}
          </button>
        )}
        {onManualSync && !isLocked && (
          <button
            type="button"
            className="stub-btn"
            disabled={isPolling}
            onClick={onManualSync}
          >
            {isPolling ? "Menyinkronkan..." : "Sinkronkan"}
          </button>
        )}
      </div>
    </section>
  );
}
