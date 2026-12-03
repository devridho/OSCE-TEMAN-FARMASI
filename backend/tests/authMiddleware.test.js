import assert from "node:assert/strict";
import test from "node:test";
import jwt from "jsonwebtoken";
import {
  authorize,
  createAuthenticate,
  extractBearerToken,
  invalidateAuthCache,
  resolveAuthUser,
} from "../src/middleware/authenticate.js";

const SECRET = "rahasia-uji-middleware";
const NOW = Date.parse("2026-12-10T08:00:00.000Z");

function makeToken({ sub = "usr-1", tv = 0, expSecondsFromNow = 3600, secret = SECRET } = {}) {
  const iat = Math.floor(NOW / 1000);
  return jwt.sign({ sub, tv, iat, exp: iat + expSecondsFromNow, role: "PESERTA" }, secret);
}

function createFakeDb(user = {}) {
  const state = {
    user: { id: "usr-1", nama: "Nadia", email: "peserta@osce.id", role: "PESERTA", nomorPeserta: "OSCE-2026-0142", kodePengawas: null, isActive: true, tokenVersion: 0, ...user },
    lookups: 0,
    audits: [],
  };
  return {
    state,
    db: {
      user: {
        findUnique: async ({ where }) => {
          state.lookups += 1;
          return where.id === state.user.id ? { ...state.user } : null;
        },
      },
      auditLog: { create: async ({ data }) => state.audits.push(data) },
    },
  };
}

const deps = (db, extra = {}) => ({ prisma: db, now: NOW, secret: SECRET, cacheTtlMs: 0, ...extra });

async function expectCode(promise, statusCode, code) {
  await assert.rejects(promise, (err) => {
    assert.equal(err.statusCode, statusCode);
    assert.equal(err.code, code);
    return true;
  });
}

function runMiddleware(mw, req) {
  return new Promise((resolve) => mw(req, {}, (err) => resolve(err ?? null)));
}

test("extractBearerToken hanya menerima skema Bearer", () => {
  assert.equal(extractBearerToken("Bearer abc"), "abc");
  assert.equal(extractBearerToken("Basic abc"), "");
  assert.equal(extractBearerToken("Bearer"), "");
  assert.equal(extractBearerToken(""), "");
});

test("token sah: req.user diisi dari database (peran terbaru, bukan klaim token)", async () => {
  invalidateAuthCache();
  const { db } = createFakeDb({ role: "PENGAWAS", kodePengawas: "PGW-001" });
  const user = await resolveAuthUser(makeToken(), deps(db));
  assert.equal(user.role, "PENGAWAS");
  assert.equal(user.kodePengawas, "PGW-001");
  assert.equal(user.passwordHash, undefined);
  assert.ok(user.tokenExpiresAt);
});

test("token tidak ada / salah tanda tangan / kedaluwarsa ditolak 401", async () => {
  invalidateAuthCache();
  const { db } = createFakeDb();
  await expectCode(resolveAuthUser("", deps(db)), 401, "UNAUTHORIZED");
  await expectCode(resolveAuthUser(makeToken({ secret: "lain" }), deps(db)), 401, "INVALID_TOKEN");
  await expectCode(resolveAuthUser(makeToken({ expSecondsFromNow: -1 }), deps(db)), 401, "INVALID_TOKEN");
  await expectCode(resolveAuthUser(makeToken({ sub: "usr-hilang" }), deps(db)), 401, "INVALID_TOKEN");
});

test("token lama setelah logout (tokenVersion naik) ditolak TOKEN_REVOKED", async () => {
  invalidateAuthCache();
  const { db } = createFakeDb({ tokenVersion: 2 });
  await expectCode(resolveAuthUser(makeToken({ tv: 1 }), deps(db)), 401, "TOKEN_REVOKED");
  const ok = await resolveAuthUser(makeToken({ tv: 2 }), deps(db));
  assert.equal(ok.tokenVersion, 2);
});

test("akun dinonaktifkan setelah token terbit ditolak ACCOUNT_INACTIVE", async () => {
  invalidateAuthCache();
  const { db } = createFakeDb({ isActive: false });
  await expectCode(resolveAuthUser(makeToken(), deps(db)), 401, "ACCOUNT_INACTIVE");
});

test("cache status akun: satu query dalam TTL, invalidateAuthCache memaksa baca ulang", async () => {
  invalidateAuthCache();
  const { db, state } = createFakeDb();
  const cached = deps(db, { cacheTtlMs: 5000 });
  await resolveAuthUser(makeToken(), cached);
  await resolveAuthUser(makeToken(), cached);
  assert.equal(state.lookups, 1);

  state.user.isActive = false;
  invalidateAuthCache("usr-1");
  await expectCode(resolveAuthUser(makeToken(), cached), 401, "ACCOUNT_INACTIVE");
  assert.equal(state.lookups, 2);

  state.user.isActive = true;
  invalidateAuthCache("usr-1");
  await resolveAuthUser(makeToken(), { ...cached, now: NOW + 6000 });
  assert.equal(state.lookups, 3);
  invalidateAuthCache();
});

test("middleware authenticate meneruskan galat ke next() dan mengisi req.user bila sah", async () => {
  invalidateAuthCache();
  const { db } = createFakeDb();
  const mw = createAuthenticate(deps(db));
  const reqOk = { headers: { authorization: `Bearer ${makeToken()}` } };
  assert.equal(await runMiddleware(mw, reqOk), null);
  assert.equal(reqOk.user.id, "usr-1");

  const err = await runMiddleware(mw, { headers: {} });
  assert.equal(err.statusCode, 401);
});

test("authorize: peran diizinkan lolos; peran lain 403 + ACCESS_DENIED tercatat", async () => {
  const { db, state } = createFakeDb();
  const onlyAdmin = authorize("ADMIN", { prisma: db });
  const adminReq = { user: { id: "a", role: "ADMIN" }, method: "GET", baseUrl: "/api/admin", path: "/users", headers: {} };
  assert.equal(await runMiddleware(onlyAdmin, adminReq), null);

  const pesertaReq = {
    user: { id: "usr-1", role: "PESERTA" },
    method: "GET",
    baseUrl: "/api/admin",
    path: "/users",
    originalUrl: "/api/admin/users?q=1",
    ip: "10.0.0.9",
    headers: { "user-agent": "uji" },
  };
  const err = await runMiddleware(onlyAdmin, pesertaReq);
  assert.equal(err.statusCode, 403);
  assert.equal(err.code, "FORBIDDEN");
  assert.deepEqual(err.details.requiredRoles, ["ADMIN"]);
  await new Promise((r) => setImmediate(r));
  assert.equal(state.audits.length, 1);
  assert.equal(state.audits[0].aksi, "ACCESS_DENIED");
  assert.equal(state.audits[0].entitasId, "GET /api/admin/users");
  assert.equal(state.audits[0].metadata.peran, "PESERTA");

  const noUser = await runMiddleware(onlyAdmin, { headers: {} });
  assert.equal(noUser.statusCode, 401);
});

test("authorize: kegagalan menulis log audit tidak menggagalkan respons 403", async () => {
  const failingDb = { auditLog: { create: async () => { throw new Error("db mati"); } } };
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    const err = await runMiddleware(authorize("PENGAWAS", { prisma: failingDb }), {
      user: { id: "x", role: "PESERTA" },
      method: "GET",
      headers: {},
    });
    assert.equal(err.statusCode, 403);
    await new Promise((r) => setImmediate(r));
  } finally {
    console.warn = originalWarn;
  }
});
