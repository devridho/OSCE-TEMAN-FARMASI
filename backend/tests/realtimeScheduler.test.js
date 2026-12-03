import assert from "node:assert/strict";
import test from "node:test";
import {
  getSchedulerHealth,
  lockExpiredStationAttempts,
  processCompletedSessionTransitions,
  processScheduledSessionTransitions,
  rotateStrandedParticipants,
  runExamSchedulerTick,
} from "../src/jobs/examScheduler.js";

test("runExamSchedulerTick memancarkan timer:tick untuk attempt yang masih aktif", async () => {
  const emitted = [];
  const startMs = Date.parse("2026-12-02T08:00:00.000Z");
  const nowMs = Date.parse("2026-12-02T08:01:00.000Z");

  const fakePrisma = {
    stationAttempt: {
      findMany: async () => [
        {
          id: "att-1",
          stationId: "st-1",
          urutanRotasi: 1,
          status: "BERJALAN",
          mulaiAt: new Date(startMs),
          station: { id: "st-1", nama: "Skrining Resep" },
          examParticipant: {
            id: "ep-1",
            userId: "u-1",
            session: { id: "ses-1", status: "BERJALAN", exam: { id: "exm-1", durasiStationDetik: 600 } },
          },
        },
      ],
    },
  };

  const fakeEmitter = {
    emitTimerTick: (p) => emitted.push({ event: "timer:tick", payload: p }),
    emitStationLocked: () => {},
    emitRotationNext: () => {},
    emitParticipantProgress: () => {},
  };

  const summary = await runExamSchedulerTick({ prisma: fakePrisma, emitter: fakeEmitter, nowMs });

  assert.equal(summary.ticked, 1);
  assert.equal(summary.locked, 0);
  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].event, "timer:tick");
  assert.equal(emitted[0].payload.sisaDetik, 540);
});

test("runExamSchedulerTick mengunci station kedaluwarsa, merotasi ke station berikutnya, dan memancarkan event Socket.IO", async () => {
  const emitted = [];
  const startMs = Date.parse("2026-12-02T08:00:00.000Z");
  const nowMs = Date.parse("2026-12-02T08:10:02.000Z");

  const fakePrisma = {
    stationAttempt: {
      findMany: async () => [
        {
          id: "att-1",
          stationId: "st-1",
          urutanRotasi: 1,
          status: "BERJALAN",
          mulaiAt: new Date(startMs),
          station: { id: "st-1", nama: "Skrining Resep" },
          examParticipant: {
            id: "ep-1",
            userId: "u-1",
            session: { id: "ses-1", status: "BERJALAN", exam: { id: "exm-1", durasiStationDetik: 600 } },
          },
        },
      ],
    },
    $transaction: async (fn) =>
      fn({
        stationAttempt: {
          update: async ({ where, data }) => ({
            id: where.id,
            stationId: where.id === "att-2" ? "st-2" : "st-1",
            urutanRotasi: where.id === "att-2" ? 2 : 1,
            ...data,
            station: { id: "st-2", nama: "Peracikan Pulveres" },
          }),
          findFirst: async () => ({
            id: "att-2",
            stationId: "st-2",
            urutanRotasi: 2,
            status: "BELUM",
            station: { id: "st-2", nama: "Peracikan Pulveres" },
          }),
        },
        examParticipant: {
          update: async () => ({}),
        },
      }),
  };

  const fakeEmitter = {
    emitTimerTick: (p) => emitted.push({ event: "timer:tick", payload: p }),
    emitStationLocked: (p) => emitted.push({ event: "station:locked", payload: p }),
    emitRotationNext: (p) => emitted.push({ event: "rotation:next", payload: p }),
    emitParticipantProgress: (p) => emitted.push({ event: "participant:progress", payload: p }),
  };

  const summary = await runExamSchedulerTick({ prisma: fakePrisma, emitter: fakeEmitter, nowMs });

  assert.equal(summary.locked, 1);
  assert.equal(summary.rotated, 1);
  assert.deepEqual(
    emitted.map((e) => e.event),
    ["station:locked", "rotation:next", "participant:progress"]
  );
  assert.equal(emitted[1].payload.stationBerikutnya.attemptId, "att-2");
});

test("auto start memakai validasi dan pembuatan attempt yang sama dengan start manual", async () => {
 const calls=[]; const db={session:{findMany:async()=>[{id:'ready'},{id:'unready'},{id:'raced'}]}};
 const result=await processScheduledSessionTransitions({prisma:db, nowMs:1000, starter:async(actor,id,options)=>{calls.push(id);assert.equal(options.prisma,db);if(id==='unready')throw Object.assign(new Error(),{code:'SESSION_NOT_READY'});if(id==='raced')throw Object.assign(new Error(),{code:'SESSION_STATE_CHANGED'});}});
 assert.equal(result.activatedSessions,1);assert.deepEqual(calls,['ready','unready','raced']);
});

test("processCompletedSessionTransitions menyelesaikan sesi saat seluruh peserta SELESAI", async () => {
  const emitted = [];
  let audit = null;
  let sessionClosed = false;
  const nowMs = Date.parse("2026-12-02T09:00:00.000Z");

  const fakePrisma = {
    session: {
      findMany: async () => [
        {
          id: "ses-1",
          examId: "exm-1",
          status: "BERJALAN",
          selesaiAt: new Date("2026-12-02T10:00:00.000Z"),
          participants: [{ id: "ep-1", status: "SELESAI" }],
        },
      ],
    },
    $transaction: async (fn) =>
      fn({
        stationAttempt: { updateMany: async () => ({ count: 0 }) },
        examParticipant: { updateMany: async () => ({ count: 0 }) },
        session: {
          update: async ({ data }) => {
            if (data.status === "SELESAI") sessionClosed = true;
          },
        },
        auditLog: {
          create: async ({ data }) => {
            audit = data;
          },
        },
      }),
  };

  const fakeEmitter = {
    emitSessionStatus: (p) => emitted.push({ event: "session:status", payload: p }),
  };

  const res = await processCompletedSessionTransitions({
    prisma: fakePrisma,
    emitter: fakeEmitter,
    nowMs,
  });

  assert.equal(res.completedSessions, 1);
  assert.equal(sessionClosed, true);
  assert.equal(audit.aksi, "SESSION_AUTO_FINISHED");
  assert.equal(audit.userId, null, "aksi penjadwal tercatat sebagai sistem");
  assert.equal(audit.metadata.alasan, "Semua peserta selesai");
  assert.equal(emitted[0].payload.status, "SELESAI");
});

test("lockExpiredStationAttempts mengisolasi error per peserta agar peserta lain tetap terkunci tepat waktu", async () => {
  const emitted = [];
  const startMs = Date.parse("2026-12-02T08:00:00.000Z");
  const nowMs = Date.parse("2026-12-02T08:10:05.000Z");

  let callNum = 0;
  const fakePrisma = {
    stationAttempt: {
      findMany: async () => [
        {
          id: "att-bad",
          stationId: "st-1",
          urutanRotasi: 1,
          status: "BERJALAN",
          mulaiAt: new Date(startMs),
          examParticipant: {
            id: "ep-bad",
            userId: "u-bad",
            session: { id: "ses-1", status: "BERJALAN", exam: { id: "exm-1", durasiStationDetik: 600 } },
          },
        },
        {
          id: "att-good",
          stationId: "st-1",
          urutanRotasi: 10,
          status: "BERJALAN",
          mulaiAt: new Date(startMs),
          examParticipant: {
            id: "ep-good",
            userId: "u-good",
            session: { id: "ses-1", status: "BERJALAN", exam: { id: "exm-1", durasiStationDetik: 600 } },
          },
        },
      ],
    },
    $transaction: async (fn) => {
      callNum += 1;
      if (callNum === 1) throw new Error("Simulasi kegagalan transaksi sementara");
      return fn({
        stationAttempt: {
          update: async () => ({}),
          findFirst: async () => null,
        },
        examParticipant: { update: async () => ({}) },
      });
    },
  };

  const summary = await lockExpiredStationAttempts({
    prisma: fakePrisma,
    emitter: {
      emitTimerTick: () => {},
      emitStationLocked: (p) => emitted.push(p),
      emitRotationNext: () => {},
      emitParticipantProgress: () => {},
    },
    nowMs,
  });

  assert.equal(summary.errors, 1);
  assert.equal(summary.locked, 1);
  assert.equal(summary.finished, 1);
  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].attemptId, "att-good");
  assert.ok(getSchedulerHealth().totalErrors >= 1);
});

test("rotateStrandedParticipants memajukan peserta yang station sebelumnya sudah terkunci oleh REST lazy-lock", async () => {
  const emitted = [];
  const nowMs = Date.parse("2026-12-02T08:20:00.000Z");

  const fakePrisma = {
    examParticipant: {
      findMany: async () => [
        {
          id: "ep-1",
          userId: "user-1",
          status: "BERJALAN",
          session: { id: "ses-1", status: "BERJALAN", exam: { durasiStationDetik: 600 } },
          stationAttempts: [
            { id: "att-1", stationId: "st-1", urutanRotasi: 1, status: "TERKUNCI" },
            {
              id: "att-2",
              stationId: "st-2",
              urutanRotasi: 2,
              status: "BELUM",
              station: { id: "st-2", nama: "Peracikan Pulveres" },
            },
          ],
        },
      ],
    },
    $transaction: async (fn) =>
      fn({
        stationAttempt: { update: async () => ({}) },
        examParticipant: { update: async () => ({}) },
      }),
  };

  const res = await rotateStrandedParticipants({
    prisma: fakePrisma,
    emitter: { emitRotationNext: (p) => emitted.push(p) },
    nowMs,
  });

  assert.equal(res.rotated, 1);
  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].stationBerikutnya.urutanRotasi, 2);
});
