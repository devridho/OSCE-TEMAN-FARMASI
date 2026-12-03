import assert from "node:assert/strict";
import test from "node:test";
import { createExam, listExams } from "../src/services/examService.js";

const ADMIN = { id: "adm-1", role: "ADMIN", nama: "Administrator OSCE" };

function createFakeExamPrisma({ duplicate = false } = {}) {
  const calls = { examCreate: null, audit: null, findFirst: null };
  const prisma = {
    exam: {
      findFirst: async (args) => {
        calls.findFirst = args;
        return duplicate ? { id: "exm-existing" } : null;
      },
    },
    $transaction: async (fn) =>
      fn({
        exam: {
          create: async (args) => {
            calls.examCreate = args;
            const stations = (args.data.stations?.create || []).map((st, idx) => ({
              id: `st-${idx + 1}`,
              examId: "exm-new",
              ...st,
            }));
            return {
              id: "exm-new",
              ...args.data,
              createdAt: new Date("2026-12-03T05:00:00.000Z"),
              creator: { id: ADMIN.id, nama: ADMIN.nama },
              stations,
            };
          },
        },
        auditLog: {
          create: async (args) => {
            calls.audit = args;
            return {};
          },
        },
      }),
  };
  return { prisma, calls };
}

test("createExam membuat ujian DRAFT, mencatat audit log, dan memformat tanggal", async () => {
  const { prisma, calls } = createFakeExamPrisma();
  const result = await createExam(
    ADMIN,
    { nama: "  Tryout OSCE Januari 2027 ", tanggal: "2027-01-15", jumlahStation: 10, durasiStationDetik: 600 },
    { prisma }
  );

  assert.equal(result.exam.status, "DRAFT");
  assert.equal(result.exam.nama, "Tryout OSCE Januari 2027");
  assert.equal(result.exam.tanggal, "2027-01-15");
  assert.equal(result.exam.stations.length, 0);
  assert.equal(calls.examCreate.data.createdBy, "adm-1");
  assert.equal(calls.findFirst.where.nama.mode, "insensitive");
  assert.equal(calls.audit.data.aksi, "EXAM_CREATED");
});

test("createExam mengisi station otomatis dari template bila diminta", async () => {
  const { prisma } = createFakeExamPrisma();
  const result = await createExam(
    ADMIN,
    { nama: "Ujian OSCE Template", tanggal: "2027-02-01", jumlahStation: 12, autoPopulateStations: true },
    { prisma }
  );

  assert.equal(result.exam.stations.length, 12);
  assert.deepEqual(
    result.exam.stations.map((st) => st.urutan),
    Array.from({ length: 12 }, (_, i) => i + 1)
  );
  assert.equal(result.exam.stations[0].kodeSkenario, "SCN-01-SKRINING");
  assert.ok(result.exam.stations[11].webExportUrl.includes("station-12"));
  assert.equal(result.exam.durasiStationDetik, 600);
});

test("createExam menolak payload tidak valid dengan 400 dan fieldErrors", async () => {
  const { prisma } = createFakeExamPrisma();
  await assert.rejects(
    () =>
      createExam(
        ADMIN,
        { nama: "abc", tanggal: "2027-02-30", jumlahStation: 25, durasiStationDetik: 30 },
        { prisma }
      ),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.equal(err.code, "INVALID_EXAM_PAYLOAD");
      assert.ok(err.details.nama);
      assert.ok(err.details.tanggal);
      assert.ok(err.details.jumlahStation);
      assert.ok(err.details.durasiStationDetik);
      return true;
    }
  );
});

test("createExam menolak nama ujian duplikat dengan 409", async () => {
  const { prisma, calls } = createFakeExamPrisma({ duplicate: true });
  await assert.rejects(
    () => createExam(ADMIN, { nama: "Ujian OSCE Apoteker", tanggal: "2027-03-01" }, { prisma }),
    (err) => err.statusCode === 409 && err.code === "EXAM_NAME_TAKEN"
  );
  assert.equal(calls.examCreate, null);
});

test("listExams mencari nama (insensitive), memfilter status, dan menyerialisasi station", async () => {
  let findArgs = null;
  const prisma = {
    exam: {
      findMany: async (args) => {
        findArgs = args;
        return [
          {
            id: "exm-1",
            nama: "Tryout OSCE Apoteker",
            tanggal: new Date("2026-12-10T00:00:00.000Z"),
            jumlahStation: 10,
            durasiStationDetik: 600,
            status: "SIAP",
            createdBy: "adm-1",
            createdAt: new Date("2026-11-30T09:15:00.000Z"),
            creator: { id: "adm-1", nama: "Administrator OSCE" },
            stations: [
              { id: "st-2", examId: "exm-1", urutan: 2, nama: "B", deskripsi: "d", skenarioPath: "/simulations/station-02", versiSkenario: "1.0.0", skenarioConfig: null, isActive: true },
              { id: "st-1", examId: "exm-1", urutan: 1, nama: "A", deskripsi: "d", skenarioPath: "/simulations/station-01", versiSkenario: "1.0.0", skenarioConfig: { kodeSkenario: "SCN-01" }, isActive: true },
            ],
          },
        ];
      },
    },
  };

  const result = await listExams(ADMIN, { q: "  tryout ", status: "siap" }, { prisma, nowMs: Date.parse("2026-12-03T06:00:00.000Z") });

  assert.deepEqual(findArgs.where, { nama: { contains: "tryout", mode: "insensitive" }, status: "SIAP" });
  assert.equal(result.serverTime, "2026-12-03T06:00:00.000Z");
  assert.equal(result.exams[0].tanggal, "2026-12-10");
  assert.equal(result.exams[0].createdBy, "Administrator OSCE");
  assert.deepEqual(result.exams[0].stations.map((s) => s.urutan), [1, 2]);
  assert.equal(result.exams[0].stations[0].kodeSkenario, "SCN-01");
});

test("listExams tanpa filter tidak membatasi where dan menolak status tidak dikenal", async () => {
  let findArgs = null;
  const prisma = { exam: { findMany: async (args) => { findArgs = args; return []; } } };
  const result = await listExams(ADMIN, {}, { prisma });
  assert.deepEqual(findArgs.where, {});
  assert.deepEqual(result.exams, []);

  await assert.rejects(
    () => listExams(ADMIN, { status: "ARSIP" }, { prisma }),
    (err) => err.statusCode === 400 && err.code === "INVALID_EXAM_QUERY"
  );
});
