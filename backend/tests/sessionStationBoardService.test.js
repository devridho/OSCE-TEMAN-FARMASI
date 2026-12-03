import assert from "node:assert/strict";
import test from "node:test";
import { buildSessionStationBoard, getSessionStationBoard } from "../src/services/sessionStationBoardService.js";

const NOW = Date.parse("2026-12-10T08:32:00.000Z");

function buildSession() {
  const stations = [1, 2, 3].map((n) => ({ id: `st-${n}`, urutan: n, nama: `Station ${n}`, isActive: true }));
  const attempt = (id, stationId, urutanRotasi, status, mulaiAt = null) => ({ id, stationId, urutanRotasi, status, mulaiAt, selesaiAt: null });
  return {
    id: "ses-1",
    examId: "exm-1",
    nama: "Gelombang 1",
    status: "BERJALAN",
    mulaiAt: new Date("2026-12-10T08:00:00.000Z"),
    selesaiAt: new Date("2026-12-10T09:00:00.000Z"),
    dimulaiAt: new Date("2026-12-10T08:00:00.000Z"),
    durasiRotasiDetik: 600,
    exam: { id: "exm-1", jumlahStation: 3, durasiStationDetik: 600, stations },
    participants: [
      {
        id: "ep-1",
        userId: "u-1",
        status: "BERJALAN",
        nomorRotasiAwal: 1,
        currentStationIndex: 2,
        user: { nama: "Satu", nomorPeserta: "OSCE-1" },
        stationAttempts: [
          attempt("a1", "st-1", 1, "TERKUNCI", new Date("2026-12-10T08:20:00.000Z")),
          attempt("a2", "st-2", 2, "BERJALAN", new Date("2026-12-10T08:30:00.000Z")),
          attempt("a3", "st-3", 3, "BELUM"),
        ],
      },
      {
        id: "ep-2",
        userId: "u-2",
        status: "BERJALAN",
        nomorRotasiAwal: 2,
        currentStationIndex: 1,
        user: { nama: "Dua", nomorPeserta: "OSCE-2" },
        stationAttempts: [attempt("b1", "st-2", 1, "BERJALAN", new Date("2026-12-10T08:25:00.000Z"))],
      },
      { id: "ep-3", userId: "u-3", status: "TERDAFTAR", nomorRotasiAwal: 3, currentStationIndex: 0, user: { nama: "Tiga", nomorPeserta: "OSCE-3" }, stationAttempts: [] },
      { id: "ep-4", userId: "u-4", status: "SELESAI", nomorRotasiAwal: 1, currentStationIndex: 3, user: { nama: "Empat", nomorPeserta: "OSCE-4" }, stationAttempts: [] },
    ],
  };
}

test("buildSessionStationBoard menghitung station aktif & sisa waktu dari jam server", () => {
  const board = buildSessionStationBoard(buildSession(), NOW);
  const [p1, p2, p3, p4] = board.participants;

  assert.equal(p1.status, "SEDANG_UJIAN");
  assert.deepEqual(p1.stationAktif, { stationId: "st-2", nomor: 2, nama: "Station 2", attemptId: "a2" });
  assert.equal(p1.sisaWaktuDetik, 480);
  assert.equal(p1.berakhirAt, "2026-12-10T08:40:00.000Z");
  assert.equal(p1.sisaTotalDetik, 480 + 600);
  assert.equal(p1.stationSelesai, 1);
  assert.equal(p1.persen, 33);

  assert.equal(p2.sisaWaktuDetik, 180);
  assert.equal(p3.sisaWaktuDetik, 600);
  assert.equal(p3.sisaTotalDetik, 1800);
  assert.equal(p3.stationAktif, null);
  assert.equal(p4.persen, 100);

  const st2 = board.stations.find((s) => s.nomor === 2);
  assert.equal(st2.jumlahAktif, 2);
  assert.equal(st2.sisaWaktuMinDetik, 180);
  assert.equal(board.stations.find((s) => s.nomor === 1).mulaiDiSini, 2);

  assert.deepEqual(board.summary, { total: 4, belumMulai: 1, sedangUjian: 2, selesai: 1, tidakHadir: 0, persenKeseluruhan: 33 });
  assert.equal(board.session.sisaWaktuSesiDetik, 28 * 60);
  assert.equal(board.serverTime, "2026-12-10T08:32:00.000Z");
});

test("attempt yang melewati durasi ditandai waktuHabis dengan sisa 0", () => {
  const board = buildSessionStationBoard(buildSession(), Date.parse("2026-12-10T08:45:00.000Z"));
  assert.equal(board.participants[1].sisaWaktuDetik, 0);
  assert.equal(board.participants[1].waktuHabis, true);
});

test("getSessionStationBoard 404 bila sesi tidak ada", async () => {
  const prisma = { session: { findUnique: async () => null } };
  await assert.rejects(
    () => getSessionStationBoard("ses-x", { prisma }),
    (err) => err.statusCode === 404 && err.code === "SESSION_NOT_FOUND"
  );
  const ok = { session: { findUnique: async () => buildSession() } };
  const board = await getSessionStationBoard("ses-1", { prisma: ok, nowMs: NOW });
  assert.equal(board.stations.length, 3);
});
