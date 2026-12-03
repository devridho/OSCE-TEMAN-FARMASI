import React, { useState } from "react";
import { exportMockResultsCsv } from "../../features/admin/mockAdminResults";

function triggerDownload(filename, content) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Aksi ekspor CSV rekap hasil (per peserta / per station) dengan data tiruan.
 */
export default function ResultExportActions({ result, disabled = false }) {
  const [busyType, setBusyType] = useState("");
  const [simulateServerError, setSimulateServerError] = useState(false);
  const [feedback, setFeedback] = useState(null); // { tone: "ok" | "error", text }

  const isEmpty = !result || result.participants.length === 0;
  const isProvisional = result && result.session.status !== "SELESAI";

  const handleExport = async (type) => {
    setBusyType(type);
    setFeedback(null);
    try {
      const file = await exportMockResultsCsv(result, type, { simulateServerError });
      triggerDownload(file.filename, file.content);
      setFeedback({
        tone: "ok",
        text: `${file.filename} diunduh (${file.rowCount} baris)${isProvisional ? " — rekap sementara karena sesi masih berjalan" : ""}.`,
      });
    } catch (err) {
      setFeedback({ tone: "error", text: err.message || "Ekspor CSV gagal." });
    } finally {
      setBusyType("");
    }
  };

  return (
    <div className="result-export-actions" aria-label="Ekspor rekap hasil">
      <div className="waiting-actions-row">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={disabled || isEmpty || Boolean(busyType)}
          onClick={() => handleExport("peserta")}
        >
          {busyType === "peserta" ? "Menyiapkan..." : "Ekspor CSV Peserta"}
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={disabled || isEmpty || Boolean(busyType)}
          onClick={() => handleExport("station")}
        >
          {busyType === "station" ? "Menyiapkan..." : "Ekspor CSV Station"}
        </button>
      </div>
      <label className="form-checkbox-label">
        <input
          type="checkbox"
          checked={simulateServerError}
          onChange={(e) => setSimulateServerError(e.target.checked)}
          disabled={Boolean(busyType)}
        />
        <span>Simulasikan ekspor gagal</span>
      </label>
      {feedback && (
        <div
          className={`inline-feedback ${feedback.tone === "error" ? "inline-feedback--locked" : ""}`}
          role={feedback.tone === "error" ? "alert" : "status"}
        >
          {feedback.text}
        </div>
      )}
    </div>
  );
}
