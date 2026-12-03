import React, { useEffect, useRef, useState } from "react";
import { validateSessionForm } from "../../features/admin/mockAdminSessions";

function toLocalDateTimeInput(date) {
  const pad = (val) => String(val).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function computeDefaultWindow(rotationSeconds = 600, stationCount = 10) {
  const start = new Date(Date.now() + 2 * 60 * 60 * 1000);
  start.setMinutes(0, 0, 0);
  const end = new Date(start.getTime() + stationCount * rotationSeconds * 1000);
  return {
    startStr: toLocalDateTimeInput(start),
    endStr: toLocalDateTimeInput(end),
  };
}

/**
 * Dialog pembuatan sesi gelombang baru beserta validasi jadwal dan status paket ujian.
 */
export default function SessionFormModal({
  isOpen,
  exams = [],
  existingSessions = [],
  isSubmitting = false,
  onClose,
  onSubmit,
}) {
  const [examId, setExamId] = useState("");
  const [namaSesi, setNamaSesi] = useState("");
  const [waktuMulai, setWaktuMulai] = useState("");
  const [waktuSelesai, setWaktuSelesai] = useState("");
  const [durasiRotasiDetik, setDurasiRotasiDetik] = useState("600");
  const [kapasitasMaksimal, setKapasitasMaksimal] = useState("500");
  const [status, setStatus] = useState("TERJADWAL");
  const [simulateServerError, setSimulateServerError] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const namaSesiRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const readyExam = exams.find((item) => item.status === "SIAP") || exams[0];
    const rotSec = readyExam?.durasiStationDetik || 600;
    const { startStr, endStr } = computeDefaultWindow(rotSec, readyExam?.jumlahStation || 10);

    setExamId(readyExam?.id || "");
    setNamaSesi("");
    setWaktuMulai(startStr);
    setWaktuSelesai(endStr);
    setDurasiRotasiDetik(String(rotSec));
    setKapasitasMaksimal("500");
    setStatus("TERJADWAL");
    setSimulateServerError(false);
    setFieldErrors({});
    setFormError("");

    window.requestAnimationFrame(() => {
      namaSesiRef.current?.focus();
    });

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !isSubmitting) {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, exams, isSubmitting, onClose]);

  if (!isOpen) return null;

  const selectedExam = exams.find((item) => item.id === examId) || null;

  const clearFieldError = (key) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (formError) setFormError("");
  };

  const handleExamChange = (nextId) => {
    setExamId(nextId);
    clearFieldError("examId");
    const chosen = exams.find((item) => item.id === nextId);
    if (chosen) {
      setDurasiRotasiDetik(String(chosen.durasiStationDetik || 600));
    }
  };

  const handleAutoEndTime = () => {
    const start = waktuMulai ? new Date(waktuMulai) : null;
    if (!start || Number.isNaN(start.getTime())) return;
    const totalSec = (selectedExam?.jumlahStation || 10) * Math.max(Number(durasiRotasiDetik) || 600, 60);
    setWaktuSelesai(toLocalDateTimeInput(new Date(start.getTime() + totalSec * 1000)));
    clearFieldError("waktuSelesai");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const payload = {
      examId,
      namaSesi: namaSesi.trim(),
      waktuMulai,
      waktuSelesai,
      durasiRotasiDetik: Number(durasiRotasiDetik),
      kapasitasMaksimal: Number(kapasitasMaksimal),
      status,
    };

    const check = validateSessionForm(payload, { exams, existingSessions });
    if (!check.isValid) {
      setFieldErrors(check.errors);
      setFormError("Periksa jadwal, status paket ujian, dan batas kuota sesi.");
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
      setFormError(err?.message || "Gagal membuat sesi gelombang.");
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
        aria-labelledby="session-form-modal-title"
      >
        <div className="modal-header">
          <div>
            <span className="station-sequence-label">PENJADWALAN GELOMBANG OSCE</span>
            <h2 id="session-form-modal-title">Buat Sesi Gelombang Baru</h2>
          </div>
          <button
            type="button"
            className="stub-btn"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup form buat sesi"
          >
            Tutup
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form" noValidate>
          <div className="form-field">
            <label htmlFor="session-exam-select" className="form-label">
              Paket Ujian Sumber
            </label>
            <select
              id="session-exam-select"
              className={`form-input ${fieldErrors.examId ? "form-input--error" : ""}`}
              value={examId}
              aria-invalid={Boolean(fieldErrors.examId)}
              onChange={(e) => handleExamChange(e.target.value)}
              disabled={isSubmitting}
            >
              {exams.map((item) => (
                <option key={item.id} value={item.id}>
                  [{item.status}] {item.nama} ({item.jumlahStation} station)
                </option>
              ))}
            </select>
            {fieldErrors.examId ? (
              <span className="form-error-text" role="alert">
                {fieldErrors.examId}
              </span>
            ) : (
              <span className="form-hint-text">
                Pilih paket ujian berstatus Siap atau Berjalan. Paket Draft akan ditolak validasi.
              </span>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="session-name-input" className="form-label">
              Nama Sesi / Gelombang
            </label>
            <input
              ref={namaSesiRef}
              id="session-name-input"
              type="text"
              maxLength={80}
              className={`form-input ${fieldErrors.namaSesi ? "form-input--error" : ""}`}
              placeholder="Contoh: Gelombang 3 - Sore"
              value={namaSesi}
              aria-invalid={Boolean(fieldErrors.namaSesi)}
              onChange={(e) => {
                setNamaSesi(e.target.value);
                clearFieldError("namaSesi");
              }}
              disabled={isSubmitting}
              required
            />
            {fieldErrors.namaSesi && (
              <span className="form-error-text" role="alert">
                {fieldErrors.namaSesi}
              </span>
            )}
          </div>

          <div className="form-grid-2">
            <div className="form-field">
              <label htmlFor="session-start-input" className="form-label">
                Waktu Mulai Sesi
              </label>
              <input
                id="session-start-input"
                type="datetime-local"
                className={`form-input ${fieldErrors.waktuMulai ? "form-input--error" : ""}`}
                value={waktuMulai}
                aria-invalid={Boolean(fieldErrors.waktuMulai)}
                onChange={(e) => {
                  setWaktuMulai(e.target.value);
                  clearFieldError("waktuMulai");
                }}
                disabled={isSubmitting}
                required
              />
              {fieldErrors.waktuMulai && (
                <span className="form-error-text" role="alert">
                  {fieldErrors.waktuMulai}
                </span>
              )}
            </div>

            <div className="form-field">
              <div className="form-label-row">
                <label htmlFor="session-end-input" className="form-label">
                  Waktu Selesai Sesi
                </label>
                <button
                  type="button"
                  className="stub-btn"
                  disabled={isSubmitting || !waktuMulai}
                  onClick={handleAutoEndTime}
                >
                  Hitung (+
                  {Math.round(
                    ((selectedExam?.jumlahStation || 10) *
                      (Number(durasiRotasiDetik) || 600)) /
                      60
                  )}{" "}
                  mnt)
                </button>
              </div>
              <input
                id="session-end-input"
                type="datetime-local"
                className={`form-input ${fieldErrors.waktuSelesai ? "form-input--error" : ""}`}
                value={waktuSelesai}
                aria-invalid={Boolean(fieldErrors.waktuSelesai)}
                onChange={(e) => {
                  setWaktuSelesai(e.target.value);
                  clearFieldError("waktuSelesai");
                }}
                disabled={isSubmitting}
                required
              />
              {fieldErrors.waktuSelesai && (
                <span className="form-error-text" role="alert">
                  {fieldErrors.waktuSelesai}
                </span>
              )}
            </div>
          </div>

          <div className="form-grid-3">
            <div className="form-field">
              <label htmlFor="session-rotation-input" className="form-label">
                Rotasi / Station (dtk)
              </label>
              <input
                id="session-rotation-input"
                type="number"
                min={60}
                max={3600}
                step={30}
                className={`form-input ${fieldErrors.durasiRotasiDetik ? "form-input--error" : ""}`}
                value={durasiRotasiDetik}
                aria-invalid={Boolean(fieldErrors.durasiRotasiDetik)}
                onChange={(e) => {
                  setDurasiRotasiDetik(e.target.value);
                  clearFieldError("durasiRotasiDetik");
                }}
                disabled={isSubmitting}
                required
              />
              {fieldErrors.durasiRotasiDetik && (
                <span className="form-error-text" role="alert">
                  {fieldErrors.durasiRotasiDetik}
                </span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="session-capacity-input" className="form-label">
                Kuota Peserta (maks 500)
              </label>
              <input
                id="session-capacity-input"
                type="number"
                min={1}
                max={500}
                step={1}
                className={`form-input ${fieldErrors.kapasitasMaksimal ? "form-input--error" : ""}`}
                value={kapasitasMaksimal}
                aria-invalid={Boolean(fieldErrors.kapasitasMaksimal)}
                onChange={(e) => {
                  setKapasitasMaksimal(e.target.value);
                  clearFieldError("kapasitasMaksimal");
                }}
                disabled={isSubmitting}
                required
              />
              {fieldErrors.kapasitasMaksimal && (
                <span className="form-error-text" role="alert">
                  {fieldErrors.kapasitasMaksimal}
                </span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="session-status-select" className="form-label">
                Status Awal Sesi
              </label>
              <select
                id="session-status-select"
                className={`form-input ${fieldErrors.status ? "form-input--error" : ""}`}
                value={status}
                aria-invalid={Boolean(fieldErrors.status)}
                onChange={(e) => {
                  setStatus(e.target.value);
                  clearFieldError("status");
                }}
                disabled={isSubmitting}
              >
                <option value="TERJADWAL">Terjadwal (Siapkan Peserta)</option>
                <option value="BERJALAN">Langsung Berjalan (Uji Validasi)</option>
              </select>
              {fieldErrors.status && (
                <span className="form-error-text" role="alert">
                  {fieldErrors.status}
                </span>
              )}
            </div>
          </div>

          <div className="form-checkbox-stack">
            <label className="form-checkbox-label">
              <input
                type="checkbox"
                checked={simulateServerError}
                onChange={(e) => setSimulateServerError(e.target.checked)}
                disabled={isSubmitting}
              />
              <span>Simulasikan penolakan bentrok jadwal dari server</span>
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
              {isSubmitting ? "Menyimpan Sesi..." : "Simpan Sesi Gelombang"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
