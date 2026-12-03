import assert from "node:assert/strict";
import test from "node:test";
import {
  computeAttemptTimeSnapshot,
  computeBatchAttemptTimeSnapshots,
  computeSessionWaitSnapshot,
  computeTotalExamRemainingSeconds,
} from "../src/services/timerService.js";

test("computeAttemptTimeSnapshot menghitung sisa waktu resmi dari mulaiAt + durasi server", () => {
  const startMs = Date.parse("2026-12-02T08:00:00.000Z");
  const nowMs = Date.parse("2026-12-02T08:03:20.000Z"); // 200 detik berlalu

  const snapshot = computeAttemptTimeSnapshot(
    {
      id: "att-1",
      stationId: "st-1",
      status: "BERJALAN",
      mulaiAt: new Date(startMs),
      sisaWaktuDetik: 999, // harus diabaikan demi sumber kebenaran mulaiAt
    },
    600,
    nowMs
  );

  assert.equal(snapshot.elapsedDetik, 200);
  assert.equal(snapshot.sisaWaktuDetik, 400);
  assert.equal(snapshot.isExpired, false);
  assert.equal(snapshot.effectiveStatus, "BERJALAN");
});

test("computeAttemptTimeSnapshot menandai kedaluwarsa saat waktu melewati durasi station", () => {
  const startMs = Date.parse("2026-12-02T08:00:00.000Z");
  const nowMs = Date.parse("2026-12-02T08:10:05.000Z"); // 605 detik berlalu

  const snapshot = computeAttemptTimeSnapshot(
    {
      id: "att-2",
      stationId: "st-2",
      status: "BERJALAN",
      mulaiAt: new Date(startMs),
    },
    600,
    nowMs
  );

  assert.equal(snapshot.sisaWaktuDetik, 0);
  assert.equal(snapshot.isExpired, true);
  assert.equal(snapshot.effectiveStatus, "TERKUNCI");
});

test("computeAttemptTimeSnapshot mengembalikan durasi penuh untuk station status BELUM", () => {
  const nowMs = Date.parse("2026-12-02T08:00:00.000Z");
  const snapshot = computeAttemptTimeSnapshot(
    {
      id: "att-3",
      stationId: "st-3",
      status: "BELUM",
      mulaiAt: null,
    },
    600,
    nowMs
  );

  assert.equal(snapshot.sisaWaktuDetik, 600);
  assert.equal(snapshot.isExpired, false);
  assert.equal(snapshot.effectiveStatus, "BELUM");
});

test("computeSessionWaitSnapshot menghitung waktu tunggu sesi TERJADWAL dengan benar", () => {
  const nowMs = Date.parse("2026-12-02T07:50:00.000Z");
  const startMs = Date.parse("2026-12-02T08:00:00.000Z");

  const wait = computeSessionWaitSnapshot(
    {
      id: "ses-1",
      status: "TERJADWAL",
      mulaiAt: new Date(startMs),
    },
    nowMs
  );

  assert.equal(wait.waitSeconds, 600);
  assert.equal(wait.shouldHaveStarted, false);
});

test("computeBatchAttemptTimeSnapshots memproses 500 peserta serentak dengan satu jam server sinkron", () => {
  const nowMs = Date.parse("2026-12-02T08:05:00.000Z");
  const attempts = Array.from({ length: 500 }, (_, idx) => ({
    id: `att-${idx + 1}`,
    stationId: `st-${(idx % 10) + 1}`,
    status: "BERJALAN",
    mulaiAt: new Date(idx < 50 ? nowMs - 605_000 : nowMs - 120_000),
    examParticipant: {
      session: { durasiRotasiDetik: null, exam: { durasiStationDetik: 600 } },
    },
  }));

  const batch = computeBatchAttemptTimeSnapshots(attempts, nowMs);
  assert.equal(batch.totalChecked, 500);
  assert.equal(batch.expiredAttempts.length, 50);
  assert.equal(batch.activeSnapshots.length, 450);
  assert.equal(batch.groupedByStation.size, 10);
  assert.equal(batch.activeSnapshots[0].snapshot.sisaWaktuDetik, 480);
});

test("computeTotalExamRemainingSeconds menghitung total sisa waktu station aktif + sisa station berikutnya", () => {
  const total = computeTotalExamRemainingSeconds({
    activeRemainingSeconds: 300,
    currentStationIndex: 3,
    totalStations: 10,
    durationSeconds: 600,
  });
  assert.equal(total, 300 + 7 * 600);
});
