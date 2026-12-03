import assert from "node:assert/strict";
import test from "node:test";
import {
  listParticipantDirectory,
  listSessionParticipants,
  registerSessionParticipants,
  removeSessionParticipant,
} from "../src/services/sessionParticipantService.js";
import { parseParticipantNumbers } from "../src/validators/participantValidator.js";

const ADMIN = { id: "adm-1", role: "ADMIN", nama: "Administrator OSCE" };

const USERS = [
  { id: "u-1", nama: "Peserta Satu", email: "satu@osce.id", nomorPeserta: "OSCE-0001", role: "PESERTA", isActive: true },
  { id: "u-2", nama: "Peserta Dua", email: "dua@osce.id", nomorPeserta: "OSCE-0002", role: "PESERTA", isActive: true },
  { id: "u-3", nama: "Peserta Tiga", email: "tiga@osce.id", nomorPeserta: "OSCE-0003", role: "PESERTA", isActive: true },
  { id: "u-4", nama: "Peserta Empat", email: "empat@osce.id", nomorPeserta: "OSCE-0004", role: "PESERTA", isActive: true },
];

function createFakeDb({ status = "TERJADWAL", kapasitas = 10, existing = [], conflicts = [] } = {}) {
  let participants = existing.map((userId, i) => ({
    id: `ep-${i + 1}`,
    sessionId: "ses-1",
    userId,
    nomorRotasiAwal: i + 1,
    currentStationIndex: 0,
    status: "TERDAFTAR",
    createdAt: new Date(),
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
    kapasitas,
    durasiRotasiDetik: 600,
    exam: { id: "exm-1", nama: "Ujian", jumlahStation: 3, durasiStationDetik: 600, status: "SIAP" },
  };
  const withUser = (p) => ({ ...p, user: USERS.find((u) => u.id === p.userId) });
  const db = {
    session: {
      findUnique: async ({ where }) =>
        where.id === session.id ? { ...session, participants: participants.map(withUser), supervisors: [] } : null,
    },
    user: {
      findMany: async ({ where }) => {
        let rows = USERS.filter((u) => u.role === "PESERTA" && u.isActive);
        if (where.id?.in) rows = rows.filter((u) => where.id.in.includes(u.id));
        if (where.OR && where.OR[0].nomorPeserta?.equals) {
          const wanted = where.OR.map((c) => c.nomorPeserta.equals.toUpperCase());
          rows = rows.filter((u) => wanted.includes(u.nomorPeserta));
        }
        return rows;
      },
    },
    examParticipant: {
      findMany: async ({ where }) =>
        conflicts.filter((c) => where.userId.in.includes(c.userId)),
      createMany: async ({ data }) => {
        data.forEach((row) => participants.push({ id: `ep-${(seq += 1)}`, createdAt: new Date(), ...row }));
        return { count: data.length };
      },
      delete: async ({ where }) => {
        participants = participants.filter((p) => p.id !== where.id);
      },
    },
    auditLog: { create: async ({ data }) => audits.push(data) },
  };
  db.$transaction = async (fn) => fn(db);
  return { prisma: db, audits, getParticipants: () => participants };
}

test("parseParticipantNumbers memecah teks bebas & array menjadi nomor kapital", () => {
  assert.deepEqual(parseParticipantNumbers("osce-1, OSCE-2;osce-3\nosce-4"), ["OSCE-1", "OSCE-2", "OSCE-3", "OSCE-4"]);
  assert.deepEqual(parseParticipantNumbers(["a b", "c"]), ["A", "B", "C"]);
});

test("registerSessionParticipants mendaftarkan via userIds & nomor, membagi station awal bergilir", async () => {
  const { prisma, audits, getParticipants } = createFakeDb({ existing: ["u-1"] });
  const result = await registerSessionParticipants(
    ADMIN,
    "ses-1",
    { userIds: ["u-2"], nomorPeserta: "osce-0003 OSCE-0004" },
    { prisma }
  );
  assert.equal(result.added, 3);
  assert.equal(result.terisi, 4);
  assert.equal(result.sisaKursi, 6);
  const rot = getParticipants().map((p) => `${p.userId}:${p.nomorRotasiAwal}`);
  assert.deepEqual(rot, ["u-1:1", "u-2:2", "u-3:3", "u-4:1"]);
  assert.ok(getParticipants().slice(1).every((p) => p.registeredBy === "adm-1"));
  assert.equal(result.session.participants.length, 4);
  assert.equal(audits[0].aksi, "SESSION_PARTICIPANTS_REGISTERED");
});

test("registerSessionParticipants menolak seluruh batch bila ada duplikat, nomor asing, atau bentrok", async () => {
  const { prisma, getParticipants } = createFakeDb({
    existing: ["u-1"],
    conflicts: [{ userId: "u-3", session: { id: "ses-9", nama: "Gelombang Lain", examId: "exm-1" } }],
  });
  await assert.rejects(
    () =>
      registerSessionParticipants(
        ADMIN,
        "ses-1",
        { userIds: ["u-2", "u-1"], nomorPeserta: ["OSCE-0002", "OSCE-9999", "OSCE-0003"] },
        { prisma }
      ),
    (err) => {
      const types = err.details.issues.map((i) => i.type).sort();
      return (
        err.statusCode === 422 &&
        err.code === "PARTICIPANT_REGISTRATION_INVALID" &&
        JSON.stringify(types) ===
          JSON.stringify(["duplicate-input", "duplicate-other", "duplicate-session", "unknown"]) &&
        /paket ujian sama/.test(err.details.issues.find((i) => i.type === "duplicate-other").message)
      );
    }
  );
  assert.equal(getParticipants().length, 1);
});

test("registerSessionParticipants menolak bila kapasitas terlampaui atau sesi bukan TERJADWAL", async () => {
  const full = createFakeDb({ kapasitas: 2, existing: ["u-1"] });
  await assert.rejects(
    () => registerSessionParticipants(ADMIN, "ses-1", { userIds: ["u-2", "u-3"] }, { prisma: full.prisma }),
    (err) => err.statusCode === 422 && err.details.overflow === 1 && err.details.issues[0].type === "capacity"
  );

  const running = createFakeDb({ status: "BERJALAN" });
  await assert.rejects(
    () => registerSessionParticipants(ADMIN, "ses-1", { userIds: ["u-2"] }, { prisma: running.prisma }),
    (err) => err.statusCode === 422 && err.details.issues[0].type === "session"
  );

  const empty = createFakeDb();
  await assert.rejects(
    () => registerSessionParticipants(ADMIN, "ses-1", {}, { prisma: empty.prisma }),
    (err) => err.statusCode === 422 && err.details.issues[0].type === "empty"
  );

  await assert.rejects(
    () => registerSessionParticipants(ADMIN, "ses-x", { userIds: ["u-2"] }, { prisma: empty.prisma }),
    (err) => err.statusCode === 404 && err.code === "SESSION_NOT_FOUND"
  );
});

test("listSessionParticipants & removeSessionParticipant", async () => {
  const { prisma, getParticipants } = createFakeDb({ existing: ["u-1", "u-2"], kapasitas: 5 });
  const list = await listSessionParticipants("ses-1", { prisma });
  assert.equal(list.terisi, 2);
  assert.equal(list.sisaKursi, 3);
  assert.equal(list.participants[0].nomorPeserta, "OSCE-0001");

  const removed = await removeSessionParticipant(ADMIN, "ses-1", "ep-1", { prisma });
  assert.equal(removed.terisi, 1);
  assert.deepEqual(getParticipants().map((p) => p.userId), ["u-2"]);

  await assert.rejects(
    () => removeSessionParticipant(ADMIN, "ses-1", "ep-x", { prisma }),
    (err) => err.statusCode === 404 && err.code === "PARTICIPANT_NOT_FOUND"
  );
  const running = createFakeDb({ status: "BERJALAN", existing: ["u-1"] });
  await assert.rejects(
    () => removeSessionParticipant(ADMIN, "ses-1", "ep-1", { prisma: running.prisma }),
    (err) => err.statusCode === 409 && err.code === "SESSION_NOT_EDITABLE"
  );
});

test("listParticipantDirectory memetakan akun peserta ke bentuk direktori", async () => {
  const { prisma } = createFakeDb();
  const { participants } = await listParticipantDirectory({ q: "" }, { prisma });
  assert.equal(participants.length, 4);
  assert.deepEqual(Object.keys(participants[0]).sort(), ["email", "nama", "nomorPeserta", "userId"]);
});
