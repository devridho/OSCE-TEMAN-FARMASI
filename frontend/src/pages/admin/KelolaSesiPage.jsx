import React, { useCallback, useEffect, useMemo, useState } from "react";
import SessionFormModal from "../../components/admin/SessionFormModal";
import SessionParticipantPanel from "../../components/admin/SessionParticipantPanel";
import SessionSupervisorPanel from "../../components/admin/SessionSupervisorPanel";
import SessionStatusControls from "../../components/admin/SessionStatusControls";
import SessionStationBoard from "../../components/admin/SessionStationBoard";
import ParticipantTopNav from "../../components/peserta/ParticipantTopNav";
import {
  AVAILABLE_EXAM_OPTIONS,
  createMockAdminSession,
  fetchMockAdminSessions,
  assignMockSessionSupervisors,
  changeMockSessionStatus,
  registerMockSessionParticipants,
  removeMockSessionParticipant,
  removeMockSessionSupervisor,
} from "../../features/admin/mockAdminSessions";

const SESSION_STATUS_META = {
  TERJADWAL: { label: "Terjadwal", className: "status-badge--scheduled" },
  BERJALAN: { label: "Berjalan", className: "status-badge--running" },
  SELESAI: { label: "Selesai", className: "status-badge--locked" },
  DIBATALKAN: { label: "Dibatalkan", className: "status-badge--expired" },
};

function formatDateTimeWindow(startIso, endIso) {
  if (!startIso || !endIso) return "-";
  try {
    const start = new Date(startIso);
    const end = new Date(endIso);
    const dateFmt = new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(start);
    const timeFmt = new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    return `${dateFmt}, ${timeFmt.format(start)} - ${timeFmt.format(end)} WIB`;
  } catch {
    return "-";
  }
}

export default function KelolaSesiPage() {
  const [sessions, setSessions] = useState([]);
  const [examOptions, setExamOptions] = useState(AVAILABLE_EXAM_OPTIONS);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [adminUser, setAdminUser] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("participants"); // participants | supervisors | stations
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isCreatingSession, setIsCreatingSession] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState("");
  const [isParticipantBusy, setIsParticipantBusy] = useState(false);
  const [isStatusBusy, setIsStatusBusy] = useState(false);
  const [statusError, setStatusError] = useState("");
  const [participantError, setParticipantError] = useState("");

  const loadSessions = useCallback(async ({ simulateError = false, empty = false } = {}) => {
    setLoading(true);
    setErrorMessage("");
    try {
      const data = await fetchMockAdminSessions({ simulateError, empty });
      setSessions(data.sessions);
      setExamOptions(data.exams || AVAILABLE_EXAM_OPTIONS);
      setAdminUser(data.admin);
      setLastSyncedAt(data.serverTime);
      setNoticeMessage("");
      setSelectedSessionId((prev) =>
        prev && data.sessions.some((item) => item.id === prev) ? prev : data.sessions[0]?.id || ""
      );
    } catch (err) {
      setErrorMessage(err.message || "Gagal memuat data sesi gelombang.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Kelola Sesi & Peserta | OSCE Farma 3D";
    loadSessions();
  }, [loadSessions]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sessions.filter((ses) => {
      if (statusFilter !== "ALL" && ses.status !== statusFilter) return false;
      if (
        q &&
        !ses.namaSesi.toLowerCase().includes(q) &&
        !ses.examNama.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [sessions, statusFilter, searchQuery]);

  const selectedSession = useMemo(
    () => filteredSessions.find((item) => item.id === selectedSessionId) || filteredSessions[0] || null,
    [filteredSessions, selectedSessionId]
  );

  const summary = useMemo(() => {
    const totalParticipants = sessions.reduce(
      (sum, ses) => sum + (ses.participants?.length || 0),
      0
    );
    return {
      total: sessions.length,
      running: sessions.filter((s) => s.status === "BERJALAN").length,
      scheduled: sessions.filter((s) => s.status === "TERJADWAL").length,
      finished: sessions.filter((s) => s.status === "SELESAI").length,
      cancelled: sessions.filter((s) => s.status === "DIBATALKAN").length,
      totalParticipants,
    };
  }, [sessions]);

  const resetFilters = () => {
    setStatusFilter("ALL");
    setSearchQuery("");
  };

  const handleCreateSession = async (payload, options) => {
    setIsCreatingSession(true);
    try {
      const created = await createMockAdminSession(payload, {
        exams: examOptions,
        existingSessions: sessions,
        simulateServerError: Boolean(options?.simulateServerError),
      });
      setSessions((prev) => [created, ...prev]);
      setSelectedSessionId(created.id);
      setStatusFilter("ALL");
      setSearchQuery("");
      setLastSyncedAt(new Date().toISOString());
      setNoticeMessage(
        `Sesi "${created.namaSesi}" dijadwalkan sebagai Terjadwal (kapasitas ${created.kapasitasMaksimal} peserta).`
      );
      setIsCreateModalOpen(false);
    } finally {
      setIsCreatingSession(false);
    }
  };

  useEffect(() => {
    setParticipantError("");
  }, [selectedSessionId, activeTab]);

  useEffect(() => {
    setStatusError("");
  }, [selectedSessionId]);

  const replaceSession = (updated) => {
    setSessions((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    setLastSyncedAt(new Date().toISOString());
  };

  const handleRegisterParticipants = async (userIds, options) => {
    if (!selectedSession) return false;
    setIsParticipantBusy(true);
    setParticipantError("");
    try {
      const exam = examOptions.find((item) => item.id === selectedSession.examId);
      const updated = await registerMockSessionParticipants(selectedSession, userIds, {
        jumlahStation: exam?.jumlahStation || 10,
        allSessions: sessions,
        simulateServerError: Boolean(options?.simulateServerError),
      });
      const addedCount = updated.participants.length - selectedSession.participants.length;
      replaceSession(updated);
      setNoticeMessage(`${addedCount} peserta didaftarkan ke "${updated.namaSesi}".`);
      return true;
    } catch (err) {
      setParticipantError(err.message || "Gagal mendaftarkan peserta.");
      return false;
    } finally {
      setIsParticipantBusy(false);
    }
  };

  const handleRemoveParticipant = async (participant) => {
    if (!selectedSession) return;
    setIsParticipantBusy(true);
    setParticipantError("");
    try {
      const updated = await removeMockSessionParticipant(selectedSession, participant.id);
      replaceSession(updated);
      setNoticeMessage(`${participant.nama} dikeluarkan dari "${updated.namaSesi}".`);
    } catch (err) {
      setParticipantError(err.message || "Gagal mengeluarkan peserta.");
    } finally {
      setIsParticipantBusy(false);
    }
  };

  const STATUS_NOTICE = {
    start: "dimulai — timer terpusat berjalan dan peserta masuk ke station awal",
    finish: "diakhiri — seluruh station dikunci",
    cancel: "dibatalkan",
  };

  const handleChangeStatus = async (action, options) => {
    if (!selectedSession) return false;
    setIsStatusBusy(true);
    setStatusError("");
    try {
      const updated = await changeMockSessionStatus(selectedSession, action, {
        exams: examOptions,
        simulateServerError: Boolean(options?.simulateServerError),
      });
      replaceSession(updated);
      setNoticeMessage(`Sesi "${updated.namaSesi}" ${STATUS_NOTICE[action] || "diperbarui"}.`);
      return true;
    } catch (err) {
      setStatusError(err.message || "Gagal mengubah status sesi.");
      return false;
    } finally {
      setIsStatusBusy(false);
    }
  };

  const handleAssignSupervisors = async (userIds, options) => {
    if (!selectedSession) return false;
    setIsParticipantBusy(true);
    setParticipantError("");
    try {
      const updated = await assignMockSessionSupervisors(selectedSession, userIds, {
        allSessions: sessions,
        simulateServerError: Boolean(options?.simulateServerError),
      });
      const addedCount = updated.supervisors.length - selectedSession.supervisors.length;
      replaceSession(updated);
      setNoticeMessage(`${addedCount} pengawas ditugaskan ke "${updated.namaSesi}".`);
      return true;
    } catch (err) {
      setParticipantError(err.message || "Gagal menugaskan pengawas.");
      return false;
    } finally {
      setIsParticipantBusy(false);
    }
  };

  const handleRemoveSupervisor = async (assignment) => {
    if (!selectedSession) return;
    setIsParticipantBusy(true);
    setParticipantError("");
    try {
      const updated = await removeMockSessionSupervisor(selectedSession, assignment.id);
      replaceSession(updated);
      setNoticeMessage(`Penugasan ${assignment.nama} dicabut dari "${updated.namaSesi}".`);
    } catch (err) {
      setParticipantError(err.message || "Gagal mencabut penugasan pengawas.");
    } finally {
      setIsParticipantBusy(false);
    }
  };

  return (
    <div className="participant-shell">
      <ParticipantTopNav
        role="ADMIN"
        subtitle="Panel Admin: Kelola Sesi, Peserta & Pengawas"
        user={adminUser ? { ...adminUser, nomorPeserta: "ADMIN SISTEM" } : null}
        lastSyncedAt={lastSyncedAt}
        statusTone={errorMessage ? "danger" : "normal"}
      />

      <main className="dashboard-main">
        <section className="stub-toolbar" aria-label="Kontrol pratinjau data tiruan sesi admin">
          <div className="stub-toolbar-label">
            <span className="stub-tag">DATA TIRUAN</span>
            <span>
              Panel Admin Kelola Sesi &amp; Peserta (stub <code>/api/admin/sessions</code>).
            </span>
          </div>
          <div className="stub-controls">
            <button type="button" className="stub-btn" onClick={() => loadSessions()}>
              Muat Data Contoh
            </button>
            <button
              type="button"
              className="stub-btn"
              onClick={() => loadSessions({ empty: true })}
            >
              Uji Daftar Kosong
            </button>
            <button
              type="button"
              className="stub-btn"
              onClick={() => loadSessions({ simulateError: true })}
            >
              Uji Gagal Muat
            </button>
          </div>
        </section>

        <section className="session-banner">
          <div className="session-heading">
            <h1>Kelola Sesi Gelombang &amp; Penugasan</h1>
            <div className="session-meta-row">
              <span>Total Sesi: {summary.total}</span>
              <span className="meta-divider" aria-hidden="true">
                /
              </span>
              <span>Berjalan: {summary.running}</span>
              <span className="meta-divider" aria-hidden="true">
                /
              </span>
              <span>Terjadwal: {summary.scheduled}</span>
              <span className="meta-divider" aria-hidden="true">
                /
              </span>
              <span>Peserta Terdaftar: {summary.totalParticipants}</span>
            </div>
          </div>
          <div className="session-banner-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setIsCreateModalOpen(true)}
            >
              + Buat Sesi Gelombang
            </button>
          </div>
        </section>

        {noticeMessage && (
          <div className="transition-banner" role="status">
            <div className="transition-banner-body">
              <span className="transition-banner-title">Pembaruan Sesi (Data Tiruan)</span>
              <span>{noticeMessage}</span>
            </div>
            <button type="button" className="stub-btn" onClick={() => setNoticeMessage("")}>
              Tutup
            </button>
          </div>
        )}

        {loading && (
          <section className="state-panel" aria-busy="true">
            <h2>Memuat jadwal sesi gelombang...</h2>
            <p>Mengambil data kuota 500 peserta, daftar pengawas, dan status rotasi station.</p>
          </section>
        )}

        {!loading && errorMessage && (
          <section className="state-panel state-panel--error" role="alert">
            <span className="status-badge status-badge--expired">Gagal Memuat</span>
            <h2>Daftar sesi tidak dapat ditampilkan</h2>
            <p>{errorMessage}</p>
            <button type="button" className="btn btn-primary" onClick={() => loadSessions()}>
              Muat Ulang Data
            </button>
          </section>
        )}

        {!loading && !errorMessage && sessions.length === 0 && (
          <section className="state-panel">
            <span className="status-badge status-badge--pending">Belum Ada Sesi</span>
            <h2>Belum ada sesi gelombang ujian yang dijadwalkan</h2>
            <p>
              Buat sesi gelombang dari paket ujian yang berstatus Siap, lalu daftarkan hingga 500
              peserta dan tugaskan pengawas.
            </p>
            <div className="waiting-actions-row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setIsCreateModalOpen(true)}
              >
                + Buat Sesi Gelombang
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => loadSessions()}>
                Muat Data Contoh
              </button>
            </div>
          </section>
        )}

        {!loading && !errorMessage && sessions.length > 0 && (
          <section className="admin-split-grid" aria-label="Daftar sesi dan rincian peserta">
            {/* Kolom kiri: daftar sesi */}
            <div className="admin-exam-list-card">
              <div className="admin-card-head">
                <h2>Daftar Sesi Gelombang</h2>
                <span className="participant-id">
                  {filteredSessions.length}/{sessions.length} sesi
                </span>
              </div>

              <div className="admin-filter-stack">
                <div className="admin-search-row">
                  <label className="monitor-search-field">
                    <span className="sr-only">Cari nama sesi atau paket ujian</span>
                    <input
                      type="search"
                      className="monitor-search-input"
                      placeholder="Cari gelombang atau nama ujian..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </label>
                  {searchQuery.trim().length > 0 && (
                    <button
                      type="button"
                      className="stub-btn"
                      onClick={() => setSearchQuery("")}
                    >
                      Bersihkan
                    </button>
                  )}
                </div>

                <div className="feedback-filter-row" role="group" aria-label="Filter status sesi">
                  {[
                    { key: "ALL", label: `Semua (${summary.total})` },
                    { key: "BERJALAN", label: `Berjalan (${summary.running})` },
                    { key: "TERJADWAL", label: `Terjadwal (${summary.scheduled})` },
                    { key: "SELESAI", label: `Selesai (${summary.finished})` },
                    { key: "DIBATALKAN", label: `Dibatalkan (${summary.cancelled})` },
                  ].map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      className={`stub-btn ${statusFilter === item.key ? "stub-btn--active" : ""}`}
                      aria-pressed={statusFilter === item.key}
                      onClick={() => setStatusFilter(item.key)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredSessions.length === 0 ? (
                <div className="admin-empty-filter-box" role="status">
                  <strong>Tidak ada sesi yang cocok</strong>
                  <p className="station-cell-desc">
                    Ubah kata kunci pencarian atau filter status untuk melihat sesi lain.
                  </p>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
                    Reset Filter
                  </button>
                </div>
              ) : (
                <ul className="admin-exam-list">
                  {filteredSessions.map((ses) => {
                    const isSelected = selectedSession?.id === ses.id;
                    const badge = SESSION_STATUS_META[ses.status] || SESSION_STATUS_META.TERJADWAL;
                    return (
                      <li key={ses.id}>
                        <button
                          type="button"
                          className={`admin-exam-row ${isSelected ? "admin-exam-row--selected" : ""}`}
                          aria-pressed={isSelected}
                          onClick={() => setSelectedSessionId(ses.id)}
                        >
                          <div className="admin-exam-row-top">
                            <strong>{ses.namaSesi}</strong>
                            <span className={`status-badge ${badge.className}`}>{badge.label}</span>
                          </div>
                          <div className="station-cell-desc">{ses.examNama}</div>
                          <div className="admin-exam-row-meta">
                            <span>
                              {ses.participants.length}/{ses.kapasitasMaksimal} peserta
                            </span>
                            <span>{ses.supervisors.length} pengawas</span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Kolom kanan: rincian sesi */}
            {selectedSession ? (
              <div className="schedule-section" aria-label={`Rincian ${selectedSession.namaSesi}`}>
                <div className="schedule-header">
                  <div>
                    <span className="station-sequence-label">RINCIAN SESI GELOMBANG</span>
                    <h2>{selectedSession.namaSesi}</h2>
                    <p className="station-cell-desc">
                      Ujian: {selectedSession.examNama} |{" "}
                      {formatDateTimeWindow(selectedSession.waktuMulai, selectedSession.waktuSelesai)}
                    </p>
                  </div>
                  <span
                    className={`status-badge ${
                      (
                        SESSION_STATUS_META[selectedSession.status] ||
                        SESSION_STATUS_META.TERJADWAL
                      ).className
                    }`}
                  >
                    {
                      (
                        SESSION_STATUS_META[selectedSession.status] ||
                        SESSION_STATUS_META.TERJADWAL
                      ).label
                    }
                  </span>
                </div>

                <dl className="admin-session-kpi-grid">
                  <div className="station-detail-item">
                    <dt className="station-detail-label">Kapasitas Peserta</dt>
                    <dd className="station-detail-value participant-id" style={{ margin: 0 }}>
                      {selectedSession.participants.length} / {selectedSession.kapasitasMaksimal}
                    </dd>
                  </div>
                  <div className="station-detail-item">
                    <dt className="station-detail-label">Durasi Rotasi Station</dt>
                    <dd className="station-detail-value participant-id" style={{ margin: 0 }}>
                      {Math.round(selectedSession.durasiRotasiDetik / 60)} menit (
                      {selectedSession.durasiRotasiDetik} dtk)
                    </dd>
                  </div>
                  <div className="station-detail-item">
                    <dt className="station-detail-label">Pengawas Ruang Ditugaskan</dt>
                    <dd className="station-detail-value participant-id" style={{ margin: 0 }}>
                      {selectedSession.supervisors.length} pengawas
                    </dd>
                  </div>
                </dl>

                <SessionStatusControls
                  session={selectedSession}
                  exam={examOptions.find((item) => item.id === selectedSession.examId)}
                  isBusy={isStatusBusy}
                  actionError={statusError}
                  onChangeStatus={handleChangeStatus}
                />

                <div className="admin-tab-bar" role="tablist" aria-label="Rincian sesi">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "participants"}
                    className={`stub-btn ${activeTab === "participants" ? "stub-btn--active" : ""}`}
                    onClick={() => setActiveTab("participants")}
                  >
                    Daftar Peserta ({selectedSession.participants.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "supervisors"}
                    className={`stub-btn ${activeTab === "supervisors" ? "stub-btn--active" : ""}`}
                    onClick={() => setActiveTab("supervisors")}
                  >
                    Pengawas Ditugaskan ({selectedSession.supervisors.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "stations"}
                    className={`stub-btn ${activeTab === "stations" ? "stub-btn--active" : ""}`}
                    onClick={() => setActiveTab("stations")}
                  >
                    Station &amp; Papan Pantau
                  </button>
                </div>

                {activeTab === "participants" ? (
                  <SessionParticipantPanel
                    session={selectedSession}
                    allSessions={sessions}
                    isBusy={isParticipantBusy}
                    actionError={participantError}
                    onRegister={handleRegisterParticipants}
                    onRemove={handleRemoveParticipant}
                  />
                ) : activeTab === "stations" ? (
                  <SessionStationBoard
                    session={selectedSession}
                    totalStations={
                      examOptions.find((item) => item.id === selectedSession.examId)?.jumlahStation || 10
                    }
                  />
                ) : (
                  <SessionSupervisorPanel
                    session={selectedSession}
                    allSessions={sessions}
                    isBusy={isParticipantBusy}
                    actionError={participantError}
                    onAssign={handleAssignSupervisors}
                    onRemove={handleRemoveSupervisor}
                  />
                )}
              </div>
            ) : (
              <div className="state-panel">
                <span className="status-badge status-badge--pending">Tidak Ada Pilihan</span>
                <h2>Tidak ada sesi yang cocok dengan filter</h2>
                <p>Reset filter status atau bersihkan pencarian di kolom kiri untuk memilih sesi.</p>
                <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                  Tampilkan Semua Sesi
                </button>
              </div>
            )}
          </section>
        )}
      </main>

      <SessionFormModal
        isOpen={isCreateModalOpen}
        exams={examOptions}
        existingSessions={sessions}
        isSubmitting={isCreatingSession}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={handleCreateSession}
      />
    </div>
  );
}
