import React, { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import RoleTopBar from "../../components/common/RoleTopBar";
import { ROLE_LABEL } from "../../features/auth/auth";
import { useRoleUser } from "../../features/auth/useRoleUser";
import {
  AUDIT_CATEGORIES,
  describeAuditLog,
  fetchMockAuditLogs,
  getAuditActionMeta,
  normalizeAuditQuery,
  resetMockAuditStore,
  toLocalDateKey,
} from "../../features/admin/mockAuditLogs";

const CATEGORY_LABEL = Object.fromEntries(AUDIT_CATEGORIES.map((c) => [c.key, c.label]));
const PERAN_LABEL = { ...ROLE_LABEL, SISTEM: "Sistem / tanpa akun" };
const ACTOR_ROLES = ["ADMIN", "PENGAWAS", "PESERTA"];

function formatTime(iso) {
  try {
    return new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(new Date(iso));
  } catch {
    return "-";
  }
}

function formatDay(iso) {
  try {
    return new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
  } catch {
    return "-";
  }
}

function formatMetaValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) return value.length ? value.join(", ") : "—";
  if (typeof value === "boolean") return value ? "ya" : "tidak";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function readQuery(params) {
  return normalizeAuditQuery({
    q: params.get("q") || "",
    kategori: params.get("kategori") || "",
    aksi: params.get("aksi") || "",
    peran: params.get("peran") || "",
    pelaku: params.get("pelaku") || "",
    dari: params.get("dari") || "",
    sampai: params.get("sampai") || "",
    page: params.get("hal") || "1",
  });
}

function writeQuery(query) {
  const next = {};
  ["q", "kategori", "aksi", "peran", "pelaku", "dari", "sampai"].forEach((key) => {
    if (query[key]) next[key] = query[key];
  });
  if (query.page > 1) next.hal = String(query.page);
  return next;
}

/** Panel Admin: log audit hanya-baca (stub GET /api/admin/audit-logs). */
export default function LogAuditPage() {
  const { user } = useRoleUser("ADMIN");
  const [params, setParams] = useSearchParams();
  const query = readQuery(params);
  const [searchDraft, setSearchDraft] = useState(query.q);
  const [mode, setMode] = useState({ simulateError: false, empty: false });
  const [state, setState] = useState({ loading: true, error: "", data: null });
  const [expandedId, setExpandedId] = useState(null);
  const requestRef = useRef(0);

  const updateQuery = useCallback(
    (patch) => {
      const next = { ...readQuery(params), ...patch };
      if (!("page" in patch)) next.page = 1;
      setParams(writeQuery(next), { replace: true });
    },
    [params, setParams]
  );

  const queryKey = params.toString();
  const load = useCallback(async () => {
    const reqId = ++requestRef.current;
    const current = readQuery(new URLSearchParams(queryKey));
    // Rentang tanggal terbalik tidak dikirim ke server; muat tanpa filter tanggal agar ringkasan tetap tampil.
    const request = current.rangeError ? { ...current, dari: null, sampai: null } : current;
    setState((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const data = await fetchMockAuditLogs(request, mode);
      if (reqId !== requestRef.current) return;
      setState({ loading: false, error: "", data });
    } catch (err) {
      if (reqId !== requestRef.current) return;
      setState({ loading: false, error: err.message || "Gagal memuat log audit.", data: null });
    }
  }, [queryKey, mode]);

  useEffect(() => {
    document.title = "Log Audit | OSCE Farma 3D";
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (searchDraft.trim() === query.q) return undefined;
    const t = setTimeout(() => updateQuery({ q: searchDraft.trim() }), 300);
    return () => clearTimeout(t);
  }, [searchDraft, query.q, updateQuery]);

  const today = toLocalDateKey(new Date().toISOString());
  const sevenDaysAgo = toLocalDateKey(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString());
  const quickRanges = [
    { key: "today", label: "Hari ini", dari: today, sampai: today },
    { key: "week", label: "7 hari", dari: sevenDaysAgo, sampai: today },
    { key: "all", label: "Semua waktu", dari: null, sampai: null },
  ];

  const facets = state.data?.facets || { pelaku: [], aksi: [] };
  const findActor = (id) => facets.pelaku.find((a) => a.id === id) || null;

  /** Peran & pelaku harus konsisten: ganti peran membuang pelaku yang perannya berbeda. */
  const changePeran = (peran) => {
    const actor = findActor(query.pelaku);
    const keepActor = actor && peran && actor.role === peran;
    updateQuery({ peran: peran || null, pelaku: keepActor ? query.pelaku : null });
  };
  const changePelaku = (id) => {
    const actor = findActor(id);
    updateQuery({ pelaku: id || null, peran: actor ? actor.role : query.peran === "SISTEM" ? null : query.peran });
  };
  /** Kategori & aksi harus konsisten: memilih aksi ikut memilih kategorinya. */
  const changeKategori = (kategori) => {
    const keepAksi = query.aksi && kategori && getAuditActionMeta(query.aksi).kategori === kategori;
    updateQuery({ kategori: kategori || null, aksi: keepAksi ? query.aksi : null });
  };
  const changeAksi = (aksi) => {
    updateQuery({ aksi: aksi || null, kategori: aksi ? getAuditActionMeta(aksi).kategori : query.kategori });
  };

  const activeChips = [
    query.q && { key: "q", label: `Kata kunci: "${query.q}"`, clear: () => { setSearchDraft(""); updateQuery({ q: null }); } },
    query.peran && { key: "peran", label: `Peran: ${PERAN_LABEL[query.peran]}`, clear: () => changePeran(null) },
    query.pelaku && {
      key: "pelaku",
      label: `Pelaku: ${findActor(query.pelaku)?.nama || query.pelaku}`,
      clear: () => updateQuery({ pelaku: null }),
    },
    query.kategori && { key: "kategori", label: `Kategori: ${CATEGORY_LABEL[query.kategori]}`, clear: () => changeKategori(null) },
    query.aksi && { key: "aksi", label: `Aksi: ${getAuditActionMeta(query.aksi).label}`, clear: () => updateQuery({ aksi: null }) },
    (query.dari || query.sampai) && {
      key: "tanggal",
      label: `Tanggal: ${query.dari || "awal"} s.d. ${query.sampai || "kini"}`,
      clear: () => updateQuery({ dari: null, sampai: null }),
    },
  ].filter(Boolean);

  const resetFilters = () => {
    setSearchDraft("");
    setParams({}, { replace: true });
  };

  const loadSample = () => {
    resetMockAuditStore();
    setMode({ simulateError: false, empty: false });
    load();
  };

  const { loading, error, data } = state;
  const counts = data?.counts;
  const hasFilter = activeChips.length > 0;
  const from = data && data.total > 0 ? (data.page - 1) * data.pageSize + 1 : 0;
  const to = data ? Math.min(data.page * data.pageSize, data.total) : 0;

  // Kelompokkan baris per tanggal agar mudah dipindai.
  let lastDay = null;

  return (
    <div className="participant-shell">
      <RoleTopBar user={user} subtitle="Panel Admin: Log Audit" />

      <main className="dashboard-main">
        <section className="stub-toolbar" aria-label="Kontrol pratinjau data tiruan log audit">
          <div className="stub-toolbar-label">
            <span className="stub-tag">DATA TIRUAN</span>
            <span>
              Log audit hanya-baca (stub <code>GET /api/admin/audit-logs</code>). Akun yang dibuat/diubah di halaman Akun
              Pengguna ikut tercatat.
            </span>
          </div>
          <div className="stub-controls">
            <button type="button" className="stub-btn" onClick={loadSample}>
              Muat Data Contoh
            </button>
            <button type="button" className="stub-btn" onClick={() => setMode({ simulateError: false, empty: true })}>
              Uji Log Kosong
            </button>
            <button type="button" className="stub-btn" onClick={() => setMode({ simulateError: true, empty: false })}>
              Uji Gagal Muat
            </button>
          </div>
        </section>

        <section className="session-banner">
          <div className="session-heading">
            <h1>Log Audit</h1>
            <div className="session-meta-row">
              <span>Total catatan: {counts?.total ?? "–"}</span>
              <span className="meta-divider" aria-hidden="true">/</span>
              <span>Perlu perhatian: {counts?.peringatan ?? "–"}</span>
              <span className="meta-divider" aria-hidden="true">/</span>
              <span>Hanya-baca: catatan tidak dapat diubah atau dihapus</span>
            </div>
          </div>
        </section>

        {error && (
          <section className="state-panel state-panel--error" role="alert">
            <span className="status-badge status-badge--expired">Gagal Memuat</span>
            <h2>Log audit tidak dapat ditampilkan</h2>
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
            <h2>Memuat log audit…</h2>
            <p>Mengambil jejak aksi admin, pengawas, peserta, dan sistem.</p>
          </section>
        )}

        {!error && data && counts.total === 0 && (
          <section className="state-panel">
            <span className="status-badge status-badge--pending">Belum Ada Catatan</span>
            <h2>Belum ada aktivitas yang tercatat</h2>
            <p>Aksi penting seperti masuk, perubahan akun, sesi, dan penilaian akan muncul di sini.</p>
            <button type="button" className="btn btn-secondary" onClick={loadSample}>
              Muat Data Contoh
            </button>
          </section>
        )}

        {!error && data && counts.total > 0 && (
          <section className="schedule-section audit-card" aria-label="Daftar log audit" aria-busy={loading}>
            <div className="user-list-filters">
              <label className="monitor-search-field user-list-search">
                <span className="sr-only">Cari aksi, pengguna, entitas, atau IP</span>
                <input
                  type="search"
                  className="monitor-search-input"
                  placeholder="Cari aksi, nama pengguna, ID entitas, IP…"
                  value={searchDraft}
                  maxLength={100}
                  onChange={(e) => setSearchDraft(e.target.value)}
                />
              </label>
            </div>

            <div className="audit-select-row">
              <label className="form-field audit-select">
                <span className="form-label">Peran pelaku</span>
                <select id="audit-filter-peran" className="form-input" value={query.peran || ""} onChange={(e) => changePeran(e.target.value)}>
                  <option value="">Semua peran</option>
                  <option value="ADMIN">Admin</option>
                  <option value="PENGAWAS">Pengawas</option>
                  <option value="PESERTA">Peserta</option>
                  <option value="SISTEM">Sistem / tanpa akun</option>
                </select>
              </label>
              <label className="form-field audit-select">
                <span className="form-label">Pelaku</span>
                <select
                  id="audit-filter-pelaku"
                  className="form-input"
                  value={query.pelaku || ""}
                  disabled={query.peran === "SISTEM"}
                  onChange={(e) => changePelaku(e.target.value)}
                >
                  <option value="">{query.peran === "SISTEM" ? "Tidak berlaku (tanpa akun)" : "Semua pelaku"}</option>
                  {ACTOR_ROLES.filter((role) => !query.peran || query.peran === role).map((role) => {
                    const actors = facets.pelaku.filter((a) => a.role === role);
                    if (!actors.length) return null;
                    return (
                      <optgroup key={role} label={ROLE_LABEL[role]}>
                        {actors.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.nama} ({a.jumlah})
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                  {query.pelaku && !findActor(query.pelaku) && <option value={query.pelaku}>{query.pelaku} (tidak ditemukan)</option>}
                </select>
              </label>
              <label className="form-field audit-select">
                <span className="form-label">Aksi</span>
                <select id="audit-filter-aksi" className="form-input" value={query.aksi || ""} onChange={(e) => changeAksi(e.target.value)}>
                  <option value="">{query.kategori ? `Semua aksi ${CATEGORY_LABEL[query.kategori]}` : "Semua aksi"}</option>
                  {AUDIT_CATEGORIES.filter((c) => !query.kategori || query.kategori === c.key).map((c) => {
                    const actions = facets.aksi.filter((a) => a.kategori === c.key);
                    if (!actions.length) return null;
                    return (
                      <optgroup key={c.key} label={c.label}>
                        {actions.map((a) => (
                          <option key={a.aksi} value={a.aksi}>
                            {a.label} ({a.jumlah})
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
              </label>
            </div>

            <div className="feedback-filter-row audit-category-row" role="group" aria-label="Filter kategori aksi">
              <button
                type="button"
                className={`stub-btn ${!query.kategori ? "stub-btn--active" : ""}`}
                aria-pressed={!query.kategori}
                onClick={() => changeKategori(null)}
              >
                Semua ({counts.total})
              </button>
              {AUDIT_CATEGORIES.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  className={`stub-btn ${query.kategori === c.key ? "stub-btn--active" : ""}`}
                  aria-pressed={query.kategori === c.key}
                  onClick={() => changeKategori(c.key)}
                >
                  {c.label} ({counts.perKategori[c.key]})
                </button>
              ))}
            </div>

            <div className="audit-date-row">
              <div className="feedback-filter-row" role="group" aria-label="Rentang waktu cepat">
                {quickRanges.map((r) => {
                  const active = (query.dari || null) === r.dari && (query.sampai || null) === r.sampai;
                  return (
                    <button
                      key={r.key}
                      type="button"
                      className={`stub-btn ${active ? "stub-btn--active" : ""}`}
                      aria-pressed={active}
                      onClick={() => updateQuery({ dari: r.dari, sampai: r.sampai })}
                    >
                      {r.label}
                    </button>
                  );
                })}
              </div>
              <label className="form-field audit-date-field">
                <span className="form-label">Dari</span>
                <input
                  type="date"
                  className={`form-input ${query.rangeError ? "form-input--error" : ""}`}
                  value={query.dari || ""}
                  max={today}
                  aria-invalid={Boolean(query.rangeError)}
                  aria-describedby={query.rangeError ? "audit-range-error" : undefined}
                  onChange={(e) => updateQuery({ dari: e.target.value || null })}
                />
              </label>
              <label className="form-field audit-date-field">
                <span className="form-label">Sampai</span>
                <input
                  type="date"
                  className={`form-input ${query.rangeError ? "form-input--error" : ""}`}
                  value={query.sampai || ""}
                  max={today}
                  aria-invalid={Boolean(query.rangeError)}
                  onChange={(e) => updateQuery({ sampai: e.target.value || null })}
                />
              </label>
            </div>
            {query.rangeError && (
              <p id="audit-range-error" className="form-error-text" role="alert">
                {query.rangeError}
              </p>
            )}

            {activeChips.length > 0 && (
              <div className="audit-active-filters" aria-label="Filter aktif">
                <span className="audit-active-label">Filter aktif:</span>
                <ul>
                  {activeChips.map((chip) => (
                    <li key={chip.key}>
                      <span>{chip.label}</span>
                      <button type="button" aria-label={`Hapus filter ${chip.label}`} onClick={chip.clear}>
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
                <button type="button" className="stub-btn" onClick={resetFilters}>
                  Hapus semua filter
                </button>
              </div>
            )}

            <p className="user-list-summary" role="status" aria-live="polite">
              {query.rangeError
                ? "Perbaiki rentang tanggal untuk menampilkan log."
                : loading
                  ? "Memperbarui log…"
                  : data.total === 0
                    ? "Tidak ada catatan yang cocok."
                    : `Menampilkan ${from}–${to} dari ${data.total} catatan${hasFilter ? " (terfilter)" : ""}, terbaru di atas.`}
            </p>

            {!query.rangeError && data.total === 0 ? (
              <div className="admin-empty-filter-box" role="status">
                <strong>Tidak ada catatan yang cocok</strong>
                <p className="station-cell-desc">
                  Kombinasi filter terlalu sempit (mis. pelaku ini tidak pernah melakukan aksi tersebut). Hapus salah satu
                  filter aktif di atas.
                </p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
                  Reset Filter
                </button>
              </div>
            ) : !query.rangeError ? (
              <div className="schedule-table-wrap">
                <table className="schedule-table audit-table">
                  <caption className="sr-only">Log audit, halaman {data.page} dari {data.totalPages}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Waktu</th>
                      <th scope="col">Pelaku</th>
                      <th scope="col">Aksi</th>
                      <th scope="col">Keterangan</th>
                      <th scope="col">
                        <span className="sr-only">Rincian</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.logs.map((log) => {
                      const meta = getAuditActionMeta(log.aksi);
                      const day = toLocalDateKey(log.createdAt);
                      const showDay = day !== lastDay;
                      lastDay = day;
                      const expanded = expandedId === log.id;
                      const detailId = `audit-detail-${log.id}`;
                      return (
                        <Fragment key={log.id}>
                          {showDay && (
                            <tr className="audit-day-row">
                              <th scope="rowgroup" colSpan={5}>
                                {day === today ? "Hari ini · " : ""}
                                {formatDay(log.createdAt)}
                              </th>
                            </tr>
                          )}
                          <tr className={meta.warn ? "audit-row--warn" : ""}>
                            <td className="participant-id audit-time">
                              <time dateTime={log.createdAt}>{formatTime(log.createdAt)}</time>
                            </td>
                            <td>
                              {log.user ? (
                                <>
                                  <button
                                    type="button"
                                    className="audit-link station-cell-title"
                                    title="Tampilkan hanya aksi pelaku ini"
                                    aria-pressed={query.pelaku === log.user.id}
                                    onClick={() => changePelaku(query.pelaku === log.user.id ? "" : log.user.id)}
                                  >
                                    {log.user.nama}
                                  </button>
                                  <div>
                                    <span className={`role-pill role-pill--${log.user.role.toLowerCase()}`}>{ROLE_LABEL[log.user.role]}</span>
                                  </div>
                                </>
                              ) : (
                                <span className="audit-system">Sistem / tanpa akun</span>
                              )}
                            </td>
                            <td>
                              <button
                                type="button"
                                className={`audit-link audit-action ${meta.warn ? "audit-action--warn" : ""}`}
                                title="Tampilkan hanya aksi ini"
                                aria-pressed={query.aksi === log.aksi}
                                onClick={() => changeAksi(query.aksi === log.aksi ? "" : log.aksi)}
                              >
                                {meta.warn && <span aria-hidden="true">⚠ </span>}
                                {meta.label}
                              </button>
                              <div className="audit-category">{CATEGORY_LABEL[meta.kategori] || meta.kategori}</div>
                            </td>
                            <td className="audit-desc">{describeAuditLog(log)}</td>
                            <td className="user-actions">
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                aria-expanded={expanded}
                                aria-controls={detailId}
                                onClick={() => setExpandedId(expanded ? null : log.id)}
                              >
                                {expanded ? "Tutup" : "Rincian"}
                              </button>
                            </td>
                          </tr>
                          {expanded && (
                            <tr className="audit-detail-row" id={detailId}>
                              <td colSpan={5}>
                                <dl className="audit-detail">
                                  <div>
                                    <dt>Kode aksi</dt>
                                    <dd className="participant-id">{log.aksi}</dd>
                                  </div>
                                  <div>
                                    <dt>Entitas</dt>
                                    <dd className="participant-id">
                                      {log.entitas} · {log.entitasId}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt>Waktu server</dt>
                                    <dd className="participant-id">{log.createdAt}</dd>
                                  </div>
                                  <div>
                                    <dt>Alamat IP</dt>
                                    <dd className="participant-id">{log.ip || "—"}</dd>
                                  </div>
                                  <div>
                                    <dt>ID pelaku</dt>
                                    <dd className="participant-id">{log.user?.id || "—"}</dd>
                                  </div>
                                  {Object.entries(log.metadata || {}).map(([key, value]) => (
                                    <div key={key}>
                                      <dt>{key}</dt>
                                      <dd>{formatMetaValue(value)}</dd>
                                    </div>
                                  ))}
                                </dl>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}

            {!query.rangeError && data.totalPages > 1 && (
              <nav className="user-pagination" aria-label="Halaman log audit">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={data.page <= 1 || loading}
                  onClick={() => updateQuery({ page: data.page - 1 })}
                >
                  ‹ Lebih baru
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
                  Lebih lama ›
                </button>
              </nav>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
