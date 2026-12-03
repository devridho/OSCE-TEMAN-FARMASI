/**
 * Logika rotasi station OSCE pada sisi klien (mode mock/stub).
 * Mengikuti aturan rotasi PRD:
 * - Tiap peserta memiliki nomorRotasiAwal (1..N) untuk urutan siklik 10 station.
 * - Saat waktu station aktif habis (00:00), station saat ini dikunci (TERKUNCI)
 *   lalu peserta otomatis berpindah ke urutan rotasi berikutnya hingga selesai.
 */

export function buildRotatedStations(stations = [], nomorRotasiAwal = 1) {
  if (!Array.isArray(stations) || stations.length === 0) return [];
  const total = stations.length;
  const zeroBasedStart = ((Math.max(1, nomorRotasiAwal) - 1) % total + total) % total;
  return [
    ...stations.slice(zeroBasedStart),
    ...stations.slice(0, zeroBasedStart),
  ];
}

export function advanceStationRotation(sessionPayload, nowMs = Date.now()) {
  if (!sessionPayload || !sessionPayload.session || !Array.isArray(sessionPayload.attempts)) {
    return { nextPayload: sessionPayload, event: { type: "noop" } };
  }

  const { attempts, activeAttempt, exam, participant, session } = sessionPayload;
  if (session.status !== "BERJALAN" || !activeAttempt) {
    return { nextPayload: sessionPayload, event: { type: "noop" } };
  }

  const currentIdx = attempts.findIndex((item) => item.id === activeAttempt.id);
  if (currentIdx === -1) {
    return { nextPayload: sessionPayload, event: { type: "noop" } };
  }

  const nowIso = new Date(nowMs).toISOString();
  const durationSec = exam?.durasiStationDetik || 600;
  const nextIdx = currentIdx + 1;
  const hasNextStation = nextIdx < attempts.length;

  const updatedAttempts = attempts.map((item, idx) => {
    if (idx === currentIdx) {
      return {
        ...item,
        status: "TERKUNCI",
        selesaiAt: nowIso,
        sisaWaktuDetik: 0,
      };
    }

    if (hasNextStation && idx === nextIdx) {
      return {
        ...item,
        status: "BERJALAN",
        mulaiAt: nowIso,
        selesaiAt: null,
        sisaWaktuDetik: durationSec,
      };
    }

    return item;
  });

  if (hasNextStation) {
    const nextAttempt = updatedAttempts[nextIdx];
    const nextPayload = {
      ...sessionPayload,
      serverTime: nowIso,
      participant: {
        ...participant,
        currentStationIndex: nextAttempt.urutanRotasi,
        status: "BERJALAN",
      },
      activeAttempt: nextAttempt,
      attempts: updatedAttempts,
    };

    return {
      nextPayload,
      event: {
        type: "station_rotated",
        lockedAttempt: updatedAttempts[currentIdx],
        nextAttempt,
      },
    };
  }

  // Station terakhir selesai -> seluruh ujian selesai untuk peserta
  const nextPayload = {
    ...sessionPayload,
    serverTime: nowIso,
    exam: {
      ...exam,
      status: "SELESAI",
    },
    session: {
      ...session,
      status: "SELESAI",
    },
    participant: {
      ...participant,
      currentStationIndex: attempts.length,
      status: "SELESAI",
      finishedAt: nowIso,
    },
    activeAttempt: null,
    attempts: updatedAttempts,
  };

  return {
    nextPayload,
    event: {
      type: "exam_finished",
      lockedAttempt: updatedAttempts[currentIdx],
    },
  };
}

export function setActiveAttemptRemainingSeconds(sessionPayload, remainingSeconds, nowMs = Date.now()) {
  if (!sessionPayload?.activeAttempt) return sessionPayload;
  const clamped = Math.max(0, Math.floor(remainingSeconds));
  const nowIso = new Date(nowMs).toISOString();
  const durationSec = sessionPayload.exam?.durasiStationDetik || 600;
  const startedAtIso = new Date(nowMs - (durationSec - clamped) * 1000).toISOString();

  const updatedAttempts = sessionPayload.attempts.map((item) =>
    item.id === sessionPayload.activeAttempt.id
      ? {
          ...item,
          mulaiAt: startedAtIso,
          sisaWaktuDetik: clamped,
        }
      : item
  );

  const updatedActive = updatedAttempts.find(
    (item) => item.id === sessionPayload.activeAttempt.id
  );

  return {
    ...sessionPayload,
    serverTime: nowIso,
    activeAttempt: updatedActive || null,
    attempts: updatedAttempts,
  };
}
