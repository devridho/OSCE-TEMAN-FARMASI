import assert from "node:assert/strict";
import test from "node:test";
import { createSupervisorIncident, listSessionIncidents } from "../src/services/incidentService.js";

function createFakeIncidentPrisma({ assigned = true } = {}) {
  let auditLogged = false;

  const prisma = {
    stationAttempt: {
      findUnique: async () => ({
        id: "att-1",
        stationId: "st-3",
        urutanRotasi: 3,
        station: { id: "st-3", urutan: 3, nama: "Konseling Hipertensi" },
        examParticipant: {
          id: "ep-1",
          user: { id: "u-1", nama: "Nadia Kartika", nomorPeserta: "OSCE-0142" },
          session: { id: "ses-1", examId: "exm-1", nama: "Gelombang 1", status: "BERJALAN" },
        },
      }),
    },
    supervisorAssignment: {
      findUnique: async () => (assigned ? { id: "sa-1", sessionId: "ses-1", userId: "sup-1" } : null),
    },
    $transaction: async (fn) =>
      fn({
        incident: {
          create: async ({ data }) => ({
            id: "inc-101",
            ...data,
            reporter: { id: "sup-1", nama: "apt. Hendra", role: "PENGAWAS" },
          }),
        },
        auditLog: {
          create: async () => {
            auditLogged = true;
            return {};
          },
        },
      }),
  };

  return { prisma, isAuditLogged: () => auditLogged };
}

test("createSupervisorIncident menyimpan insiden dengan waktu server, audit log, dan memancarkan Socket.IO", async () => {
  const { prisma, isAuditLogged } = createFakeIncidentPrisma({ assigned: true });
  const nowMs = Date.parse("2026-12-02T08:15:00.000Z");
  let emittedPayload = null;

  const result = await createSupervisorIncident(
    { id: "sup-1", nama: "apt. Hendra", role: "PENGAWAS" },
    "att-1",
    { catatan: "Koneksi Wi-Fi peserta sempat terputus selama 15 detik." },
    {
      prisma,
      emitter: { emitIncidentCreated: (p) => (emittedPayload = p) },
      nowMs,
    }
  );

  assert.equal(isAuditLogged(), true);
  assert.equal(result.serverTime, "2026-12-02T08:15:00.000Z");
  assert.equal(result.incident.createdAt, "2026-12-02T08:15:00.000Z");
  assert.equal(result.incident.nomorPeserta, "OSCE-0142");
  assert.equal(emittedPayload.sessionId, "ses-1");
  assert.equal(emittedPayload.incidentId, "inc-101");
});

test("createSupervisorIncident menolak catatan terlalu pendek (< 5 karakter) dengan 400", async () => {
  const { prisma } = createFakeIncidentPrisma();
  await assert.rejects(
    () =>
      createSupervisorIncident(
        { id: "sup-1", role: "PENGAWAS" },
        "att-1",
        { catatan: "abc" },
        { prisma }
      ),
    (err) => err.statusCode === 400 && err.code === "INVALID_INCIDENT_PAYLOAD"
  );
});

test("createSupervisorIncident menolak pengawas yang tidak ditugaskan pada sesi tersebut (403)", async () => {
  const { prisma } = createFakeIncidentPrisma({ assigned: false });
  await assert.rejects(
    () =>
      createSupervisorIncident(
        { id: "sup-other", role: "PENGAWAS" },
        "att-1",
        { catatan: "Mencoba mencatat insiden pada sesi orang lain." },
        { prisma }
      ),
    (err) => err.statusCode === 403 && err.code === "SUPERVISOR_NOT_ASSIGNED"
  );
});

test("listSessionIncidents memfilter riwayat insiden berdasarkan participantId dan stationIndex", async () => {
  const fakePrisma = {
    supervisorAssignment: {
      findUnique: async () => ({ id: "sa-1", sessionId: "ses-1", userId: "sup-1" }),
    },
    incident: {
      findMany: async () => [
        {
          id: "inc-2",
          stationAttemptId: "att-2",
          reportedBy: "sup-1",
          catatan: "Modul 3D perlu muat ulang pada station 4",
          createdAt: new Date("2026-12-02T08:30:00.000Z"),
          reporter: { id: "sup-1", nama: "apt. Hendra", role: "PENGAWAS" },
          stationAttempt: {
            stationId: "st-4",
            urutanRotasi: 4,
            station: { id: "st-4", urutan: 4, nama: "Swamedikasi" },
            examParticipant: {
              id: "ep-2",
              user: { id: "u-2", nama: "Rizky", nomorPeserta: "OSCE-0143" },
            },
          },
        },
        {
          id: "inc-1",
          stationAttemptId: "att-1",
          reportedBy: "sup-1",
          catatan: "Koneksi sempat terputus di station 2",
          createdAt: new Date("2026-12-02T08:10:00.000Z"),
          reporter: { id: "sup-1", nama: "apt. Hendra", role: "PENGAWAS" },
          stationAttempt: {
            stationId: "st-2",
            urutanRotasi: 2,
            station: { id: "st-2", urutan: 2, nama: "Pulveres" },
            examParticipant: {
              id: "ep-1",
              user: { id: "u-1", nama: "Nadia", nomorPeserta: "OSCE-0142" },
            },
          },
        },
      ],
    },
  };

  const byParticipant = await listSessionIncidents(
    { id: "sup-1", role: "PENGAWAS" },
    "ses-1",
    { filters: { participantId: "ep-2" }, prisma: fakePrisma }
  );

  assert.equal(byParticipant.totalCount, 2);
  assert.equal(byParticipant.filteredCount, 1);
  assert.equal(byParticipant.incidents[0].id, "inc-2");

  const byStation = await listSessionIncidents(
    { id: "sup-1", role: "PENGAWAS" },
    "ses-1",
    { filters: { stationIndex: "2" }, prisma: fakePrisma }
  );

  assert.equal(byStation.filteredCount, 1);
  assert.equal(byStation.incidents[0].participantId, "ep-1");
});
