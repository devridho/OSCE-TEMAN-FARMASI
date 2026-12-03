import assert from "node:assert/strict";
import test from "node:test";
import {
  getParticipantAttemptActionHistory,
  submitParticipantAction,
} from "../src/services/actionService.js";

function createActionTestContext({ attemptOverrides = {}, existingLogs = new Map() } = {}) {
  const startMs = Date.parse("2026-12-02T08:00:00.000Z");
  let lockedOnDb = false;

  const attempt = {
    id: "att-1",
    stationId: "st-1",
    urutanRotasi: 1,
    status: "BERJALAN",
    mulaiAt: new Date(startMs),
    selesaiAt: null,
    examParticipant: {
      id: "ep-1",
      userId: "user-1",
      session: {
        id: "ses-1",
        status: "BERJALAN",
        exam: { id: "exm-1", durasiStationDetik: 600 },
      },
    },
    ...attemptOverrides,
  };

  const prisma = {
    stationAttempt: {
      findUnique: async () => attempt,
      update: async ({ data }) => {
        if (data.status === "TERKUNCI") lockedOnDb = true;
        return { ...attempt, ...data };
      },
    },
    actionLog: {
      findUnique: async ({ where }) => existingLogs.get(where.idempotencyKey) || null,
      create: async ({ data }) => {
        const record = { id: `log-${existingLogs.size + 1}`, ...data };
        existingLogs.set(data.idempotencyKey, record);
        return record;
      },
    },
  };

  return { prisma, isLockedOnDb: () => lockedOnDb };
}

test("submitParticipantAction menyimpan tindakan sah dan mencegah duplikasi dengan idempotencyKey", async () => {
  const existingLogs = new Map();
  const { prisma } = createActionTestContext({ existingLogs });
  const nowMs = Date.parse("2026-12-02T08:02:00.000Z");

  const body = {
    tipeAksi: "PERIKSA_RESEP",
    payload: { objekId: "obj-resep" },
    clientTimestamp: "2026-12-02T08:01:59.000Z",
    idempotencyKey: "att-1-PERIKSA_RESEP-0001",
  };

  const first = await submitParticipantAction("user-1", "att-1", body, {
    prisma,
    emitter: { emitParticipantProgress: () => {} },
    nowMs,
  });

  assert.equal(first.httpStatus, 201);
  assert.equal(first.accepted, true);
  assert.equal(first.deduplicated, false);
  assert.equal(first.sisaWaktuDetik, 480);

  // Kirim ulang dengan idempotencyKey yang sama -> deduplikasi
  const retry = await submitParticipantAction("user-1", "att-1", body, {
    prisma,
    emitter: { emitParticipantProgress: () => {} },
    nowMs: nowMs + 5000,
  });

  assert.equal(retry.httpStatus, 200);
  assert.equal(retry.deduplicated, true);
  assert.equal(existingLogs.size, 1);
});

test("submitParticipantAction menolak tindakan setelah waktu station habis dan mengunci attempt (409)", async () => {
  const { prisma, isLockedOnDb } = createActionTestContext();
  const nowMs = Date.parse("2026-12-02T08:10:05.000Z"); // lewat 600 detik

  const result = await submitParticipantAction(
    "user-1",
    "att-1",
    {
      tipeAksi: "CEK_INTERAKSI",
      payload: {},
      clientTimestamp: "2026-12-02T08:10:04.000Z",
      idempotencyKey: "att-1-CEK_INTERAKSI-LATE",
    },
    {
      prisma,
      emitter: { emitParticipantProgress: () => {} },
      nowMs,
    }
  );

  assert.equal(result.httpStatus, 409);
  assert.equal(result.accepted, false);
  assert.equal(result.isValid, false);
  assert.equal(isLockedOnDb(), true);
});

test("submitParticipantAction menolak payload tanpa idempotencyKey yang sah (400)", async () => {
  const { prisma } = createActionTestContext();
  await assert.rejects(
    () =>
      submitParticipantAction(
        "user-1",
        "att-1",
        {
          tipeAksi: "PERIKSA_RESEP",
          clientTimestamp: "2026-12-02T08:01:00.000Z",
          idempotencyKey: "short",
        },
        { prisma }
      ),
    (err) => err.statusCode === 400 && err.code === "INVALID_ACTION_PAYLOAD"
  );
});

test("getParticipantAttemptActionHistory mengembalikan ringkasan dan mendukung filter status valid/rejected", async () => {
  const startMs = Date.parse("2026-12-02T08:00:00.000Z");
  const nowMs = Date.parse("2026-12-02T08:04:00.000Z");

  const fakePrisma = {
    stationAttempt: {
      findUnique: async () => ({
        id: "att-1",
        stationId: "st-1",
        status: "BERJALAN",
        mulaiAt: new Date(startMs),
        examParticipant: {
          userId: "user-1",
          session: { exam: { durasiStationDetik: 600 } },
        },
        actionLogs: [
          {
            id: "log-2",
            stationAttemptId: "att-1",
            tipeAksi: "CEK_INTERAKSI",
            payload: {},
            clientTimestamp: new Date(startMs + 120_000),
            serverTimestamp: new Date(startMs + 120_100),
            isValid: false,
            alasanValidasi: "Ditolak",
            idempotencyKey: "key-2-123456",
          },
          {
            id: "log-1",
            stationAttemptId: "att-1",
            tipeAksi: "PERIKSA_RESEP",
            payload: {},
            clientTimestamp: new Date(startMs + 60_000),
            serverTimestamp: new Date(startMs + 60_100),
            isValid: true,
            alasanValidasi: "Sah",
            idempotencyKey: "key-1-123456",
          },
        ],
      }),
    },
  };

  const validOnly = await getParticipantAttemptActionHistory("user-1", "att-1", {
    filter: "valid",
    prisma: fakePrisma,
    nowMs,
  });

  assert.equal(validOnly.summary.total, 2);
  assert.equal(validOnly.summary.validCount, 1);
  assert.equal(validOnly.summary.rejectedCount, 1);
  assert.equal(validOnly.actions.length, 1);
  assert.equal(validOnly.actions[0].tipeAksi, "PERIKSA_RESEP");
});

test("submitParticipantAction tetap menolak aksi kedaluwarsa meski clientTimestamp dimundurkan (anti manipulasi jam perangkat)", async () => {
  const { prisma, isLockedOnDb } = createActionTestContext();
  const nowMs = Date.parse("2026-12-02T08:10:01.000Z"); // jam server sudah lewat 600 detik

  const result = await submitParticipantAction(
    "user-1",
    "att-1",
    {
      tipeAksi: "EDUKASI_PASIEN",
      payload: {},
      clientTimestamp: "2026-12-02T08:02:00.000Z", // dimundurkan oleh klien ke 2 menit pertama
      idempotencyKey: "att-1-FORGED-BACKDATE",
    },
    {
      prisma,
      emitter: { emitStationLocked: () => {}, emitParticipantProgress: () => {} },
      nowMs,
    }
  );

  assert.equal(result.httpStatus, 409);
  assert.equal(result.accepted, false);
  assert.equal(result.rejectionCode, "TIME_EXPIRED");
  assert.equal(isLockedOnDb(), true);
});
