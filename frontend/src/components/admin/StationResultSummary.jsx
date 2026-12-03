import React, { useMemo, useState } from "react";

const SORT_OPTIONS = [
  { key: "urutan", label: "Urutan Station" },
  { key: "lowest", label: "Rata-rata Terendah" },
  { key: "highest", label: "Rata-rata Tertinggi" },
];

/**
 * Ringkasan per station (data tiruan): kartu rata-rata, rentang nilai, tingkat lulus ambang,
 * dan status penilaian tiap station, dengan penanda station yang perlu perhatian.
 * `stationSummaries` = stations + hasil summarizeStation.
 */
export default function StationResultSummary({ stationSummaries = [], passingScore = 70, participantCount = 0 }) {
  const [sortKey, setSortKey] = useState("urutan");

  const sorted = useMemo(() => {
    const list = [...stationSummaries];
    const avg = (st) => (st.average === null ? Number.POSITIVE_INFINITY : st.average);
    if (sortKey === "lowest") list.sort((a, b) => avg(a) - avg(b));
    if (sortKey === "highest")
      list.sort((a, b) => (b.average ?? Number.NEGATIVE_INFINITY) - (a.average ?? Number.NEGATIVE_INFINITY));
    if (sortKey === "urutan") list.sort((a, b) => a.urutan - b.urutan);
    return list;
  }, [stationSummaries, sortKey]);

  const attentionCount = stationSummaries.filter(
    (st) => st.average !== null && (st.average < passingScore || st.passRate < 60)
  ).length;

  return (
    <section className="schedule-section" aria-label="Ringkasan hasil per station">
      <div className="schedule-header">
        <div>
          <span className="station-sequence-label">RINGKASAN PER STATION</span>
          <h2>Kinerja {stationSummaries.length} Station</h2>
          <p className="station-cell-desc">
            {participantCount} peserta · ambang lulus {passingScore} ·{" "}
            {attentionCount > 0
              ? `${attentionCount} station perlu perhatian (rata-rata < ambang atau lulus < 60%)`
              : "tidak ada station yang perlu perhatian khusus"}
          </p>
        </div>
        <label className="form-field result-sort-picker">
          <span className="form-label">Urutkan</span>
          <select className="form-input" value={sortKey} onChange={(e) => setSortKey(e.target.value)}>
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <ul className="station-summary-grid">
        {sorted.map((st) => {
          const needsAttention = st.average !== null && (st.average < passingScore || st.passRate < 60);
          return (
            <li
              key={st.id}
              className={`station-summary-card ${needsAttention ? "station-summary-card--attention" : ""}`}
            >
              <div className="session-station-card-top">
                <span className="station-sequence-label">STATION {String(st.urutan).padStart(2, "0")}</span>
                {needsAttention && <span className="status-badge status-badge--expired">Perlu Perhatian</span>}
              </div>
              <strong className="station-cell-title">{st.nama}</strong>

              <div className="station-summary-avg">
                <span className={`result-score ${st.average !== null && st.average < passingScore ? "result-score--below" : ""}`}>
                  {st.average ?? "-"}
                </span>
                <span className="station-cell-desc">
                  rata-rata · rentang {st.min ?? "-"}–{st.max ?? "-"}
                </span>
              </div>

              <div
                className="readiness-meter-track"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={st.passRate ?? 0}
                aria-label={`Station ${st.urutan}: ${st.passRate ?? 0} persen lulus ambang`}
              >
                <div
                  className={`readiness-meter-fill ${needsAttention ? "" : "readiness-meter-fill--ready"}`}
                  style={{ width: `${st.passRate ?? 0}%` }}
                />
              </div>
              <span className="station-cell-desc">
                {st.passRate === null ? "Belum ada nilai" : `${st.passRate}% lulus ambang`} ·{" "}
                {st.belowPassing} di bawah ambang
              </span>

              <dl className="station-summary-counts">
                <div>
                  <dt>Dinilai</dt>
                  <dd>{st.gradedCount}</dd>
                </div>
                <div>
                  <dt>Menunggu</dt>
                  <dd>{st.pendingGrade}</dd>
                </div>
                <div>
                  <dt>Belum</dt>
                  <dd>{st.notStarted}</dd>
                </div>
              </dl>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
