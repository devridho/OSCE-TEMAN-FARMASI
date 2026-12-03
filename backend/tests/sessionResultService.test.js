import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSessionResults,
  getParticipantResult,
  getSessionResults,
  listResultSessions,
  summarizeParticipantResults,
} from "../src/services/sessionResultService.js";
import { buildRawSession } from "./fixtures/sessionResultsFixture.js";

const NOW = Date.parse("2026-12-10T10:00:00.000Z");

test("summarizeParticipantResults: rata-rata, lulus station, kelengkapan, vonis", () => {
  const s = summarizeParticipantResults(
    [
      { status: "DINILAI", nilai: 80 },
      { status: "DINILAI", nilai: 65 },
      { status: "TERKUNCI", nilai: null },
    ],
    70
  );
  assert.deepEqual(s, { gradedCount: 2, totalStations: 3, average: 72.5, passedStations: 1, pendingGrade: 1, isComplete: false, verdict: "PROSES" });
  assert.equal(summarizeParticipantResults([], 70).verdict, "PROSES");
});

test("buildSessionResults menyelaraskan attempt ke urutan station ujian", () => {
  const data = buildSessionResults(buildRawSession(), NOW);
  assert.equal(data.passingScore, 70);
  assert.deepEqual(data.stations.map((s) => s.kodeSkenario), ["SCN-01", "SCN-02", "SCN-03"]);

  const [ayu, bima, citra] = data.participants;
  assert.deepEqual(ayu.attempts.map((a) => a.nilai), [80, 90, 70]);
  assert.equal(ayu.summary.verdict, "LULUS");
  assert.equal(ayu.summary.average, 80);
  assert.deepEqual(bima.attempts.map((a) => a.nilai), [70.5, 60, 65]);
  assert.equal(bima.summary.verdict, "TIDAK_LULUS");
  assert.equal(bima.summary.average, 65.2);
  assert.deepEqual(citra.attempts.map((a) => a.status), ["TERKUNCI", "BELUM", "DINILAI"]);
  assert.equal(citra.attempts[1].attemptId, null);
  assert.equal(citra.summary.pendingGrade, 1);
  assert.equal(ayu.attempts[0].dinilaiOleh, "Pengawas Satu");
});

test("getSessionResults memfilter vonis/q dan menghitung total sesi", async () => {
  const prisma = { session: { findUnique: async () => buildRawSession() } };
  const res = await getSessionResults("ses-1", { verdict: "tidak_lulus" }, { prisma, nowMs: NOW });
  assert.deepEqual(res.participants.map((p) => p.nomorPeserta), ["OSCE-2"]);
  assert.deepEqual(res.totals, { peserta: 3, lulus: 1, tidakLulus: 1, proses: 1, menungguNilai: 1, rataRataSesi: 77.7 });

  const byName = await getSessionResults("ses-1", { q: "cit" }, { prisma, nowMs: NOW });
  assert.equal(byName.participants.length, 1);

  await assert.rejects(
    () => getSessionResults("ses-1", { verdict: "BAGUS" }, { prisma }),
    (err) => err.statusCode === 400 && err.code === "INVALID_RESULTS_QUERY"
  );
  const missing = { session: { findUnique: async () => null } };
  await assert.rejects(() => getSessionResults("ses-x", {}, { prisma: missing }), (err) => err.statusCode === 404);
});

test("getParticipantResult mengembalikan satu peserta atau 404", async () => {
  let lastArgs;
  const prisma = {
    session: {
      findUnique: async (args) => {
        lastArgs = args;
        const raw = buildRawSession();
        raw.participants = raw.participants.filter((p) => p.id === args.include.participants.where.id);
        return raw;
      },
    },
  };
  const res = await getParticipantResult("ses-1", "ep-2", { prisma, nowMs: NOW });
  assert.equal(res.participant.nama, "Bima");
  assert.equal(lastArgs.include.participants.where.id, "ep-2");
  await assert.rejects(
    () => getParticipantResult("ses-1", "ep-x", { prisma }),
    (err) => err.statusCode === 404 && err.code === "PARTICIPANT_NOT_FOUND"
  );
});

test("listResultSessions memetakan sesi BERJALAN/SELESAI", async () => {
  let where;
  const prisma = {
    session: {
      findMany: async (args) => {
        where = args.where;
        return [
          { id: "ses-1", nama: "Gelombang 1", status: "SELESAI", mulaiAt: new Date(NOW), exam: { nama: "Ujian", ambangLulus: "75.00" }, _count: { participants: 12 } },
        ];
      },
    },
  };
  const res = await listResultSessions({ id: "adm-1", nama: "Admin", email: "a@osce.id", role: "ADMIN" }, { prisma, nowMs: NOW });
  assert.deepEqual(where, { status: { in: ["BERJALAN", "SELESAI"] } });
  assert.deepEqual(res.sessions[0], {
    id: "ses-1",
    namaSesi: "Gelombang 1",
    examNama: "Ujian",
    status: "SELESAI",
    waktuMulai: "2026-12-10T10:00:00.000Z",
    jumlahPeserta: 12,
    passingScore: 75,
  });
});
