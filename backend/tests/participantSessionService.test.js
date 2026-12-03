import assert from "node:assert/strict";
import test from "node:test";
import {
  checkParticipantActiveEnrollment,
  formatParticipantPollingStatus,
  formatParticipantSessionPayload,
  formatScheduleAndWaitPayload,
  getParticipantAttemptTime,
} from "../src/services/participantSessionService.js";

test("formatParticipantSessionPayload mengembalikan session null saat peserta belum terdaftar", () => {
  const payload = formatParticipantSessionPayload({
    user: {
      id: "u-1",
      nama: "Nadia",
      email: "nadia@osce.id",
      role: "PESERTA",
      nomorPeserta: "OSCE-001",
      isActive: true,
    },
    participation: null,
    nowMs: Date.parse("2026-12-02T08:00:00.000Z"),
  });

  assert.equal(payload.session, null);
  assert.equal(payload.activeAttempt, null);
  assert.deepEqual(payload.attempts, []);
  assert.equal(payload.user.nomorPeserta, "OSCE-001");
});

test("formatParticipantSessionPayload menghitung sisa waktu resmi untuk station aktif", () => {
  const startMs = Date.parse("2026-12-02T08:00:00.000Z");
  const nowMs = Date.parse("2026-12-02T08:02:30.000Z"); // 150 detik berlalu

  const payload = formatParticipantSessionPayload({
    user: {
      id: "u-1",
      nama: "Nadia",
      email: "nadia@osce.id",
      role: "PESERTA",
      nomorPeserta: "OSCE-001",
      isActive: true,
    },
    participation: {
      id: "ep-1",
      sessionId: "ses-1",
      userId: "u-1",
      nomorRotasiAwal: 1,
      currentStationIndex: 1,
      status: "BERJALAN",
      startedAt: new Date(startMs),
      finishedAt: null,
      session: {
        id: "ses-1",
        examId: "exm-1",
        nama: "Gelombang 1",
        mulaiAt: new Date(startMs),
        selesaiAt: new Date(startMs + 6000_000),
        status: "BERJALAN",
        kapasitas: 500,
        exam: {
          id: "exm-1",
          nama: "OSCE 2026",
          tanggal: new Date("2026-12-02"),
          jumlahStation: 10,
          durasiStationDetik: 600,
          status: "BERJALAN",
        },
      },
      stationAttempts: [
        {
          id: "att-1",
          stationId: "st-1",
          urutanRotasi: 1,
          mulaiAt: new Date(startMs),
          selesaiAt: null,
          status: "BERJALAN",
          sisaWaktuDetik: 600,
          station: {
            id: "st-1",
            urutan: 1,
            nama: "Skrining Resep",
            deskripsi: "Cek kelengkapan resep",
            skenarioPath: "/simulations/station-01",
            versiSkenario: "1.0.0",
          },
        },
      ],
    },
    nowMs,
  });

  assert.equal(payload.activeAttempt.id, "att-1");
  assert.equal(payload.activeAttempt.sisaWaktuDetik, 450);
  assert.equal(payload.activeAttempt.status, "BERJALAN");
});

test("getParticipantAttemptTime menolak akses attempt milik peserta lain (403)", async () => {
  const fakePrisma = {
    stationAttempt: {
      findUnique: async () => ({
        id: "att-99",
        stationId: "st-1",
        urutanRotasi: 1,
        status: "BERJALAN",
        mulaiAt: new Date(),
        examParticipant: {
          userId: "owner-user",
          session: { exam: { durasiStationDetik: 600 } },
        },
      }),
    },
  };

  await assert.rejects(
    () => getParticipantAttemptTime("other-user", "att-99", { prisma: fakePrisma }),
    (err) => err.statusCode === 403 && err.code === "FORBIDDEN_ATTEMPT"
  );
});

test("formatScheduleAndWaitPayload menghitung waitSeconds dan station pertama untuk sesi TERJADWAL", () => {
  const nowMs = Date.parse("2026-12-02T07:45:00.000Z");
  const startMs = Date.parse("2026-12-02T08:00:00.000Z");

  const activePayload = formatParticipantSessionPayload({
    user: {
      id: "u-1",
      nama: "Nadia",
      email: "nadia@osce.id",
      role: "PESERTA",
      nomorPeserta: "OSCE-001",
      isActive: true,
    },
    participation: {
      id: "ep-1",
      sessionId: "ses-1",
      userId: "u-1",
      nomorRotasiAwal: 3,
      currentStationIndex: 0,
      status: "TERDAFTAR",
      startedAt: null,
      finishedAt: null,
      session: {
        id: "ses-1",
        examId: "exm-1",
        nama: "Gelombang 1",
        mulaiAt: new Date(startMs),
        selesaiAt: new Date(startMs + 6000_000),
        status: "TERJADWAL",
        kapasitas: 500,
        exam: {
          id: "exm-1",
          nama: "OSCE 2026",
          tanggal: new Date("2026-12-02"),
          jumlahStation: 10,
          durasiStationDetik: 600,
          status: "SIAP",
        },
      },
      stationAttempts: [
        {
          id: "att-1",
          stationId: "st-3",
          urutanRotasi: 1,
          mulaiAt: null,
          selesaiAt: null,
          status: "BELUM",
          sisaWaktuDetik: 600,
          station: {
            id: "st-3",
            urutan: 3,
            nama: "Konseling Hipertensi",
            deskripsi: "Konseling obat",
            skenarioPath: "/simulations/station-03",
            versiSkenario: "1.0.0",
          },
        },
      ],
    },
    nowMs,
  });

  const schedulePayload = formatScheduleAndWaitPayload(activePayload, nowMs);
  assert.equal(schedulePayload.hasRegisteredSession, true);
  assert.equal(schedulePayload.sessionState, "WAITING");
  assert.equal(schedulePayload.waitSeconds, 900);
  assert.equal(schedulePayload.firstStation.namaStation, "Konseling Hipertensi");
});

test("checkParticipantActiveEnrollment mengembalikan NOT_ENROLLED jika peserta belum terdaftar", async () => {
  const fakePrisma = {
    user: {
      findUnique: async () => ({
        id: "u-2",
        nama: "Budi",
        email: "budi@osce.id",
        role: "PESERTA",
        nomorPeserta: "OSCE-002",
        isActive: true,
      }),
    },
    examParticipant: {
      findMany: async () => [],
    },
  };

  const result = await checkParticipantActiveEnrollment("u-2", { prisma: fakePrisma });
  assert.equal(result.isRegistered, false);
  assert.equal(result.reasonCode, "NOT_ENROLLED");
  assert.equal(result.enrollment, null);
});

test("checkParticipantActiveEnrollment mengembalikan MARKED_ABSENT jika semua partisipasi TIDAK_HADIR", async () => {
  const fakePrisma = {
    user: {
      findUnique: async () => ({
        id: "u-3",
        nama: "Citra",
        email: "citra@osce.id",
        role: "PESERTA",
        nomorPeserta: "OSCE-003",
        isActive: true,
      }),
    },
    examParticipant: {
      findMany: async () => [
        {
          id: "ep-3",
          status: "TIDAK_HADIR",
          nomorRotasiAwal: 1,
          session: {
            id: "ses-1",
            nama: "Gelombang 1",
            status: "BERJALAN",
            mulaiAt: new Date(),
            selesaiAt: new Date(),
            exam: { id: "exm-1", nama: "OSCE 2026" },
          },
        },
      ],
    },
  };

  const result = await checkParticipantActiveEnrollment("u-3", { prisma: fakePrisma });
  assert.equal(result.isRegistered, false);
  assert.equal(result.reasonCode, "MARKED_ABSENT");
});

test("formatParticipantPollingStatus mempercepat interval polling menjadi 3000ms saat sisa waktu <= 30 detik", () => {
  const nowMs = Date.parse("2026-12-02T08:09:40.000Z");
  const poll = formatParticipantPollingStatus(
    {
      session: { id: "ses-1", status: "BERJALAN" },
      exam: { jumlahStation: 10 },
      participant: { status: "BERJALAN", currentStationIndex: 1 },
      waitSeconds: 0,
      activeAttempt: {
        id: "att-1",
        stationId: "st-1",
        urutanRotasi: 1,
        status: "BERJALAN",
        sisaWaktuDetik: 20,
        isExpired: false,
        endsAt: "2026-12-02T08:10:00.000Z",
      },
      attempts: [{ status: "BERJALAN" }],
    },
    nowMs
  );

  assert.equal(poll.hasSession, true);
  assert.equal(poll.recommendedPollIntervalMs, 3000);
  assert.equal(poll.activeAttempt.sisaWaktuDetik, 20);
});

test("getParticipantAttemptTime mengembalikan totalExamRemainingSeconds dan mengunci attempt bila waktu habis", async () => {
  const startMs = Date.parse("2026-12-02T08:00:00.000Z");
  const nowMs = Date.parse("2026-12-02T08:10:02.000Z");
  let lockedInDb = false;

  const fakePrisma = {
    stationAttempt: {
      findUnique: async () => ({
        id: "att-3",
        stationId: "st-3",
        urutanRotasi: 3,
        status: "BERJALAN",
        mulaiAt: new Date(startMs),
        examParticipant: {
          userId: "user-1",
          sessionId: "ses-1",
          session: { durasiRotasiDetik: null, exam: { jumlahStation: 10, durasiStationDetik: 600 } },
        },
      }),
      update: async ({ data }) => {
        if (data.status === "TERKUNCI") lockedInDb = true;
        return { id: "att-3", ...data };
      },
    },
  };

  const res = await getParticipantAttemptTime("user-1", "att-3", {
    prisma: fakePrisma,
    emitter: { emitStationLocked: () => {} },
    nowMs,
  });

  assert.equal(lockedInDb, true);
  assert.equal(res.status, "TERKUNCI");
  assert.equal(res.isExpired, true);
  assert.equal(res.shouldRotate, true);
  assert.equal(res.totalExamRemainingSeconds, 7 * 600);
  assert.equal(res.recommendedPollIntervalMs, 3000);
});
