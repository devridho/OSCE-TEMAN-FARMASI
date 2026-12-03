import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import UserFormModal from "../../components/admin/UserFormModal";
import RoleTopBar from "../../components/common/RoleTopBar";
import { ROLE_LABEL } from "../../features/auth/auth";
import { useRoleUser } from "../../features/auth/useRoleUser";
import { appendMockAuditLog } from "../../features/admin/mockAuditLogs";
import {
  createMockUser,
  fetchMockAdminUsers,
  getMockUserStore,
  normalizeUserQuery,
  resetMockUserStore,
  updateMockUser,
} from "../../features/admin/mockAdminUsers";

const ROLE_FILTERS = [
  { key: "", label: "Semua", countKey: "total" },
  { key: "ADMIN", label: "Admin", countKey: "ADMIN" },
  { key: "PENGAWAS", label: "Pengawas", countKey: "PENGAWAS" },
  { key: "PESERTA", label: "Peserta", countKey: "PESERTA" },
];

function formatDate(iso) {
  try {
    return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
  } catch {
    return "-";
  }
}

/** Baca query daftar akun dari URL (agar filter bisa dibagikan / tetap saat dimuat ulang). */
function readQuery(params) {
  return normalizeUserQuery({
    q: params.get("q") || "",
    role: params.get("peran") || "",
    status: params.get("status") || "",
    sort: params.get("urut") || "",
    page: params.get("hal") || "1",
  });
}

function writeQuery(query) {
  const next = {};
  if (query.q) next.q = query.q;
  if (query.role) next.peran = query.role;
  if (query.status) next.status = query.status;
  if (query.sort && query.sort !== "nama") next.urut = query.sort;
  if (query.page > 1) next.hal = String(query.page);
  return next;
}

/** Panel Admin: daftar akun pengguna (stub GET /api/admin/users). */
export default function KelolaAkunPage() {
  const { user } = useRoleUser("ADMIN");
  const [params, setParams] = useSearchParams();
  const query = readQuery(params);
  const [searchDraft, setSearchDraft] = useState(query.q);
  const [mode, setMode] = useState({ simulateError: false, empty: false });
  const [state, setState] = useState({ loading: true, error: "", data: null });
  const requestRef = useRef(0);
  const [formState, setFormState] = useState({ open: false, mode: "create", user: null });
  const [notice, setNotice] = useState("");

  const updateQuery = useCallback(
    (patch) => {
      const next = { ...readQuery(params), ...patch };
      // Perubahan filter selalu kembali ke halaman 1, kecuali yang diubah memang halamannya.
      if (!("page" in patch)) next.page = 1;
      setParams(writeQuery(next), { replace: true });
    },
    [params, setParams]
  );

  const queryKey = params.toString();
  const load = useCallback(async () => {
    const reqId = ++requestRef.current;
    setState((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const data = await fetchMockAdminUsers(readQuery(new URLSearchParams(queryKey)), mode);
      if (reqId !== requestRef.current) return; // abaikan respons lama
      setState({ loading: false, error: "", data });
    } catch (err) {
      if (reqId !== requestRef.current) return;
      setState({ loading: false, error: err.message || "Gagal memuat daftar akun.", data: null });
    }
  }, [queryKey, mode]);

  useEffect(() => {
    document.title = "Akun Pengguna | OSCE Farma 3D";
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Pencarian ditunda 300 ms agar tidak memanggil API di setiap ketukan.
  useEffect(() => {
    if (searchDraft.trim() === query.q) return undefined;
    const t = setTimeout(() => updateQuery({ q: searchDraft.trim() }), 300);
    return () => clearTimeout(t);
  }, [searchDraft, query.q, updateQuery]);

  const closeForm = useCallback(() => setFormState((prev) => ({ ...prev, open: false })), []);

  const handleSubmitUser = async (form, options) => {
    const ctx = { currentUserId: user?.id || null, simulate: options?.simulate || null };
    if (formState.mode === "edit" && formState.user) {
      const before = formState.user;
      const { user: saved } = await updateMockUser(before.id, form, ctx);
      const diubah = ["nama", "email", "role", "nomorPeserta", "kodePengawas", "isActive"].filter(
        (key) => (before[key] ?? null) !== (saved[key] ?? null)
      );
      const deactivated = before.isActive && !saved.isActive;
      appendMockAuditLog({
        user,
        aksi: deactivated ? "USER_DEACTIVATED" : "USER_UPDATED",
        entitas: "User",
        entitasId: saved.id,
        metadata: deactivated ? { nama: saved.nama, alasan: "Dinonaktifkan lewat form akun" } : { nama: saved.nama, diubah },
      });
      setNotice(`Perubahan akun ${saved.nama} disimpan.`);
    } else {
      const { user: saved } = await createMockUser(form, ctx);
      appendMockAuditLog({
        user,
        aksi: "USER_CREATED",
        entitas: "User",
        entitasId: saved.id,
        metadata: { nama: saved.nama, role: saved.role, nomorPeserta: saved.nomorPeserta, kodePengawas: saved.kodePengawas },
      });
      setNotice(`Akun ${saved.nama} (${ROLE_LABEL[saved.role]}) berhasil dibuat${saved.isActive ? " dan langsung aktif" : " dalam keadaan nonaktif"}.`);
    }
    setFormState((prev) => ({ ...prev, open: false }));
    load();
  };

  const loadSample = () => {
    resetMockUserStore();
    setNotice("");
    setMode({ simulateError: false, empty: false });
    load();
  };

  const resetFilters = () => {
    setSearchDraft("");
    setParams({}, { replace: true });
  };

  const { loading, error, data } = state;
  const counts = data?.counts;
  const hasFilter = Boolean(query.q || query.role || query.status);
  const from = data && data.total > 0 ? (data.page - 1) * data.pageSize + 1 : 0;
  const to = data ? Math.min(data.page * data.pageSize, data.total) : 0;

  return (
    <div className="participant-shell">
      <RoleTopBar user={user} subtitle="Panel Admin: Akun Pengguna" />

      <main className="dashboard-main">
        <section className="stub-toolbar" aria-label="Kontrol pratinjau data tiruan akun pengguna">
          <div className="stub-toolbar-label">
            <span className="stub-tag">DATA TIRUAN</span>
            <span>
              Daftar akun pengguna (stub <code>GET /api/admin/users</code>).
            </span>
          </div>
          <div className="stub-controls">
            <button type="button" className="stub-btn" onClick={loadSample}>
              Muat Data Contoh
            </button>
            <button type="button" className="stub-btn" onClick={() => setMode({ simulateError: false, empty: true })}>
              Uji Daftar Kosong
            </button>
            <button type="button" className="stub-btn" onClick={() => setMode({ simulateError: true, empty: false })}>
              Uji Gagal Muat
            </button>
          </div>
        </section>

        <section className="session-banner">
          <div className="session-heading">
            <h1>Akun Pengguna</h1>
            <div className="session-meta-row">
              <span>Total: {counts?.total ?? "–"}</span>
              <span className="meta-divider" aria-hidden="true">/</span>
              <span>Aktif: {counts?.aktif ?? "–"}</span>
              <span className="meta-divider" aria-hidden="true">/</span>
              <span>Nonaktif: {counts?.nonaktif ?? "–"}</span>
            </div>
          </div>
          <div className="session-banner-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={mode.empty || mode.simulateError}
              onClick={() => setFormState({ open: true, mode: "create", user: null })}
            >
              + Tambah Akun
            </button>
          </div>
        </section>

        {notice && (
          <div className="transition-banner" role="status">
            <div className="transition-banner-body">
              <span className="transition-banner-title">Akun Tersimpan (Data Tiruan)</span>
              <span>{notice}</span>
            </div>
            <button type="button" className="stub-btn" onClick={() => setNotice("")}>
              Tutup
            </button>
          </div>
        )}

        {error && (
          <section className="state-panel state-panel--error" role="alert">
            <span className="status-badge status-badge--expired">Gagal Memuat</span>
            <h2>Daftar akun tidak dapat ditampilkan</h2>
            <p>{error}</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => (mode.simulateError ? setMode({ simulateError: false, empty: false }) : load())}
            >
              Muat Ulang Data
            </button>
          </section>
        )}

        {!error && !data && loading && (
          <section className="state-panel" aria-busy="true">
            <h2>Memuat daftar akun…</h2>
            <p>Mengambil akun admin, pengawas, dan peserta beserta status aktifnya.</p>
          </section>
        )}

        {!error && data && counts.total === 0 && (
          <section className="state-panel">
            <span className="status-badge status-badge--pending">Belum Ada Akun</span>
            <h2>Belum ada akun pengguna</h2>
            <p>Akun pengawas dan peserta yang dibuat panitia akan muncul di sini.</p>
            <button type="button" className="btn btn-secondary" onClick={loadSample}>
              Muat Data Contoh
            </button>
          </section>
        )}

        {!error && data && counts.total > 0 && (
          <section className="schedule-section user-list-card" aria-label="Daftar akun pengguna" aria-busy={loading}>
            <div className="user-list-filters">
              <label className="monitor-search-field user-list-search">
                <span className="sr-only">Cari nama, email, nomor peserta, atau kode pengawas</span>
                <input
                  type="search"
                  className="monitor-search-input"
                  placeholder="Cari nama, email, nomor peserta, kode pengawas…"
                  value={searchDraft}
                  maxLength={100}
                  onChange={(e) => setSearchDraft(e.target.value)}
                />
              </label>

              <div className="feedback-filter-row" role="group" aria-label="Filter peran">
                {ROLE_FILTERS.map((item) => {
                  const active = (query.role || "") === item.key;
                  return (
                    <button
                      key={item.key || "ALL"}
                      type="button"
                      className={`stub-btn ${active ? "stub-btn--active" : ""}`}
                      aria-pressed={active}
                      onClick={() => updateQuery({ role: item.key || null })}
                    >
                      {item.label} ({counts[item.countKey]})
                    </button>
                  );
                })}
              </div>

              <div className="user-list-selects">
                <label className="form-field user-list-select">
                  <span className="form-label">Status</span>
                  <select
                    className="form-input"
                    value={query.status || ""}
                    onChange={(e) => updateQuery({ status: e.target.value || null })}
                  >
                    <option value="">Semua status</option>
                    <option value="AKTIF">Aktif</option>
                    <option value="NONAKTIF">Nonaktif</option>
                  </select>
                </label>
                <label className="form-field user-list-select">
                  <span className="form-label">Urutkan</span>
                  <select className="form-input" value={query.sort} onChange={(e) => updateQuery({ sort: e.target.value })}>
                    <option value="nama">Nama (A–Z)</option>
                    <option value="terbaru">Terbaru dibuat</option>
                  </select>
                </label>
              </div>
            </div>

            <p className="user-list-summary" role="status" aria-live="polite">
              {loading
                ? "Memperbarui daftar…"
                : data.total === 0
                  ? "Tidak ada akun yang cocok."
                  : `Menampilkan ${from}–${to} dari ${data.total} akun${hasFilter ? " (terfilter)" : ""}.`}
            </p>

            {data.total === 0 ? (
              <div className="admin-empty-filter-box" role="status">
                <strong>Tidak ada akun yang cocok</strong>
                <p className="station-cell-desc">
                  {query.q ? `Tidak ditemukan akun untuk "${query.q}". ` : ""}Ubah kata kunci atau filter untuk melihat
                  akun lain.
                </p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
                  Reset Filter
                </button>
              </div>
            ) : (
              <div className="schedule-table-wrap">
                <table className="schedule-table user-table">
                  <caption className="sr-only">Daftar akun pengguna, halaman {data.page} dari {data.totalPages}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Nama</th>
                      <th scope="col">Email</th>
                      <th scope="col">Peran</th>
                      <th scope="col">No. Peserta / Kode</th>
                      <th scope="col">Status</th>
                      <th scope="col">Dibuat</th>
                      <th scope="col">
                        <span className="sr-only">Aksi</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.users.map((u) => {
                      const isSelf = user && (u.id === user.id || u.email === user.email);
                      return (
                        <tr key={u.id} className={u.isActive ? "" : "user-row--inactive"}>
                          <td>
                            <span className="station-cell-title">{u.nama}</span>
                            {isSelf && <span className="user-self-tag">Anda</span>}
                          </td>
                          <td className="user-email">{u.email}</td>
                          <td>
                            <span className={`role-pill role-pill--${u.role.toLowerCase()}`}>{ROLE_LABEL[u.role]}</span>
                          </td>
                          <td className="participant-id">{u.nomorPeserta || u.kodePengawas || "—"}</td>
                          <td>
                            <span className={`status-badge ${u.isActive ? "status-badge--running" : "status-badge--expired"}`}>
                              {u.isActive ? "Aktif" : "Nonaktif"}
                            </span>
                          </td>
                          <td>{formatDate(u.createdAt)}</td>
                          <td className="user-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              aria-label={`Ubah akun ${u.nama}`}
                              onClick={() => setFormState({ open: true, mode: "edit", user: u })}
                            >
                              Ubah
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {data.totalPages > 1 && (
              <nav className="user-pagination" aria-label="Halaman daftar akun">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={data.page <= 1 || loading}
                  onClick={() => updateQuery({ page: data.page - 1 })}
                >
                  ‹ Sebelumnya
                </button>
                <span>
                  Halaman {data.page} dari {data.totalPages}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={data.page >= data.totalPages || loading}
                  onClick={() => updateQuery({ page: data.page + 1 })}
                >
                  Berikutnya ›
                </button>
              </nav>
            )}
          </section>
        )}
      </main>

      <UserFormModal
        isOpen={formState.open}
        mode={formState.mode}
        user={formState.user}
        existingUsers={getMockUserStore()}
        currentUserId={user?.id || null}
        onClose={closeForm}
        onSubmit={handleSubmitUser}
      />
    </div>
  );
}
