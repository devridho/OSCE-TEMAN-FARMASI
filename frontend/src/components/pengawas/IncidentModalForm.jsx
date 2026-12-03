import React, { useEffect, useRef, useState } from "react";

const INCIDENT_TEMPLATES = [
  "Koneksi perangkat peserta terputus sementara saat mengerjakan station.",
  "Modul simulasi 3D mengalami kendala pemuatan dan perlu muat ulang.",
  "Peserta memerlukan bantuan teknis perangkat dari pengawas ruang.",
  "Catatan ketertiban atau keterlambatan peserta pada sesi ini.",
];

/**
 * Dialog form pencatatan insiden per peserta/station dari baris Papan Pantau Pengawas.
 * Mendukung penutupan dengan Escape, validasi catatan minimal 5 karakter, dan
 * pemetaan langsung ke kontrak POST /api/supervisor/attempts/:id/incidents.
 */
export default function IncidentModalForm({
  participant,
  isSubmitting = false,
  onClose,
  onSubmit,
}) {
  const [catatan, setCatatan] = useState("");
  const [validationError, setValidationError] = useState("");
  const textareaRef = useRef(null);

  useEffect(() => {
    if (!participant) return undefined;
    setCatatan("");
    setValidationError("");
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !isSubmitting) {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [participant, isSubmitting, onClose]);

  if (!participant) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    const trimmed = catatan.trim();
    if (trimmed.length < 5) {
      setValidationError("Catatan insiden wajib diisi minimal 5 karakter.");
      return;
    }
    if (trimmed.length > 500) {
      setValidationError("Catatan insiden maksimal 500 karakter.");
      return;
    }

    setValidationError("");
    try {
      await onSubmit?.({
        participantId: participant.participantId,
        attemptId: participant.activeAttemptId,
        stationIndex: participant.currentStationIndex,
        catatan: trimmed,
      });
    } catch (err) {
      setValidationError(err.message || "Gagal menyimpan catatan insiden.");
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose?.();
        }
      }}
    >
      <div
        className="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="incident-modal-title"
      >
        <div className="modal-header">
          <div>
            <span className="station-sequence-label">CATAT INSIDEN PENGAWAS</span>
            <h2 id="incident-modal-title">{participant.nama}</h2>
          </div>
          <button
            type="button"
            className="stub-btn"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup form catat insiden"
          >
            Tutup
          </button>
        </div>

        <dl className="modal-context-strip">
          <div className="station-detail-item">
            <dt className="station-detail-label">Nomor Peserta</dt>
            <dd className="station-detail-value participant-id" style={{ margin: 0 }}>
              {participant.nomorPeserta}
            </dd>
          </div>
          <div className="station-detail-item">
            <dt className="station-detail-label">Station Saat Ini</dt>
            <dd className="station-detail-value" style={{ margin: 0 }}>
              {participant.currentStationIndex > 0
                ? `Station #${participant.currentStationIndex} (${participant.activeStationName})`
                : "Belum masuk station"}
            </dd>
          </div>
        </dl>

        <form onSubmit={handleSubmit} className="modal-form" noValidate>
          <div className="incident-template-group">
            <span className="station-detail-label">Template cepat (opsional):</span>
            <div className="incident-template-chips">
              {INCIDENT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl}
                  type="button"
                  className="stub-btn"
                  disabled={isSubmitting}
                  onClick={() => {
                    setCatatan(tpl);
                    setValidationError("");
                    textareaRef.current?.focus();
                  }}
                >
                  {tpl.slice(0, 44)}...
                </button>
              ))}
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="incident-note-input" className="form-label">
              Catatan Kejadian / Insiden
            </label>
            <textarea
              ref={textareaRef}
              id="incident-note-input"
              className="form-textarea"
              rows={4}
              maxLength={500}
              placeholder="Tuliskan kronologi singkat insiden yang terjadi pada peserta ini..."
              value={catatan}
              onChange={(e) => {
                setCatatan(e.target.value);
                if (validationError) setValidationError("");
              }}
              disabled={isSubmitting}
              required
            />
            <div className="form-field-foot">
              <span>Tercatat dengan waktu server dan identitas pengawas.</span>
              <span className="participant-id">{catatan.trim().length}/500</span>
            </div>
          </div>

          {validationError && (
            <div className="inline-feedback inline-feedback--locked" role="alert">
              {validationError}
            </div>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
              {isSubmitting ? "Menyimpan Insiden..." : "Simpan Catatan Insiden"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
