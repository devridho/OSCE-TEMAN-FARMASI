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
    return "--:--:--";
  }
}

function getStatusBadge(entry) {
  if (entry.deliveryStatus === "sending") {
    return { label: "Mengirim...", className: "status-badge--pending" };
  }
  if (entry.deliveryStatus === "queued") {
    return { label: "Dalam Antrean", className: "status-badge--scheduled" };
  }
  if (entry.deliveryStatus === "rejected" || entry.isValid === false) {
    return { label: "Ditolak Server", className: "status-badge--expired" };
  }
  if (entry.deduplicated) {
    return { label: "Duplikat Dicegah", className: "status-badge--pending" };
  }
  return { label: "Tercatat Sah", className: "status-badge--locked" };
}

/**
 * Panel antrean & riwayat pengiriman tindakan peserta ke backend REST API (stub).
 * Mendukung simulasi jaringan putus, penyimpanan antrean sementara, dan kirim ulang idempoten.
 */
export default function InteractiveActionQueuePanel({
  entries = [],
  isStationLocked = false,
  simulateOffline = false,
  isFlushing = false,
  onToggleOffline,
  onFlushQueue,
  onRetryEntry,
}) {
  const validCount = entries.filter(
    (e) => e.deliveryStatus === "confirmed" && e.isValid
  ).length;
  const queuedCount = entries.filter((e) => e.deliveryStatus === "queued").length;
  const rejectedCount = entries.filter(
    (e) => e.deliveryStatus === "rejected" || e.isValid === false
  ).length;

  return (
    <section className="action-log-card" aria-label="Panel antrean dan catatan tindakan peserta">
      <div className="action-log-header">
        <div>
          <h2>Antrean &amp; Catatan Aksi</h2>
          <p className="action-queue-summary">
            Sah: <strong>{validCount}</strong> | Antrean: <strong>{queuedCount}</strong> | Ditolak:{" "}
            <strong>{rejectedCount}</strong>
          </p>
        </div>
        <span className="participant-id">{entries.length} total</span>
      </div>

      <div className="action-queue-controls">
        <button
          type="button"
          className={`stub-btn ${simulateOffline ? "stub-btn--active" : ""}`}
          aria-pressed={simulateOffline}
          disabled={isStationLocked}
          onClick={onToggleOffline}
        >
          {simulateOffline ? "Jaringan: Putus (Antrean)" : "Jaringan: Normal"}
        </button>

        {queuedCount > 0 && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={isStationLocked || isFlushing || simulateOffline}
            onClick={onFlushQueue}
          >
            {isStationLocked
              ? "Pengiriman Ditutup (Terkunci)"
              : isFlushing
                ? "Mengirim..."
                : `Kirim Ulang (${queuedCount})`}
          </button>
        )}
      </div>

      {isStationLocked && (
        <div className="inline-feedback inline-feedback--locked" role="status">
          Station terkunci. Pengiriman aksi baru maupun kirim ulang antrean telah dinonaktifkan.
        </div>
      )}

      {!isStationLocked && simulateOffline && (
        <div className="action-queue-offline-note" role="status">
          Mode jaringan putus aktif. Aksi baru ditampung di antrean lokal dengan{" "}
          <code>idempotencyKey</code> sampai koneksi pulih.
        </div>
      )}

      {entries.length === 0 ? (
        <p className="action-log-empty">
          Belum ada tindakan tercatat pada station ini. Pilih tindakan klinis di area simulasi 3D
          untuk mengirim aksi ke antrean REST.
        </p>
      ) : (
        <ul className="action-log-list">
          {entries.map((entry) => {
            const badge = getStatusBadge(entry);
            return (
              <li key={entry.idempotencyKey} className="action-log-item">
                <div className="action-log-item-top">
                  <strong>{entry.label}</strong>
                  <span className={`status-badge ${badge.className}`}>{badge.label}</span>
                </div>

                <div className="action-log-item-meta">
                  <span>{entry.reason}</span>
                  <span className="participant-id">
                    {formatClock(entry.serverTimestamp || entry.clientTimestamp)}
                  </span>
                </div>

                <div className="action-log-item-foot">
                  <span className="action-key-code" title={entry.idempotencyKey}>
                    key: {entry.idempotencyKey.slice(-12)}
                  </span>
                  {entry.deliveryStatus === "queued" && onRetryEntry && (
                    <button
                      type="button"
                      className="stub-btn"
                      disabled={isStationLocked || simulateOffline}
                      onClick={() => onRetryEntry(entry.idempotencyKey)}
                    >
                      {isStationLocked ? "Terkunci" : "Kirim Ulang"}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
