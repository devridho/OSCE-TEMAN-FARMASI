import assert from "node:assert/strict";
import test from "node:test";
import {
  assertSupervisorCanAccessSession,
  formatSessionMonitorSnapshot,
} from "../src/services/supervisorMonitorService.js";

test("assertSupervisorCanAccessSession menolak pengawas yang tidak ditugaskan ke sesi (403)", async () => {
  const fakePrisma = {
    supervisorAssignment: {
      findUnique: async () => null,
    },
  };

  await assert.rejects(
    () =>
      assertSupervisorCanAccessSession(
        { id: "sup-1", role: "PENGAWAS" },
        "ses-99",
        { prisma: fakePrisma }
      ),
    (err) => err.statusCode === 403 && err.code === "SUPERVISOR_NOT_ASSIGNED"
  );
});

test("formatSessionMonitorSnapshot menghitung ringkasan status dan mendukung filter status/station", () => {
  const startMs = Date.parse("2026-12-02T08:00:00.000Z");
  const nowMs = Date.parse("2026-12-02T08:05:00.000Z");

  const session = {
    id: "ses-1",
    examId: "exm-1",
    nama: "Gelombang 1",
    status: "BERJALAN",
    mulaiAt: new Date(startMs),
    selesaiAt: new Date(startMs + 6000_000),
    kapasitas: 500,
    durasiRotasiDetik: null,
    exam: {
      id: "exm-1",
      nama: "OSCE 2026",
      jumlahStation: 10,
      durasiStationDetik: 600,
      status: "BERJALAN",
    },
    participants: [
      {
        id: "ep-1",
        userId: "u-1",
        nomorRotasiAwal: 1,
        currentStationIndex: 2,
        status: "BERJALAN",
        user: { nama: "Nadia", nomorPeserta: "OSCE-01", email: "n@osce.id" },
        stationAttempts: [
          {
            id: "att-1",
            stationId: "st-2",
            urutanRotasi: 2,
            status: "BERJALAN",
            mulaiAt: new Date(startMs),
            station: { id: "st-2", urutan: 2, nama: "Pulveres" },
            incidents: [],
            _count: { actionLogs: 4 },
          },
        ],
      },
      {
        id: "ep-2",
        userId: "u-2",
        nomorRotasiAwal: 2,
        currentStationIndex: 10,
        status: "SELESAI",
        user: { nama: "Budi", nomorPeserta: "OSCE-02", email: "b@osce.id" },
        stationAttempts: [
          {
            id: "att-2",
            stationId: "st-10",
            urutanRotasi: 10,
            status: "TERKUNCI",
            station: { id: "st-10", urutan: 10, nama: "MESO" },
            incidents: [
              {
                id: "inc-1",
                catatan: "Kendala jaringan singkat",
                reporter: { nama: "apt. Hendra" },
                createdAt: new Date(nowMs - 60_000),
              },
            ],
            _count: { actionLogs: 9 },
          },
        ],
      },
    ],
  };

  const full = formatSessionMonitorSnapshot({ session, nowMs });
  assert.equal(full.summary.total, 2);
  assert.equal(full.summary.running, 1);
  assert.equal(full.summary.completed, 1);
  assert.equal(full.summary.withIncidents, 1);
  assert.equal(full.participants[0].sisaWaktuDetik, 300);

  const incidentOnly = formatSessionMonitorSnapshot({
    session,
    filters: { status: "INCIDENT" },
    nowMs,
  });
  assert.equal(incidentOnly.participants.length, 1);
  assert.equal(incidentOnly.participants[0].nomorPeserta, "OSCE-02");
});
