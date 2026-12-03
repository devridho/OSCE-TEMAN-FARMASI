import React, { useEffect, useRef, useState } from "react";
import { formatSecondsToClock } from "../../hooks/useServerCountdown";
import ServerCountdownTimer from "../common/ServerCountdownTimer";

/**
 * Penampil sisa waktu khusus halaman simulasi station.
 * Menampilkan hitung mundur server, peringatan ambang waktu (2 menit & 30 detik),
 * status kanal sinkronisasi (Socket.IO / Fallback Polling REST), dan tombol sinkron manual.
 */
export default function StationTimerPanel({
  stationNumber,
  totalStations = 10,
  remainingSeconds = 0,
  totalSeconds = 600,
  urgency = "normal",
  isLocked = false,
  lastSyncedAt = null,
  isPolling = false,
  pollCount = 0,
  socketConnected = false,
  onManualSync,
}) {
  const [milestoneAlert, setMilestoneAlert] = useState("");
  const announcedRef = useRef({ twoMin: false, thirtySec: false, expired: false });

  useEffect(() => {
    // Reset penanda pengumuman jika berpindah station atau timer direset di atas 2 menit
    if (remainingSeconds > 120) {
      announcedRef.current = { twoMin: false, thirtySec: false, expired: false };
      setMilestoneAlert("");
    }
  }, [stationNumber, remainingSeconds]);

  useEffect(() => {
    if (isLocked || remainingSeconds === 0) {
      if (!announcedRef.current.expired) {
        announcedRef.current.expired = true;
        setMilestoneAlert("Waktu station berakhir. Sesi dikunci oleh server.");
      }
      return;
    }

    if (remainingSeconds <= 30 && !announcedRef.current.thirtySec) {
      announcedRef.current.thirtySec = true;
      setMilestoneAlert("Perhatian: sisa waktu kurang dari 30 detik.");
      return;
    }

    if (remainingSeconds <= 120 && remainingSeconds > 30 && !announcedRef.current.twoMin) {
      announcedRef.current.twoMin = true;
      setMilestoneAlert("Perhatian: sisa waktu kurang dari 2 menit.");
    }
  }, [remainingSeconds, isLocked]);

  const syncSourceLabel = socketConnected
    ? "Socket.IO real-time (stub)"
    : isPolling
      ? "Fallback polling REST (menyinkronkan...)"
      : `Fallback polling REST (#${pollCount})`;

  return (
    <section
      className="station-timer-card"
      aria-label={`Penampil sisa waktu Station ${stationNumber}`}
    >
      <div className="station-timer-header">
        <span className="station-sequence-label">
          TIMER STATION {stationNumber}/{totalStations}
        </span>
        <span className="participant-id">
          Durasi {formatSecondsToClock(totalSeconds)}
        </span>
      </div>

      <ServerCountdownTimer
        label="Sisa Waktu Station"
        remainingSeconds={remainingSeconds}
        totalSeconds={totalSeconds}
        urgency={urgency}
        isLocked={isLocked}
        lastSyncedAt={lastSyncedAt}
        syncSourceLabel={syncSourceLabel}
        variant="panel"
      />

      {milestoneAlert && (
        <div
          className={`station-timer-alert ${
            isLocked || urgency === "critical"
              ? "station-timer-alert--critical"
              : "station-timer-alert--warning"
          }`}
          role="status"
          aria-live="polite"
        >
          {milestoneAlert}
        </div>
      )}

      <div className="station-timer-footer">
        <span className="station-timer-channel">
          {socketConnected ? "Real-time aktif" : "Fallback REST aktif"}
        </span>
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
