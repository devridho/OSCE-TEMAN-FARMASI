import assert from "node:assert/strict";
import test from "node:test";
import { buildAuditWhere, listAuditLogs } from "../src/services/auditLogQueryService.js";
import { validateAuditLogQuery } from "../src/validators/auditValidator.js";

test("validasi query: nilai tak dikenal diabaikan, ukuran halaman dibatasi", () => {
  const q = validateAuditLogQuery({ q: "  0142 ", kategori: "nilai", aksi: "TIDAK_ADA", peran: "hacker", pelaku: "drop table", pageSize: "999", page: "-3" });
  assert.equal(q.q, "0142");
  assert.equal(q.kategori, "NILAI");
  assert.equal(q.aksi, null);
  assert.equal(q.peran, null);
  assert.equal(q.pelaku, null);
  assert.equal(q.pageSize, 100);
  assert.equal(q.page, 1);
});

test("validasi query: rentang tanggal WIB, batas atas eksklusif hari berikutnya", () => {
  const q = validateAuditLogQuery({ dari: "2026-12-03", sampai: "2026-12-03" });
  assert.equal(q.dari.toISOString(), "2026-12-02T17:00:00.000Z");
  assert.equal(q.sampaiEksklusif.toISOString(), "2026-12-03T17:00:00.000Z");
});

test("validasi query: format salah, tanggal mustahil, dan rentang terbalik ditolak 400", () => {
  const fails = (query, field, pattern) =>
    assert.throws(() => validateAuditLogQuery(query), (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.details.fieldErrors[field], pattern);
      return true;
    });
  fails({ dari: "03-12-2026" }, "dari", /YYYY-MM-DD/);
  fails({ sampai: "2026-02-31" }, "sampai", /tidak ada di kalender/);
  fails({ dari: "2026-12-05", sampai: "2026-12-01" }, "dari", /tidak boleh setelah/);
});

test("buildAuditWhere: filter digabung AND (kategori, aksi, peran, pelaku, tanggal, kata kunci)", () => {
  assert.deepEqual(buildAuditWhere(validateAuditLogQuery({})), {});

  const where = buildAuditWhere(
    validateAuditLogQuery({ kategori: "KEAMANAN", aksi: "LOGIN_FAILED", peran: "PESERTA", pelaku: "usr-1", dari: "2026-12-01", q: "10.0" })
  );
  const clauses = where.AND;
  assert.ok(clauses[0].aksi.in.includes("LOGIN_FAILED"));
  assert.ok(!clauses[0].aksi.in.includes("EXAM_CREATED"));
  assert.deepEqual(clauses[1], { aksi: "LOGIN_FAILED" });
  assert.deepEqual(clauses[2], { user: { role: "PESERTA" } });
  assert.deepEqual(clauses[3], { userId: "usr-1" });
  assert.equal(clauses[4].createdAt.gte.toISOString(), "2026-11-30T17:00:00.000Z");
  assert.equal(clauses[4].createdAt.lt, undefined);
  assert.equal(clauses[5].OR.length, 6);

  const sistem = buildAuditWhere(validateAuditLogQuery({ peran: "SISTEM" }));
  assert.deepEqual(sistem, { AND: [{ userId: null }] });
});

test("listAuditLogs: halaman dijepit, DTO tanpa data sensitif, ringkasan & pilihan filter", async () => {
  const calls = {};
  const db = {
    auditLog: {
      count: async ({ where }) => {
        calls.countWhere = where;
        return 17;
      },
      groupBy: async ({ by }) =>
        by[0] === "aksi"
          ? [
              { aksi: "LOGIN_FAILED", _count: { _all: 4 } },
              { aksi: "EXAM_CREATED", _count: { _all: 2 } },
              { aksi: "LOGIN_SUCCESS", _count: { _all: 10 } },
              { aksi: "KODE_LAMA", _count: { _all: 1 } },
            ]
          : [
              { userId: "pst-1", _count: { _all: 3 } },
              { userId: "adm-1", _count: { _all: 12 } },
            ],
      findMany: async (args) => {
        calls.findMany = args;
        return [
          {
            id: "a1",
            aksi: "LOGIN_FAILED",
            entitas: "User",
            entitasId: "pst-1",
            metadata: { email: "peserta@osce.id" },
            createdAt: new Date("2026-12-03T06:00:00.000Z"),
            ip: "10.0.0.5",
            userAgent: "Chrome",
            user: { id: "pst-1", nama: "Nadia", role: "PESERTA" },
          },
          { id: "a2", aksi: "SESSION_AUTO_STARTED", entitas: "Session", entitasId: "s1", metadata: null, createdAt: new Date("2026-12-03T05:00:00.000Z"), ip: null, user: null },
        ];
      },
    },
    user: {
      findMany: async ({ where }) => {
        assert.deepEqual(where.id.in.sort(), ["adm-1", "pst-1"]);
        return [
          { id: "pst-1", nama: "Nadia", role: "PESERTA" },
          { id: "adm-1", nama: "Administrator OSCE", role: "ADMIN" },
        ];
      },
    },
  };

  const result = await listAuditLogs({ page: "5", pageSize: "15", kategori: "KEAMANAN" }, { prisma: db });
  assert.equal(result.totalPages, 2);
  assert.equal(result.page, 2, "halaman di luar batas dijepit");
  assert.equal(calls.findMany.skip, 15);
  assert.deepEqual(calls.findMany.orderBy, [{ createdAt: "desc" }, { id: "desc" }]);
  assert.deepEqual(calls.countWhere, calls.findMany.where);

  assert.equal(result.logs[0].createdAt, "2026-12-03T06:00:00.000Z");
  assert.equal(result.logs[0].userAgent, undefined, "user agent tidak dikirim di daftar");
  assert.deepEqual(result.logs[1].user, null);
  assert.deepEqual(result.logs[1].metadata, {});

  assert.equal(result.counts.total, 17);
  assert.equal(result.counts.peringatan, 4);
  assert.equal(result.counts.perKategori.KEAMANAN, 14);
  assert.equal(result.counts.perKategori.UJIAN, 2);
  assert.deepEqual(result.facets.pelaku.map((p) => [p.id, p.jumlah]), [["adm-1", 12], ["pst-1", 3]]);
  assert.deepEqual(result.facets.aksi.map((a) => a.aksi), ["LOGIN_SUCCESS", "LOGIN_FAILED", "EXAM_CREATED"]);
});
