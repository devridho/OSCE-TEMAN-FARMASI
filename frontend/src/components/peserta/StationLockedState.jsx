import React from "react";

function formatLockClock(isoDate) {
  if (!isoDate) return "-";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

/**
 * Tampilan resmi saat waktu station habis dan station dikunci oleh server.
 * Menampilkan ringkasan penguncian, menonaktifkan seluruh kontrol aksi simulasi,
 * dan menyediakan tombol menuju rotasi station berikutnya.
 */
export default function StationLockedState({
  stationNumber,
  stationName,
  lockedAt,
  validActionCount = 0,
  rejectedActionCount = 0,
  disabledActions = [],
  onReturnToDashboard,
}) {
  return (
    <div
      className="station-locked-panel"
      role="region"
      aria-label={`Station ${stationNumber} terkunci`}
    >
      <div className="station-locked-head">
        <span className="status-badge status-badge--expired">Station Terkunci</span>
        <span className="participant-id">Dikunci server: {formatLockClock(lockedAt)} WIB</span>
      </div>

      <h2>Waktu pengerjaan Station {stationNumber} telah berakhir</h2>
      <p className="station-locked-desc">
        Server telah mengunci <strong>{stationName}</strong>. Seluruh kontrol interaksi 3D dan
        pengiriman tindakan dinonaktifkan agar integritas waktu ujian tetap terjaga.
      </p>

      <dl className="station-locked-summary">
        <div className="station-detail-item">
          <dt className="station-detail-label">Tindakan Sah Tercatat</dt>
          <dd className="station-detail-value" style={{ margin: 0 }}>
            {validActionCount} tindakan
          </dd>
        </div>
        <div className="station-detail-item">
          <dt className="station-detail-label">Tindakan Ditolak Setelah Terkunci</dt>
          <dd className="station-detail-value" style={{ margin: 0 }}>
            {rejectedActionCount} tindakan
          </dd>
        </div>
        <div className="station-detail-item">
          <dt className="station-detail-label">Status Sesi Station</dt>
          <dd className="station-detail-value" style={{ margin: 0 }}>
            TERKUNCI (Baca Saja)
          </dd>
        </div>
      </dl>

      {disabledActions.length > 0 && (
        <div className="locked-actions-preview" aria-label="Daftar aksi simulasi yang dinonaktifkan">
          <span className="station-detail-label">Kontrol simulasi dinonaktifkan:</span>
          <div className="mock-actions-grid">
            {disabledActions.map((action) => (
              <button
                key={action.tipeAksi}
                type="button"
                className="mock-action-btn mock-action-btn--disabled"
                disabled
                aria-disabled="true"
              >
                <strong>{action.label}</strong>
                <span>Terkunci oleh server</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="station-locked-cta">
        <button type="button" className="btn btn-primary" onClick={onReturnToDashboard}>
          Kembali ke Dashboard untuk Rotasi Berikutnya
        </button>
      </div>
    </div>
  );
}
