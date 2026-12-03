import React, { useMemo, useState } from "react";

const FILTER_TABS = [
  { id: "ALL", label: "Semua" },
  { id: "VALID", label: "Sah" },
  { id: "QUEUED", label: "Antrean" },
  { id: "REJECTED", label: "Ditolak" },
];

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

function resolveFeedbackTone(latest) {
  if (!latest) return "neutral";
  if (latest.deliveryStatus === "rejected" || latest.isValid === false) return "error";
  if (latest.deliveryStatus === "queued") return "warning";
  if (latest.deliveryStatus === "confirmed" && latest.isValid) return "success";
  return "neutral";
}

function getEntryBadge(entry) {
  if (entry.deliveryStatus === "sending") {
    return { label: "Mengirim...", className: "status-badge--pending" };
  }
  if (entry.deliveryStatus === "queued") {
    return { label: "Menunggu Kirim", className: "status-badge--scheduled" };
  }
  if (entry.deliveryStatus === "rejected" || entry.isValid === false) {
    return { label: "Ditolak", className: "status-badge--expired" };
  }
  if (entry.deduplicated) {
    return { label: "Duplikat Dicegah", className: "status-badge--pending" };
  }
  return { label: "Sah", className: "status-badge--locked" };
}

/**
 * Panel umpan balik validasi server dan riwayat tindakan terfilter untuk peserta
 * di halaman simulasi station.
 */
export default function ActionFeedbackHistoryPanel({
  entries = [],
  availableActions = [],
}) {
  const [activeFilter, setActiveFilter] = useState("ALL");

  const latestEntry = entries[0] || null;
  const feedbackTone = resolveFeedbackTone(latestEntry);

  const counts = useMemo(() => {
    const valid = entries.filter((e) => e.deliveryStatus === "confirmed" && e.isValid).length;
    const queued = entries.filter((e) => e.deliveryStatus === "queued").length;
    const rejected = entries.filter(
      (e) => e.deliveryStatus === "rejected" || e.isValid === false
    ).length;
    return { ALL: entries.length, VALID: valid, QUEUED: queued, REJECTED: rejected };
  }, [entries]);

  const distinctCompletedTypes = useMemo(() => {
    const set = new Set();
    entries.forEach((entry) => {
      if (entry.deliveryStatus === "confirmed" && entry.isValid) {
        set.add(entry.tipeAksi);
      }
    });
    return set;
  }, [entries]);

  const filteredEntries = useMemo(() => {
    if (activeFilter === "VALID") {
      return entries.filter((e) => e.deliveryStatus === "confirmed" && e.isValid);
    }
    if (activeFilter === "QUEUED") {
      return entries.filter((e) => e.deliveryStatus === "queued");
    }
    if (activeFilter === "REJECTED") {
      return entries.filter((e) => e.deliveryStatus === "rejected" || e.isValid === false);
    }
    return entries;
  }, [entries, activeFilter]);

  return (
    <section
      className="feedback-history-card"
      aria-label="Umpan balik validasi dan riwayat tindakan"
    >
      <div className="action-log-header">
        <div>
          <h2>Umpan Balik &amp; Riwayat Tindakan</h2>
          {availableActions.length > 0 && (
            <p className="action-queue-summary">
              Cakupan tindakan unik tercatat:{" "}
              <strong>
                {distinctCompletedTypes.size} dari {availableActions.length}
              </strong>
            </p>
          )}
        </div>
      </div>

      {/* Ringkasan umpan balik validasi server terbaru */}
      <div
        className={`feedback-latest-box feedback-latest-box--${feedbackTone}`}
        role="status"
        aria-live="polite"
      >
        {latestEntry ? (
          <>
            <div className="feedback-latest-top">
              <strong>{latestEntry.label}</strong>
              <span className="participant-id">
                {formatClock(latestEntry.serverTimestamp || latestEntry.clientTimestamp)}
              </span>
            </div>
            <p>{latestEntry.reason}</p>
          </>
        ) : (
          <p>
            Umpan balik validasi dari backend akan muncul di sini setiap kali Anda melakukan
            tindakan di dalam simulasi.
          </p>
        )}
      </div>

      {/* Filter riwayat tindakan */}
      <div className="feedback-filter-row" role="tablist" aria-label="Filter riwayat tindakan">
        {FILTER_TABS.map((tab) => {
          const isSelected = activeFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={`stub-btn ${isSelected ? "stub-btn--active" : ""}`}
              onClick={() => setActiveFilter(tab.id)}
            >
              {tab.label} ({counts[tab.id]})
            </button>
          );
        })}
      </div>

      {filteredEntries.length === 0 ? (
        <p className="action-log-empty">
          {entries.length === 0
            ? "Belum ada riwayat tindakan untuk station ini."
            : "Tidak ada tindakan pada kategori filter ini."}
        </p>
      ) : (
        <ol className="feedback-history-list">
          {filteredEntries.map((entry, idx) => {
            const badge = getEntryBadge(entry);
            return (
              <li key={entry.idempotencyKey} className="feedback-history-item">
                <div className="feedback-history-row">
                  <span className="rotation-num">#{filteredEntries.length - idx}</span>
                  <div className="feedback-history-content">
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
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
