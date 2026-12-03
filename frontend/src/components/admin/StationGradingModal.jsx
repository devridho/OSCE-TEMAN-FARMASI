import React, { useEffect, useRef, useState } from "react";
import { validateStationGrade } from "../../features/admin/mockAdminResults";

/**
 * Dialog form penilaian satu station untuk satu peserta (data tiruan).
 * Dipakai untuk memberi nilai station yang sudah terkunci atau merevisi nilai yang ada.
 */
export default function StationGradingModal({
  target, // { participant, station, attempt } | null
  passingScore = 70,
  isSubmitting = false,
  onClose,
  onSubmit,
}) {
  const [nilai, setNilai] = useState("");
  const [catatan, setCatatan] = useState("");
  const [simulateServerError, setSimulateServerError] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const nilaiRef = useRef(null);
  const isOpen = Boolean(target);

  useEffect(() => {
    if (!isOpen) return undefined;
    setNilai(target.attempt?.nilai !== null && target.attempt?.nilai !== undefined ? String(target.attempt.nilai) : "");
    setCatatan(target.attempt?.catatan || "");
    setSimulateServerError(false);
    setFieldErrors({});
    setFormError("");
    window.requestAnimationFrame(() => nilaiRef.current?.focus());

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !isSubmitting) onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, target, isSubmitting, onClose]);

  if (!isOpen) return null;

  const { participant, station, attempt } = target;
  const isRevision = attempt?.status === "DINILAI";
  const numericPreview = Number(String(nilai).replace(",", "."));
  const showBelowHint = nilai !== "" && !Number.isNaN(numericPreview) && numericPreview < passingScore;

  const clearFieldError = (key) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (formError) setFormError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const payload = { nilai, catatan };
    const check = validateStationGrade(payload, { passingScore });
    if (!check.isValid) {
      setFieldErrors(check.errors);
      setFormError("Periksa nilai dan catatan penilaian.");
      return;
    }
    setFieldErrors({});
    setFormError("");
    try {
      await onSubmit?.(payload, { simulateServerError });
    } catch (err) {
      if (err?.fieldErrors) setFieldErrors(err.fieldErrors);
      setFormError(err?.message || "Gagal menyimpan penilaian.");
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose?.();
      }}
    >
      <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="grading-modal-title">
        <div className="modal-header">
          <div>
            <span className="station-sequence-label">
              PENILAIAN STATION {String(station.urutan).padStart(2, "0")}
            </span>
            <h2 id="grading-modal-title">{isRevision ? "Revisi Nilai Station" : "Beri Nilai Station"}</h2>
          </div>
          <button
            type="button"
            className="stub-btn"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup form penilaian"
          >
            Tutup
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form" noValidate>
          <dl className="grading-context">
            <div>
              <dt className="station-detail-label">Peserta</dt>
              <dd>
                <span className="station-cell-title">{participant.nama}</span>{" "}
                <span className="participant-id">{participant.nomorPeserta}</span>
              </dd>
            </div>
            <div>
              <dt className="station-detail-label">Station</dt>
              <dd className="station-cell-title">{station.nama}</dd>
            </div>
            {isRevision && attempt.dinilaiOleh && (
              <div>
                <dt className="station-detail-label">Nilai Sebelumnya</dt>
                <dd className="station-cell-desc">
                  {attempt.nilai} oleh {attempt.dinilaiOleh}
                </dd>
              </div>
            )}
          </dl>

          <div className="form-field">
            <label htmlFor="grade-score-input" className="form-label">
              Nilai Station (0–100)
            </label>
            <input
              ref={nilaiRef}
              id="grade-score-input"
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              step={0.1}
              className={`form-input ${fieldErrors.nilai ? "form-input--error" : ""}`}
              value={nilai}
              aria-invalid={Boolean(fieldErrors.nilai)}
              onChange={(e) => {
                setNilai(e.target.value);
                clearFieldError("nilai");
              }}
              disabled={isSubmitting}
              required
            />
            {fieldErrors.nilai ? (
              <span className="form-error-text" role="alert">
                {fieldErrors.nilai}
              </span>
            ) : (
              <span className="form-hint-text">
                Ambang lulus station: {passingScore}.{" "}
                {showBelowHint ? "Nilai di bawah ambang wajib disertai catatan alasan." : ""}
              </span>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="grade-note-input" className="form-label">
              Catatan Penilai {showBelowHint ? "(wajib)" : "(opsional)"}
            </label>
            <textarea
              id="grade-note-input"
              rows={3}
              maxLength={500}
              className={`form-input ${fieldErrors.catatan ? "form-input--error" : ""}`}
              placeholder="Contoh: Skrining interaksi tepat, konseling belum menyebut efek samping utama."
              value={catatan}
              aria-invalid={Boolean(fieldErrors.catatan)}
              onChange={(e) => {
                setCatatan(e.target.value);
                clearFieldError("catatan");
              }}
              disabled={isSubmitting}
            />
            {fieldErrors.catatan ? (
              <span className="form-error-text" role="alert">
                {fieldErrors.catatan}
              </span>
            ) : (
              <span className="form-hint-text">{catatan.trim().length}/500 karakter</span>
            )}
          </div>

          <div className="form-checkbox-stack">
            <label className="form-checkbox-label">
              <input
                type="checkbox"
                checked={simulateServerError}
                onChange={(e) => setSimulateServerError(e.target.checked)}
                disabled={isSubmitting}
              />
              <span>Simulasikan penolakan penyimpanan dari server</span>
            </label>
          </div>

          {formError && (
            <div className="inline-feedback inline-feedback--locked" role="alert">
              {formError}
            </div>
          )}

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" disabled={isSubmitting} onClick={onClose}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
              {isSubmitting ? "Menyimpan Nilai..." : isRevision ? "Simpan Revisi" : "Simpan Nilai"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
