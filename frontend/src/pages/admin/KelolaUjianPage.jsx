import React, { useCallback, useEffect, useMemo, useState } from "react";
import ExamFormModal from "../../components/admin/ExamFormModal";
import ExamReadinessChecklist from "../../components/admin/ExamReadinessChecklist";
import ScenarioAssignmentModal from "../../components/admin/ScenarioAssignmentModal";
import StationIdentityModal from "../../components/admin/StationIdentityModal";
import ParticipantTopNav from "../../components/peserta/ParticipantTopNav";
import {
  assignMockStationScenario,
  createMockAdminExam,
  evaluateExamReadiness,
  fetchMockAdminExams,
  moveMockExamStation,
  toggleMockExamReadyStatus,
  upsertMockExamStation,
} from "../../features/admin/mockAdminExams";

const EXAM_STATUS_META = {
  DRAFT: { label: "Draft", className: "status-badge--pending" },
  SIAP: { label: "Siap Dijalankan", className: "status-badge--scheduled" },
  BERJALAN: { label: "Sedang Berjalan", className: "status-badge--running" },
  SELESAI: { label: "Selesai", className: "status-badge--locked" },
};

function formatDateId(dateStr) {
  if (!dateStr) return "-";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(dateStr));
  } catch {
    return dateStr;
  }
}

export default function KelolaUjianPage() {
  const [exams, setExams] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState("");
  const [adminUser, setAdminUser] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [isCreateExamOpen, setIsCreateExamOpen] = useState(false);
  const [isCreatingExam, setIsCreatingExam] = useState(false);
  const [stationModalState, setStationModalState] = useState({ open: false, station: null });
  const [isSavingStation, setIsSavingStation] = useState(false);
  const [scenarioModalState, setScenarioModalState] = useState({ open: false, station: null });
  const [isSavingScenario, setIsSavingScenario] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [statusToggleError, setStatusToggleError] = useState("");
  const [noticeMessage, setNoticeMessage] = useState("");

  const loadExams = useCallback(async ({ simulateError = false, empty = false } = {}) => {
    setLoading(true);
    setErrorMessage("");
    try {
      const data = await fetchMockAdminExams({ simulateError, empty });
      setExams(data.exams);
      setAdminUser(data.admin);
      setLastSyncedAt(data.serverTime);
      setNoticeMessage("");
      setSelectedExamId((prev) =>
        prev && data.exams.some((item) => item.id === prev) ? prev : data.exams[0]?.id || ""
      );
    } catch (err) {
      setErrorMessage(err.message || "Gagal memuat data ujian.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Kelola Ujian & Station | OSCE Farma 3D";
    loadExams();
  }, [loadExams]);

  const filteredExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exams.filter((exam) => {
      if (statusFilter !== "ALL" && exam.status !== statusFilter) return false;
      if (q && !exam.nama.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [exams, statusFilter, searchQuery]);

  const selectedExam = useMemo(
    () => filteredExams.find((item) => item.id === selectedExamId) || filteredExams[0] || null,
    [selectedExamId, filteredExams]
  );

  const summary = useMemo(
    () => ({
      total: exams.length,
      draft: exams.filter((e) => e.status === "DRAFT").length,
      ready: exams.filter((e) => e.status === "SIAP").length,
      running: exams.filter((e) => e.status === "BERJALAN").length,
      finished: exams.filter((e) => e.status === "SELESAI").length,
    }),
    [exams]
  );

  const hasActiveFilter = statusFilter !== "ALL" || searchQuery.trim().length > 0;

  const handleResetFilters = () => {
    setSearchQuery("");
    setStatusFilter("ALL");
  };

  const handleCreateExam = async (payload, options) => {
    setIsCreatingExam(true);
    try {
      const created = await createMockAdminExam(payload, {
        existingExams: exams,
        simulateServerError: Boolean(options?.simulateServerError),
      });
      setExams((prev) => [created, ...prev]);
      setSelectedExamId(created.id);
      setStatusFilter("ALL");
      setSearchQuery("");
      setLastSyncedAt(created.createdAt);
      setNoticeMessage(
        `Paket ujian "${created.nama}" berhasil ditambahkan sebagai Draft (${created.stations.length}/${created.jumlahStation} station terkonfigurasi).`
      );
      setIsCreateExamOpen(false);
    } finally {
      setIsCreatingExam(false);
    }
  };

  const canEditSelectedExam = Boolean(
    selectedExam && selectedExam.status !== "BERJALAN" && selectedExam.status !== "SELESAI"
  );

  const handleSaveStation = async (payload, editingStationId) => {
    if (!selectedExam) return;
    setIsSavingStation(true);
    try {
      const updatedExam = await upsertMockExamStation(selectedExam, payload, editingStationId);
      setExams((prev) => prev.map((item) => (item.id === updatedExam.id ? updatedExam : item)));
      setLastSyncedAt(new Date().toISOString());
      setNoticeMessage(
        editingStationId
          ? `Identitas station "${payload.nama}" diperbarui di urutan #${String(payload.urutan).padStart(2, "0")}.`
          : `Station baru "${payload.nama}" ditambahkan di urutan #${String(payload.urutan).padStart(2, "0")}.`
      );
      setStationModalState({ open: false, station: null });
    } finally {
      setIsSavingStation(false);
    }
  };

  const handleMoveStation = (stationId, direction) => {
    if (!selectedExam) return;
    const updatedExam = moveMockExamStation(selectedExam, stationId, direction);
    setExams((prev) => prev.map((item) => (item.id === updatedExam.id ? updatedExam : item)));
    setLastSyncedAt(new Date().toISOString());
  };

  const handleAssignScenario = async (stationId, payload) => {
    if (!selectedExam) return;
    setIsSavingScenario(true);
    try {
      const updatedExam = await assignMockStationScenario(selectedExam, stationId, payload);
      setExams((prev) => prev.map((item) => (item.id === updatedExam.id ? updatedExam : item)));
      setLastSyncedAt(new Date().toISOString());
      const targetStation = updatedExam.stations.find((item) => item.id === stationId);
      setNoticeMessage(
        `Skenario 3D station #${String(targetStation?.urutan || "").padStart(2, "0")} ditetapkan ke ${payload.skenarioPath} (v${payload.versiSkenario}).`
      );
      setScenarioModalState({ open: false, station: null });
    } finally {
      setIsSavingScenario(false);
    }
  };

  const handleToggleReadyStatus = async () => {
    if (!selectedExam) return;
    setIsUpdatingStatus(true);
    setStatusToggleError("");
    try {
      const updatedExam = await toggleMockExamReadyStatus(selectedExam);
      setExams((prev) => prev.map((item) => (item.id === updatedExam.id ? updatedExam : item)));
      setLastSyncedAt(new Date().toISOString());
      setNoticeMessage(
        updatedExam.status === "SIAP"
          ? `Paket ujian "${updatedExam.nama}" ditandai Siap Dijalankan dan dapat digunakan saat membuat sesi/gelombang.`
          : `Paket ujian "${updatedExam.nama}" dikembalikan ke status Draft untuk penyuntingan.`
      );
    } catch (err) {
      setStatusToggleError(err.message || "Gagal memperbarui status kesiapan ujian.");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  return (
    <div className="participant-shell">
      <ParticipantTopNav
        role="ADMIN"
        subtitle="Panel Admin: Kelola Ujian & Station"
        user={adminUser ? { ...adminUser, nomorPeserta: "ADMIN SISTEM" } : null}
        lastSyncedAt={lastSyncedAt}
        statusTone={errorMessage ? "danger" : "normal"}
      />

      <main className="dashboard-main">
        <section className="stub-toolbar" aria-label="Kontrol pratinjau data tiruan admin ujian">
          <div className="stub-toolbar-label">
            <span className="stub-tag">DATA TIRUAN</span>
            <span>
              Panel Admin Kelola Ujian &amp; Station (stub <code>/api/admin/exams</code>).
            </span>
          </div>
          <div className="stub-controls">
            <button type="button" className="stub-btn" onClick={() => loadExams()}>
              Muat Data Contoh
            </button>
            <button type="button" className="stub-btn" onClick={() => loadExams({ empty: true })}>
              Uji Daftar Kosong
            </button>
            <button
              type="button"
              className="stub-btn"
              onClick={() => loadExams({ simulateError: true })}
            >
              Uji Gagal Muat
            </button>
          </div>
        </section>

        <section className="session-banner">
          <div className="session-heading">
            <h1>Kelola Ujian &amp; 10 Station</h1>
            <div className="session-meta-row">
              <span>Total: {summary.total} ujian</span>
              <span className="meta-divider" aria-hidden="true">
                /
              </span>
              <span>Berjalan: {summary.running}</span>
              <span className="meta-divider" aria-hidden="true">
                /
              </span>
              <span>Siap: {summary.ready}</span>
              <span className="meta-divider" aria-hidden="true">
                /
              </span>
              <span>Draft: {summary.draft}</span>
            </div>
          </div>
          <div className="session-banner-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setIsCreateExamOpen(true)}
            >
              + Buat Ujian Baru
            </button>
          </div>
        </section>

        {noticeMessage && (
          <div className="transition-banner" role="status">
            <div className="transition-banner-body">
              <span className="transition-banner-title">Paket Ujian Disimpan (Data Tiruan)</span>
              <span>{noticeMessage}</span>
            </div>
            <button type="button" className="stub-btn" onClick={() => setNoticeMessage("")}>
              Tutup
            </button>
          </div>
        )}

        {loading && (
          <section className="state-panel" aria-busy="true">
            <h2>Memuat daftar ujian OSCE...</h2>
            <p>Mengambil konfigurasi ujian, durasi station, dan paket skenario 3D.</p>
          </section>
        )}

        {!loading && errorMessage && (
          <section className="state-panel state-panel--error" role="alert">
            <span className="status-badge status-badge--expired">Gagal Memuat</span>
            <h2>Daftar ujian tidak dapat ditampilkan</h2>
            <p>{errorMessage}</p>
            <button type="button" className="btn btn-primary" onClick={() => loadExams()}>
              Muat Ulang Data
            </button>
          </section>
        )}

        {!loading && !errorMessage && exams.length === 0 && (
          <section className="state-panel">
            <span className="status-badge status-badge--pending">Daftar Ujian Kosong</span>
            <h2>Belum ada paket ujian OSCE yang terdaftar</h2>
            <p>
              Mulai dengan membuat paket ujian pertama, lengkapi 10 station beserta skenario 3D,
              lalu jadwalkan gelombang sesi untuk peserta dan pengawas.
            </p>
            <div className="waiting-readiness-box">
              <h3>Urutan penyiapan paket ujian</h3>
              <ul>
                <li>Tentukan nama ujian, tanggal pelaksanaan, dan durasi 600 detik per station.</li>
                <li>Susun urutan 10 station dan pasangkan skenario simulasi 3D Godot 4.3.</li>
                <li>Lanjutkan ke pembuatan sesi/gelombang setelah paket ujian lengkap.</li>
              </ul>
            </div>
            <div className="waiting-actions-row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setIsCreateExamOpen(true)}
              >
                + Buat Ujian Baru
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => loadExams()}>
                Muat Data Contoh
              </button>
            </div>
          </section>
        )}

        {!loading && !errorMessage && exams.length > 0 && (
          <section className="admin-split-grid" aria-label="Daftar ujian dan rincian station">
            {/* Kolom kiri: daftar ujian */}
            <div className="admin-exam-list-card">
              <div className="admin-card-head">
                <h2>Daftar Ujian</h2>
                <span className="participant-id">
                  {filteredExams.length}/{exams.length} item
                </span>
              </div>

              <div className="admin-filter-stack">
                <div className="admin-search-row">
                  <label className="monitor-search-field">
                    <span className="sr-only">Cari nama ujian</span>
                    <input
                      type="search"
                      className="monitor-search-input"
                      placeholder="Cari nama paket ujian..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </label>
                  {searchQuery.trim().length > 0 && (
                    <button
                      type="button"
                      className="stub-btn"
                      onClick={() => setSearchQuery("")}
                      aria-label="Bersihkan kata kunci pencarian"
                    >
                      Bersihkan
                    </button>
                  )}
                </div>

                <div className="feedback-filter-row" role="group" aria-label="Filter status ujian">
                  {[
                    { key: "ALL", label: `Semua (${summary.total})` },
                    { key: "BERJALAN", label: `Berjalan (${summary.running})` },
                    { key: "SIAP", label: `Siap (${summary.ready})` },
                    { key: "DRAFT", label: `Draft (${summary.draft})` },
                    { key: "SELESAI", label: `Selesai (${summary.finished})` },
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

              {filteredExams.length === 0 ? (
                <div className="admin-empty-filter-box" role="status">
                  <strong>Tidak ada ujian yang cocok</strong>
                  <p className="station-cell-desc">
                    {searchQuery.trim()
                      ? `Pencarian "${searchQuery.trim()}" `
                      : "Filter status "}
                    tidak menemukan paket ujian pada daftar.
                  </p>
                  <div className="waiting-actions-row">
                    {hasActiveFilter && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleResetFilters}
                      >
                        Reset Pencarian &amp; Filter
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setIsCreateExamOpen(true)}
                    >
                      + Buat Ujian Baru
                    </button>
                  </div>
                </div>
              ) : (
                <ul className="admin-exam-list">
                  {filteredExams.map((exam) => {
                    const isSelected = selectedExam?.id === exam.id;
                    const badge = EXAM_STATUS_META[exam.status] || EXAM_STATUS_META.DRAFT;
                    const readiness = evaluateExamReadiness(exam);
                    return (
                      <li key={exam.id}>
                        <button
                          type="button"
                          className={`admin-exam-row ${isSelected ? "admin-exam-row--selected" : ""}`}
                          aria-pressed={isSelected}
                          onClick={() => {
                            setSelectedExamId(exam.id);
                            setStatusToggleError("");
                          }}
                        >
                          <div className="admin-exam-row-top">
                            <strong>{exam.nama}</strong>
                            <span className={`status-badge ${badge.className}`}>{badge.label}</span>
                          </div>
                          <div className="admin-exam-row-meta">
                            <span>{formatDateId(exam.tanggal)}</span>
                            <span>
                              {readiness.configuredCount}/{readiness.targetCount} station (
                              {readiness.percentage}%)
                            </span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Kolom kanan: detail ujian & daftar station */}
            {selectedExam ? (
              <div className="schedule-section" aria-label={`Detail ${selectedExam.nama}`}>
                <div className="schedule-header">
                  <div>
                    <span className="station-sequence-label">DETAIL PAKET UJIAN</span>
                    <h2>{selectedExam.nama}</h2>
                    <p className="station-cell-desc">
                      Tanggal: {formatDateId(selectedExam.tanggal)} | Target:{" "}
                      {selectedExam.jumlahStation} station x{" "}
                      {Math.round(selectedExam.durasiStationDetik / 60)} menit (
                      {selectedExam.durasiStationDetik} detik)
                    </p>
                  </div>
                  <div className="session-banner-actions">
                    <span
                      className={`status-badge ${
                        (EXAM_STATUS_META[selectedExam.status] || EXAM_STATUS_META.DRAFT).className
                      }`}
                    >
                      {(EXAM_STATUS_META[selectedExam.status] || EXAM_STATUS_META.DRAFT).label}
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={
                        !canEditSelectedExam ||
                        selectedExam.stations.length >= selectedExam.jumlahStation
                      }
                      onClick={() => setStationModalState({ open: true, station: null })}
                    >
                      + Tambah Station
                    </button>
                  </div>
                </div>

                {!canEditSelectedExam && (
                  <div className="admin-info-strip" role="status">
                    Urutan dan identitas station dikunci karena status ujian{" "}
                    {(EXAM_STATUS_META[selectedExam.status] || EXAM_STATUS_META.DRAFT).label}.
                  </div>
                )}

                <ExamReadinessChecklist
                  exam={selectedExam}
                  isUpdatingStatus={isUpdatingStatus}
                  statusError={statusToggleError}
                  onToggleReady={handleToggleReadyStatus}
                />

                {selectedExam.stations.length === 0 ? (
                  <div className="admin-empty-station-box">
                    <p className="action-log-empty">
                      Belum ada station terkonfigurasi pada paket ujian ini. Tambahkan station 1
                      hingga {selectedExam.jumlahStation} untuk melengkapi skenario 3D.
                    </p>
                    {canEditSelectedExam && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setStationModalState({ open: true, station: null })}
                      >
                        + Tambah Station #01
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="schedule-table-wrap">
                    <table className="schedule-table">
                      <thead>
                        <tr>
                          <th scope="col">Urutan</th>
                          <th scope="col">Nama Station &amp; Deskripsi</th>
                          <th scope="col">Skenario 3D</th>
                          <th scope="col">Status</th>
                          <th scope="col">Atur Urutan &amp; Identitas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedExam.stations.map((station, idx) => (
                          <tr key={station.id}>
                            <td className="rotation-num">
                              #{String(station.urutan).padStart(2, "0")}
                            </td>
                            <td>
                              <div className="station-cell-title">{station.nama}</div>
                              <div className="station-cell-desc">{station.deskripsi}</div>
                            </td>
                            <td>
                              <div className="participant-id">{station.skenarioPath}</div>
                              <div className="station-cell-desc">
                                {station.kodeSkenario ? `${station.kodeSkenario} | ` : ""}
                                v{station.versiSkenario}
                              </div>
                            </td>
                            <td>
                              <span
                                className={`status-badge ${
                                  station.isActive
                                    ? "status-badge--locked"
                                    : "status-badge--pending"
                                }`}
                              >
                                {station.isActive ? "Aktif" : "Nonaktif"}
                              </span>
                            </td>
                            <td>
                              <div className="station-action-group">
                                <button
                                  type="button"
                                  className="stub-btn"
                                  onClick={() => setScenarioModalState({ open: true, station })}
                                >
                                  {canEditSelectedExam ? "Atur Skenario" : "Lihat Skenario"}
                                </button>
                                <button
                                  type="button"
                                  className="stub-btn"
                                  disabled={!canEditSelectedExam || idx === 0}
                                  onClick={() => handleMoveStation(station.id, "up")}
                                  aria-label={`Naikkan urutan ${station.nama}`}
                                >
                                  Naik
                                </button>
                                <button
                                  type="button"
                                  className="stub-btn"
                                  disabled={
                                    !canEditSelectedExam ||
                                    idx === selectedExam.stations.length - 1
                                  }
                                  onClick={() => handleMoveStation(station.id, "down")}
                                  aria-label={`Turunkan urutan ${station.nama}`}
                                >
                                  Turun
                                </button>
                                <button
                                  type="button"
                                  className="stub-btn"
                                  disabled={!canEditSelectedExam}
                                  onClick={() => setStationModalState({ open: true, station })}
                                >
                                  Sunting
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : (
              <div className="state-panel">
                <span className="status-badge status-badge--pending">Tidak Ada Pilihan</span>
                <h2>Tidak ada paket ujian yang sesuai pencarian</h2>
                <p>
                  Ubah kata kunci pencarian nama ujian atau reset filter status di panel kiri untuk
                  menampilkan rincian 10 station.
                </p>
                <button type="button" className="btn btn-secondary" onClick={handleResetFilters}>
                  Tampilkan Semua Ujian
                </button>
              </div>
            )}
          </section>
        )}
      </main>

      <ExamFormModal
        isOpen={isCreateExamOpen}
        existingExams={exams}
        isSubmitting={isCreatingExam}
        onClose={() => setIsCreateExamOpen(false)}
        onSubmit={handleCreateExam}
      />

      <StationIdentityModal
        isOpen={stationModalState.open}
        exam={selectedExam}
        station={stationModalState.station}
        isSubmitting={isSavingStation}
        onClose={() => setStationModalState({ open: false, station: null })}
        onSubmit={handleSaveStation}
      />

      <ScenarioAssignmentModal
        isOpen={scenarioModalState.open}
        exam={selectedExam}
        station={scenarioModalState.station}
        readOnly={!canEditSelectedExam}
        isSubmitting={isSavingScenario}
        onClose={() => setScenarioModalState({ open: false, station: null })}
        onSubmit={handleAssignScenario}
      />
    </div>
  );
}
