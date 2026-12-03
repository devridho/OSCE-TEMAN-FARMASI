import assert from "node:assert/strict";
import test from "node:test";
import {
  assignSessionSupervisors,
  listSessionSupervisors,
  listSupervisorDirectory,
  removeSessionSupervisor,
} from "../src/services/sessionSupervisorService.js";

const ADMIN = { id: "adm-1", role: "ADMIN", nama: "Administrator OSCE" };

const USERS = [
  { id: "pg-1", nama: "Pengawas Satu", email: "pg1@osce.id", kodePengawas: "PGW-001", role: "PENGAWAS", isActive: true },
  { id: "pg-2", nama: "Pengawas Dua", email: "pg2@osce.id", kodePengawas: "PGW-002", role: "PENGAWAS", isActive: true },
  { id: "pg-3", nama: "Pengawas Tiga", email: "pg3@osce.id", kodePengawas: "PGW-003", role: "PENGAWAS", isActive: true },
];

function createFakeDb({ status = "TERJADWAL", existing = [], conflicts = [] } = {}) {
  let assignments = existing.map((userId, i) => ({
    id: `sa-${i + 1}`,
    sessionId: "ses-1",
    userId,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
  }));
  const audits = [];
  let seq = 100;
  const session = {
    id: "ses-1",
    examId: "exm-1",
    nama: "Gelombang 1",
    mulaiAt: new Date("2026-12-10T08:00:00.000Z"),
    selesaiAt: new Date("2026-12-10T10:00:00.000Z"),
    status,
    kapasitas: 10,
    exam: { id: "exm-1", nama: "Ujian", jumlahStation: 3, durasiStationDetik: 600, status: "SIAP" },
  };
  const db = {
    session: {
      findUnique: async ({ where }) =>
        where.id === session.id
          ? {
              ...session,
              participants: [],
              supervisors: assignments.map((a) => ({ ...a, user: USERS.find((u) => u.id === a.userId) })),
            }
          : null,
    },
    user: {
      findMany: async ({ where }) => {
        let rows = USERS.filter((u) => u.role === "PENGAWAS" && u.isActive);
        if (where.id?.in) rows = rows.filter((u) => where.id.in.includes(u.id));
        if (where.kodePengawas?.in) rows = rows.filter((u) => where.kodePengawas.in.includes(u.kodePengawas));
        return rows;
      },
    },
    supervisorAssignment: {
      findMany: async ({ where }) => conflicts.filter((c) => where.userId.in.includes(c.userId)),
      createMany: async ({ data }) => {
        data.forEach((row) => assignments.push({ id: `sa-${(seq += 1)}`, createdAt: new Date(), ...row }));
        return { count: data.length };
      },
      delete: async ({ where }) => {
        assignments = assignments.filter((a) => a.id !== where.id);
      },
    },
    auditLog: { create: async ({ data }) => audits.push(data) },
  };
  db.$transaction = async (fn) => fn(db);
  return { prisma: db, audits, getAssignments: () => assignments };
}

test("assignSessionSupervisors menugaskan via userIds & kode (teks bebas) dan mencatat audit", async () => {
  const { prisma, audits, getAssignments } = createFakeDb({ existing: ["pg-1"] });
  const result = await assignSessionSupervisors(ADMIN, "ses-1", { userIds: ["pg-2"], kodePengawas: "pgw-003" }, { prisma });
  assert.equal(result.added, 2);
  assert.deepEqual(result.session.supervisors.map((s) => s.kodePengawas), ["PGW-001", "PGW-002", "PGW-003"]);
  assert.ok(getAssignments().slice(1).every((a) => a.assignedBy === "adm-1"));
  assert.equal(audits[0].aksi, "SESSION_SUPERVISORS_ASSIGNED");
});

test("assignSessionSupervisors boleh saat sesi BERJALAN, ditolak saat SELESAI", async () => {
  const running = createFakeDb({ status: "BERJALAN" });
  const ok = await assignSessionSupervisors(ADMIN, "ses-1", { userIds: ["pg-1"] }, { prisma: running.prisma });
  assert.equal(ok.added, 1);

  const done = createFakeDb({ status: "SELESAI" });
  await assert.rejects(
    () => assignSessionSupervisors(ADMIN, "ses-1", { userIds: ["pg-1"] }, { prisma: done.prisma }),
    (err) => err.statusCode === 422 && err.details.issues[0].type === "session"
  );
});

test("assignSessionSupervisors menolak seluruh batch bila duplikat, kode asing, atau jadwal bentrok", async () => {
  const { prisma, getAssignments } = createFakeDb({
    existing: ["pg-1"],
    conflicts: [{ userId: "pg-3", session: { id: "ses-9", nama: "Gelombang Lain" } }],
  });
  await assert.rejects(
    () =>
      assignSessionSupervisors(
        ADMIN,
        "ses-1",
        { userIds: ["pg-1", "pg-2"], kodePengawas: ["PGW-002", "PGW-999", "PGW-003"] },
        { prisma }
      ),
    (err) => {
      const types = err.details.issues.map((i) => i.type).sort();
      return (
        err.statusCode === 422 &&
        err.code === "SUPERVISOR_ASSIGNMENT_INVALID" &&
        JSON.stringify(types) === JSON.stringify(["duplicate-input", "duplicate-other", "duplicate-session", "unknown"])
      );
    }
  );
  assert.equal(getAssignments().length, 1);

  await assert.rejects(
    () => assignSessionSupervisors(ADMIN, "ses-1", {}, { prisma }),
    (err) => err.statusCode === 422 && err.details.issues[0].type === "empty"
  );
});

test("listSessionSupervisors, listSupervisorDirectory dengan penanda sesi, dan removeSessionSupervisor", async () => {
  const { prisma, getAssignments } = createFakeDb({
    existing: ["pg-1"],
    conflicts: [{ userId: "pg-2", session: { id: "ses-9", nama: "Gelombang Lain" } }],
  });
  const list = await listSessionSupervisors("ses-1", { prisma });
  assert.equal(list.supervisors[0].kodePengawas, "PGW-001");

  const dir = await listSupervisorDirectory({ sessionId: "ses-1" }, { prisma });
  const byKode = Object.fromEntries(dir.supervisors.map((s) => [s.kodePengawas, s]));
  assert.equal(byKode["PGW-001"].alreadyAssigned, true);
  assert.equal(byKode["PGW-002"].conflict.namaSesi, "Gelombang Lain");
  assert.equal(byKode["PGW-003"].conflict, null);

  await removeSessionSupervisor(ADMIN, "ses-1", "sa-1", { prisma });
  assert.equal(getAssignments().length, 0);
  await assert.rejects(
    () => removeSessionSupervisor(ADMIN, "ses-1", "sa-x", { prisma }),
    (err) => err.statusCode === 404 && err.code === "SUPERVISOR_NOT_FOUND"
  );

  const running = createFakeDb({ status: "BERJALAN", existing: ["pg-1"] });
  await assert.rejects(
    () => removeSessionSupervisor(ADMIN, "ses-1", "sa-1", { prisma: running.prisma }),
    (err) => err.statusCode === 409 && err.code === "SESSION_NOT_EDITABLE"
  );
});
