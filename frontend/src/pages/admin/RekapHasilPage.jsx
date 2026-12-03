import React, { useCallback, useEffect, useMemo, useState } from "react";
import ParticipantResultRecap from "../../components/admin/ParticipantResultRecap";
import ResultExportActions from "../../components/admin/ResultExportActions";
import StationGradingModal from "../../components/admin/StationGradingModal";
import StationResultSummary from "../../components/admin/StationResultSummary";
import ParticipantTopNav from "../../components/peserta/ParticipantTopNav";
import {
  fetchMockResultSessions,
  fetchMockSessionResults,
  saveMockStationGrade,
  summarizeParticipant,
  summarizeStation,
} from "../../features/admin/mockAdminResults";

const VERDICT_META = {
  LULUS: { label: "Lulus", className: "status-badge--locked" },
  TIDAK_LULUS: { label: "Tidak Lulus", className: "status-badge--expired" },
  PROSES: { label: "Dalam Proses", className: "status-badge--running" },
};

const SESSION_STATUS_LABEL = {
  SELESAI: "Selesai",
  BERJALAN: "Berjalan",
};

function renderScoreCell(attempt, passingScore, onOpenGrade) {
  if (!attempt || attempt.status === "BELUM" || attempt.status === "BERJALAN") {
    return <span className="station-cell-desc">—</span>;
  }
  if (attempt.status !== "DINILAI" || attempt.nilai === null) {
    return (
      <button
        type="button"
        className="result-score-btn result-score--pending"
        onClick={onOpenGrade}
        aria-label="Beri nilai station yang sudah terkunci"
      >
        Beri nilai
      </button>
    );
  }
  const isBelow = attempt.nilai < passingScore;
  return (
    <button
      type="button"
      className={`result-score-btn result-score ${isBelow ? "result-score--below" : ""}`}
      title={`${attempt.catatan || "Tanpa catatan"} — dinilai oleh ${attempt.dinilaiOleh}. Klik untuk revisi.`}
      onClick={onOpenGrade}
    >
      {attempt.nilai}
    </button>
  );
}

/**
 * Halaman Admin: Rekap Hasil Ujian (data tiruan).
 * Menampilkan matriks nilai peserta x 10 station, ringkasan per peserta, dan rata-rata per station.
 */
export default function RekapHasilPage() {
  const [sessionOptions, setSessionOptions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [result, setResult] = useState(null);
  const [adminUser, setAdminUser] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [gradingTarget, setGradingTarget] = useState(null);
  const [isSavingGrade, setIsSavingGrade] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState("");
  const [viewMode, setViewMode] = useState("matrix"); // matrix | participant | station
  const [focusParticipantId, setFocusParticipantId] = useState("");

  const loadResults = useCallback(async (sessionId, { simulateError = false, empty = false } = {}) => {
    if (!sessionId) return;
    setLoading(true);
    setErrorMessage("");
    try {
      const data = await fetchMockSessionResults(sessionId, { simulateError, empty });
      setResult(data);
      setLastSyncedAt(data.serverTime);
    } catch (err) {
      setResult(null);
      setErrorMessage(err.message || "Gagal memuat rekap hasil.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const data = await fetchMockResultSessions();
      setSessionOptions(data.sessions);
      setAdminUser(data.admin);
      const firstId = data.sessions[0]?.id || "";
      setSelectedSessionId(firstId);
      if (firstId) {
        await loadResults(firstId);
      } else {
        setLoading(false);
      }
    } catch (err) {
      setErrorMessage(err.message || "Gagal memuat daftar sesi.");
      setLoading(false);
    }
  }, [loadResults]);

  useEffect(() => {
    document.title = "Rekap Hasil Ujian | OSCE Farma 3D";
    loadSessions();
  }, [loadSessions]);

  const rows = useMemo(() => {
    if (!result) return [];
    return result.participants.map((p) => ({
      ...p,
      summary: summarizeParticipant(p, result.passingScore),
    }));
  }, [result]);

  const stationSummaries = useMemo(() => {
    if (!result) return [];
    return result.stations.map((st) => ({
      ...st,
      ...summarizeStation(st.id, result.participants, result.passingScore),
    }));
  }, [result]);

  const overview = useMemo(() => {
    const completed = rows.filter((r) => r.summary.isComplete);
    const averages = rows.map((r) => r.summary.average).filter((v) => v !== null);
    return {
      total: rows.length,
      completed: completed.length,
      passed: rows.filter((r) => r.summary.verdict === "LULUS").length,
      overallAverage:
        averages.length > 0
          ? Math.round((averages.reduce((sum, v) => sum + v, 0) / averages.length) * 10) / 10
          : null,
      pendingGrades: rows.reduce(
        (sum, r) => sum + r.attempts.filter((a) => a.status === "TERKUNCI").length,
        0
      ),
    };
  }, [rows]);

  const closeGrading = useCallback(() => setGradingTarget(null), []);

  const handleSaveGrade = async (payload, options) => {
    if (!gradingTarget || !result) return;
    setIsSavingGrade(true);
    try {
      const updated = await saveMockStationGrade(
        result,
        gradingTarget.participant.examParticipantId,
        gradingTarget.station.id,
        payload,
        {
          graderName: adminUser?.nama,
          simulateServerError: Boolean(options?.simulateServerError),
        }
      );
      setResult(updated);
      setLastSyncedAt(new Date().toISOString());
      setNoticeMessage(
        `Nilai station ${String(gradingTarget.station.urutan).padStart(2, "0")} untuk ${
          gradingTarget.participant.nama
        } tersimpan.`
      );
      setGradingTarget(null);
    } finally {
      setIsSavingGrade(false);
    }
  };

  const handleSelectSession = (sessionId) => {
    setNoticeMessage("");
    setFocusParticipantId("");
    setSelectedSessionId(sessionId);
    loadResults(sessionId);
  };

  return (
    <div className="participant-shell">
      <ParticipantTopNav
        role="ADMIN"
        subtitle="Panel Admin: Rekap Hasil Ujian"
        user={adminUser ? { ...adminUser, nomorPeserta: "ADMIN SISTEM" } : null}
        lastSyncedAt={lastSyncedAt}
        statusTone={errorMessage ? "danger" : "normal"}
      />

      <main className="dashboard-main">
        <section className="stub-toolbar" aria-label="Kontrol pratinjau data tiruan rekap hasil">
          <div className="stub-toolbar-label">
            <span className="stub-tag">DATA TIRUAN</span>
            <span>
              Rekap hasil per peserta &amp; station (stub <code>/api/admin/sessions/:id/results</code>).
            </span>
          </div>
          <div className="stub-controls">
            <button type="button" className="stub-btn" onClick={() => loadResults(selectedSessionId)}>
              Muat Data Contoh
            </button>
            <button
              type="button"
              className="stub-btn"
              onClick={() => loadResults(selectedSessionId, { empty: true })}
            >
              Uji Hasil Kosong
            </button>
            <button
              type="button"
              className="stub-btn"
              onClick={() => loadResults(selectedSessionId, { simulateError: true })}
            >
              Uji Gagal Muat
            </button>
          </div>
        </section>

        <section className="session-banner">
          <div className="session-heading">
            <h1>Rekap Hasil Ujian OSCE</h1>
            <div className="session-meta-row">
              <span>Peserta: {overview.total}</span>
              <span className="meta-divider" aria-hidden="true">
                /
              </span>
              <span>Tuntas 10 station: {overview.completed}</span>
              <span className="meta-divider" aria-hidden="true">
                /
              </span>
              <span>Lulus: {overview.passed}</span>
              <span className="meta-divider" aria-hidden="true">
                /
              </span>
              <span>Rata-rata: {overview.overallAverage ?? "-"}</span>
            </div>
          </div>
          <div className="session-banner-actions">
            <label className="form-field result-session-picker">
              <span className="form-label">Sesi Gelombang</span>
              <select
                className="form-input"
                value={selectedSessionId}
                onChange={(e) => handleSelectSession(e.target.value)}
                disabled={loading || sessionOptions.length === 0}
              >
                {sessionOptions.map((ses) => (
                  <option key={ses.id} value={ses.id}>
                    {ses.namaSesi} ({SESSION_STATUS_LABEL[ses.status] || ses.status})
                  </option>
                ))}
              </select>
            </label>
            <ResultExportActions
              key={result?.session.id || "none"}
              result={result}
              disabled={loading || Boolean(errorMessage)}
            />
          </div>
        </section>

        {noticeMessage && (
          <div className="transition-banner" role="status">
            <div className="transition-banner-body">
              <span className="transition-banner-title">Penilaian Tersimpan (Data Tiruan)</span>
              <span>{noticeMessage}</span>
            </div>
            <button type="button" className="stub-btn" onClick={() => setNoticeMessage("")}>
              Tutup
            </button>
          </div>
        )}

        {loading && (
          <section className="state-panel" aria-busy="true">
            <h2>Memuat rekap hasil ujian...</h2>
            <p>Mengambil nilai per station dan catatan penilai untuk seluruh peserta sesi.</p>
          </section>
        )}

        {!loading && errorMessage && (
          <section className="state-panel state-panel--error" role="alert">
            <span className="status-badge status-badge--expired">Gagal Memuat</span>
            <h2>Rekap hasil tidak dapat ditampilkan</h2>
            <p>{errorMessage}</p>
            <button type="button" className="btn btn-primary" onClick={() => loadSessions()}>
              Muat Ulang Data
            </button>
          </section>
        )}

        {!loading && !errorMessage && result && rows.length === 0 && (
          <section className="state-panel">
            <span className="status-badge status-badge--pending">Belum Ada Hasil</span>
            <h2>Belum ada hasil penilaian pada sesi ini</h2>
            <p>Hasil muncul setelah peserta menyelesaikan station dan penilaian tersimpan di server.</p>
            <button type="button" className="btn btn-secondary" onClick={() => loadResults(selectedSessionId)}>
              Muat Data Contoh
            </button>
          </section>
        )}

        {!loading && !errorMessage && result && rows.length > 0 && (
          <>
            {result.session.status !== "SELESAI" && (
              <div className="admin-warning-strip" role="status">
                Sesi masih berjalan: rekap bersifat sementara. {overview.pendingGrades} station sudah
                terkunci namun belum dinilai.
              </div>
            )}

            <div className="admin-tab-bar result-view-tabs" role="tablist" aria-label="Tampilan rekap">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "matrix"}
                className={`stub-btn ${viewMode === "matrix" ? "stub-btn--active" : ""}`}
                onClick={() => setViewMode("matrix")}
              >
                Matriks Nilai
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "participant"}
                className={`stub-btn ${viewMode === "participant" ? "stub-btn--active" : ""}`}
                onClick={() => setViewMode("participant")}
              >
                Rekap per Peserta
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "station"}
                className={`stub-btn ${viewMode === "station" ? "stub-btn--active" : ""}`}
                onClick={() => setViewMode("station")}
              >
                Ringkasan per Station
              </button>
            </div>

            {viewMode === "station" ? (
              <StationResultSummary
                stationSummaries={stationSummaries}
                passingScore={result.passingScore}
                participantCount={rows.length}
              />
            ) : viewMode === "participant" ? (
              <ParticipantResultRecap
                key={result.session.id}
                rows={rows}
                stations={result.stations}
                passingScore={result.passingScore}
                focusParticipantId={focusParticipantId}
                onOpenGrade={(participant, station, attempt) =>
                  setGradingTarget({ participant, station, attempt })
                }
              />
            ) : (
            <section className="schedule-section" aria-label="Matriks nilai peserta per station">
              <div className="schedule-header">
                <div>
                  <span className="station-sequence-label">REKAP NILAI PER STATION</span>
                  <h2>{result.session.namaSesi}</h2>
                  <p className="station-cell-desc">
                    {result.session.examNama} · Ambang lulus {result.passingScore} (asumsi data tiruan)
                    · Klik sel nilai untuk memberi/merevisi penilaian
                  </p>
                </div>
              </div>

              <div className="schedule-table-wrap">
                <table className="schedule-table result-matrix">
                  <thead>
                    <tr>
                      <th scope="col">Peserta</th>
                      {result.stations.map((st) => (
                        <th key={st.id} scope="col" title={st.nama} className="result-col">
                          S{String(st.urutan).padStart(2, "0")}
                        </th>
                      ))}
                      <th scope="col">Rata-rata</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const verdict = VERDICT_META[row.summary.verdict];
                      return (
                        <tr key={row.examParticipantId}>
                          <td>
                            <button
                              type="button"
                              className="result-name-link station-cell-title"
                              onClick={() => {
                                setFocusParticipantId(row.examParticipantId);
                                setViewMode("participant");
                              }}
                            >
                              {row.nama}
                            </button>
                            <div className="station-cell-desc participant-id">{row.nomorPeserta}</div>
                          </td>
                          {result.stations.map((st) => (
                            <td key={st.id} className="result-col">
                              {renderScoreCell(
                                row.attempts.find((a) => a.stationId === st.id),
                                result.passingScore,
                                () =>
                                  setGradingTarget({
                                    participant: row,
                                    station: st,
                                    attempt: row.attempts.find((a) => a.stationId === st.id),
                                  })
                              )}
                            </td>
                          ))}
                          <td className="rotation-num">{row.summary.average ?? "-"}</td>
                          <td>
                            <span className={`status-badge ${verdict.className}`}>{verdict.label}</span>
                            <div className="station-cell-desc">
                              {row.summary.gradedCount}/{row.attempts.length} dinilai
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">Rata-rata station</th>
                      {stationSummaries.map((st) => (
                        <td key={st.id} className="result-col rotation-num" title={st.nama}>
                          {st.average ?? "-"}
                        </td>
                      ))}
                      <td className="rotation-num">{overview.overallAverage ?? "-"}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>

              <ul className="result-station-legend" aria-label="Keterangan station">
                {result.stations.map((st) => (
                  <li key={st.id}>
                    <span className="participant-id">S{String(st.urutan).padStart(2, "0")}</span>{" "}
                    <span className="station-cell-desc">{st.nama}</span>
                  </li>
                ))}
              </ul>
            </section>
            )}
          </>
        )}
      </main>

      <StationGradingModal
        target={gradingTarget}
        passingScore={result?.passingScore}
        isSubmitting={isSavingGrade}
        onClose={closeGrading}
        onSubmit={handleSaveGrade}
      />
    </div>
  );
}
