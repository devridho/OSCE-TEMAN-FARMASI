import assert from "node:assert/strict";
import test from "node:test";
import { createUser, listUsers, updateUser } from "../src/services/adminUserService.js";

const ADMIN = { id: "adm-1", role: "ADMIN", nama: "Administrator OSCE" };
const NOW = Date.parse("2026-12-10T08:00:00.000Z");

function baseUsers() {
  const d = (n) => new Date(Date.parse("2026-11-01T00:00:00Z") + n * 86400000);
  return [
    { id: "adm-1", nama: "Administrator OSCE", email: "admin@osce.id", role: "ADMIN", nomorPeserta: null, kodePengawas: null, isActive: true, tokenVersion: 0, createdAt: d(0), updatedAt: d(0), lastLoginAt: null },
    { id: "pgw-1", nama: "apt. Hendra Wijaya", email: "pengawas@osce.id", role: "PENGAWAS", nomorPeserta: null, kodePengawas: "PGW-001", isActive: true, tokenVersion: 0, createdAt: d(1), updatedAt: d(1), lastLoginAt: null },
    { id: "pst-1", nama: "Nadia Kartika", email: "peserta@osce.id", role: "PESERTA", nomorPeserta: "OSCE-2026-0142", kodePengawas: null, isActive: true, tokenVersion: 0, createdAt: d(2), updatedAt: d(2), lastLoginAt: null },
    { id: "pst-2", nama: "Bagas Nugroho", email: "bagas@apoteker.id", role: "PESERTA", nomorPeserta: "OSCE-2026-0104", kodePengawas: null, isActive: false, tokenVersion: 0, createdAt: d(3), updatedAt: d(3), lastLoginAt: null },
  ];
}

const matchValue = (cond, value) => {
  if (cond && typeof cond === "object" && "equals" in cond) return String(value ?? "").toLowerCase() === String(cond.equals).toLowerCase();
  if (cond && typeof cond === "object" && "contains" in cond) return String(value ?? "").toLowerCase().includes(cond.contains.toLowerCase());
  return value === cond;
};

function matches(user, where = {}) {
  return Object.entries(where).every(([key, cond]) => {
    if (key === "OR") return cond.some((c) => matches(user, c));
    if (key === "NOT") return !matches(user, cond);
    return matchValue(cond, user[key]);
  });
}

function createFakeDb({ registrations = 0, runningRegistrations = 0, activeAssignments = 0 } = {}) {
  const state = { users: baseUsers(), audits: [] };
  const pick = (u) => ({ ...u });
  const db = {
    user: {
      findUnique: async ({ where }) => {
        const found = state.users.find((u) => u.id === where.id);
        return found ? pick(found) : null;
      },
      findFirst: async ({ where }) => state.users.find((u) => matches(u, where)) || null,
      count: async ({ where }) => state.users.filter((u) => matches(u, where)).length,
      groupBy: async () => {
        const groups = new Map();
        state.users.forEach((u) => {
          const k = `${u.role}|${u.isActive}`;
          groups.set(k, { role: u.role, isActive: u.isActive, _count: { _all: (groups.get(k)?._count._all || 0) + 1 } });
        });
        return [...groups.values()];
      },
      findMany: async ({ where, orderBy, skip, take }) => {
        const key = Object.keys(orderBy[0])[0];
        const dir = orderBy[0][key] === "desc" ? -1 : 1;
        return state.users
          .filter((u) => matches(u, where))
          .sort((a, b) => (a[key] > b[key] ? dir : a[key] < b[key] ? -dir : 0))
          .slice(skip, skip + take)
          .map(pick);
      },
      create: async ({ data }) => {
        const user = { id: `new-${state.users.length + 1}`, tokenVersion: 0, lastLoginAt: null, createdAt: new Date(NOW), updatedAt: new Date(NOW), ...data };
        state.users.push(user);
        return pick(user);
      },
      update: async ({ where, data }) => {
        const user = state.users.find((u) => u.id === where.id);
        const { tokenVersion, ...rest } = data;
        Object.assign(user, rest, { updatedAt: new Date(NOW) });
        if (tokenVersion?.increment) user.tokenVersion += tokenVersion.increment;
        return pick(user);
      },
    },
    examParticipant: {
      count: async ({ where }) => (where.status === "BERJALAN" ? runningRegistrations : registrations),
    },
    supervisorAssignment: { count: async () => activeAssignments },
    auditLog: { create: async ({ data }) => state.audits.push(data) },
  };
  return { db, state };
}

const fastHash = async (pw) => `hash:${pw}`;
const spies = () => {
  const calls = { invalidated: [], disconnected: [] };
  return {
    calls,
    deps: { invalidateCache: (id) => calls.invalidated.push(id), disconnectSockets: (id, reason) => calls.disconnected.push([id, reason]) },
  };
};

async function rejectsWith(promise, statusCode, check = () => {}) {
  await assert.rejects(promise, (err) => {
    assert.equal(err.statusCode, statusCode, err.message);
    check(err);
    return true;
  });
}

test("listUsers: filter peran/status, pencarian kode, urutan, halaman, dan hitungan", async () => {
  const { db } = createFakeDb();
  const all = await listUsers({}, { prisma: db });
  assert.equal(all.total, 4);
  assert.deepEqual(all.counts, { total: 4, ADMIN: 1, PENGAWAS: 1, PESERTA: 2, aktif: 3, nonaktif: 1 });
  assert.equal(all.users[0].nama, "Administrator OSCE");
  assert.equal(all.users[0].passwordHash, undefined);

  const peserta = await listUsers({ role: "peserta", status: "AKTIF" }, { prisma: db });
  assert.deepEqual(peserta.users.map((u) => u.id), ["pst-1"]);

  const kode = await listUsers({ q: "pgw-001" }, { prisma: db });
  assert.deepEqual(kode.users.map((u) => u.id), ["pgw-1"]);

  const terbaru = await listUsers({ sort: "terbaru", pageSize: "2", page: "9" }, { prisma: db });
  assert.equal(terbaru.page, 2, "halaman di luar batas dijepit ke halaman terakhir");
  assert.equal(terbaru.totalPages, 2);
  assert.deepEqual(terbaru.users.map((u) => u.id), ["pgw-1", "adm-1"]);
});

test("createUser: akun peserta dibuat, kata sandi di-hash, kode peran lain dibuang, USER_CREATED tercatat", async () => {
  const { db, state } = createFakeDb();
  const { user } = await createUser(
    ADMIN,
    { nama: "  Wulan   Septiani ", email: "Wulan@Apoteker.id", role: "PESERTA", nomorPeserta: "osce-2026-0150", kodePengawas: "PGW-009", password: "Rahasia2026", passwordHash: "suntikan" },
    { prisma: db, hash: fastHash, now: NOW, ip: "10.0.0.1" }
  );
  assert.equal(user.nama, "Wulan Septiani");
  assert.equal(user.email, "wulan@apoteker.id");
  assert.equal(user.nomorPeserta, "OSCE-2026-0150");
  assert.equal(user.kodePengawas, null);
  const stored = state.users.at(-1);
  assert.equal(stored.passwordHash, "hash:Rahasia2026", "passwordHash dari body diabaikan");
  assert.equal(stored.createdBy, "adm-1");
  assert.equal(state.audits[0].aksi, "USER_CREATED");
  assert.equal(JSON.stringify(state.audits[0]).includes("Rahasia2026"), false);
});

test("createUser: validasi 400 dan bentrok 409 per field", async () => {
  const { db } = createFakeDb();
  await rejectsWith(createUser(ADMIN, { nama: "Ab", email: "x", role: "PENGAWAS", password: "pendek" }, { prisma: db, hash: fastHash }), 400, (err) => {
    assert.match(err.details.fieldErrors.nama, /minimal 3/);
    assert.match(err.details.fieldErrors.email, /Format email/);
    assert.match(err.details.fieldErrors.kodePengawas, /wajib/);
    assert.match(err.details.fieldErrors.password, /huruf serta angka/);
  });
  await rejectsWith(
    createUser(ADMIN, { nama: "Pengawas Baru", email: "PENGAWAS@osce.id", role: "PENGAWAS", kodePengawas: "PGW-001", password: "Rahasia2026" }, { prisma: db, hash: fastHash }),
    409,
    (err) => {
      assert.equal(err.code, "USER_CONFLICT");
      assert.ok(err.details.fieldErrors.email);
      assert.ok(err.details.fieldErrors.kodePengawas);
    }
  );
});

test("createUser: balapan unik dari database (P2002) dipetakan ke 409", async () => {
  const { db } = createFakeDb();
  db.user.create = async () => {
    const err = new Error("Unique constraint");
    err.code = "P2002";
    err.meta = { target: ["email"] };
    throw err;
  };
  await rejectsWith(
    createUser(ADMIN, { nama: "Siapa Saja", email: "baru@osce.id", role: "ADMIN", password: "Rahasia2026" }, { prisma: db, hash: fastHash }),
    409,
    (err) => assert.ok(err.details.fieldErrors.email)
  );
});

test("updateUser: ubah nama/email mencatat USER_UPDATED dengan diubah, tanpa mencabut token", async () => {
  const { db, state } = createFakeDb();
  const { calls, deps } = spies();
  const result = await updateUser(ADMIN, "pst-1", { nama: "Nadia Kartika, S.Farm.", email: "nadia@osce.id" }, { prisma: db, now: NOW, ...deps });
  assert.deepEqual(result.diubah, ["nama", "email"]);
  assert.equal(state.users.find((u) => u.id === "pst-1").tokenVersion, 0);
  assert.deepEqual(calls.disconnected, []);
  assert.deepEqual(calls.invalidated, ["pst-1"]);
  assert.equal(state.audits[0].aksi, "USER_UPDATED");
  assert.deepEqual(state.audits[0].metadata.sebelum, { nama: "Nadia Kartika", email: "peserta@osce.id" });
});

test("updateUser: nonaktifkan mencabut token, memutus soket, mencatat USER_DEACTIVATED", async () => {
  const { db, state } = createFakeDb();
  const { calls, deps } = spies();
  const result = await updateUser(ADMIN, "pgw-1", { isActive: false }, { prisma: db, now: NOW, ...deps });
  assert.equal(result.user.isActive, false);
  const stored = state.users.find((u) => u.id === "pgw-1");
  assert.equal(stored.tokenVersion, 1);
  assert.equal(stored.deactivatedAt.getTime(), NOW);
  assert.deepEqual(calls.disconnected, [["pgw-1", "ACCOUNT_INACTIVE"]]);
  assert.equal(state.audits[0].aksi, "USER_DEACTIVATED");
  assert.equal(state.audits[0].metadata.tokenDicabut, true);
});

test("updateUser: aktifkan kembali membersihkan penguncian; ganti peran mengosongkan kode lama & mencabut token", async () => {
  const { db, state } = createFakeDb();
  const { calls, deps } = spies();
  await updateUser(ADMIN, "pst-2", { isActive: true }, { prisma: db, now: NOW, ...deps });
  const reactivated = state.users.find((u) => u.id === "pst-2");
  assert.equal(reactivated.deactivatedAt, null);
  assert.equal(reactivated.failedLoginCount, 0);
  assert.equal(reactivated.tokenVersion, 0);

  const changed = await updateUser(ADMIN, "pst-2", { role: "PENGAWAS", kodePengawas: "PGW-002" }, { prisma: db, now: NOW, ...deps });
  assert.equal(changed.user.nomorPeserta, null);
  assert.equal(changed.user.kodePengawas, "PGW-002");
  assert.equal(state.users.find((u) => u.id === "pst-2").tokenVersion, 1);
  assert.deepEqual(calls.disconnected.at(-1), ["pst-2", "ROLE_CHANGED"]);
});

test("updateUser: penjaga akun sendiri, 404, tanpa perubahan, dan kata sandi ditolak", async () => {
  const { db, state } = createFakeDb();
  const { deps } = spies();
  await rejectsWith(updateUser(ADMIN, "adm-1", { role: "PESERTA", nomorPeserta: "OSCE-2026-0900" }, { prisma: db, ...deps }), 400, (err) =>
    assert.match(err.details.fieldErrors.role, /akun Anda sendiri/)
  );
  await rejectsWith(updateUser(ADMIN, "adm-1", { isActive: false }, { prisma: db, ...deps }), 400, (err) =>
    assert.match(err.details.fieldErrors.isActive, /menonaktifkan akun Anda sendiri/)
  );
  await rejectsWith(updateUser(ADMIN, "tidak-ada", { nama: "Siapa" }, { prisma: db, ...deps }), 404);
  await rejectsWith(updateUser(ADMIN, "pst-1", { password: "Baru2026xx" }, { prisma: db, ...deps }), 400);
  await rejectsWith(updateUser(ADMIN, "pst-1", {}, { prisma: db, ...deps }), 400);

  const same = await updateUser(ADMIN, "pst-1", { nama: "Nadia Kartika" }, { prisma: db, ...deps });
  assert.deepEqual(same.diubah, []);
  assert.equal(state.audits.length, 0, "tanpa perubahan tidak menulis log");

  await rejectsWith(updateUser(ADMIN, "pst-1", { nomorPeserta: "OSCE-2026-0104" }, { prisma: db, ...deps }), 409);
  await rejectsWith(updateUser(ADMIN, "pst-1", { role: "PENGAWAS" }, { prisma: db, ...deps }), 400, (err) =>
    assert.ok(err.details.fieldErrors.kodePengawas)
  );
});

test("updateUser: penjaga ujian — peran peserta terdaftar, pengawas bertugas, peserta sedang ujian", async () => {
  const { deps } = spies();
  const withRegistration = createFakeDb({ registrations: 2 });
  await rejectsWith(
    updateUser(ADMIN, "pst-1", { role: "ADMIN" }, { prisma: withRegistration.db, ...deps }),
    409,
    (err) => assert.match(err.details.fieldErrors.role, /terdaftar di 2 sesi/)
  );

  const assigned = createFakeDb({ activeAssignments: 1 });
  await rejectsWith(updateUser(ADMIN, "pgw-1", { role: "ADMIN" }, { prisma: assigned.db, ...deps }), 409, (err) =>
    assert.match(err.details.fieldErrors.role, /masih ditugaskan/)
  );

  const running = createFakeDb({ runningRegistrations: 1 });
  await rejectsWith(updateUser(ADMIN, "pst-1", { isActive: false }, { prisma: running.db, ...deps }), 409, (err) =>
    assert.match(err.details.fieldErrors.isActive, /sedang mengerjakan ujian/)
  );
});
