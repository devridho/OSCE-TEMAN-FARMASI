import React, { useCallback, useEffect, useMemo, useState } from "react";
import IncidentHistoryPanel from "../../components/pengawas/IncidentHistoryPanel";
import IncidentModalForm from "../../components/pengawas/IncidentModalForm";
import MonitorSummaryAndFilters from "../../components/pengawas/MonitorSummaryAndFilters";
import ParticipantTopNav from "../../components/peserta/ParticipantTopNav";
import StationConnectionBanner from "../../components/peserta/StationConnectionBanner";
import {
  fetchMockSupervisorSessions,
  submitMockIncident,
} from "../../features/pengawas/mockSupervisorMonitor";
import { useMockSupervisorStream } from "../../hooks/useMockSupervisorStream";
import { formatSecondsToClock } from "../../hooks/useServerCountdown";

const PARTICIPANT_STATUS_META = {
  BERJALAN: { label: "Sedang Ujian", className: "status-badge--running" },
  TERDAFTAR: { label: "Belum Mulai", className: "status-badge--pending" },
  SELESAI: { label: "Selesai", className: "status-badge--locked" },
  TIDAK_HADIR: { label: "Tidak Hadir", className: "status-badge--expired" },
};

function formatClock(isoDate) {
  if (!isoDate) return "-";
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

export default function PapanPantauPengawasPage() {
  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [supervisor, setSupervisor] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [stationFilter, setStationFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [streamPaused, setStreamPaused] = useState(false);
  const [streamDisconnected, setStreamDisconnected] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [streamNotice, setStreamNotice] = useState(null);
  const [incidentTarget, setIncidentTarget] = useState(null);
  const [isSubmittingIncident, setIsSubmittingIncident] = useState(false);
  const [incidentParticipantFilter, setIncidentParticipantFilter] = useState("ALL");
  const [incidentStationFilter, setIncidentStationFilter] = useState("ALL");

  const loadMonitorData = useCallback(async (simulateError = false) => {
    setLoading(true);
    setErrorMessage("");
    try {
      const data = await fetchMockSupervisorSessions({ simulateError });
      setSessions(data.sessions);
      setSupervisor(data.supervisor);
      setLastSyncedAt(data.serverTime);
      setSelectedSessionId((prev) =>
        prev && data.sessions.some((s) => s.id === prev) ? prev : data.sessions[0]?.id || ""
      );
    } catch (err) {
      setErrorMessage(err.message || "Gagal memuat papan pantau pengawas.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Papan Pantau Pengawas | OSCE Farma 3D";
    loadMonitorData(false);
  }, [loadMonitorData]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) || null,
    [sessions, selectedSessionId]
  );

  const handleStreamTick = useCallback((updater, serverTime) => {
    setSessions(updater);
    setLastSyncedAt(serverTime);
  }, []);

  const handleStreamEvent = useCallback((evt) => {
    setStreamNotice(evt);
  }, []);

  useMockSupervisorStream({
    enabled: Boolean(!loading && !errorMessage && activeSession?.status === "BERJALAN"),
    paused: streamPaused,
    disconnected: streamDisconnected,
    selectedSessionId,
    onTickSessions: handleStreamTick,
    onStreamEvent: handleStreamEvent,
  });

  const handleReconnectStream = async () => {
    setIsReconnecting(true);
    await new Promise((resolve) => setTimeout(resolve, 300));
    setStreamDisconnected(false);
    setLastSyncedAt(new Date().toISOString());
    setIsReconnecting(false);
  };

  const summary = useMemo(() => {
    const list = activeSession?.participants || [];
    return {
      total: list.length,
      running: list.filter((p) => p.status === "BERJALAN").length,
      registered: list.filter((p) => p.status === "TERDAFTAR").length,
      completed: list.filter((p) => p.status === "SELESAI").length,
      absent: list.filter((p) => p.status === "TIDAK_HADIR").length,
      withIncidents: list.filter((p) => (p.incidents?.length || 0) > 0).length,
    };
  }, [activeSession]);

  const filteredParticipants = useMemo(() => {
    const list = activeSession?.participants || [];
    const q = searchQuery.trim().toLowerCase();

    return list.filter((p) => {
      if (statusFilter === "INCIDENT") {
        if ((p.incidents?.length || 0) === 0) return false;
      } else if (statusFilter !== "ALL" && p.status !== statusFilter) {
        return false;
      }

      if (stationFilter !== "ALL" && String(p.currentStationIndex) !== stationFilter) {
        return false;
      }

      if (q) {
        const matchesName = p.nama.toLowerCase().includes(q);
        const matchesNum = p.nomorPeserta.toLowerCase().includes(q);
        const matchesStation = p.activeStationName.toLowerCase().includes(q);
        if (!matchesName && !matchesNum && !matchesStation) return false;
      }

      return true;
    });
  }, [activeSession, statusFilter, stationFilter, searchQuery]);

  const handleResetFilters = () => {
    setStatusFilter("ALL");
    setStationFilter("ALL");
    setSearchQuery("");
  };

  const handleCreateIncident = async ({ participantId, attemptId, stationIndex, catatan }) => {
    setIsSubmittingIncident(true);
    try {
      const created = await submitMockIncident({
        attemptId,
        stationIndex,
        catatan,
        reportedBy: supervisor?.nama || "Pengawas",
      });

      setSessions((prevSessions) =>
        prevSessions.map((ses) => {
          if (ses.id !== selectedSessionId) return ses;
          return {
            ...ses,
            participants: ses.participants.map((p) =>
              p.participantId === participantId
                ? { ...p, incidents: [created, ...(p.incidents || [])] }
                : p
            ),
          };
        })
      );

      setLastSyncedAt(created.createdAt);
      setStreamNotice({
        id: created.id,
        time: created.createdAt,
        message: `Insiden dicatat untuk ${incidentTarget?.nama || "peserta"}: "${created.catatan}"`,
      });
      setIncidentTarget(null);
    } finally {
      setIsSubmittingIncident(false);
    }
  };

  return (
    <div className="participant-shell">
      <ParticipantTopNav
        role="PENGAWAS"
        subtitle="Papan Pantau Real-time Pengawas"
        user={
          supervisor
            ? { ...supervisor, nomorPeserta: "PENGAWAS RUANG" }
            : null
        }
        lastSyncedAt={lastSyncedAt}
        statusTone={errorMessage || streamDisconnected ? "danger" : streamPaused ? "warning" : "normal"}
      />

      <main className="dashboard-main">
        <section className="stub-toolbar" aria-label="Kontrol pratinjau papan pantau data tiruan">
          <div className="stub-toolbar-label">
            <span className="stub-tag">DATA TIRUAN</span>
            <span>
              Papan pantau pengawas (
              {streamDisconnected
                ? "Koneksi real-time terputus"
                : streamPaused
                  ? "Pembaruan real-time dijeda"
                  : "Pembaruan real-time aktif tiap 1 dtk"}
              ).
            </span>
          </div>
          <div className="stub-controls">
            <button
              type="button"
              className={`stub-btn ${streamPaused ? "stub-btn--active" : ""}`}
              aria-pressed={streamPaused}
              disabled={streamDisconnected}
              onClick={() => setStreamPaused((prev) => !prev)}
            >
              {streamPaused ? "Lanjutkan Timer" : "Jeda Timer"}
            </button>
            <button
              type="button"
              className={`stub-btn ${streamDisconnected ? "stub-btn--active" : ""}`}
              aria-pressed={streamDisconnected}
              onClick={() => setStreamDisconnected((prev) => !prev)}
            >
              {streamDisconnected ? "Pulihkan Real-time" : "Uji Putus Koneksi"}
            </button>
            <button type="button" className="stub-btn" onClick={() => loadMonitorData(false)}>
              Muat Ulang Snapshot
            </button>
            <button type="button" className="stub-btn" onClick={() => loadMonitorData(true)}>
              Uji Gagal Muat
            </button>
          </div>
        </section>

        {streamDisconnected && (
          <StationConnectionBanner
            variant="disconnected"
            title="Koneksi pemantauan real-time (Socket.IO) terputus"
            detail="Pembaruan otomatis sisa waktu dan progres peserta sementara terhenti. Ujian peserta tetap berjalan aman di server melalui jalur REST API. Tekan Sambungkan Ulang untuk menarik snapshot terbaru."
            isRetrying={isReconnecting}
            onRetry={handleReconnectStream}
          />
        )}

        {streamNotice && !streamDisconnected && (
          <section className="rotation-banner" role="status" aria-live="polite">
            <span>
              <strong>Pembaruan Real-time ({formatClock(streamNotice.time)}):</strong>{" "}
              {streamNotice.message}
            </span>
            <button
              type="button"
              className="stub-btn"
              onClick={() => setStreamNotice(null)}
              aria-label="Tutup notifikasi pembaruan"
            >
              Tutup
            </button>
          </section>
        )}

        {loading && (
          <section className="state-panel" aria-busy="true">
            <h2>Memuat papan pantau sesi...</h2>
            <p>Mengambil status peserta, station aktif, dan sisa waktu resmi dari server.</p>
          </section>
        )}

        {!loading && errorMessage && (
          <section className="state-panel state-panel--error" role="alert">
            <span className="status-badge status-badge--expired">Gagal Sinkron</span>
            <h2>Papan pantau belum dapat ditampilkan</h2>
            <p>{errorMessage}</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => loadMonitorData(false)}
            >
              Muat Ulang Papan Pantau
            </button>
          </section>
        )}

        {!loading && !errorMessage && activeSession && (
          <>
            <section className="session-banner">
              <div className="session-heading">
                <h1>{activeSession.nama}</h1>
                <div className="session-meta-row">
                  <span>{activeSession.examName}</span>
                  <span className="meta-divider" aria-hidden="true">
                    /
                  </span>
                  <span
                    className={`status-badge ${
                      activeSession.status === "BERJALAN"
                        ? "status-badge--running"
                        : "status-badge--scheduled"
                    }`}
                  >
                    {activeSession.status === "BERJALAN" ? "Sesi Berjalan" : "Terjadwal"}
                  </span>
                </div>
              </div>

              <div className="session-actions">
                <label className="stub-select-wrap">
                  <span>Pilih Sesi:</span>
                  <select
                    aria-label="Pilih sesi ujian yang diawasi"
                    className="stub-select"
                    value={selectedSessionId}
                    onChange={(e) => setSelectedSessionId(e.target.value)}
                  >
                    {sessions.map((ses) => (
                      <option key={ses.id} value={ses.id}>
                        {ses.nama} ({ses.status})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </section>

            {/* Ringkasan status peserta & filter cepat */}
            <MonitorSummaryAndFilters
              summary={summary}
              statusFilter={statusFilter}
              stationFilter={stationFilter}
              searchQuery={searchQuery}
              onStatusFilterChange={setStatusFilter}
              onStationFilterChange={setStationFilter}
              onSearchChange={setSearchQuery}
              onResetFilters={handleResetFilters}
            />

            <section className="schedule-section" aria-label="Daftar progres peserta">
              <div className="schedule-header">
                <h2>Daftar Progres Peserta</h2>
                <span className="participant-id">
                  Menampilkan {filteredParticipants.length} dari {activeSession.participants.length}{" "}
                  peserta
                </span>
              </div>

              {activeSession.participants.length === 0 ? (
                <div className="state-panel" style={{ border: "none", borderRadius: 0 }}>
                  <h2>Belum ada peserta pada sesi ini</h2>
                  <p>Daftar peserta akan tampil setelah Admin mendaftarkan peserta ke sesi.</p>
                </div>
              ) : filteredParticipants.length === 0 ? (
                <div className="state-panel" style={{ border: "none", borderRadius: 0 }}>
                  <h2>Tidak ada peserta yang cocok dengan filter aktif</h2>
                  <p>Ubah kata kunci pencarian atau reset filter untuk melihat seluruh peserta.</p>
                  <button type="button" className="btn btn-secondary" onClick={handleResetFilters}>
                    Reset Filter
                  </button>
                </div>
              ) : (
                <div className="schedule-table-wrap">
                  <table className="schedule-table">
                    <thead>
                      <tr>
                        <th scope="col">Peserta</th>
                        <th scope="col">Station Aktif</th>
                        <th scope="col">Sisa Waktu</th>
                        <th scope="col">Status</th>
                        <th scope="col">Aktivitas &amp; Insiden</th>
                        <th scope="col">Tindakan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredParticipants.map((p) => {
                        const badge =
                          PARTICIPANT_STATUS_META[p.status] || PARTICIPANT_STATUS_META.TERDAFTAR;
                        const isLowTime = p.status === "BERJALAN" && p.sisaWaktuDetik <= 60;
                        const incidentCount = p.incidents?.length || 0;

                        return (
                          <tr
                            key={p.participantId}
                            className={
                              isLowTime
                                ? "monitor-row--urgent"
                                : incidentCount > 0
                                  ? "monitor-row--incident"
                                  : undefined
                            }
                          >
                            <td>
                              <div className="station-cell-title">{p.nama}</div>
                              <div className="participant-id">{p.nomorPeserta}</div>
                            </td>
                            <td>
                              <div className="station-cell-title">
                                {p.currentStationIndex > 0
                                  ? `Station #${p.currentStationIndex} / 10`
                                  : "Belum masuk"}
                              </div>
                              <div className="station-cell-desc">{p.activeStationName}</div>
                            </td>
                            <td className="duration-cell">
                              <span
                                className={
                                  isLowTime ? "monitor-time-urgent" : "monitor-time-normal"
                                }
                              >
                                {p.status === "BERJALAN"
                                  ? formatSecondsToClock(p.sisaWaktuDetik)
                                  : p.status === "TERDAFTAR"
                                    ? "10:00"
                                    : "00:00"}
                              </span>
                              {isLowTime && (
                                <div className="monitor-lowtime-tag">Kurang dari 1 menit</div>
                              )}
                            </td>
                            <td>
                              <span className={`status-badge ${badge.className}`}>
                                {badge.label}
                              </span>
                            </td>
                            <td>
                              <div className="monitor-activity-cell">
                                <span>{p.actionCount} aksi tercatat</span>
                                <span className="station-cell-desc">
                                  Terakhir: {formatClock(p.lastActivityAt)}
                                </span>
                                {incidentCount > 0 && (
                                  <button
                                    type="button"
                                    className="status-badge status-badge--scheduled incident-jump-badge"
                                    onClick={() => {
                                      setIncidentParticipantFilter(p.participantId);
                                      setIncidentStationFilter("ALL");
                                      document
                                        .getElementById("riwayat-insiden")
                                        ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                                    }}
                                  >
                                    {incidentCount} insiden (Lihat)
                                  </button>
                                )}
                              </div>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="stub-btn"
                                onClick={() => setIncidentTarget(p)}
                              >
                                Catat Insiden
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <IncidentHistoryPanel
              participants={activeSession.participants}
              participantFilter={incidentParticipantFilter}
              stationFilter={incidentStationFilter}
              onParticipantFilterChange={setIncidentParticipantFilter}
              onStationFilterChange={setIncidentStationFilter}
              onResetFilters={() => {
                setIncidentParticipantFilter("ALL");
                setIncidentStationFilter("ALL");
              }}
            />
          </>
        )}
      </main>

      <IncidentModalForm
        participant={incidentTarget}
        isSubmitting={isSubmittingIncident}
        onClose={() => setIncidentTarget(null)}
        onSubmit={handleCreateIncident}
      />
    </div>
  );
}
