import React, { useEffect, useMemo, useState } from "react";

const VERDICT_META = {
  LULUS: { label: "Lulus", className: "status-badge--locked" },
  TIDAK_LULUS: { label: "Tidak Lulus", className: "status-badge--expired" },
  PROSES: { label: "Dalam Proses", className: "status-badge--running" },
};

const ATTEMPT_STATUS_META = {
  DINILAI: { label: "Dinilai", className: "status-badge--locked" },
  TERKUNCI: { label: "Menunggu Nilai", className: "status-badge--pending" },
  BERJALAN: { label: "Berjalan", className: "status-badge--running" },
  BELUM: { label: "Belum Dikerjakan", className: "status-badge--scheduled" },
};

function formatDateTime(iso) {
  if (!iso) return "-";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return "-";
  }
}

/**
 * Rekap per peserta (data tiruan): daftar peserta dengan pencarian & filter kelulusan,
 * lalu kartu rincian nilai 10 station, catatan penilai, station terkuat/terlemah.
 */
export default function ParticipantResultRecap({
  rows = [], // peserta + summary dari summarizeParticipant
  stations = [],
  passingScore = 70,
  focusParticipantId = "",
  onOpenGrade,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [verdictFilter, setVerdictFilter] = useState("ALL");
  const [selectedId, setSelectedId] = useState(focusParticipantId || rows[0]?.examParticipantId || "");

  useEffect(() => {
    if (focusParticipantId) setSelectedId(focusParticipantId);
  }, [focusParticipantId]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      if (verdictFilter !== "ALL" && row.summary.verdict !== verdictFilter) return false;
      if (q && !row.nama.toLowerCase().includes(q) && !row.nomorPeserta.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [rows, searchQuery, verdictFilter]);

  const selected =
    filteredRows.find((row) => row.examParticipantId === selectedId) || filteredRows[0] || null;

  const detail = useMemo(() => {
    if (!selected) return null;
    const items = stations.map((st) => ({
      station: st,
      attempt: selected.attempts.find((a) => a.stationId === st.id),
    }));
    const graded = items.filter((it) => it.attempt?.status === "DINILAI" && it.attempt.nilai !== null);
    const sorted = [...graded].sort((a, b) => b.attempt.nilai - a.attempt.nilai);
    return {
      items,
      best: sorted[0] || null,
      worst: sorted.length > 1 ? sorted[sorted.length - 1] : null,
      below: graded.filter((it) => it.attempt.nilai < passingScore).length,
    };
  }, [selected, stations, passingScore]);

  const counts = useMemo(
    () => ({
      ALL: rows.length,
      LULUS: rows.filter((r) => r.summary.verdict === "LULUS").length,
      TIDAK_LULUS: rows.filter((r) => r.summary.verdict === "TIDAK_LULUS").length,
      PROSES: rows.filter((r) => r.summary.verdict === "PROSES").length,
    }),
    [rows]
  );

  return (
    <section className="admin-split-grid" aria-label="Rekap hasil per peserta">
      <div className="admin-exam-list-card">
        <div className="admin-card-head">
          <h2>Peserta Sesi</h2>
          <span className="participant-id">
            {filteredRows.length}/{rows.length}
          </span>
        </div>
        <div className="admin-filter-stack">
          <div className="admin-search-row">
            <label className="monitor-search-field">
              <span className="sr-only">Cari peserta</span>
              <input
                type="search"
                className="monitor-search-input"
                placeholder="Cari nama atau nomor peserta..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </label>
          </div>
          <div className="feedback-filter-row" role="group" aria-label="Filter kelulusan">
            {[
              { key: "ALL", label: "Semua" },
              { key: "LULUS", label: "Lulus" },
              { key: "TIDAK_LULUS", label: "Tidak Lulus" },
              { key: "PROSES", label: "Proses" },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                className={`stub-btn ${verdictFilter === item.key ? "stub-btn--active" : ""}`}
                aria-pressed={verdictFilter === item.key}
                onClick={() => setVerdictFilter(item.key)}
              >
                {item.label} ({counts[item.key]})
              </button>
            ))}
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="admin-empty-filter-box" role="status">
            <strong>Tidak ada peserta yang cocok</strong>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setSearchQuery("");
                setVerdictFilter("ALL");
              }}
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <ul className="admin-exam-list">
            {filteredRows.map((row) => {
              const isSelected = selected?.examParticipantId === row.examParticipantId;
              const verdict = VERDICT_META[row.summary.verdict];
              return (
                <li key={row.examParticipantId}>
                  <button
                    type="button"
                    className={`admin-exam-row ${isSelected ? "admin-exam-row--selected" : ""}`}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedId(row.examParticipantId)}
                  >
                    <div className="admin-exam-row-top">
                      <strong>{row.nama}</strong>
                      <span className={`status-badge ${verdict.className}`}>{verdict.label}</span>
                    </div>
                    <div className="admin-exam-row-meta">
                      <span className="participant-id">{row.nomorPeserta}</span>
                      <span>Rata-rata {row.summary.average ?? "-"}</span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {selected && detail ? (
        <div className="schedule-section" aria-label={`Rekap ${selected.nama}`}>
          <div className="schedule-header">
            <div>
              <span className="station-sequence-label">REKAP PER PESERTA</span>
              <h2>{selected.nama}</h2>
              <p className="station-cell-desc">
                {selected.nomorPeserta} · {selected.email}
              </p>
            </div>
            <span className={`status-badge ${VERDICT_META[selected.summary.verdict].className}`}>
              {VERDICT_META[selected.summary.verdict].label}
            </span>
          </div>

          <dl className="admin-session-kpi-grid">
            <div className="station-detail-item">
              <dt className="station-detail-label">Rata-rata Nilai</dt>
              <dd className="station-detail-value participant-id" style={{ margin: 0 }}>
                {selected.summary.average ?? "-"}
              </dd>
            </div>
            <div className="station-detail-item">
              <dt className="station-detail-label">Station Lulus Ambang</dt>
              <dd className="station-detail-value participant-id" style={{ margin: 0 }}>
                {selected.summary.passedStations}/{selected.summary.gradedCount} dinilai
              </dd>
            </div>
            <div className="station-detail-item">
              <dt className="station-detail-label">Kelengkapan Penilaian</dt>
              <dd className="station-detail-value participant-id" style={{ margin: 0 }}>
                {selected.summary.gradedCount}/{stations.length} station
              </dd>
            </div>
          </dl>

          {(detail.best || detail.worst || detail.below > 0) && (
            <div className="admin-info-strip participant-recap-highlights">
              {detail.best && (
                <span>
                  Terkuat: S{String(detail.best.station.urutan).padStart(2, "0")} ({detail.best.attempt.nilai})
                </span>
              )}
              {detail.worst && (
                <span>
                  Terlemah: S{String(detail.worst.station.urutan).padStart(2, "0")} ({detail.worst.attempt.nilai})
                </span>
              )}
              <span>Di bawah ambang {passingScore}: {detail.below} station</span>
            </div>
          )}

          <div className="schedule-table-wrap">
            <table className="schedule-table">
              <thead>
                <tr>
                  <th scope="col">Station</th>
                  <th scope="col">Nilai</th>
                  <th scope="col">Status</th>
                  <th scope="col">Catatan &amp; Penilai</th>
                </tr>
              </thead>
              <tbody>
                {detail.items.map(({ station, attempt }) => {
                  const meta = ATTEMPT_STATUS_META[attempt?.status] || ATTEMPT_STATUS_META.BELUM;
                  const canGrade = attempt && (attempt.status === "TERKUNCI" || attempt.status === "DINILAI");
                  return (
                    <tr key={station.id}>
                      <td>
                        <div className="rotation-num">S{String(station.urutan).padStart(2, "0")}</div>
                        <div className="station-cell-desc">{station.nama}</div>
                      </td>
                      <td>
                        {attempt?.status === "DINILAI" ? (
                          <span
                            className={`result-score ${attempt.nilai < passingScore ? "result-score--below" : ""}`}
                          >
                            {attempt.nilai}
                          </span>
                        ) : (
                          <span className="station-cell-desc">—</span>
                        )}
                      </td>
                      <td>
                        <span className={`status-badge ${meta.className}`}>{meta.label}</span>
                      </td>
                      <td>
                        {attempt?.status === "DINILAI" ? (
                          <>
                            <div className="station-cell-desc">{attempt.catatan || "Tanpa catatan"}</div>
                            <div className="station-cell-desc">
                              {attempt.dinilaiOleh} · {formatDateTime(attempt.dinilaiAt)}
                            </div>
                          </>
                        ) : (
                          <span className="station-cell-desc">-</span>
                        )}
                        {canGrade && onOpenGrade && (
                          <button
                            type="button"
                            className="stub-btn participant-recap-grade-btn"
                            onClick={() => onOpenGrade(selected, station, attempt)}
                          >
                            {attempt.status === "DINILAI" ? "Revisi" : "Beri Nilai"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="state-panel">
          <span className="status-badge status-badge--pending">Tidak Ada Pilihan</span>
          <h2>Pilih peserta untuk melihat rekap</h2>
        </div>
      )}
    </section>
  );
}
