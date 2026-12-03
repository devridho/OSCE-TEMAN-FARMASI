import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  SIMULATION_SCENARIO_LIBRARY,
  validateScenarioAssignment,
} from "../../features/admin/mockAdminExams";

/**
 * Dialog penetapan dan pratinjau paket skenario simulasi 3D Godot per station.
 */
export default function ScenarioAssignmentModal({
  isOpen,
  exam,
  station,
  readOnly = false,
  isSubmitting = false,
  onClose,
  onSubmit,
}) {
  const [skenarioPath, setSkenarioPath] = useState("");
  const [versiSkenario, setVersiSkenario] = useState("1.0.0");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const pathInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen || !station) return undefined;
    setSkenarioPath(station.skenarioPath || "/simulations/station-01");
    setVersiSkenario(station.versiSkenario || "1.0.0");
    setCatalogSearch("");
    setFieldErrors({});
    setFormError("");

    window.requestAnimationFrame(() => {
      pathInputRef.current?.focus();
    });

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !isSubmitting) {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, station, isSubmitting, onClose]);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return SIMULATION_SCENARIO_LIBRARY;
    return SIMULATION_SCENARIO_LIBRARY.filter(
      (item) =>
        item.judul.toLowerCase().includes(q) ||
        item.kodeSkenario.toLowerCase().includes(q) ||
        item.skenarioPath.toLowerCase().includes(q)
    );
  }, [catalogSearch]);

  const selectedLibraryItem = useMemo(
    () =>
      SIMULATION_SCENARIO_LIBRARY.find(
        (item) => item.skenarioPath === skenarioPath.trim()
      ) || null,
    [skenarioPath]
  );

  if (!isOpen || !exam || !station) return null;

  const clearFieldError = (key) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (formError) setFormError("");
  };

  const handleSelectPreset = (preset) => {
    if (readOnly || isSubmitting) return;
    setSkenarioPath(preset.skenarioPath);
    setVersiSkenario(preset.versiSkenario);
    setFieldErrors({});
    setFormError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (readOnly) {
      onClose?.();
      return;
    }

    const payload = {
      skenarioPath: skenarioPath.trim(),
      versiSkenario: versiSkenario.trim(),
    };

    const check = validateScenarioAssignment(payload);
    if (!check.isValid) {
      setFieldErrors(check.errors);
      setFormError("Periksa path skenario dan format versi semver terlebih dahulu.");
      return;
    }

    setFieldErrors({});
    setFormError("");

    try {
      await onSubmit?.(station.id, payload);
    } catch (err) {
      if (err?.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      }
      setFormError(err?.message || "Gagal menetapkan skenario simulasi 3D.");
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
        aria-labelledby="scenario-modal-title"
      >
        <div className="modal-header">
          <div>
            <span className="station-sequence-label">
              PENETAPAN SKENARIO 3D GODOT 4.3
            </span>
            <h2 id="scenario-modal-title">
              Station #{String(station.urutan).padStart(2, "0")}: {station.nama}
            </h2>
          </div>
          <button
            type="button"
            className="stub-btn"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup dialog skenario simulasi"
          >
            Tutup
          </button>
        </div>

        {readOnly && (
          <div className="admin-info-strip" style={{ borderRadius: "6px" }} role="status">
            Mode pratinjau: skenario terkunci karena ujian sedang berjalan atau selesai.
          </div>
        )}

        <dl className="modal-context-strip">
          <div className="station-detail-item">
            <dt className="station-detail-label">Kode Paket Terpilih</dt>
            <dd className="station-detail-value participant-id" style={{ margin: 0 }}>
              {selectedLibraryItem ? selectedLibraryItem.kodeSkenario : "SCN-CUSTOM"}
            </dd>
          </div>
          <div className="station-detail-item">
            <dt className="station-detail-label">Target Export Godot</dt>
            <dd className="station-detail-value participant-id" style={{ margin: 0 }}>
              {selectedLibraryItem
                ? selectedLibraryItem.webExportUrl
                : `${skenarioPath.trim().replace(/\/+$/, "") || "/simulations/custom"}/index.html`}
            </dd>
          </div>
        </dl>

        <form onSubmit={handleSubmit} className="modal-form" noValidate>
          <div className="form-grid-station">
            <div className="form-field">
              <label htmlFor="scenario-version-input" className="form-label">
                Versi Skenario
              </label>
              <input
                id="scenario-version-input"
                type="text"
                className={`form-input participant-id ${fieldErrors.versiSkenario ? "form-input--error" : ""}`}
                placeholder="1.0.0"
                value={versiSkenario}
                aria-invalid={Boolean(fieldErrors.versiSkenario)}
                onChange={(e) => {
                  setVersiSkenario(e.target.value);
                  clearFieldError("versiSkenario");
                }}
                disabled={readOnly || isSubmitting}
                required
              />
              {fieldErrors.versiSkenario ? (
                <span className="form-error-text" role="alert">
                  {fieldErrors.versiSkenario}
                </span>
              ) : (
                <span className="form-hint-text">Format semver (mis. 1.0.0)</span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="scenario-path-input" className="form-label">
                Path / Endpoint Skenario Simulasi
              </label>
              <input
                ref={pathInputRef}
                id="scenario-path-input"
                type="text"
                className={`form-input participant-id ${fieldErrors.skenarioPath ? "form-input--error" : ""}`}
                placeholder="/simulations/station-01"
                value={skenarioPath}
                aria-invalid={Boolean(fieldErrors.skenarioPath)}
                onChange={(e) => {
                  setSkenarioPath(e.target.value);
                  clearFieldError("skenarioPath");
                }}
                disabled={readOnly || isSubmitting}
                required
              />
              {fieldErrors.skenarioPath ? (
                <span className="form-error-text" role="alert">
                  {fieldErrors.skenarioPath}
                </span>
              ) : (
                <span className="form-hint-text">
                  Cocokkan dengan direktori web export Godot 4.3 atau pilih dari pustaka di bawah.
                </span>
              )}
            </div>
          </div>

          <div className="scenario-library-box">
            <div className="scenario-library-head">
              <span className="form-label">Pustaka Paket Simulasi 3D Standar</span>
              <input
                type="search"
                className="monitor-search-input scenario-library-search"
                placeholder="Filter pustaka (kode atau nama)..."
                aria-label="Filter pustaka paket simulasi"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
              />
            </div>

            <div className="scenario-library-list" role="listbox" aria-label="Daftar paket skenario 3D">
              {filteredCatalog.map((item) => {
                const isSelected = item.skenarioPath === skenarioPath.trim();
                return (
                  <button
                    key={item.kodeSkenario}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={readOnly || isSubmitting}
                    className={`scenario-preset-card ${
                      isSelected ? "scenario-preset-card--selected" : ""
                    }`}
                    onClick={() => handleSelectPreset(item)}
                  >
                    <div className="scenario-preset-top">
                      <strong>{item.judul}</strong>
                      <span className="participant-id">{item.kodeSkenario}</span>
                    </div>
                    <p className="station-cell-desc">{item.ringkasan}</p>
                    <div className="scenario-preset-meta">
                      <span>{item.skenarioPath}</span>
                      <span>
                        Ruang: {item.ruangan} ({item.jumlahObjek} objek 3D)
                      </span>
                    </div>
                  </button>
                );
              })}
              {filteredCatalog.length === 0 && (
                <p className="action-log-empty" style={{ padding: "12px" }}>
                  Tidak ada paket skenario yang cocok dengan kata kunci pencarian.
                </p>
              )}
            </div>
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
              {readOnly ? "Tutup" : "Batal"}
            </button>
            {!readOnly && (
              <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                {isSubmitting ? "Menyimpan Skenario..." : "Tetapkan Skenario 3D"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
