import React, { useMemo } from "react";
import { Link } from "react-router-dom";

const PROGRESS_STATUS_META = {
  TERDAFTAR: { label: "Belum Mulai", className: "status-badge--pending" },
  SEDANG_UJIAN: { label: "Sedang Ujian", className: "status-badge--running" },
  SELESAI: { label: "Selesai", className: "status-badge--locked" },
};

/** Jumlah station yang sudah dilewati peserta, memperhitungkan rotasi dari station awalnya. */
function countCompletedStations(participant, totalStations) {
  if (participant.status === "SELESAI") return totalStations;
  if (participant.status !== "SEDANG_UJIAN" || !participant.stationAktifIndex) return 0;
  const start = participant.urutanMulaiStation || 1;
  return (participant.stationAktifIndex - start + totalStations) % totalStations;
}

/**
 * Tampilan station peserta & papan pantau ringkas di panel admin sesi (data tiruan):
 * grid sebaran peserta per station, progres rotasi tiap peserta, dan tautan ke papan pantau pengawas.
 */
export default function SessionStationBoard({ session, totalStations = 10 }) {
  const participants = session?.participants || [];

  const stations = useMemo(
    () =>
      Array.from({ length: totalStations }, (_, idx) => {
        const nomor = idx + 1;
        return {
          nomor,
          active: participants.filter(
            (p) => p.status === "SEDANG_UJIAN" && p.stationAktifIndex === nomor
          ),
          startingHere: participants.filter((p) => p.urutanMulaiStation === nomor).length,
        };
      }),
    [participants, totalStations]
  );

  const progressRows = useMemo(
    () =>
      participants.map((p) => {
        const completed = countCompletedStations(p, totalStations);
        return {
          ...p,
          completed,
          percent: Math.round((completed / totalStations) * 100),
        };
      }),
    [participants, totalStations]
  );

  const summary = useMemo(() => {
    const totalCompleted = progressRows.reduce((sum, row) => sum + row.completed, 0);
    const capacity = participants.length * totalStations;
    return {
      notStarted: participants.filter((p) => p.status === "TERDAFTAR").length,
      running: participants.filter((p) => p.status === "SEDANG_UJIAN").length,
      finished: participants.filter((p) => p.status === "SELESAI").length,
      overallPercent: capacity > 0 ? Math.round((totalCompleted / capacity) * 100) : 0,
    };
  }, [progressRows, participants, totalStations]);

  if (!session) return null;

  return (
    <section className="participant-panel" aria-label="Station peserta dan papan pantau sesi">
      <div className="participant-panel-head">
        <div className="participant-panel-quota">
          <div className="readiness-title-row">
            <h3>Progres Rotasi Sesi</h3>
            <span className="status-badge status-badge--scheduled">{summary.overallPercent}% station dilalui</span>
          </div>
          <div
            className="readiness-meter-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={summary.overallPercent}
            aria-label={`Progres rotasi sesi ${summary.overallPercent} persen`}
          >
            <div
              className="readiness-meter-fill readiness-meter-fill--ready"
              style={{ width: `${summary.overallPercent}%` }}
            />
          </div>
          <span className="station-cell-desc">
            Belum mulai {summary.notStarted} · Sedang ujian {summary.running} · Selesai{" "}
            {summary.finished}
          </span>
        </div>
        <div className="waiting-actions-row">
          <Link className="btn btn-secondary btn-sm" to="/pengawas/pantau">
            Buka Papan Pantau Pengawas
          </Link>
          <Link className="btn btn-secondary btn-sm" to="/peserta/dashboard">
            Pratinjau Tampilan Peserta
          </Link>
        </div>
      </div>

      {session.status === "TERJADWAL" && (
        <div className="admin-info-strip" role="status">
          Sesi belum dimulai: peta di bawah menunjukkan station awal tiap peserta. Station aktif terisi
          setelah sesi dimulai.
        </div>
      )}

      <ul className="session-station-grid" aria-label="Sebaran peserta per station">
        {stations.map((st) => (
          <li
            key={st.nomor}
            className={`session-station-card ${st.active.length > 0 ? "session-station-card--active" : ""}`}
          >
            <div className="session-station-card-top">
              <span className="station-sequence-label">STATION {String(st.nomor).padStart(2, "0")}</span>
              <strong className="rotation-num">{st.active.length}</strong>
            </div>
            <span className="station-cell-desc">
              {st.active.length > 0 ? "peserta di station ini" : "kosong"} · {st.startingHere} mulai di sini
            </span>
            {st.active.length > 0 && (
              <div className="session-station-chips">
                {st.active.map((p) => (
                  <span key={p.id} className="participant-id session-station-chip" title={p.nama}>
                    {p.nomorPeserta.slice(-4)}
                  </span>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>

      {progressRows.length === 0 ? (
        <p className="action-log-empty" style={{ padding: "20px 24px" }}>
          Belum ada peserta pada sesi ini, sehingga belum ada progres station untuk dipantau.
        </p>
      ) : (
        <div className="schedule-table-wrap">
          <table className="schedule-table">
            <thead>
              <tr>
                <th scope="col">Peserta</th>
                <th scope="col">Station Aktif</th>
                <th scope="col">Progres Rotasi</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {progressRows.map((row) => {
                const badge = PROGRESS_STATUS_META[row.status] || PROGRESS_STATUS_META.TERDAFTAR;
                return (
                  <tr key={row.id}>
                    <td>
                      <div className="station-cell-title">{row.nama}</div>
                      <div className="station-cell-desc participant-id">{row.nomorPeserta}</div>
                    </td>
                    <td className="rotation-num">
                      {row.status === "SEDANG_UJIAN" && row.stationAktifIndex
                        ? `#${String(row.stationAktifIndex).padStart(2, "0")}`
                        : row.status === "SELESAI"
                          ? "Tuntas"
                          : `Mulai #${String(row.urutanMulaiStation).padStart(2, "0")}`}
                    </td>
                    <td>
                      <div className="session-progress-cell">
                        <div className="readiness-meter-track" aria-hidden="true">
                          <div
                            className="readiness-meter-fill readiness-meter-fill--ready"
                            style={{ width: `${row.percent}%` }}
                          />
                        </div>
                        <span className="station-cell-desc">
                          {row.completed}/{totalStations} station
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className={`status-badge ${badge.className}`}>{badge.label}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
