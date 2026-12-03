import React from "react";
import { formatSecondsToClock } from "../../hooks/useServerCountdown";
import ServerCountdownTimer from "../common/ServerCountdownTimer";
import EnterStationButton from "./EnterStationButton";

function formatServerTime(isoDate) {
  if (!isoDate) return "Belum dimulai";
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

export default function ActiveStationCard({
  attempt,
  totalStations = 10,
  durationSeconds = 600,
  remainingSeconds = 0,
  urgency = "normal",
  isExpired = false,
  lastSyncedAt = null,
  syncSourceLabel = "",
  enterStatus = "idle", // idle | loading | entered | error
  enterNotice = "",
  enterError = "",
  onEnterStation,
}) {
  if (!attempt || !attempt.station) {
    return null;
  }

  const isLocked = isExpired || attempt.status === "TERKUNCI" || attempt.status === "DINILAI";
  const isAlreadyStarted = attempt.status === "BERJALAN" && Boolean(attempt.mulaiAt);

  const statusBadge = isLocked
    ? { label: "Waktu Habis (Terkunci)", className: "status-badge--expired" }
    : isAlreadyStarted
      ? { label: "Station Aktif", className: "status-badge--running" }
      : { label: "Siap Dimulai", className: "status-badge--scheduled" };

  const resolvedButtonStatus = isLocked
    ? "locked"
    : enterStatus === "loading"
      ? "loading"
      : enterStatus === "error"
        ? "error"
        : enterStatus === "entered"
          ? "entered"
          : isAlreadyStarted
            ? "active"
            : "ready";

  return (
    <article
      className={`active-station-card ${isLocked ? "active-station-card--locked" : ""}`}
      aria-label={`Kartu station aktif: Station ${attempt.urutanRotasi} dari ${totalStations}`}
    >
      <div className="active-station-info">
        <div className="active-station-top">
          <span className="station-sequence-label">
            STATION {attempt.urutanRotasi} DARI {totalStations}
          </span>
          <span className={`status-badge ${statusBadge.className}`}>{statusBadge.label}</span>
        </div>

        <h2 className="active-station-title">{attempt.station.nama}</h2>
        <p className="active-station-desc">{attempt.station.deskripsi}</p>

        <dl className="station-detail-list">
          <div className="station-detail-item">
            <dt className="station-detail-label">Durasi Station</dt>
            <dd className="station-detail-value" style={{ margin: 0 }}>
              {formatSecondsToClock(durationSeconds)} ({Math.round(durationSeconds / 60)} menit)
            </dd>
          </div>
          <div className="station-detail-item">
            <dt className="station-detail-label">Mulai Tercatat (Server)</dt>
            <dd className="station-detail-value" style={{ margin: 0 }}>
              {formatServerTime(attempt.mulaiAt)}
            </dd>
          </div>
          <div className="station-detail-item">
            <dt className="station-detail-label">Versi Skenario 3D</dt>
            <dd className="station-detail-value" style={{ margin: 0 }}>
              v{attempt.station.versiSkenario || "1.0.0"}
            </dd>
          </div>
        </dl>

        <div className="active-station-cta-row">
          <EnterStationButton
            status={resolvedButtonStatus}
            stationNumber={attempt.urutanRotasi}
            statusHint={enterStatus === "error" ? enterError : ""}
            onClick={() => onEnterStation?.(attempt)}
          />
        </div>

        {isLocked && (
          <div className="inline-feedback inline-feedback--locked" role="status">
            Waktu station ini telah habis. Server mengunci station dan menyiapkan rotasi ke station
            berikutnya.
          </div>
        )}

        {enterNotice && !isLocked && (
          <div className="inline-feedback" role="status">
            {enterNotice}
          </div>
        )}
      </div>

      <ServerCountdownTimer
        label="Sisa Waktu Resmi Server"
        remainingSeconds={remainingSeconds}
        totalSeconds={durationSeconds}
        urgency={urgency}
        isLocked={isLocked}
        lastSyncedAt={lastSyncedAt}
        syncSourceLabel={syncSourceLabel}
        variant="panel"
      />
    </article>
  );
}
