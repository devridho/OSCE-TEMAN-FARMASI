import assert from "node:assert/strict";
import test from "node:test";
import jwt from "jsonwebtoken";
import { invalidateAuthCache, resolveAuthUser } from "../src/middleware/authenticate.js";
import { disconnectUserSockets } from "../src/realtime/socketServer.js";
import { getProfile, login, logout } from "../src/services/authService.js";

const SECRET = "rahasia-uji-logout";
const PASSWORD = "Rahasia2026";
const fakeCompare = async (password, hash) => hash === `hash:${password}`;
const sign = (user) => jwt.sign({ sub: user.id, role: user.role, tv: user.tokenVersion ?? 0 }, SECRET, { expiresIn: "1h" });

/** Satu basis data tiruan yang dipakai login, middleware, dan logout sekaligus. */
function createDb(overrides = {}) {
  const state = {
    user: {
      id: "usr-1",
      nama: "Nadia",
      email: "peserta@osce.id",
      passwordHash: `hash:${PASSWORD}`,
      role: "PESERTA",
      nomorPeserta: "OSCE-2026-0142",
      kodePengawas: null,
      isActive: true,
      failedLoginCount: 0,
      lockedUntil: null,
      tokenVersion: 0,
      ...overrides,
    },
    audits: [],
  };
  const db = {
    user: {
      findUnique: async ({ where }) =>
        where.email === state.user.email || where.id === state.user.id ? { ...state.user } : null,
      update: async ({ data }) => Object.assign(state.user, data) && { ...state.user },
      updateMany: async ({ where, data }) => {
        if (where.id !== state.user.id || where.tokenVersion !== state.user.tokenVersion) return { count: 0 };
        state.user.tokenVersion += data.tokenVersion.increment;
        return { count: 1 };
      },
    },
    auditLog: { create: async ({ data }) => state.audits.push(data) },
  };
  return { db, state };
}

const noSockets = () => 0;

test("alur penuh: login -> token diterima -> logout -> token yang sama ditolak TOKEN_REVOKED", async () => {
  invalidateAuthCache();
  const { db, state } = createDb();
  const { token } = await login({ email: "peserta@osce.id", password: PASSWORD }, { prisma: db, compare: fakeCompare, signToken: sign });

  const authUser = await resolveAuthUser(token, { prisma: db, secret: SECRET, cacheTtlMs: 5000 });
  assert.equal(authUser.id, "usr-1");

  let closedFor = null;
  const result = await logout(authUser, {
    prisma: db,
    ip: "10.0.0.5",
    disconnectSockets: (id) => {
      closedFor = id;
      return 2;
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.socketsClosed, 2);
  assert.match(result.warning, /tetap berjalan di server/);
  assert.equal(closedFor, "usr-1");
  assert.equal(state.user.tokenVersion, 1);
  assert.equal(state.audits.at(-1).aksi, "LOGOUT");
  assert.equal(state.audits.at(-1).ip, "10.0.0.5");

  // Cache sudah diinvalidasi oleh logout: token lama langsung ditolak walau TTL cache belum habis.
  await assert.rejects(resolveAuthUser(token, { prisma: db, secret: SECRET, cacheTtlMs: 5000 }), (err) => {
    assert.equal(err.code, "TOKEN_REVOKED");
    return true;
  });

  // Login ulang menerbitkan token versi baru yang sah.
  const again = await login({ email: "peserta@osce.id", password: PASSWORD }, { prisma: db, compare: fakeCompare, signToken: sign });
  assert.equal(jwt.decode(again.token).tv, 1);
  assert.equal((await resolveAuthUser(again.token, { prisma: db, secret: SECRET, cacheTtlMs: 0 })).tokenVersion, 1);
  invalidateAuthCache();
});

test("logout ganda dengan token yang sama idempoten (versi hanya naik sekali, satu log)", async () => {
  const { db, state } = createDb({ role: "ADMIN" });
  const authUser = { id: "usr-1", role: "ADMIN", tokenVersion: 0 };
  const first = await logout(authUser, { prisma: db, disconnectSockets: noSockets });
  const second = await logout(authUser, { prisma: db, disconnectSockets: noSockets });
  assert.equal(first.ok && second.ok, true);
  assert.equal(state.user.tokenVersion, 1);
  assert.equal(state.audits.filter((a) => a.aksi === "LOGOUT").length, 1);
  assert.equal(first.warning, undefined, "peringatan waktu station hanya untuk peserta");
});

test("logout tanpa pengguna terautentikasi ditolak 401", async () => {
  const { db } = createDb();
  await assert.rejects(logout(null, { prisma: db, disconnectSockets: noSockets }), (err) => err.statusCode === 401);
});

test("getProfile hanya mengembalikan data publik", () => {
  const profile = getProfile({ id: "u", nama: "N", email: "e@x.id", role: "PENGAWAS", kodePengawas: "PGW-001", tokenVersion: 4, tokenExpiresAt: "2026-12-10T20:00:00.000Z" });
  assert.deepEqual(profile, {
    user: { id: "u", nama: "N", email: "e@x.id", role: "PENGAWAS", nomorPeserta: null, kodePengawas: "PGW-001" },
    tokenExpiresAt: "2026-12-10T20:00:00.000Z",
  });
});

test("disconnectUserSockets: kirim auth:revoked lalu putuskan soket di ruang pengguna", () => {
  const calls = [];
  const fakeIo = {
    sockets: { adapter: { rooms: new Map([["user:usr-1", new Set(["s1", "s2"])]]) } },
    to: (room) => ({ emit: (event, payload) => calls.push(["emit", room, event, payload.reason]) }),
    in: (room) => ({ disconnectSockets: (close) => calls.push(["disconnect", room, close]) }),
  };
  const count = disconnectUserSockets("usr-1", "LOGOUT", fakeIo);
  assert.equal(count, 2);
  assert.equal(calls[0][2], "auth:revoked");
  assert.equal(calls[1][0], "disconnect");
  assert.equal(disconnectUserSockets("usr-1", "LOGOUT", null), 0, "tanpa server soket tidak error");
});
