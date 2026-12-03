import React, { useEffect, useMemo, useState } from "react";
import {
  MOCK_PARTICIPANT_DIRECTORY,
  findConflictingSession,
  parseParticipantNumbers,
  validateParticipantRegistration,
} from "../../features/admin/mockAdminSessions";

const PARTICIPANT_STATUS_META = {
  TERDAFTAR: { label: "Terdaftar", className: "status-badge--pending" },
  SEDANG_UJIAN: { label: "Sedang Ujian", className: "status-badge--running" },
  SELESAI: { label: "Selesai", className: "status-badge--locked" },
};

/**
 * Panel peserta sesi gelombang: kuota, pencarian/filter, pendaftaran dari direktori peserta,
 * dan pembatalan pendaftaran selama sesi masih Terjadwal (data tiruan).
 * Pendaftaran dicek langsung terhadap duplikat (input, sesi ini, sesi lain yang bentrok) dan sisa kuota.
 */
export default function SessionParticipantPanel({
  session,
  allSessions = [],
  isBusy = false,
  actionError = "",
  onRegister,
  onRemove,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [pickedIds, setPickedIds] = useState([]);
  const [nomorInput, setNomorInput] = useState("");
  const [simulateServerError, setSimulateServerError] = useState(false);

  useEffect(() => {
    setSearchQuery("");
    setStatusFilter("ALL");
    setIsPickerOpen(false);
    setPickedIds([]);
    setNomorInput("");
    setSimulateServerError(false);
  }, [session?.id]);

  const participants = session?.participants || [];
  const canEdit = session?.status === "TERJADWAL";
  const capacity = session?.kapasitasMaksimal || 0;
  const remainingSeats = Math.max(capacity - participants.length, 0);
  const fillPercent = capacity > 0 ? Math.min(Math.round((participants.length / capacity) * 100), 100) : 0;

  const counts = useMemo(
    () => ({
      ALL: participants.length,
      TERDAFTAR: participants.filter((p) => p.status === "TERDAFTAR").length,
      SEDANG_UJIAN: participants.filter((p) => p.status === "SEDANG_UJIAN").length,
      SELESAI: participants.filter((p) => p.status === "SELESAI").length,
    }),
    [participants]
  );

  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return participants.filter((p) => {
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (
        q &&
        !p.nama.toLowerCase().includes(q) &&
        !p.nomorPeserta.toLowerCase().includes(q) &&
        !p.email.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [participants, statusFilter, searchQuery]);

  const availableCandidates = useMemo(
    () =>
      MOCK_PARTICIPANT_DIRECTORY.filter(
        (person) => !participants.some((p) => p.userId === person.userId)
      ).map((person) => ({
        ...person,
        conflict: session ? findConflictingSession(session, person.userId, allSessions) : null,
      })),
    [participants, session, allSessions]
  );

  const parsedNomor = useMemo(() => parseParticipantNumbers(nomorInput), [nomorInput]);
  const hasSelection = pickedIds.length > 0 || parsedNomor.length > 0;

  const registrationCheck = useMemo(
    () =>
      session
        ? validateParticipantRegistration(
            session,
            { userIds: pickedIds, nomorPeserta: parsedNomor },
            { allSessions }
          )
        : null,
    [session, pickedIds, parsedNomor, allSessions]
  );

  if (!session) return null;

  const togglePick = (userId) => {
    setPickedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleRegister = async () => {
    if (!registrationCheck?.isValid) return;
    const ok = await onRegister?.(registrationCheck.acceptedIds, { simulateServerError });
    if (ok) {
      setPickedIds([]);
      setNomorInput("");
      setIsPickerOpen(false);
      setSimulateServerError(false);
    }
  };

  return (
    <section className="participant-panel" aria-label="Panel peserta sesi">
      <div className="participant-panel-head">
        <div className="participant-panel-quota">
          <div className="readiness-title-row">
            <h3>Kuota Peserta Sesi</h3>
            <span className={`status-badge ${remainingSeats === 0 ? "status-badge--expired" : "status-badge--scheduled"}`}>
              {participants.length}/{capacity} terisi
            </span>
          </div>
          <div
            className="readiness-meter-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={fillPercent}
            aria-label={`Kuota peserta terisi ${fillPercent} persen`}
          >
            <div
              className={`readiness-meter-fill ${remainingSeats === 0 ? "" : "readiness-meter-fill--ready"}`}
              style={{ width: `${fillPercent}%` }}
            />
          </div>
          <span className="station-cell-desc">Sisa {remainingSeats} kursi dari kuota sesi.</span>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={!canEdit || isBusy || remainingSeats === 0}
          aria-expanded={isPickerOpen}
          onClick={() => setIsPickerOpen((prev) => !prev)}
        >
          {isPickerOpen ? "Tutup Pendaftaran" : "+ Daftarkan Peserta"}
        </button>
      </div>

      {!canEdit && (
        <div className="admin-info-strip" role="status">
          Sesi berstatus {session.status === "BERJALAN" ? "Berjalan" : "Selesai/Dibatalkan"}: daftar
          peserta terkunci dan hanya dapat dilihat.
        </div>
      )}

      {isPickerOpen && canEdit && (
        <div className="participant-picker" aria-label="Pilih peserta untuk didaftarkan">
          <div className="participant-picker-head">
            <strong>Direktori Peserta (Data Tiruan)</strong>
            <span className="station-cell-desc">
              {registrationCheck?.acceptedIds.length || 0} siap didaftarkan · sisa{" "}
              {remainingSeats} kursi
            </span>
          </div>

          {availableCandidates.length === 0 ? (
            <p className="action-log-empty">Seluruh peserta di direktori sudah terdaftar pada sesi ini.</p>
          ) : (
            <ul className="participant-picker-list">
              {availableCandidates.map((person) => (
                <li key={person.userId}>
                  <label
                    className={`form-checkbox-label ${person.conflict ? "participant-picker-item--conflict" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={pickedIds.includes(person.userId)}
                      onChange={() => togglePick(person.userId)}
                      disabled={isBusy || Boolean(person.conflict)}
                    />
                    <span>
                      <span className="participant-id">{person.nomorPeserta}</span> — {person.nama}
                      <span className="station-cell-desc"> ({person.email})</span>
                      {person.conflict && (
                        <span className="status-badge status-badge--expired participant-conflict-badge">
                          Bentrok: {person.conflict.namaSesi}
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}

          <div className="form-field">
            <label htmlFor="participant-number-input" className="form-label">
              Tambah via Nomor Peserta
            </label>
            <textarea
              id="participant-number-input"
              className="form-input"
              rows={2}
              placeholder="Contoh: OSCE-2026-0107, OSCE-2026-0108"
              value={nomorInput}
              onChange={(e) => setNomorInput(e.target.value)}
              disabled={isBusy}
            />
            <span className="form-hint-text">
              Pisahkan dengan koma atau baris baru. Nomor ganda, yang sudah terdaftar, atau bentrok
              dengan sesi lain akan ditolak.
            </span>
          </div>

          {hasSelection && registrationCheck?.issues.length > 0 && (
            <ul className="participant-issue-list" role="alert" aria-label="Masalah pendaftaran peserta">
              {registrationCheck.issues.map((issue, idx) => (
                <li
                  key={`${issue.type}-${issue.ref || ""}-${idx}`}
                  className={issue.type === "capacity" ? "participant-issue--capacity" : ""}
                >
                  {issue.message}
                </li>
              ))}
            </ul>
          )}

          <label className="form-checkbox-label">
            <input
              type="checkbox"
              checked={simulateServerError}
              onChange={(e) => setSimulateServerError(e.target.checked)}
              disabled={isBusy}
            />
            <span>Simulasikan penolakan pendaftaran dari server</span>
          </label>

          <div className="waiting-actions-row">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={isBusy || !registrationCheck?.isValid}
              onClick={handleRegister}
            >
              {isBusy
                ? "Mendaftarkan..."
                : `Daftarkan ${registrationCheck?.acceptedIds.length || ""} Peserta`}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={isBusy}
              onClick={() => {
                setPickedIds([]);
                setNomorInput("");
                setIsPickerOpen(false);
              }}
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {actionError && (
        <div className="inline-feedback inline-feedback--locked participant-panel-feedback" role="alert">
          {actionError}
        </div>
      )}

      <div className="admin-filter-stack">
        <div className="admin-search-row">
          <label className="monitor-search-field">
            <span className="sr-only">Cari peserta berdasarkan nama, nomor, atau email</span>
            <input
              type="search"
              className="monitor-search-input"
              placeholder="Cari nama, nomor peserta, atau email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </label>
        </div>
        <div className="feedback-filter-row" role="group" aria-label="Filter status peserta">
          {[
            { key: "ALL", label: "Semua" },
            { key: "TERDAFTAR", label: "Terdaftar" },
            { key: "SEDANG_UJIAN", label: "Sedang Ujian" },
            { key: "SELESAI", label: "Selesai" },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              className={`stub-btn ${statusFilter === item.key ? "stub-btn--active" : ""}`}
              aria-pressed={statusFilter === item.key}
              onClick={() => setStatusFilter(item.key)}
            >
              {item.label} ({counts[item.key]})
            </button>
          ))}
        </div>
      </div>

      {participants.length === 0 ? (
        <p className="action-log-empty" style={{ padding: "20px 24px" }}>
          Belum ada peserta terdaftar pada sesi gelombang ini.
          {canEdit ? " Gunakan tombol Daftarkan Peserta untuk menambahkan dari direktori." : ""}
        </p>
      ) : filteredParticipants.length === 0 ? (
        <div className="admin-empty-filter-box" role="status">
          <strong>Tidak ada peserta yang cocok</strong>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setSearchQuery("");
              setStatusFilter("ALL");
            }}
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="schedule-table-wrap">
          <table className="schedule-table">
            <thead>
              <tr>
                <th scope="col">No. Peserta</th>
                <th scope="col">Nama &amp; Email</th>
                <th scope="col">Station Awal</th>
                <th scope="col">Status</th>
                {canEdit && <th scope="col">Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {filteredParticipants.map((p) => {
                const badge = PARTICIPANT_STATUS_META[p.status] || PARTICIPANT_STATUS_META.TERDAFTAR;
                return (
                  <tr key={p.id}>
                    <td className="participant-id">{p.nomorPeserta}</td>
                    <td>
                      <div className="station-cell-title">{p.nama}</div>
                      <div className="station-cell-desc">{p.email}</div>
                    </td>
                    <td className="rotation-num">
                      Station #{String(p.urutanMulaiStation).padStart(2, "0")}
                    </td>
                    <td>
                      <span className={`status-badge ${badge.className}`}>{badge.label}</span>
                    </td>
                    {canEdit && (
                      <td>
                        <button
                          type="button"
                          className="stub-btn"
                          disabled={isBusy}
                          onClick={() => onRemove?.(p)}
                          aria-label={`Keluarkan ${p.nama} dari sesi`}
                        >
                          Keluarkan
                        </button>
                      </td>
                    )}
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
