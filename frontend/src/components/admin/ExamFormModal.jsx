import React, { useEffect, useRef, useState } from "react";
import { validateExamPayload } from "../../features/admin/mockAdminExams";

const DURATION_PRESETS = [
  { label: "5 menit (300 dtk)", seconds: 300 },
  { label: "10 menit (600 dtk)", seconds: 600 },
  { label: "15 menit (900 dtk)", seconds: 900 },
];

function getDefaultExamDate() {
  const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return nextWeek.toISOString().slice(0, 10);
}

/**
 * Dialog form pembuatan paket ujian OSCE baru beserta validasi tiruan.
 */
export default function ExamFormModal({
  isOpen,
  existingExams = [],
  isSubmitting = false,
  onClose,
  onSubmit,
}) {
  const [nama, setNama] = useState("");
  const [tanggal, setTanggal] = useState(getDefaultExamDate);
  const [jumlahStation, setJumlahStation] = useState("10");
  const [durasiStationDetik, setDurasiStationDetik] = useState("600");
  const [autoPopulateStations, setAutoPopulateStations] = useState(false);
  const [simulateServerError, setSimulateServerError] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const namaInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    setNama("");
    setTanggal(getDefaultExamDate());
    setJumlahStation("10");
    setDurasiStationDetik("600");
    setAutoPopulateStations(false);
    setSimulateServerError(false);
    setFieldErrors({});
    setFormError("");

    window.requestAnimationFrame(() => {
      namaInputRef.current?.focus();
    });

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !isSubmitting) {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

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

    const payload = {
      nama: nama.trim(),
      tanggal,
      jumlahStation: Number(jumlahStation),
      durasiStationDetik: Number(durasiStationDetik),
      autoPopulateStations,
    };

    const validation = validateExamPayload(payload, existingExams);
    if (!validation.isValid) {
      setFieldErrors(validation.errors);
      setFormError("Periksa kembali kolom yang masih belum memenuhi ketentuan.");
      return;
    }

    setFieldErrors({});
    setFormError("");

    try {
      await onSubmit?.(payload, { simulateServerError });
    } catch (err) {
      if (err?.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      }
      setFormError(err?.message || "Gagal menyimpan paket ujian baru.");
    }
  };

  const durationMinutes = Number(durasiStationDetik) > 0
    ? (Number(durasiStationDetik) / 60).toFixed(Number(durasiStationDetik) % 60 === 0 ? 0 : 1)
    : "0";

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
        className="modal-dialog modal-dialog--wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="exam-form-modal-title"
      >
        <div className="modal-header">
          <div>
            <span className="station-sequence-label">BUAT PAKET UJIAN OSCE</span>
            <h2 id="exam-form-modal-title">Ujian Baru</h2>
          </div>
          <button
            type="button"
            className="stub-btn"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup form buat ujian baru"
          >
            Tutup
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form" noValidate>
          <div className="form-field">
            <label htmlFor="exam-name-input" className="form-label">
              Nama Paket Ujian
            </label>
            <input
              ref={namaInputRef}
              id="exam-name-input"
              type="text"
              className={`form-input ${fieldErrors.nama ? "form-input--error" : ""}`}
              maxLength={120}
              placeholder="Contoh: Ujian OSCE Apoteker Gelombang II 2026"
              value={nama}
              aria-invalid={Boolean(fieldErrors.nama)}
              aria-describedby={fieldErrors.nama ? "exam-name-error" : "exam-name-hint"}
              onChange={(e) => {
                setNama(e.target.value);
                clearFieldError("nama");
              }}
              disabled={isSubmitting}
              required
            />
            {fieldErrors.nama ? (
              <span id="exam-name-error" className="form-error-text" role="alert">
                {fieldErrors.nama}
              </span>
            ) : (
              <span id="exam-name-hint" className="form-field-foot">
                <span>Minimal 5 karakter dan harus unik di daftar ujian.</span>
                <span className="participant-id">{nama.trim().length}/120</span>
              </span>
            )}
          </div>

          <div className="form-grid-3">
            <div className="form-field">
              <label htmlFor="exam-date-input" className="form-label">
                Tanggal Pelaksanaan
              </label>
              <input
                id="exam-date-input"
                type="date"
                className={`form-input ${fieldErrors.tanggal ? "form-input--error" : ""}`}
                value={tanggal}
                aria-invalid={Boolean(fieldErrors.tanggal)}
                aria-describedby={fieldErrors.tanggal ? "exam-date-error" : undefined}
                onChange={(e) => {
                  setTanggal(e.target.value);
                  clearFieldError("tanggal");
                }}
                disabled={isSubmitting}
                required
              />
              {fieldErrors.tanggal && (
                <span id="exam-date-error" className="form-error-text" role="alert">
                  {fieldErrors.tanggal}
                </span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="exam-station-count-input" className="form-label">
                Jumlah Station
              </label>
              <input
                id="exam-station-count-input"
                type="number"
                min={1}
                max={20}
                step={1}
                className={`form-input ${fieldErrors.jumlahStation ? "form-input--error" : ""}`}
                value={jumlahStation}
                aria-invalid={Boolean(fieldErrors.jumlahStation)}
                aria-describedby={fieldErrors.jumlahStation ? "exam-count-error" : "exam-count-hint"}
                onChange={(e) => {
                  setJumlahStation(e.target.value);
                  clearFieldError("jumlahStation");
                }}
                disabled={isSubmitting}
                required
              />
              {fieldErrors.jumlahStation ? (
                <span id="exam-count-error" className="form-error-text" role="alert">
                  {fieldErrors.jumlahStation}
                </span>
              ) : (
                <span id="exam-count-hint" className="form-hint-text">
                  Standar OSCE nasional: 10 station.
                </span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="exam-duration-input" className="form-label">
                Durasi / Station (detik)
              </label>
              <input
                id="exam-duration-input"
                type="number"
                min={60}
                max={3600}
                step={30}
                className={`form-input ${fieldErrors.durasiStationDetik ? "form-input--error" : ""}`}
                value={durasiStationDetik}
                aria-invalid={Boolean(fieldErrors.durasiStationDetik)}
                aria-describedby={
                  fieldErrors.durasiStationDetik ? "exam-duration-error" : "exam-duration-hint"
                }
                onChange={(e) => {
                  setDurasiStationDetik(e.target.value);
                  clearFieldError("durasiStationDetik");
                }}
                disabled={isSubmitting}
                required
              />
              {fieldErrors.durasiStationDetik ? (
                <span id="exam-duration-error" className="form-error-text" role="alert">
                  {fieldErrors.durasiStationDetik}
                </span>
              ) : (
                <span id="exam-duration-hint" className="form-hint-text">
                  Setara {durationMinutes} menit per station.
                </span>
              )}
            </div>
          </div>

          <div className="incident-template-group">
            <span className="station-detail-label">Preset durasi standar:</span>
            <div className="incident-template-chips">
              {DURATION_PRESETS.map((preset) => (
                <button
                  key={preset.seconds}
                  type="button"
                  className={`stub-btn ${
                    Number(durasiStationDetik) === preset.seconds ? "stub-btn--active" : ""
                  }`}
                  disabled={isSubmitting}
                  onClick={() => {
                    setDurasiStationDetik(String(preset.seconds));
                    clearFieldError("durasiStationDetik");
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="form-checkbox-stack">
            <label className="form-checkbox-label">
              <input
                type="checkbox"
                checked={autoPopulateStations}
                onChange={(e) => setAutoPopulateStations(e.target.checked)}
                disabled={isSubmitting}
              />
              <span>
                Isi otomatis kerangka {Number(jumlahStation) || 10} station awal (dapat disunting
                setelah ujian dibuat)
              </span>
            </label>

            <label className="form-checkbox-label">
              <input
                type="checkbox"
                checked={simulateServerError}
                onChange={(e) => setSimulateServerError(e.target.checked)}
                disabled={isSubmitting}
              />
              <span>Simulasikan penolakan validasi server (uji penanganan error)</span>
            </label>
          </div>

          {formError && (
            <div className="inline-feedback inline-feedback--locked" role="alert">
              {formError}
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
              {isSubmitting ? "Menyimpan Ujian..." : "Simpan Paket Ujian"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
