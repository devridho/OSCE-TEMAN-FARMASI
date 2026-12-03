import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import RoleTopBar from "../../components/common/RoleTopBar";
import { fetchMockAdminDashboard } from "../../features/auth/mockRoleDashboards";
import { useRoleUser } from "../../features/auth/useRoleUser";

const SESSION_STATUS_LABEL = { TERJADWAL: "Terjadwal", BERJALAN: "Berjalan", SELESAI: "Selesai", DIBATALKAN: "Dibatalkan" };

function formatDateTime(iso) {
  try {
    return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  } catch {
    return "-";
  }
}

/** Dashboard Admin (data tiruan): ringkasan ujian, sesi, peserta, dan nilai yang menunggu. */
export default function DashboardAdminPage() {
  const { user, isDemoFallback, signedInAs } = useRoleUser("ADMIN");
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const load = useCallback(async (opts = {}) => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await fetchMockAdminDashboard(opts);
      setState({ loading: false, error: null, data });
    } catch (err) {
      setState({ loading: false, error: err.message, data: null });
    }
  }, []);

  useEffect(() => {
    document.title = "Dashboard Admin | OSCE Farma 3D";
    load();
  }, [load]);

  const { loading, error, data } = state;

  return (
    <div className="participant-shell">
      <RoleTopBar user={user} subtitle="Panel Admin Ujian OSCE" />
      <main className="dashboard-main">
        <section className="stub-toolbar" aria-label="Kontrol pratinjau data tiruan dashboard admin">
          <div className="stub-toolbar-label">
            <span className="stub-tag">DATA TIRUAN</span>
            <span>Dashboard Admin (ringkasan dari data contoh panel ujian, sesi, dan rekap).</span>
          </div>
          <div className="stub-controls">
            <button type="button" className="stub-btn" onClick={() => load()}>Muat Ulang</button>
            <button type="button" className="stub-btn" onClick={() => load({ simulateError: true })}>Uji Gagal Muat</button>
          </div>
        </section>

        {isDemoFallback && (
          <div className="role-demo-notice" role="status">
            {signedInAs
              ? `Anda masuk sebagai ${signedInAs.nama}; halaman ini menampilkan akun Admin contoh.`
              : "Belum masuk — menampilkan akun Admin contoh."}{" "}
            <Link to="/masuk">Masuk</Link>
          </div>
        )}

        <header className="role-dash-head">
          <h1>Selamat datang, {user?.nama}</h1>
          <p>Pantau kesiapan ujian, sesi hari ini, dan nilai yang perlu diselesaikan.</p>
        </header>

        {loading && !data && (
          <div className="state-panel" aria-busy="true">
            <h2>Memuat ringkasan…</h2>
            <p>Mengambil data ujian, sesi, dan rekap terbaru.</p>
          </div>
        )}

        {error && (
          <div className="state-panel state-panel--error" role="alert">
            <h2>Ringkasan tidak dapat dimuat</h2>
            <p>{error}</p>
            <button type="button" className="btn btn-primary" onClick={() => load()}>Coba Lagi</button>
          </div>
        )}

        {data && (
          <>
            <section className="role-stat-grid" aria-label="Ringkasan angka">
              <Link to="/admin/ujian" className="role-stat-card">
                <span className="role-stat-label">Paket ujian</span>
                <strong className="role-stat-value">{data.stats.totalUjian}</strong>
                <span className="role-stat-meta">
                  {data.stats.ujianPerStatus.SIAP} siap · {data.stats.ujianPerStatus.DRAFT} draft · {data.stats.ujianPerStatus.BERJALAN} berjalan
                </span>
              </Link>
              <Link to="/admin/sesi" className="role-stat-card">
                <span className="role-stat-label">Sesi berjalan</span>
                <strong className="role-stat-value">{data.stats.sesiBerjalan}</strong>
                <span className="role-stat-meta">{data.stats.sesiHariIni} sesi dijadwalkan hari ini (total)</span>
              </Link>
              <Link to="/admin/sesi" className="role-stat-card">
                <span className="role-stat-label">Peserta terdaftar</span>
                <strong className="role-stat-value">{data.stats.pesertaTerdaftar}</strong>
                <span className="role-stat-meta">{data.stats.pesertaSedangUjian} sedang ujian</span>
              </Link>
              <Link
                to="/admin/rekap"
                className={`role-stat-card ${data.stats.nilaiMenunggu > 0 ? "role-stat-card--attention" : ""}`}
              >
                <span className="role-stat-label">Nilai menunggu</span>
                <strong className="role-stat-value">{data.stats.nilaiMenunggu}</strong>
                <span className="role-stat-meta">station terkunci belum dinilai</span>
              </Link>
            </section>

            <div className="role-dash-columns">
              <section className="role-panel" aria-labelledby="admin-upcoming-title">
                <div className="role-panel-head">
                  <h2 id="admin-upcoming-title">Sesi aktif & terjadwal</h2>
                  <Link to="/admin/sesi" className="role-panel-link">Kelola sesi →</Link>
                </div>
                {data.upcomingSessions.length === 0 ? (
                  <p className="role-empty">Belum ada sesi terjadwal. Buat sesi dari menu Sesi & Peserta.</p>
                ) : (
                  <ul className="role-list">
                    {data.upcomingSessions.map((s) => (
                      <li key={s.id} className="role-list-item">
                        <div>
                          <div className="role-list-title">{s.namaSesi}</div>
                          <div className="role-list-meta">
                            {s.examNama} · {formatDateTime(s.waktuMulai)}
                          </div>
                        </div>
                        <div className="role-list-side">
                          <span className={`status-badge role-status role-status--${s.status.toLowerCase()}`}>
                            {SESSION_STATUS_LABEL[s.status]}
                          </span>
                          <span className="role-list-meta">
                            {s.peserta}/{s.kapasitas} peserta · {s.pengawas} pengawas
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="role-panel" aria-labelledby="admin-todo-title">
                <div className="role-panel-head">
                  <h2 id="admin-todo-title">Perlu ditindaklanjuti</h2>
                </div>
                <ul className="role-list">
                  {data.draftNeedingWork.map((e) => (
                    <li key={e.id} className="role-list-item">
                      <div>
                        <div className="role-list-title">{e.nama}</div>
                        <div className="role-list-meta">
                          Draft · {e.readiness.configuredCount}/{e.readiness.targetCount} station siap ({e.readiness.percentage}%)
                        </div>
                      </div>
                      <Link to="/admin/ujian" className="btn btn-secondary btn-sm">Lengkapi</Link>
                    </li>
                  ))}
                  {data.pendingGrades.map((g) => (
                    <li key={g.sessionId} className="role-list-item">
                      <div>
                        <div className="role-list-title">{g.count} station menunggu nilai</div>
                        <div className="role-list-meta">{g.namaSesi}</div>
                      </div>
                      <Link to="/admin/rekap" className="btn btn-secondary btn-sm">Nilai</Link>
                    </li>
                  ))}
                  {data.draftNeedingWork.length === 0 && data.pendingGrades.length === 0 && (
                    <li className="role-empty">Semua ujian siap dan nilai sudah lengkap.</li>
                  )}
                </ul>
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
