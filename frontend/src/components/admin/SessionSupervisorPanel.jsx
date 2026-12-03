import React, { useEffect, useMemo, useState } from "react";
import {
  MOCK_SUPERVISOR_DIRECTORY,
  findSupervisorConflict,
  parseParticipantNumbers,
  validateSupervisorAssignment,
} from "../../features/admin/mockAdminSessions";

function formatAssignedAt(iso) {
  if (!iso) return "-";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return "-";
  }
}

/**
 * Panel pengawas sesi gelombang: ringkasan rasio pengawas-peserta, penugasan dari direktori
 * pengawas, dan pencabutan penugasan selama sesi masih Terjadwal (data tiruan).
 * Validasi duplikat (input ganda, sudah ditugaskan, bentrok jadwal sesi lain) tampil langsung di UI.
 */
export default function SessionSupervisorPanel({
  session,
  allSessions = [],
  isBusy = false,
  actionError = "",
  onAssign,
  onRemove,
}) {
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [pickedIds, setPickedIds] = useState([]);
  const [kodeInput, setKodeInput] = useState("");
  const [simulateServerError, setSimulateServerError] = useState(false);

  useEffect(() => {
    setIsPickerOpen(false);
    setPickedIds([]);
    setKodeInput("");
    setSimulateServerError(false);
  }, [session?.id]);

  const supervisors = session?.supervisors || [];
  const participantCount = session?.participants?.length || 0;
  const canAssign = session?.status === "TERJADWAL" || session?.status === "BERJALAN";
  const canRemove = session?.status === "TERJADWAL";

  const directoryRows = useMemo(
    () =>
      MOCK_SUPERVISOR_DIRECTORY.map((person) => ({
        ...person,
        alreadyAssigned: supervisors.some((s) => s.userId === person.userId),
        conflict: session ? findSupervisorConflict(session, person.userId, allSessions) : null,
      })),
    [supervisors, session, allSessions]
  );
  const availableSupervisors = directoryRows.filter((row) => !row.alreadyAssigned && !row.conflict);

  const parsedKode = useMemo(() => parseParticipantNumbers(kodeInput), [kodeInput]);
  const hasSelection = pickedIds.length > 0 || parsedKode.length > 0;
  const assignmentCheck = useMemo(
    () =>
      session
        ? validateSupervisorAssignment(
            session,
            { userIds: pickedIds, kodePengawas: parsedKode },
            { allSessions }
          )
        : null,
    [session, pickedIds, parsedKode, allSessions]
  );

  if (!session) return null;

  const ratioText =
    supervisors.length === 0
      ? "Belum ada pengawas"
      : `1 pengawas : ${Math.ceil(participantCount / supervisors.length)} peserta`;

  const togglePick = (userId) => {
    setPickedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleAssign = async () => {
    if (!assignmentCheck?.isValid) return;
    const ok = await onAssign?.(assignmentCheck.acceptedIds, { simulateServerError });
    if (ok) {
      setPickedIds([]);
      setKodeInput("");
      setIsPickerOpen(false);
      setSimulateServerError(false);
    }
  };

  return (
    <section className="participant-panel" aria-label="Panel pengawas sesi">
      <div className="participant-panel-head">
        <div className="participant-panel-quota">
          <div className="readiness-title-row">
            <h3>Pengawas Ruang Sesi</h3>
            <span
              className={`status-badge ${
                supervisors.length === 0 ? "status-badge--expired" : "status-badge--scheduled"
              }`}
            >
              {supervisors.length} ditugaskan
            </span>
          </div>
          <span className="station-cell-desc">
            Rasio pemantauan: {ratioText} ({participantCount} peserta terdaftar).
          </span>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={!canAssign || isBusy}
          aria-expanded={isPickerOpen}
          onClick={() => setIsPickerOpen((prev) => !prev)}
        >
          {isPickerOpen ? "Tutup Penugasan" : "+ Tugaskan Pengawas"}
        </button>
      </div>

      {supervisors.length === 0 && canAssign && (
        <div className="admin-warning-strip" role="status">
          Sesi ini belum memiliki pengawas. Tugaskan minimal satu pengawas sebelum sesi dimulai agar
          progres peserta dapat dipantau.
        </div>
      )}

      {!canAssign && (
        <div className="admin-info-strip" role="status">
          Sesi sudah Selesai/Dibatalkan: daftar pengawas hanya dapat dilihat.
        </div>
      )}

      {canAssign && !canRemove && (
        <div className="admin-info-strip" role="status">
          Sesi sedang Berjalan: pengawas tambahan masih bisa ditugaskan, tetapi penugasan tidak dapat
          dicabut.
        </div>
      )}

      {isPickerOpen && canAssign && (
        <div className="participant-picker" aria-label="Pilih pengawas untuk ditugaskan">
          <div className="participant-picker-head">
            <strong>Direktori Pengawas (Data Tiruan)</strong>
            <span className="station-cell-desc">
              {assignmentCheck?.acceptedIds.length || 0} siap ditugaskan ·{" "}
              {availableSupervisors.length} tersedia
            </span>
          </div>

          {availableSupervisors.length === 0 && (
            <p className="action-log-empty">
              Tidak ada pengawas lain yang bebas: semuanya sudah ditugaskan di sesi ini atau bentrok
              jadwal.
            </p>
          )}
          <ul className="participant-picker-list">
            {directoryRows.map((person) => {
              const locked = person.alreadyAssigned || Boolean(person.conflict);
              return (
                <li key={person.userId}>
                  <label
                    className={`form-checkbox-label ${locked ? "participant-picker-item--conflict" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={person.alreadyAssigned || pickedIds.includes(person.userId)}
                      onChange={() => togglePick(person.userId)}
                      disabled={isBusy || locked}
                    />
                    <span>
                      <span className="participant-id">{person.kodePengawas}</span> — {person.nama}
                      <span className="station-cell-desc"> ({person.email})</span>
                      {person.alreadyAssigned ? (
                        <span className="status-badge status-badge--locked participant-conflict-badge">
                          Sudah ditugaskan
                        </span>
                      ) : person.conflict ? (
                        <span className="status-badge status-badge--expired participant-conflict-badge">
                          Bentrok: {person.conflict.namaSesi}
                        </span>
                      ) : null}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>

          <div className="form-field">
            <label htmlFor="supervisor-code-input" className="form-label">
              Tambah via Kode Pengawas
            </label>
            <textarea
              id="supervisor-code-input"
              className="form-input"
              rows={2}
              placeholder="Contoh: PGW-003, PGW-004"
              value={kodeInput}
              onChange={(e) => setKodeInput(e.target.value)}
              disabled={isBusy}
            />
            <span className="form-hint-text">
              Pisahkan dengan koma atau baris baru. Kode ganda, yang sudah ditugaskan, atau bentrok
              jadwal akan ditolak.
            </span>
          </div>

          {hasSelection && assignmentCheck?.issues.length > 0 && (
            <ul className="participant-issue-list" role="alert" aria-label="Masalah penugasan pengawas">
              {assignmentCheck.issues.map((issue, idx) => (
                <li key={`${issue.type}-${issue.ref || ""}-${idx}`}>{issue.message}</li>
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
            <span>Simulasikan penolakan penugasan dari server</span>
          </label>

          <div className="waiting-actions-row">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={isBusy || !assignmentCheck?.isValid}
              onClick={handleAssign}
            >
              {isBusy
                ? "Menugaskan..."
                : `Tugaskan ${assignmentCheck?.acceptedIds.length || ""} Pengawas`}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={isBusy}
              onClick={() => {
                setPickedIds([]);
                setKodeInput("");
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

      {supervisors.length === 0 ? (
        <p className="action-log-empty" style={{ padding: "20px 24px" }}>
          Belum ada pengawas ruang yang ditugaskan untuk memantau sesi ini.
        </p>
      ) : (
        <div className="schedule-table-wrap">
          <table className="schedule-table">
            <thead>
              <tr>
                <th scope="col">Kode</th>
                <th scope="col">Nama &amp; Email</th>
                <th scope="col">Ditugaskan</th>
                {canRemove && <th scope="col">Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {supervisors.map((sup) => (
                <tr key={sup.id}>
                  <td className="participant-id">{sup.kodePengawas}</td>
                  <td>
                    <div className="station-cell-title">{sup.nama}</div>
                    <div className="station-cell-desc">{sup.email}</div>
                  </td>
                  <td className="station-cell-desc">{formatAssignedAt(sup.assignedAt)}</td>
                  {canRemove && (
                    <td>
                      <button
                        type="button"
                        className="stub-btn"
                        disabled={isBusy}
                        onClick={() => onRemove?.(sup)}
                        aria-label={`Cabut penugasan ${sup.nama}`}
                      >
                        Cabut
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
