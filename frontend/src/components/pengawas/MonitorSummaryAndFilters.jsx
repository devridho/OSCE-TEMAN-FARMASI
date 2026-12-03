import React from "react";

const STATUS_TILES = [
  { id: "ALL", label: "Semua Peserta", key: "total", tone: "neutral" },
  { id: "BERJALAN", label: "Sedang Ujian", key: "running", tone: "running" },
  { id: "TERDAFTAR", label: "Belum Mulai", key: "registered", tone: "pending" },
  { id: "SELESAI", label: "Selesai", key: "completed", tone: "done" },
  { id: "TIDAK_HADIR", label: "Tidak Hadir", key: "absent", tone: "danger" },
  { id: "INCIDENT", label: "Ada Insiden", key: "withIncidents", tone: "warning" },
];

/**
 * Ringkasan status peserta yang berfungsi ganda sebagai filter cepat bagi Pengawas,
 * dilengkapi pencarian nama/nomor peserta dan filter nomor station (1-10).
 */
export default function MonitorSummaryAndFilters({
  summary,
  statusFilter,
  stationFilter,
  searchQuery,
  onStatusFilterChange,
  onStationFilterChange,
  onSearchChange,
  onResetFilters,
}) {
  const hasActiveFilter =
    statusFilter !== "ALL" || stationFilter !== "ALL" || Boolean(searchQuery.trim());

  return (
    <section className="monitor-controls-stack" aria-label="Ringkasan dan filter peserta">
      <div className="monitor-summary-strip" role="group" aria-label="Filter berdasarkan status peserta">
        {STATUS_TILES.map((tile) => {
          const isSelected = statusFilter === tile.id;
          return (
            <button
              key={tile.id}
              type="button"
              aria-pressed={isSelected}
              className={`monitor-summary-tile monitor-summary-tile--${tile.tone} ${
                isSelected ? "monitor-summary-tile--active" : ""
              }`}
              onClick={() => onStatusFilterChange(tile.id)}
            >
              <span className="monitor-tile-label">{tile.label}</span>
              <strong className="monitor-tile-count">{summary[tile.key] ?? 0}</strong>
            </button>
          );
        })}
      </div>

      <div className="monitor-filter-bar">
        <label className="monitor-search-field">
          <span className="sr-only">Cari nama atau nomor peserta</span>
          <input
            type="search"
            className="monitor-search-input"
            placeholder="Cari nama peserta atau nomor peserta (mis. OSCE-2026-0142)..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </label>

        <label className="stub-select-wrap">
          <span>Station:</span>
          <select
            aria-label="Filter berdasarkan station aktif"
            className="stub-select"
            value={stationFilter}
            onChange={(e) => onStationFilterChange(e.target.value)}
          >
            <option value="ALL">Semua Station</option>
            {Array.from({ length: 10 }, (_, idx) => idx + 1).map((num) => (
              <option key={num} value={String(num)}>
                Station #{num}
              </option>
            ))}
          </select>
        </label>

        {hasActiveFilter && (
          <button type="button" className="stub-btn" onClick={onResetFilters}>
            Reset Filter
          </button>
        )}
      </div>
    </section>
  );
}
