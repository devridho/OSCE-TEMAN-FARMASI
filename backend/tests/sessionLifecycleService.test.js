import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateSessionStartChecks,
  getSessionStartChecks,
  startSession,
} from "../src/services/sessionLifecycleService.js";

const ADMIN = { id: "adm-1", role: "ADMIN", nama: "Administrator OSCE" };
const NOW = Date.parse("2026-12-10T08:05:00.000Z");

function createFakeDb({
  status = "TERJADWAL",
  examStatus = "SIAP",
  participants = [
    { id: "ep-1", userId: "u-1", status: "TERDAFTAR", nomorRotasiAwal: 1, attempts: 0 },
    { id: "ep-2", userId: "u-2", status: "TERDAFTAR", nomorRotasiAwal: 3, attempts: 0 },
  ],
  supervisors = [{ id: "sa-1" }],
  selesaiAt = "2026-12-10T10:00:00.000Z",
  raceLost = false,
} = {}) {
  const stations = [1, 2, 3].map((n) => ({ id: `st-${n}`, urutan: n, isActive: true, nama: `Station ${n}` }));
  const state = {
    session: { status, dimulaiAt: null },
    examStatus,
    participants: participants.map((p) => ({ ...p })),
    attempts: [],
    audits: [],
    emitted: [],
  };
  participants
    .filter((p) => p.attempts > 0)
    .forEach((p) =>
      stations.forEach((st, i) =>
        state.attempts.push({ id: `pre-${p.id}-${i}`, examParticipantId: p.id, stationId: st.id, urutanRotasi: i + 1, status: "BELUM", sisaWaktuDetik: 600 })
      )
    );
  let seq = 0;

  const sessionRow = () => ({
    id: "ses-1",
    examId: "exm-1",
    nama: "Gelombang 1",
    mulaiAt: new Date("2026-12-10T08:00:00.000Z"),
    selesaiAt: new Date(selesaiAt),
    durasiRotasiDetik: 300,
    kapasitas: 10,
    status: state.session.status,
    dimulaiAt: state.session.dimulaiAt,
    exam: { id: "exm-1", nama: "Ujian", jumlahStation: 3, durasiStationDetik: 600, status: state.examStatus, stations },
    participants: state.participants.map((p) => ({
      ...p,
      _count: { stationAttempts: state.attempts.filter((a) => a.examParticipantId === p.id).length },
      currentStationIndex: p.currentStationIndex || 0,
    })),
    supervisors,
  });

  const db = {
    session: {
      findUnique: async ({ where }) => (where.id === "ses-1" ? sessionRow() : null),
      updateMany: async ({ where, data }) => {
        if (raceLost || state.session.status !== where.status) return { count: 0 };
        Object.assign(state.session, data);
        return { count: 1 };
      },
    },
    exam: {
      update: async ({ data }) => {
        state.examStatus = data.status;
      },
    },
    stationAttempt: {
      createMany: async ({ data }) => {
        data.forEach((row) => state.attempts.push({ id: `att-${(seq += 1)}`, mulaiAt: null, ...row }));
        return { count: data.length };
      },
      updateMany: async ({ where, data }) => {
        let count = 0;
        state.attempts.forEach((a) => {
          if (where.examParticipantId.in.includes(a.examParticipantId) && a.urutanRotasi === where.urutanRotasi && a.status === where.status) {
            Object.assign(a, data);
            count += 1;
          }
        });
        return { count };
      },
      findMany: async ({ where }) =>
        state.attempts
          .filter((a) => where.examParticipantId.in.includes(a.examParticipantId) && a.urutanRotasi === 1)
          .map((a) => ({
            ...a,
            station: { nama: stations.find((s) => s.id === a.stationId).nama },
            examParticipant: { userId: state.participants.find((p) => p.id === a.examParticipantId).userId },
          })),
    },
    examParticipant: {
      updateMany: async ({ where, data }) => {
        state.participants.forEach((p) => {
          if (where.id.in.includes(p.id) && p.status === where.status) Object.assign(p, data);
        });
      },
    },
    auditLog: { create: async ({ data }) => state.audits.push(data) },
  };
  db.$transaction = async (fn) => fn(db);
  const emitter = {
    emitSessionStatus: (e) => state.emitted.push(["session:status", e]),
    emitRotationNext: (e) => state.emitted.push(["rotation:next", e]),
  };
  return { prisma: db, emitter, state };
}

test("startSession mengubah status, membuat attempt rotasi siklik, dan memulai rotasi #1", async () => {
  const { prisma, emitter, state } = createFakeDb();
  const result = await startSession(ADMIN, "ses-1", { prisma, emitter, nowMs: NOW });

  assert.equal(state.session.status, "BERJALAN");
  assert.equal(state.session.dimulaiAt.toISOString(), "2026-12-10T08:05:00.000Z");
  assert.equal(state.examStatus, "BERJALAN");
  assert.equal(result.pesertaDimulai, 2);
  assert.equal(state.attempts.length, 6);

  const ep2 = state.attempts.filter((a) => a.examParticipantId === "ep-2").sort((a, b) => a.urutanRotasi - b.urutanRotasi);
  assert.deepEqual(ep2.map((a) => a.stationId), ["st-3", "st-1", "st-2"]);
  assert.equal(ep2[0].status, "BERJALAN");
  assert.equal(ep2[0].sisaWaktuDetik, 300);
  assert.equal(ep2[1].status, "BELUM");

  assert.ok(state.participants.every((p) => p.status === "BERJALAN" && p.currentStationIndex === 1));
  assert.equal(state.audits[0].aksi, "SESSION_STARTED");
  assert.equal(state.emitted.filter(([n]) => n === "rotation:next").length, 2);
  assert.equal(state.emitted[0][0], "session:status");
});

test("startSession memakai attempt yang sudah ada tanpa menggandakan", async () => {
  const { prisma, emitter, state } = createFakeDb({
    participants: [{ id: "ep-1", userId: "u-1", status: "TERDAFTAR", nomorRotasiAwal: 1, attempts: 3 }],
  });
  await startSession(ADMIN, "ses-1", { prisma, emitter, nowMs: NOW });
  assert.equal(state.attempts.length, 3);
  assert.equal(state.attempts.find((a) => a.urutanRotasi === 1).status, "BERJALAN");
});

test("startSession menolak 422 dengan daftar syarat gagal", async () => {
  const { prisma, emitter, state } = createFakeDb({ participants: [], supervisors: [], examStatus: "DRAFT" });
  await assert.rejects(
    () => startSession(ADMIN, "ses-1", { prisma, emitter, nowMs: NOW }),
    (err) =>
      err.statusCode === 422 &&
      err.code === "SESSION_NOT_READY" &&
      JSON.stringify(err.details.checks.map((c) => c.id)) === JSON.stringify(["exam", "participants", "supervisors"])
  );
  assert.equal(state.session.status, "TERJADWAL");
  assert.equal(state.emitted.length, 0);
});

test("startSession menolak sesi yang jadwal selesainya lewat, sudah berjalan, atau kalah balapan", async () => {
  const late = createFakeDb({ selesaiAt: "2026-12-10T08:00:00.000Z" });
  await assert.rejects(
    () => startSession(ADMIN, "ses-1", { prisma: late.prisma, emitter: late.emitter, nowMs: NOW }),
    (err) => err.statusCode === 422 && err.details.checks.some((c) => c.id === "window")
  );

  const running = createFakeDb({ status: "BERJALAN" });
  await assert.rejects(
    () => startSession(ADMIN, "ses-1", { prisma: running.prisma, emitter: running.emitter, nowMs: NOW }),
    (err) => err.statusCode === 422 && err.details.checks[0].id === "status"
  );

  const race = createFakeDb({ raceLost: true });
  await assert.rejects(
    () => startSession(ADMIN, "ses-1", { prisma: race.prisma, emitter: race.emitter, nowMs: NOW }),
    (err) => err.statusCode === 409 && err.code === "SESSION_STATE_CHANGED"
  );

  await assert.rejects(
    () => startSession(ADMIN, "ses-x", { prisma: race.prisma, emitter: race.emitter, nowMs: NOW }),
    (err) => err.statusCode === 404
  );
});

test("getSessionStartChecks & evaluateSessionStartChecks", async () => {
  const { prisma } = createFakeDb();
  const preview = await getSessionStartChecks("ses-1", { prisma, nowMs: NOW });
  assert.equal(preview.canStart, true);
  assert.equal(preview.checks.length, 6);
  assert.equal(evaluateSessionStartChecks(null).canStart, false);
});
