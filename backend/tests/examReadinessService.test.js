import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateExamReadiness,
  resolveStatusAfterStationChange,
} from "../src/services/examReadinessService.js";
import { updateExamStatus } from "../src/services/examService.js";

const ADMIN = { id: "adm-1", role: "ADMIN", nama: "Administrator OSCE" };

function buildStations(count, overrides = {}) {
  return Array.from({ length: count }, (_, i) => ({
    id: `st-${i + 1}`,
    examId: "exm-1",
    urutan: i + 1,
    nama: `Station ${i + 1}`,
    deskripsi: "Deskripsi station",
    skenarioPath: `/simulations/station-${String(i + 1).padStart(2, "0")}`,
    versiSkenario: "1.0.0",
    skenarioConfig: null,
    isActive: true,
    ...(overrides[i + 1] || {}),
  }));
}

function buildExam({ status = "DRAFT", count = 10, overrides = {} } = {}) {
  return {
    id: "exm-1",
    nama: "Ujian Uji",
    tanggal: new Date("2026-12-20T00:00:00.000Z"),
    jumlahStation: 10,
    durasiStationDetik: 600,
    status,
    createdBy: "adm-1",
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    creator: { id: "adm-1", nama: "Administrator OSCE" },
    stations: buildStations(count, overrides),
  };
}

test("evaluateExamReadiness: 10 station lengkap = siap 100%", () => {
  const r = evaluateExamReadiness(buildExam());
  assert.equal(r.isReady, true);
  assert.equal(r.percentage, 100);
  assert.ok(r.checks.every((c) => c.passed));
});

test("evaluateExamReadiness: 4/10 station = 28% dan syarat kualitas gagal", () => {
  const r = evaluateExamReadiness(buildExam({ count: 4 }));
  assert.equal(r.isReady, false);
  assert.equal(r.percentage, 28);
  assert.equal(r.checks.find((c) => c.id === "count").passed, false);
});

test("evaluateExamReadiness: station nonaktif, versi bukan semver, atau celah urutan membuat belum siap", () => {
  const inactive = evaluateExamReadiness(buildExam({ overrides: { 3: { isActive: false } } }));
  assert.equal(inactive.isReady, false);
  assert.equal(inactive.checks.find((c) => c.id === "active").passed, false);
  assert.equal(inactive.percentage, 90);

  const badVersion = evaluateExamReadiness(buildExam({ overrides: { 2: { versiSkenario: "v1" } } }));
  assert.equal(badVersion.checks.find((c) => c.id === "scenario").passed, false);

  const gap = evaluateExamReadiness(buildExam({ overrides: { 10: { urutan: 12 } } }));
  assert.equal(gap.checks.find((c) => c.id === "sequence").passed, false);
});

test("resolveStatusAfterStationChange menurunkan SIAP ke DRAFT hanya bila tidak lengkap", () => {
  assert.equal(resolveStatusAfterStationChange(buildExam({ status: "SIAP" })), "SIAP");
  assert.equal(resolveStatusAfterStationChange(buildExam({ status: "SIAP", count: 9 })), "DRAFT");
  assert.equal(resolveStatusAfterStationChange(buildExam({ status: "DRAFT", count: 9 })), "DRAFT");
});

function createStatusPrisma(exam, { runningSessions = 0 } = {}) {
  const audits = [];
  let current = { ...exam };
  const db = {
    exam: {
      findUnique: async () => current,
      update: async ({ data }) => {
        current = { ...current, ...data };
        return current;
      },
    },
    session: { count: async () => runningSessions },
    auditLog: { create: async ({ data }) => audits.push(data) },
  };
  db.$transaction = async (fn) => fn(db);
  return { prisma: db, audits };
}

test("updateExamStatus DRAFT -> SIAP berhasil bila lengkap dan mencatat audit", async () => {
  const { prisma, audits } = createStatusPrisma(buildExam());
  const result = await updateExamStatus(ADMIN, "exm-1", { status: "SIAP" }, { prisma });
  assert.equal(result.exam.status, "SIAP");
  assert.equal(result.changed, true);
  assert.equal(result.exam.readiness.isReady, true);
  assert.deepEqual(audits[0].metadata, { dari: "DRAFT", ke: "SIAP" });
});

test("updateExamStatus menolak SIAP bila belum lengkap (422) dengan daftar syarat gagal", async () => {
  const { prisma } = createStatusPrisma(buildExam({ count: 6 }));
  await assert.rejects(
    () => updateExamStatus(ADMIN, "exm-1", { status: "SIAP" }, { prisma }),
    (err) =>
      err.statusCode === 422 &&
      err.code === "EXAM_NOT_READY" &&
      err.details.checks.some((c) => c.id === "count")
  );
});

test("updateExamStatus SIAP -> DRAFT ditolak bila ada sesi berjalan; ujian BERJALAN terkunci", async () => {
  const running = createStatusPrisma(buildExam({ status: "SIAP" }), { runningSessions: 1 });
  await assert.rejects(
    () => updateExamStatus(ADMIN, "exm-1", { status: "DRAFT" }, { prisma: running.prisma }),
    (err) => err.statusCode === 409 && err.code === "EXAM_HAS_RUNNING_SESSION"
  );

  const locked = createStatusPrisma(buildExam({ status: "BERJALAN" }));
  await assert.rejects(
    () => updateExamStatus(ADMIN, "exm-1", { status: "DRAFT" }, { prisma: locked.prisma }),
    (err) => err.statusCode === 409 && err.code === "EXAM_LOCKED"
  );

  const invalid = createStatusPrisma(buildExam());
  await assert.rejects(
    () => updateExamStatus(ADMIN, "exm-1", { status: "SELESAI" }, { prisma: invalid.prisma }),
    (err) => err.statusCode === 400 && err.code === "INVALID_EXAM_STATUS"
  );
});
