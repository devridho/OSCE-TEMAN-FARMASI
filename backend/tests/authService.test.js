import assert from "node:assert/strict";
import test from "node:test";
import jwt from "jsonwebtoken";
import { LOCKOUT_SECONDS, login, MAX_FAILED_ATTEMPTS, requestContext, toPublicUser } from "../src/services/authService.js";
import { validateLoginPayload } from "../src/validators/authValidator.js";

const NOW = Date.parse("2026-12-10T08:00:00.000Z");
const PASSWORD = "Rahasia2026";

/** Pembanding kata sandi palsu (cepat): hash tiruan "hash:<sandi>". */
const fakeCompare = async (password, hash) => hash === `hash:${password}`;
const fakeSign = (user) => jwt.sign({ sub: user.id, role: user.role, tv: user.tokenVersion ?? 0 }, "uji-rahasia", { expiresIn: "12h" });

function createFakeDb(overrides = {}) {
  const state = {
    user: {
      id: "usr-1",
      nama: "Nadia Kartika",
      email: "peserta@osce.id",
      passwordHash: `hash:${PASSWORD}`,
      role: "PESERTA",
      nomorPeserta: "OSCE-2026-0142",
      kodePengawas: null,
      isActive: true,
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: null,
      tokenVersion: 3,
      ...overrides,
    },
    audits: [],
  };
  const db = {
    user: {
      findUnique: async ({ where }) => (where.email === state.user.email ? { ...state.user } : null),
      update: async ({ where, data }) => {
        assert.equal(where.id, state.user.id);
        Object.assign(state.user, data);
        return { ...state.user };
      },
    },
    auditLog: {
      create: async ({ data }) => {
        state.audits.push(data);
        return data;
      },
    },
  };
  return { db, state };
}

const opts = (db, extra = {}) => ({ prisma: db, now: NOW, compare: fakeCompare, signToken: fakeSign, ip: "10.0.0.5", userAgent: "uji", ...extra });

async function expectHttpError(promise, statusCode, code) {
  await assert.rejects(promise, (err) => {
    assert.equal(err.statusCode, statusCode, err.message);
    assert.equal(err.code, code);
    return true;
  });
}

test("validasi login: email dinormalisasi, field kosong/pendek ditolak 400", () => {
  assert.deepEqual(validateLoginPayload({ email: "  Peserta@OSCE.id ", password: PASSWORD }), {
    email: "peserta@osce.id",
    password: PASSWORD,
  });
  assert.throws(() => validateLoginPayload({}), (err) => {
    assert.equal(err.statusCode, 400);
    assert.equal(err.details.fieldErrors.email, "Email wajib diisi.");
    assert.equal(err.details.fieldErrors.password, "Kata sandi wajib diisi.");
    return true;
  });
  assert.throws(() => validateLoginPayload({ email: "bukan-email", password: "pendek" }), (err) => {
    assert.match(err.details.fieldErrors.email, /Format email/);
    assert.match(err.details.fieldErrors.password, /minimal 8/);
    return true;
  });
});

test("login berhasil: token + data publik, penghitung direset, LOGIN_SUCCESS tercatat", async () => {
  const { db, state } = createFakeDb({ failedLoginCount: 2 });
  const result = await login({ email: "PESERTA@osce.id", password: PASSWORD }, opts(db));

  assert.equal(result.user.id, "usr-1");
  assert.equal(result.user.role, "PESERTA");
  assert.equal(result.user.passwordHash, undefined, "passwordHash tidak boleh bocor");
  assert.equal(jwt.decode(result.token).tv, 3, "token memuat tokenVersion");
  // JWT ditandatangani dengan jam sungguhan (bukan NOW tiruan): kedaluwarsa ±12 jam dari sekarang.
  assert.equal(result.expiresAt, new Date(jwt.decode(result.token).exp * 1000).toISOString());
  assert.ok(Date.parse(result.expiresAt) > Date.now());
  assert.equal(state.user.failedLoginCount, 0);
  assert.equal(state.user.lastLoginAt.toISOString(), new Date(NOW).toISOString());
  assert.equal(state.audits.at(-1).aksi, "LOGIN_SUCCESS");
  assert.equal(state.audits.at(-1).ip, "10.0.0.5");
});

test("kata sandi salah: 401 dengan sisa percobaan, LOGIN_FAILED tercatat", async () => {
  const { db, state } = createFakeDb();
  await assert.rejects(login({ email: "peserta@osce.id", password: "SalahSekali1" }, opts(db)), (err) => {
    assert.equal(err.statusCode, 401);
    assert.equal(err.code, "INVALID_CREDENTIALS");
    assert.equal(err.details.attemptsLeft, MAX_FAILED_ATTEMPTS - 1);
    return true;
  });
  assert.equal(state.user.failedLoginCount, 1);
  assert.equal(state.audits[0].aksi, "LOGIN_FAILED");
  assert.equal(state.audits[0].metadata.sisaPercobaan, 4);
  assert.equal(JSON.stringify(state.audits[0]).includes("SalahSekali1"), false, "kata sandi tidak boleh masuk log");
});

test("email tidak terdaftar: 401 pesan sama tanpa sisa percobaan", async () => {
  const { db, state } = createFakeDb();
  await assert.rejects(login({ email: "tidakada@osce.id", password: PASSWORD }, opts(db)), (err) => {
    assert.equal(err.statusCode, 401);
    assert.equal(err.message, "Email atau kata sandi salah.");
    assert.equal(err.details, null);
    return true;
  });
  assert.equal(state.audits[0].userId, null);
  assert.equal(state.audits[0].metadata.alasan, "Email tidak terdaftar");
});

test("gagal ke-5 mengunci 60 detik; selama terkunci kata sandi benar pun ditolak 429", async () => {
  const { db, state } = createFakeDb({ failedLoginCount: MAX_FAILED_ATTEMPTS - 1 });
  await assert.rejects(login({ email: "peserta@osce.id", password: "SalahSekali1" }, opts(db)), (err) => {
    assert.equal(err.statusCode, 429);
    assert.equal(err.details.retryAfterSeconds, LOCKOUT_SECONDS);
    return true;
  });
  assert.equal(state.user.failedLoginCount, 0);
  assert.equal(state.user.lockedUntil.getTime(), NOW + LOCKOUT_SECONDS * 1000);
  assert.equal(state.audits.at(-1).aksi, "LOGIN_LOCKED");

  await assert.rejects(login({ email: "peserta@osce.id", password: PASSWORD }, opts(db, { now: NOW + 20_000 })), (err) => {
    assert.equal(err.statusCode, 429);
    assert.equal(err.details.retryAfterSeconds, 40);
    return true;
  });

  const ok = await login({ email: "peserta@osce.id", password: PASSWORD }, opts(db, { now: NOW + 61_000 }));
  assert.equal(ok.user.id, "usr-1");
  assert.equal(state.user.lockedUntil, null);
});

test("setelah kunci kedaluwarsa, hitungan gagal dimulai dari awal", async () => {
  const { db, state } = createFakeDb({ failedLoginCount: 4, lockedUntil: new Date(NOW - 1000) });
  await assert.rejects(login({ email: "peserta@osce.id", password: "SalahSekali1" }, opts(db)), (err) => {
    assert.equal(err.statusCode, 401);
    assert.equal(err.details.attemptsLeft, 4);
    return true;
  });
  assert.equal(state.user.failedLoginCount, 1);
});

test("akun nonaktif: 403 hanya bila kata sandi benar (status tidak bocor tanpa sandi)", async () => {
  const { db, state } = createFakeDb({ isActive: false });
  await expectHttpError(login({ email: "peserta@osce.id", password: "SalahSekali1" }, opts(db)), 401, "INVALID_CREDENTIALS");
  await expectHttpError(login({ email: "peserta@osce.id", password: PASSWORD }, opts(db)), 403, "ACCOUNT_INACTIVE");
  assert.equal(state.audits.at(-1).metadata.alasan, "Akun nonaktif");
  assert.equal(state.user.lastLoginAt, null);
});

test("toPublicUser & requestContext tidak membawa data sensitif / panjang berlebih", () => {
  const pub = toPublicUser({ id: "u", nama: "N", email: "e@x.id", role: "ADMIN", passwordHash: "x", tokenVersion: 1 });
  assert.deepEqual(Object.keys(pub).sort(), ["email", "id", "kodePengawas", "nama", "nomorPeserta", "role"]);
  const ctx = requestContext({ ip: "1.2.3.4", headers: { "user-agent": "a".repeat(500) } });
  assert.equal(ctx.ip, "1.2.3.4");
  assert.equal(ctx.userAgent.length, 300);
});
