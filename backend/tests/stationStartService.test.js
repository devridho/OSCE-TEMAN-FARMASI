import assert from "node:assert/strict";
import test from "node:test";
import { startParticipantStationAttempt } from "../src/services/stationStartService.js";

function createFakeAttemptRecord(overrides = {}) {
  return {
    id: "att-2",
    stationId: "st-2",
    urutanRotasi: 2,
    status: "BELUM",
    mulaiAt: null,
    selesaiAt: null,
    sisaWaktuDetik: 600,
    station: {
      id: "st-2",
      urutan: 2,
      nama: "Peracikan Pulveres",
      deskripsi: "Meracik 10 puyer pediatri",
      skenarioPath: "/simulations/station-02",
      versiSkenario: "1.0.0",
    },
    examParticipant: {
      id: "ep-1",
      userId: "user-1",
      status: "BERJALAN",
      startedAt: new Date("2026-12-02T08:00:00.000Z"),
      session: {
        id: "ses-1",
        status: "BERJALAN",
        exam: {
          id: "exm-1",
          durasiStationDetik: 600,
        },
      },
      stationAttempts: [
        { id: "att-1", urutanRotasi: 1, status: "TERKUNCI" },
        { id: "att-2", urutanRotasi: 2, status: "BELUM" },
      ],
    },
    ...overrides,
  };
}

test("startParticipantStationAttempt menolak loncat urutan rotasi (409)", async () => {
  const record = createFakeAttemptRecord();
  record.examParticipant.stationAttempts[0].status = "BERJALAN";

  const fakePrisma = {
    stationAttempt: { findUnique: async () => record },
  };

  await assert.rejects(
    () => startParticipantStationAttempt("user-1", "att-2", { prisma: fakePrisma }),
    (err) => err.statusCode === 409 && err.code === "ROTATION_ORDER_VIOLATION"
  );
});

test("startParticipantStationAttempt menolak sesi yang belum aktif (409)", async () => {
  const record = createFakeAttemptRecord();
  record.examParticipant.session.status = "TERJADWAL";

  const fakePrisma = {
    stationAttempt: { findUnique: async () => record },
  };

  await assert.rejects(
    () => startParticipantStationAttempt("user-1", "att-2", { prisma: fakePrisma }),
    (err) => err.statusCode === 409 && err.code === "SESSION_NOT_ACTIVE"
  );
});

test("startParticipantStationAttempt mencatat mulaiAt server dan mengembalikan scenarioConfig", async () => {
  const record = createFakeAttemptRecord();
  const nowMs = Date.parse("2026-12-02T08:10:00.000Z");
  let participantUpdated = false;

  const fakePrisma = {
    stationAttempt: {
      findUnique: async () => record,
    },
    $transaction: async (fn) =>
      fn({
        stationAttempt: {
          update: async ({ data }) => ({ ...record, ...data }),
        },
        examParticipant: {
          update: async () => {
            participantUpdated = true;
            return {};
          },
        },
      }),
  };

  const result = await startParticipantStationAttempt("user-1", "att-2", {
    prisma: fakePrisma,
    nowMs,
  });

  assert.equal(participantUpdated, true);
  assert.equal(result.attempt.status, "BERJALAN");
  assert.equal(result.attempt.sisaWaktuDetik, 600);
  assert.equal(result.attempt.mulaiAt, "2026-12-02T08:10:00.000Z");
  assert.equal(result.scenarioConfig.skenarioPath, "/simulations/station-02");
});

test("startParticipantStationAttempt idempoten saat attempt sudah BERJALAN (tidak mereset mulaiAt)", async () => {
  const startMs = Date.parse("2026-12-02T08:10:00.000Z");
  const nowMs = Date.parse("2026-12-02T08:13:00.000Z"); // 180 detik berlalu
  const record = createFakeAttemptRecord({
    status: "BERJALAN",
    mulaiAt: new Date(startMs),
  });

  const fakePrisma = {
    stationAttempt: { findUnique: async () => record },
    $transaction: async () => {
      throw new Error("Transaksi tidak boleh dipanggil ulang saat resume");
    },
  };

  const result = await startParticipantStationAttempt("user-1", "att-2", {
    prisma: fakePrisma,
    nowMs,
  });

  assert.equal(result.attempt.mulaiAt, "2026-12-02T08:10:00.000Z");
  assert.equal(result.attempt.sisaWaktuDetik, 420);
});
