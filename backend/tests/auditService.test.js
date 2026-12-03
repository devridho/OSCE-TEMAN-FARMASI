import assert from "node:assert/strict";
import test from "node:test";
import { actionsForCategory, AUDIT_ACTIONS, recordAudit, recordAuditSafely, sanitizeAuditMetadata } from "../src/services/auditService.js";
import { runWithRequestContext } from "../src/utils/requestContext.js";

const fakeDb = () => {
  const rows = [];
  return { rows, auditLog: { create: async ({ data }) => (rows.push(data), data) } };
};

test("sanitizeAuditMetadata membuang kunci rahasia, tetapi tidak kunci yang hanya mirip", () => {
  const clean = sanitizeAuditMetadata({
    password: "x",
    passwordHash: "y",
    kataSandi: "z",
    token: "t",
    nested: { authorization: "Bearer a", jwt: "j", nilai: 80 },
    tokenDicabut: true,
    email: "a@b.id",
  });
  assert.deepEqual(clean, { nested: { nilai: 80 }, tokenDicabut: true, email: "a@b.id" });
});

test("sanitizeAuditMetadata membatasi string, array, kedalaman, dan mengubah Date/Decimal", () => {
  const clean = sanitizeAuditMetadata({
    s: "a".repeat(600),
    arr: Array.from({ length: 502 }, (_, i) => i),
    when: new Date("2026-12-10T08:00:00.000Z"),
    dec: { toNumber: () => 72.5 },
    deep: { a: { b: { c: { d: 1 } } } },
  });
  assert.equal(clean.s.length, 501);
  assert.equal(clean.arr.length, 501);
  assert.equal(clean.arr.at(-1), "…(+2)");
  assert.equal(clean.when, "2026-12-10T08:00:00.000Z");
  assert.equal(clean.dec, 72.5);
  assert.equal(clean.deep.a.b.c, "[terlalu dalam]");
});

test("recordAudit mengisi IP & user agent dari konteks permintaan; nilai eksplisit menang", async () => {
  const db = fakeDb();
  await runWithRequestContext({ ip: "10.1.1.1", userAgent: "Chrome" }, () =>
    recordAudit(db, { userId: "u1", aksi: "EXAM_CREATED", entitas: "Exam", entitasId: "e1", metadata: { nama: "OSCE" } })
  );
  assert.deepEqual(db.rows[0], {
    userId: "u1",
    aksi: "EXAM_CREATED",
    entitas: "Exam",
    entitasId: "e1",
    metadata: { nama: "OSCE" },
    ip: "10.1.1.1",
    userAgent: "Chrome",
  });

  await runWithRequestContext({ ip: "10.1.1.1", userAgent: "Chrome" }, () =>
    recordAudit(db, { aksi: "LOGOUT", entitas: "User", entitasId: "u1", ip: "192.168.0.2" })
  );
  assert.equal(db.rows[1].ip, "192.168.0.2");
  assert.equal(db.rows[1].userId, null);

  await recordAudit(db, { aksi: "SESSION_AUTO_STARTED", entitas: "Session", entitasId: "s1" });
  assert.equal("ip" in db.rows[2], false, "tanpa konteks HTTP tidak ada field ip");
});

test("recordAudit menolak entri tanpa aksi/entitas; recordAuditSafely tidak pernah melempar", async () => {
  await assert.rejects(recordAudit(fakeDb(), { entitas: "User", entitasId: "x" }), /aksi dan entitas/);
  const warn = console.warn;
  console.warn = () => {};
  try {
    const result = await recordAuditSafely({ auditLog: { create: async () => { throw new Error("mati"); } } }, { aksi: "LOGOUT", entitas: "User", entitasId: "u" });
    assert.equal(result, null);
  } finally {
    console.warn = warn;
  }
});

test("katalog aksi mencakup semua kategori halaman log audit", () => {
  ["KEAMANAN", "AKUN", "UJIAN", "SESI", "NILAI", "INSIDEN"].forEach((k) => assert.ok(actionsForCategory(k).length > 0, k));
  assert.equal(AUDIT_ACTIONS.LOGIN_FAILED.warn, true);
});
