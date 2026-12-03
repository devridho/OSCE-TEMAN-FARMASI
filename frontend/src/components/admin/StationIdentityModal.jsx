import React, { useEffect, useRef, useState } from "react";
import { validateStationIdentity } from "../../features/admin/mockAdminExams";

/**
 * Dialog pengaturan urutan dan identitas station (nama, deskripsi kompetensi, dan status aktif).
 */
export default function StationIdentityModal({
  isOpen,
  exam,
  station = null,
  isSubmitting = false,
  onClose,
  onSubmit,
}) {
  const [urutan, setUrutan] = useState("1");
  const [nama, setNama] = useState("");
  const [deskripsi, setDeskripsi] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const namaInputRef = useRef(null);

  const isEditing = Boolean(station);
  const maxOrder = isEditing
    ? Math.max(exam?.stations?.length || 1, 1)
    : Math.min((exam?.stations?.length || 0) + 1, exam?.jumlahStation || 10);

  useEffect(() => {
    if (!isOpen || !exam) return undefined;
    if (station) {
      setUrutan(String(station.urutan));
      setNama(station.nama || "");
      setDeskripsi(station.deskripsi || "");
      setIsActive(station.isActive !== false);
    } else {
      const nextOrder = Math.min((exam.stations?.length || 0) + 1, exam.jumlahStation || 10);
      setUrutan(String(nextOrder));
      setNama("");
      setDeskripsi("");
      setIsActive(true);
    }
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
  }, [isOpen, exam, station, isSubmitting, onClose]);

  if (!isOpen || !exam) return null;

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
      urutan: Number(urutan),
      nama: nama.trim(),
      deskripsi: deskripsi.trim(),
      isActive,
    };

    const check = validateStationIdentity(payload, exam);
    if (!check.isValid) {
      setFieldErrors(check.errors);
      setFormError("Periksa identitas dan nomor urutan station sebelum menyimpan.");
      return;
    }

    setFieldErrors({});
    setFormError("");

    try {
      await onSubmit?.(payload, station?.id || null);
    } catch (err) {
      if (err?.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      }
      setFormError(err?.message || "Gagal menyimpan identitas station.");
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
        className="modal-dialog modal-dialog--wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="station-identity-modal-title"
      >
        <div className="modal-header">
          <div>
            <span className="station-sequence-label">
              {isEditing ? "SUNTING IDENTITAS STATION" : "TAMBAH STATION UJIAN"}
            </span>
            <h2 id="station-identity-modal-title">
              {isEditing ? `Station #${String(station.urutan).padStart(2, "0")}` : exam.nama}
            </h2>
          </div>
          <button
            type="button"
            className="stub-btn"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup form pengaturan station"
          >
            Tutup
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form" noValidate>
          <div className="form-grid-station">
            <div className="form-field">
              <label htmlFor="station-order-select" className="form-label">
                Nomor Urutan
              </label>
              <select
                id="station-order-select"
                className={`form-input ${fieldErrors.urutan ? "form-input--error" : ""}`}
                value={urutan}
                aria-invalid={Boolean(fieldErrors.urutan)}
                onChange={(e) => {
                  setUrutan(e.target.value);
                  clearFieldError("urutan");
                }}
                disabled={isSubmitting}
              >
                {Array.from({ length: maxOrder }, (_, idx) => idx + 1).map((num) => (
                  <option key={num} value={String(num)}>
                    Station #{String(num).padStart(2, "0")}
                  </option>
                ))}
              </select>
              {fieldErrors.urutan && (
                <span className="form-error-text" role="alert">
                  {fieldErrors.urutan}
                </span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="station-name-input" className="form-label">
                Nama Kompetensi Station
              </label>
              <input
                ref={namaInputRef}
                id="station-name-input"
                type="text"
                maxLength={100}
                className={`form-input ${fieldErrors.nama ? "form-input--error" : ""}`}
                placeholder="Contoh: Skrining Resep & Pengkajian Administratif"
                value={nama}
                aria-invalid={Boolean(fieldErrors.nama)}
                onChange={(e) => {
                  setNama(e.target.value);
                  clearFieldError("nama");
                }}
                disabled={isSubmitting}
                required
              />
              {fieldErrors.nama && (
                <span className="form-error-text" role="alert">
                  {fieldErrors.nama}
                </span>
              )}
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="station-desc-input" className="form-label">
              Deskripsi Instruksi / Kompetensi
            </label>
            <textarea
              id="station-desc-input"
              rows={3}
              maxLength={300}
              className={`form-textarea ${fieldErrors.deskripsi ? "form-input--error" : ""}`}
              placeholder="Ringkasan tugas klinis atau farmasi yang dinilai pada station ini..."
              value={deskripsi}
              aria-invalid={Boolean(fieldErrors.deskripsi)}
              onChange={(e) => {
                setDeskripsi(e.target.value);
                clearFieldError("deskripsi");
              }}
              disabled={isSubmitting}
              required
            />
            <div className="form-field-foot">
              {fieldErrors.deskripsi ? (
                <span className="form-error-text" role="alert">
                  {fieldErrors.deskripsi}
                </span>
              ) : (
                <span>Minimal 10 karakter; tampil di ringkasan jadwal peserta.</span>
              )}
              <span className="participant-id">{deskripsi.trim().length}/300</span>
            </div>
          </div>

          <div className="form-checkbox-stack">
            <label className="form-checkbox-label">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                disabled={isSubmitting}
              />
              <span>Station aktif dan masuk dalam rotasi ujian peserta</span>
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
              {isSubmitting
                ? "Menyimpan..."
                : isEditing
                  ? "Simpan Perubahan Station"
                  : "Tambah Station"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
