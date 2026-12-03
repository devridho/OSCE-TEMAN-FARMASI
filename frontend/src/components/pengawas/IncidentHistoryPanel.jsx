import React, { useMemo } from "react";

function formatIncidentDateTime(isoDate) {
  if (!isoDate) return "-";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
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
 * Riwayat insiden sesi yang dapat difilter berdasarkan peserta dan nomor station.
 */
export default function IncidentHistoryPanel({
  participants = [],
  participantFilter = "ALL",
  stationFilter = "ALL",
  onParticipantFilterChange,
  onStationFilterChange,
  onResetFilters,
}) {
  const allIncidents = useMemo(() => {
    const flattened = [];
    participants.forEach((p) => {
      (p.incidents || []).forEach((inc) => {
        flattened.push({
          ...inc,
          participantId: p.participantId,
          participantName: p.nama,
          nomorPeserta: p.nomorPeserta,
        });
      });
    });
    return flattened.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [participants]);

  const filteredIncidents = useMemo(() => {
    return allIncidents.filter((inc) => {
      if (participantFilter !== "ALL" && inc.participantId !== participantFilter) {
        return false;
      }
      if (stationFilter !== "ALL" && String(inc.stationIndex ?? 0) !== stationFilter) {
        return false;
      }
      return true;
    });
  }, [allIncidents, participantFilter, stationFilter]);

  const hasFilter = participantFilter !== "ALL" || stationFilter !== "ALL";

  return (
    <section
      className="schedule-section"
      aria-label="Riwayat insiden sesi ujian"
      id="riwayat-insiden"
    >
      <div className="schedule-header">
        <div>
          <h2>Riwayat Insiden Sesi</h2>
          <p className="station-cell-desc">
            Menampilkan {filteredIncidents.length} dari {allIncidents.length} catatan insiden.
          </p>
        </div>

        <div className="incident-filter-controls">
          <label className="stub-select-wrap">
            <span>Peserta:</span>
            <select
              aria-label="Filter riwayat insiden berdasarkan peserta"
              className="stub-select"
              value={participantFilter}
              onChange={(e) => onParticipantFilterChange?.(e.target.value)}
            >
              <option value="ALL">Semua Peserta</option>
              {participants.map((p) => (
                <option key={p.participantId} value={p.participantId}>
                  {p.nomorPeserta} - {p.nama}
                </option>
              ))}
            </select>
          </label>

          <label className="stub-select-wrap">
            <span>Station:</span>
            <select
              aria-label="Filter riwayat insiden berdasarkan station"
              className="stub-select"
              value={stationFilter}
              onChange={(e) => onStationFilterChange?.(e.target.value)}
            >
              <option value="ALL">Semua Station</option>
              <option value="0">Pra-Station (#0)</option>
              {Array.from({ length: 10 }, (_, idx) => idx + 1).map((num) => (
                <option key={num} value={String(num)}>
                  Station #{num}
                </option>
              ))}
            </select>
          </label>

          {hasFilter && (
            <button type="button" className="stub-btn" onClick={onResetFilters}>
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {allIncidents.length === 0 ? (
        <div className="state-panel" style={{ border: "none", borderRadius: 0 }}>
          <h3>Belum ada insiden tercatat pada sesi ini</h3>
          <p>
            Gunakan tombol <strong>Catat Insiden</strong> pada baris peserta di atas apabila terjadi
            kendala teknis atau catatan pengawasan.
          </p>
        </div>
      ) : filteredIncidents.length === 0 ? (
        <div className="state-panel" style={{ border: "none", borderRadius: 0 }}>
          <h3>Tidak ada insiden untuk filter yang dipilih</h3>
          <p>Ubah pilihan peserta atau station untuk melihat catatan insiden lainnya.</p>
          <button type="button" className="btn btn-secondary" onClick={onResetFilters}>
            Tampilkan Semua Insiden
          </button>
        </div>
      ) : (
        <ul className="incident-history-list">
          {filteredIncidents.map((inc) => (
            <li key={inc.id} className="incident-history-item">
              <div className="incident-history-top">
                <div className="incident-history-identity">
                  <strong>{inc.participantName}</strong>
                  <span className="participant-id">{inc.nomorPeserta}</span>
                  <span className="status-badge status-badge--scheduled">
                    {inc.stationIndex > 0 ? `Station #${inc.stationIndex}` : "Pra-Station"}
                  </span>
                </div>
                <span className="participant-id">{formatIncidentDateTime(inc.createdAt)} WIB</span>
              </div>
              <p className="incident-history-note">{inc.catatan}</p>
              <div className="incident-history-foot">
                <span>Dicatat oleh: {inc.reportedBy}</span>
                <span className="participant-id">Attempt: {inc.attemptId}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
