import assert from "node:assert/strict";
import test from "node:test";
import { lockStationAttemptAndNotify } from "../src/services/stationLockService.js";

test("lockStationAttemptAndNotify mengunci attempt dan memancarkan station:locked ke room terkait", async () => {
  const nowMs = Date.parse("2026-12-02T08:10:00.000Z");
  let dbUpdated = false;
  let emittedPayload = null;

  const fakePrisma = {
    stationAttempt: {
      update: async ({ data }) => {
        dbUpdated = data.status === "TERKUNCI" && data.sisaWaktuDetik === 0;
        return { id: "att-1", ...data };
      },
    },
  };

  const fakeEmitter = {
    emitStationLocked: (payload) => {
      emittedPayload = payload;
    },
  };

  const result = await lockStationAttemptAndNotify(
    {
      id: "att-1",
      stationId: "st-1",
      urutanRotasi: 1,
      status: "BERJALAN",
      examParticipant: {
        userId: "user-1",
        sessionId: "ses-1",
      },
    },
    {
      reason: "TIME_EXPIRED",
      prisma: fakePrisma,
      emitter: fakeEmitter,
      nowMs,
    }
  );

  assert.equal(dbUpdated, true);
  assert.equal(result.locked, true);
  assert.equal(result.alreadyLocked, false);
  assert.equal(emittedPayload.attemptId, "att-1");
  assert.equal(emittedPayload.userId, "user-1");
  assert.equal(emittedPayload.sessionId, "ses-1");
  assert.equal(emittedPayload.reason, "TIME_EXPIRED");
});

test("lockStationAttemptAndNotify tidak menulis ulang DB saat attempt sudah TERKUNCI", async () => {
  let dbCalls = 0;
  let emitted = false;

  const fakePrisma = {
    stationAttempt: {
      update: async () => {
        dbCalls += 1;
        return {};
      },
    },
  };

  const result = await lockStationAttemptAndNotify(
    {
      id: "att-1",
      stationId: "st-1",
      urutanRotasi: 1,
      status: "TERKUNCI",
      selesaiAt: new Date("2026-12-02T08:10:00.000Z"),
      examParticipant: { userId: "user-1", sessionId: "ses-1" },
    },
    {
      prisma: fakePrisma,
      emitter: {
        emitStationLocked: () => {
          emitted = true;
        },
      },
    }
  );

  assert.equal(dbCalls, 0);
  assert.equal(result.alreadyLocked, true);
  assert.equal(emitted, true);
});
