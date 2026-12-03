import assert from "node:assert/strict";
import test from "node:test";
import { saveStationResult, toNumber } from "../src/services/resultService.js";
import { validateStationGradePayload } from "../src/validators/resultValidator.js";

const ADMIN = { id: "adm-1", role: "ADMIN", nama: "Administrator OSCE" };
const PENGAWAS = { id: "pg-1", role: "PENGAWAS", nama: "Pengawas Satu" };
const PESERTA = { id: "u-1", role: "PESERTA", nama: "Peserta" };
const NOW = Date.parse("2026-12-10T09:00:00.000Z");

function createFakeDb({
  attemptStatus = "TERKUNCI",
  sessionStatus = "BERJALAN",
  ambangLulus = "70.00",
  existingResult = null,
  assigned = ["pg-1"],
} = {}) {
  const state = {
    attempt: { id: "att-1", examParticipantId: "ep-1", stationId: "st-1", status: attemptStatus },
    result: existingResult ? { id: "res-1", stationAttemptId: "att-1", revisi: 0, ...existingResult } : null,
    audits: [],
  };
  const graderName = (id) => ({ "adm-1": "Administrator OSCE", "pg-1": "Pengawas Satu" })[id];
  const db = {
    stationAttempt: {
      findUnique: async ({ where }) =>
        where.id === "att-1"
          ? {
              ...state.attempt,
              result: state.result ? { ...state.result, grader: { nama: graderName(state.result.dinilaiOleh) } } : null,
              examParticipant: {
                id: "ep-1",
                sessionId: "ses-1",
                session: { id: "ses-1", status: sessionStatus, exam: { id: "exm-1", ambangLulus } },
              },
            }
          : null,
      update: async ({ data }) => Object.assign(state.attempt, data),
    },
    supervisorAssignment: {
      findUnique: async ({ where }) =>
        assigned.includes(where.sessionId_userId.userId) ? { id: "sa-1" } : null,
    },
    result: {
      create: async ({ data }) => {
        state.result = { id: "res-1", revisi: 0, ...data };
        return { ...state.result, grader: { nama: graderName(data.dinilaiOleh) } };
      },
      update: async ({ data }) => {
        const { revisi, ...rest } = data;
        state.result = { ...state.result, ...rest, revisi: state.result.revisi + (revisi?.increment || 0) };
        return { ...state.result, grader: { nama: graderName(data.dinilaiOleh) } };
      },
    },
    auditLog: { create: async ({ data }) => state.audits.push(data) },
  };
  db.$transaction = async (fn) => fn(db);
  return { prisma: db, state };
}

test("validateStationGradePayload: koma desimal, rentang, 1 desimal, catatan wajib di bawah ambang", () => {
  assert.equal(validateStationGradePayload({ nilai: "85,5" }).nilai, 85.5);
  const bad = (body, opts) => {
    try {
      validateStationGradePayload(body, opts);
      return null;
    } catch (err) {
      return err;
    }
  };
  assert.ok(bad({ nilai: "" }).details.nilai);
  assert.ok(bad({ nilai: "101" }).details.nilai);
  assert.ok(bad({ nilai: "80.25" }).details.nilai);
  assert.ok(bad({ nilai: "abc" }).details.nilai);
  assert.ok(bad({ nilai: "60", catatan: "kurang" }).details.catatan);
  assert.equal(bad({ nilai: "60", catatan: "Langkah verifikasi resep terlewat." }), null);
  assert.ok(bad({ nilai: "75", catatan: "pendek" }, { passingScore: 80 }).details.catatan);
  assert.ok(bad({ nilai: "90", revisi: "x" }).details.revisi);
});

test("admin menilai attempt TERKUNCI: hasil dibuat, attempt DINILAI, audit RESULT_GRADED", async () => {
  const { prisma, state } = createFakeDb();
  const { result } = await saveStationResult(ADMIN, "att-1", { nilai: "88.5", catatan: "Runtut" }, { prisma, nowMs: NOW });

  assert.equal(result.status, "DINILAI");
  assert.equal(result.nilai, 88.5);
  assert.equal(result.lulus, true);
  assert.equal(result.ambangLulus, 70);
  assert.equal(result.dinilaiOleh, "Administrator OSCE");
  assert.equal(result.dinilaiAt, "2026-12-10T09:00:00.000Z");
  assert.equal(result.revisi, 0);
  assert.equal(state.attempt.status, "DINILAI");
  assert.equal(state.audits[0].aksi, "RESULT_GRADED");
});

test("revisi nilai menaikkan revisi, mencatat nilai lama, dan menolak revisi basi (409)", async () => {
  const { prisma, state } = createFakeDb({
    attemptStatus: "DINILAI",
    existingResult: { nilai: "65.0", ambangLulus: "70.00", lulus: false, catatan: "awal", dinilaiOleh: "pg-1", revisi: 0 },
  });
  const { result } = await saveStationResult(ADMIN, "att-1", { nilai: 72, revisi: 0 }, { prisma, nowMs: NOW });
  assert.equal(result.revisi, 1);
  assert.equal(result.lulus, true);
  assert.equal(state.audits[0].aksi, "RESULT_REVISED");
  assert.equal(state.audits[0].metadata.nilaiLama, 65);

  await assert.rejects(
    () => saveStationResult(ADMIN, "att-1", { nilai: 90, revisi: 0 }, { prisma, nowMs: NOW }),
    (err) => err.statusCode === 409 && err.code === "RESULT_CONFLICT" && err.details.revisiTersimpan === 1
  );
});

test("ambang lulus mengikuti ujian (mis. 75) dan disimpan sebagai salinan", async () => {
  const { prisma, state } = createFakeDb({ ambangLulus: "75.00" });
  const { result } = await saveStationResult(ADMIN, "att-1", { nilai: "74", catatan: "Konseling belum lengkap." }, { prisma });
  assert.equal(result.lulus, false);
  assert.equal(result.ambangLulus, 75);
  assert.equal(state.result.ambangLulus, "75.00");
});

test("otorisasi: pengawas hanya sesi yang ditugaskan, peserta ditolak", async () => {
  const ok = createFakeDb();
  const { result } = await saveStationResult(PENGAWAS, "att-1", { nilai: 90 }, { prisma: ok.prisma });
  assert.equal(result.dinilaiOleh, "Pengawas Satu");

  const notAssigned = createFakeDb({ assigned: [] });
  await assert.rejects(
    () => saveStationResult(PENGAWAS, "att-1", { nilai: 90 }, { prisma: notAssigned.prisma }),
    (err) => err.statusCode === 403 && err.code === "SUPERVISOR_NOT_ASSIGNED"
  );
  assert.equal(notAssigned.state.result, null);

  await assert.rejects(
    () => saveStationResult(PESERTA, "att-1", { nilai: 90 }, { prisma: ok.prisma }),
    (err) => err.statusCode === 403 && err.code === "FORBIDDEN"
  );
  await assert.rejects(
    () => saveStationResult(null, "att-1", { nilai: 90 }, { prisma: ok.prisma }),
    (err) => err.statusCode === 401
  );
});

test("attempt belum terkunci, sesi dibatalkan, atau attempt hilang ditolak", async () => {
  const running = createFakeDb({ attemptStatus: "BERJALAN" });
  await assert.rejects(
    () => saveStationResult(ADMIN, "att-1", { nilai: 90 }, { prisma: running.prisma }),
    (err) => err.statusCode === 409 && err.code === "ATTEMPT_NOT_LOCKED"
  );
  const cancelled = createFakeDb({ sessionStatus: "DIBATALKAN" });
  await assert.rejects(
    () => saveStationResult(ADMIN, "att-1", { nilai: 90 }, { prisma: cancelled.prisma }),
    (err) => err.statusCode === 409 && err.code === "SESSION_CANCELLED"
  );
  await assert.rejects(
    () => saveStationResult(ADMIN, "att-x", { nilai: 90 }, { prisma: running.prisma }),
    (err) => err.statusCode === 404 && err.code === "ATTEMPT_NOT_FOUND"
  );
});

test("toNumber menangani Decimal-like, string, dan null", () => {
  assert.equal(toNumber({ toString: () => "70.50" }), 70.5);
  assert.equal(toNumber("88"), 88);
  assert.equal(toNumber(null), null);
});
