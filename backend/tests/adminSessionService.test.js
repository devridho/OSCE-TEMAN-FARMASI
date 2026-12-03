import assert from "node:assert/strict";
import test from "node:test";
import { createSession, listSessions, serializeSession } from "../src/services/adminSessionService.js";

const ADMIN = { id: "adm-1", role: "ADMIN", nama: "Administrator OSCE", email: "admin@osce.id" };

const EXAMS = {
  "exm-siap": { id: "exm-siap", nama: "Tryout", jumlahStation: 10, durasiStationDetik: 600, status: "SIAP" },
  "exm-draft": { id: "exm-draft", nama: "Remedial", jumlahStation: 4, durasiStationDetik: 600, status: "DRAFT" },
  "exm-done": { id: "exm-done", nama: "Lama", jumlahStation: 10, durasiStationDetik: 600, status: "SELESAI" },
};

function createFakeDb({ sessions = [] } = {}) {
  const audits = [];
  const created = [];
  const calls = {};
  const db = {
    exam: {
      findUnique: async ({ where }) => EXAMS[where.id] || null,
      findMany: async () => Object.values(EXAMS),
    },
    session: {
      findFirst: async ({ where }) => {
        calls.findFirst = where;
        const target = where.nama.equals.toLowerCase();
        return (
          sessions.find(
            (s) => s.examId === where.examId && s.status !== where.status.not && s.nama.toLowerCase() === target
          ) || null
        );
      },
      findMany: async (args) => {
        calls.findMany = args;
        return sessions;
      },
      create: async ({ data }) => {
        const row = {
          id: "ses-new",
          ...data,
          exam: EXAMS[data.examId],
          participants: [],
          supervisors: [],
          createdAt: new Date(),
        };
        created.push(row);
        return row;
      },
    },
    auditLog: { create: async ({ data }) => audits.push(data) },
  };
  db.$transaction = async (fn) => fn(db);
  return { prisma: db, audits, created, calls };
}

const validBody = (overrides = {}) => ({
  examId: "exm-siap",
  namaSesi: "Gelombang 3 - Sore",
  waktuMulai: "2026-12-10T08:00:00.000Z",
  waktuSelesai: "2026-12-10T10:00:00.000Z",
  durasiRotasiDetik: 600,
  kapasitasMaksimal: 300,
  ...overrides,
});

test("createSession membuat sesi TERJADWAL, mencatat audit, dan memetakan ke kontrak frontend", async () => {
  const { prisma, audits, created } = createFakeDb();
  const { session } = await createSession(ADMIN, validBody(), { prisma });

  assert.equal(session.status, "TERJADWAL");
  assert.equal(session.namaSesi, "Gelombang 3 - Sore");
  assert.equal(session.examNama, "Tryout");
  assert.equal(session.kapasitasMaksimal, 300);
  assert.equal(session.waktuMulai, "2026-12-10T08:00:00.000Z");
  assert.deepEqual(session.participants, []);
  assert.equal(created[0].createdBy, "adm-1");
  assert.equal(created[0].kapasitas, 300);
  assert.equal(audits[0].aksi, "SESSION_CREATED");
});

test("createSession menolak payload tidak valid dengan detail per kolom", async () => {
  const { prisma } = createFakeDb();
  await assert.rejects(
    () =>
      createSession(
        ADMIN,
        validBody({ namaSesi: "G1", waktuSelesai: "2026-12-10T07:00:00.000Z", kapasitasMaksimal: 900, status: "BERJALAN" }),
        { prisma }
      ),
    (err) =>
      err.statusCode === 400 &&
      err.code === "INVALID_SESSION_PAYLOAD" &&
      Array.isArray(err.details.namaSesi) &&
      Array.isArray(err.details.waktuSelesai) &&
      Array.isArray(err.details.kapasitasMaksimal) &&
      Array.isArray(err.details.status)
  );
});

test("createSession menolak rentang waktu yang lebih singkat dari total rotasi", async () => {
  const { prisma } = createFakeDb();
  await assert.rejects(
    () => createSession(ADMIN, validBody({ waktuSelesai: "2026-12-10T09:00:00.000Z" }), { prisma }),
    (err) => err.statusCode === 400 && /100 mnt/.test(err.details.waktuSelesai[0])
  );
});

test("createSession menolak ujian DRAFT/SELESAI (422) dan ujian yang tidak ada (404)", async () => {
  const { prisma } = createFakeDb();
  await assert.rejects(
    () => createSession(ADMIN, validBody({ examId: "exm-draft" }), { prisma }),
    (err) => err.statusCode === 422 && err.code === "EXAM_NOT_ELIGIBLE"
  );
  await assert.rejects(
    () => createSession(ADMIN, validBody({ examId: "exm-done" }), { prisma }),
    (err) => err.statusCode === 422 && /selesai/i.test(err.message)
  );
  await assert.rejects(
    () => createSession(ADMIN, validBody({ examId: "exm-x" }), { prisma }),
    (err) => err.statusCode === 404 && err.code === "EXAM_NOT_FOUND"
  );
});

test("createSession menolak nama duplikat per ujian, kecuali milik sesi DIBATALKAN", async () => {
  const dup = createFakeDb({ sessions: [{ examId: "exm-siap", nama: "gelombang 3 - sore", status: "TERJADWAL" }] });
  await assert.rejects(
    () => createSession(ADMIN, validBody(), { prisma: dup.prisma }),
    (err) => err.statusCode === 409 && err.code === "SESSION_NAME_TAKEN"
  );

  const cancelled = createFakeDb({ sessions: [{ examId: "exm-siap", nama: "Gelombang 3 - Sore", status: "DIBATALKAN" }] });
  const { session } = await createSession(ADMIN, validBody(), { prisma: cancelled.prisma });
  assert.equal(session.status, "TERJADWAL");
});

test("listSessions memfilter status/examId/q dan menyertakan opsi ujian", async () => {
  const row = {
    id: "ses-1",
    examId: "exm-siap",
    nama: "Gelombang 1",
    mulaiAt: new Date("2026-12-10T08:00:00.000Z"),
    selesaiAt: new Date("2026-12-10T10:00:00.000Z"),
    status: "BERJALAN",
    kapasitas: 500,
    durasiRotasiDetik: null,
    exam: EXAMS["exm-siap"],
    participants: [
      {
        id: "ep-1",
        userId: "u-1",
        nomorRotasiAwal: 2,
        currentStationIndex: 3,
        status: "BERJALAN",
        user: { id: "u-1", nama: "Peserta", email: "p@osce.id", nomorPeserta: "OSCE-1" },
      },
    ],
    supervisors: [
      { id: "sa-1", userId: "pg-1", createdAt: new Date("2026-12-01T00:00:00.000Z"), user: { nama: "Pengawas", email: "pg@osce.id", kodePengawas: "PGW-007" } },
    ],
  };
  const { prisma, calls } = createFakeDb({ sessions: [row] });
  const result = await listSessions(ADMIN, { status: "berjalan", examId: "exm-siap", q: "gel" }, { prisma, nowMs: 0 });

  assert.deepEqual(calls.findMany.where, {
    nama: { contains: "gel", mode: "insensitive" },
    examId: "exm-siap",
    status: "BERJALAN",
  });
  assert.equal(result.exams.length, 3);
  assert.equal(result.admin.email, "admin@osce.id");
  const [s] = result.sessions;
  assert.equal(s.durasiRotasiDetik, 600);
  assert.equal(s.participants[0].status, "SEDANG_UJIAN");
  assert.equal(s.participants[0].urutanMulaiStation, 2);
  assert.equal(s.supervisors[0].assignedAt, "2026-12-01T00:00:00.000Z");
  assert.equal(s.supervisors[0].kodePengawas, "PGW-007");

  await assert.rejects(
    () => listSessions(ADMIN, { status: "AKTIF" }, { prisma }),
    (err) => err.statusCode === 400 && err.code === "INVALID_SESSION_QUERY"
  );
});

test("serializeSession mengembalikan null untuk input kosong", () => {
  assert.equal(serializeSession(null), null);
});
