import React from "react";
import { evaluateExamReadiness } from "../../features/admin/mockAdminExams";

/**
 * Panel indikator kelengkapan 10 station dan kontrol status kesiapan ujian (DRAFT <-> SIAP).
 */
export default function ExamReadinessChecklist({
  exam,
  isUpdatingStatus = false,
  statusError = "",
  onToggleReady,
}) {
  if (!exam) return null;

  const readiness = evaluateExamReadiness(exam);
  const canToggleStatus = exam.status === "DRAFT" || exam.status === "SIAP";

  return (
    <section className="readiness-panel" aria-label="Indikator kelengkapan paket ujian">
      <div className="readiness-header">
        <div>
          <div className="readiness-title-row">
            <h3>Indikator Kelengkapan Paket Ujian</h3>
            <span
              className={`status-badge ${
                readiness.isReady ? "status-badge--locked" : "status-badge--pending"
              }`}
            >
              {readiness.percentage}% Lengkap
            </span>
          </div>
          <p className="station-cell-desc">
            {readiness.isReady
              ? "Seluruh persyaratan 10 station dan skenario 3D terpenuhi."
              : `Terisi ${readiness.configuredCount} dari ${readiness.targetCount} station target. Lengkapi butir berikut untuk mengubah status ke Siap.`}
          </p>
        </div>

        {canToggleStatus && (
          <div className="readiness-cta">
            {exam.status === "DRAFT" ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!readiness.isReady || isUpdatingStatus}
                onClick={onToggleReady}
              >
                {isUpdatingStatus ? "Memperbarui..." : "Tandai Ujian Siap"}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={isUpdatingStatus}
                onClick={onToggleReady}
              >
                {isUpdatingStatus ? "Memperbarui..." : "Kembalikan ke Draft"}
              </button>
            )}
          </div>
        )}
      </div>

      <div
        className="readiness-meter-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={readiness.percentage}
        aria-label={`Progres kelengkapan ujian ${readiness.percentage} persen`}
      >
        <div
          className={`readiness-meter-fill ${
            readiness.isReady ? "readiness-meter-fill--ready" : ""
          }`}
          style={{ width: `${readiness.percentage}%` }}
        />
      </div>

      <ul className="readiness-checks-grid">
        {readiness.checks.map((item) => (
          <li
            key={item.id}
            className={`readiness-check-item ${
              item.passed ? "readiness-check-item--pass" : "readiness-check-item--pending"
            }`}
          >
            <div className="readiness-check-top">
              <strong>{item.label}</strong>
              <span
                className={`status-badge ${
                  item.passed ? "status-badge--locked" : "status-badge--pending"
                }`}
              >
                {item.passed ? "Terpenuhi" : "Belum"}
              </span>
            </div>
            <span className="station-cell-desc">{item.detail}</span>
          </li>
        ))}
      </ul>

      {statusError && (
        <div className="inline-feedback inline-feedback--locked" role="alert">
          {statusError}
        </div>
      )}
    </section>
  );
}
