/**
 * Stub antrean dan validasi tindakan peserta untuk kontrak REST API:
 * POST /api/participant/attempts/:id/actions
 *
 * Fitur yang disimulasikan sesuai PRD Bagian 5 & 6:
 * - idempotencyKey mencegah pencatatan ganda saat pengiriman ulang.
 * - Validasi status station (terkunci/waktu habis -> isValid: false).
 * - Antrean lokal saat koneksi jaringan terputus sementara.
 */

const processedIdempotencyKeys = new Map();

export function createActionIdempotencyKey(attemptId, tipeAksi) {
  const randomSuffix = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${attemptId || "att"}-${tipeAksi}-${Date.now()}-${randomSuffix}`;
}

export async function submitMockStationAction({
  attemptId,
  tipeAksi,
  payload = {},
  clientTimestamp,
  idempotencyKey,
  isStationLocked = false,
  simulateNetworkDrop = false,
}) {
  await new Promise((resolve) => setTimeout(resolve, 240));

  if (simulateNetworkDrop) {
    throw new Error("Jaringan terputus sementara. Aksi disimpan dalam antrean kirim ulang.");
  }

  // Deduplikasi berdasarkan idempotencyKey
  if (processedIdempotencyKeys.has(idempotencyKey)) {
    const existing = processedIdempotencyKeys.get(idempotencyKey);
    return {
      ...existing,
      deduplicated: true,
      reason: "Aksi duplikat dicegah (idempotencyKey sudah tercatat).",
    };
  }

  const serverTimestamp = new Date().toISOString();

  if (isStationLocked) {
    const rejected = {
      attemptId,
      tipeAksi,
      payload,
      clientTimestamp,
      serverTimestamp,
      idempotencyKey,
      isValid: false,
      deduplicated: false,
      reason: "Ditolak server: waktu station habis dan sesi sudah terkunci.",
    };
    processedIdempotencyKeys.set(idempotencyKey, rejected);
    return rejected;
  }

  const accepted = {
    attemptId,
    tipeAksi,
    payload,
    clientTimestamp,
    serverTimestamp,
    idempotencyKey,
    isValid: true,
    deduplicated: false,
    reason: "Divalidasi dan tercatat di server (stub).",
  };
  processedIdempotencyKeys.set(idempotencyKey, accepted);
  return accepted;
}
