import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import RoleTopBar from "../../components/common/RoleTopBar";
import { CRITICAL_SECONDS, fetchMockSupervisorDashboard } from "../../features/auth/mockRoleDashboards";
import { useRoleUser } from "../../features/auth/useRoleUser";

const STATUS_LABEL = { TERJADWAL: "Terjadwal", BERJALAN: "Berjalan", SELESAI: "Selesai" };

function formatTime(iso) {
  try {
    return new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
  } catch {
    return "--:--";
  }
}

const formatSeconds = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Dashboard Pengawas (data tiruan): sesi yang ditugaskan, peserta aktif, waktu kritis, insiden. */
export default function DashboardPengawasPage() {
  const { user, isDemoFallback, signedInAs } = useRoleUser("PENGAWAS");
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const load = useCallback(async (opts = {}) => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const data = await fetchMockSupervisorDashboard(opts);
      setState({ loading: false, error: null, data });
    } catch (err) {
      setState({ loading: false, error: err.message, data: null });
    }
  }, []);

  useEffect(() => {
    document.title = "Dashboard Pengawas | OSCE Farma 3D";
    load();
  }, [load]);

  const { loading, error, data } = state;

  return (
    <div className="participant-shell">
      <RoleTopBar user={user} subtitle="Portal Pengawas Ujian" />
      <main className="dashboard-main">
        <section className="stub-toolbar" aria-label="Kontrol pratinjau data tiruan dashboard pengawas">
          <div className="stub-toolbar-label">
            <span className="stub-tag">DATA TIRUAN</span>
            <span>Dashboard Pengawas (stub <code>/api/supervisor/sessions</code>).</span>
          </div>
          <div className="stub-controls">
            <button type="button" className="stub-btn" onClick={() => load()}>Muat Ulang</button>
            <button type="button" className="stub-btn" onClick={() => load({ simulateError: true })}>Uji Gagal Muat</button>
          </div>
        </section>

        {isDemoFallback && (
          <div className="role-demo-notice" role="status">
            {signedInAs
              ? `Anda masuk sebagai ${signedInAs.nama}; halaman ini menampilkan akun Pengawas contoh.`
              : "Belum masuk — menampilkan akun Pengawas contoh."}{" "}
            <Link to="/masuk">Masuk</Link>
          </div>
        )}

        <header className="role-dash-head">
          <h1>Selamat bertugas, {user?.nama}</h1>
          <p>Sesi yang Anda awasi hari ini. Buka papan pantau untuk melihat peserta per station secara realtime.</p>
        </header>

        {loading && !data && (
          <div className="state-panel" aria-busy="true">
            <h2>Memuat sesi pengawasan…</h2>
            <p>Mengambil sesi yang ditugaskan kepada Anda.</p>
          </div>
        )}

        {error && (
          <div className="state-panel state-panel--error" role="alert">
            <h2>Sesi pengawasan tidak dapat dimuat</h2>
            <p>{error}</p>
            <button type="button" className="btn btn-primary" onClick={() => load()}>Coba Lagi</button>
          </div>
        )}

        {data && (
          <>
            <section className="role-stat-grid" aria-label="Ringkasan pengawasan">
              <div className="role-stat-card">
                <span className="role-stat-label">Sesi ditugaskan</span>
                <strong className="role-stat-value">{data.totals.sesi}</strong>
                <span className="role-stat-meta">{data.totals.sesiBerjalan} sedang berjalan</span>
              </div>
              <div className="role-stat-card">
                <span className="role-stat-label">Peserta diawasi</span>
                <strong className="role-stat-value">{data.totals.pesertaDiawasi}</strong>
                <span className="role-stat-meta">di seluruh sesi</span>
              </div>
              <div className={`role-stat-card ${data.totals.waktuKritis > 0 ? "role-stat-card--attention" : ""}`}>
                <span className="role-stat-label">Waktu kritis</span>
                <strong className="role-stat-value">{data.totals.waktuKritis}</strong>
                <span className="role-stat-meta">sisa ≤ {CRITICAL_SECONDS} detik</span>
              </div>
              <div className="role-stat-card">
                <span className="role-stat-label">Insiden tercatat</span>
                <strong className="role-stat-value">{data.totals.insiden}</strong>
                <span className="role-stat-meta">catatan pengawas</span>
              </div>
            </section>

            {data.sessions.length === 0 ? (
              <div className="state-panel">
                <h2>Belum ada sesi yang ditugaskan</h2>
                <p>Admin ujian akan menugaskan Anda ke sesi gelombang. Muat ulang halaman ini setelah penugasan.</p>
              </div>
            ) : (
              <div className="role-session-grid">
                {data.sessions.map((s) => (
                  <section key={s.id} className="role-panel" aria-labelledby={`sup-ses-${s.id}`}>
                    <div className="role-panel-head">
                      <div>
                        <h2 id={`sup-ses-${s.id}`}>{s.nama}</h2>
                        <div className="role-list-meta">
                          {s.examName} · {formatTime(s.mulaiAt)}–{formatTime(s.selesaiAt)}
                        </div>
                      </div>
                      <span className={`status-badge role-status role-status--${s.status.toLowerCase()}`}>
                        {STATUS_LABEL[s.status] || s.status}
                      </span>
                    </div>

                    <dl className="role-kv">
                      <div><dt>Sedang ujian</dt><dd>{s.sedangUjian}/{s.totalPeserta}</dd></div>
                      <div><dt>Selesai</dt><dd>{s.selesai}</dd></div>
                      <div><dt>Insiden</dt><dd>{s.insiden}</dd></div>
                    </dl>

                    {s.waktuKritis.length > 0 && (
                      <div className="role-critical" role="status">
                        <strong>Waktu kritis:</strong>
                        <ul>
                          {s.waktuKritis.map((p) => (
                            <li key={p.nomorPeserta}>
                              {p.nomorPeserta} — {p.nama} · {p.station} · sisa {formatSeconds(p.sisaWaktuDetik)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {s.insidenTerakhir.length > 0 && (
                      <div className="role-incidents">
                        <div className="role-list-meta">Insiden terbaru</div>
                        <ul>
                          {s.insidenTerakhir.map((inc) => (
                            <li key={inc.id}>
                              <span className="participant-id">{inc.stationIndex > 0 ? `S${String(inc.stationIndex).padStart(2, "0")}` : "Registrasi"} · {formatTime(inc.createdAt)}</span>{" "}
                              {inc.catatan}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <Link to="/pengawas/pantau" className="btn btn-primary role-panel-cta">
                      Buka Papan Pantau
                    </Link>
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
