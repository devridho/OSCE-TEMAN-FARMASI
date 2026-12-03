/**
 * Layanan perancangan urutan rotasi siklik OSCE (mis. 10 station x 10 menit).
 * Memastikan setiap peserta memperoleh tepat satu attempt per station dengan urutan
 * siklik dimulai dari `nomorRotasiAwal` (1..N) untuk distribusi merata hingga 500 peserta.
 */

export function resolveStationDurationSeconds(session, exam) {
  const candidate = session?.durasiRotasiDetik ?? exam?.durasiStationDetik ?? 600;
  return Math.max(1, Math.floor(Number(candidate) || 600));
}

export function generateCyclicRotationOrder(stations = [], nomorRotasiAwal = 1) {
  if (!Array.isArray(stations) || stations.length === 0) return [];

  const sorted = [...stations]
    .filter((st) => st.isActive !== false)
    .sort((a, b) => a.urutan - b.urutan);

  if (sorted.length === 0) return [];

  const total = sorted.length;
  const zeroBasedStart = (((Math.floor(Number(nomorRotasiAwal) || 1) - 1) % total) + total) % total;

  return [...sorted.slice(zeroBasedStart), ...sorted.slice(0, zeroBasedStart)];
}

export function buildStationAttemptBlueprints({
  stations = [],
  nomorRotasiAwal = 1,
  durationSeconds = 600,
}) {
  const ordered = generateCyclicRotationOrder(stations, nomorRotasiAwal);
  return ordered.map((station, idx) => ({
    stationId: station.id,
    urutanRotasi: idx + 1,
    status: "BELUM",
    sisaWaktuDetik: Math.max(1, Math.floor(Number(durationSeconds) || 600)),
  }));
}

export function computeBalancedStartRotation(participantIndex, totalStations = 10) {
  const safeTotal = Math.max(1, Math.floor(Number(totalStations) || 10));
  const safeIdx = Math.max(0, Math.floor(Number(participantIndex) || 0));
  return (safeIdx % safeTotal) + 1;
}
