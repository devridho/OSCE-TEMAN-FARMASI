import assert from "node:assert/strict";
import test from "node:test";
import {
  getParticipantAttemptDetail,
  getScenarioForParticipant,
} from "../src/services/simulationScenarioService.js";

test("getScenarioForParticipant menolak akses skenario station yang masih berstatus BELUM (403)", async () => {
  const fakePrisma = {
    station: {
      findUnique: async () => ({
        id: "st-4",
        urutan: 4,
        nama: "Swamedikasi",
        deskripsi: "Deskripsi",
        skenarioPath: "/simulations/station-04",
        versiSkenario: "1.0.0",
        isActive: true,
        skenarioConfig: null,
      }),
    },
    stationAttempt: {
      findFirst: async () => ({
        id: "att-4",
        stationId: "st-4",
        status: "BELUM",
        examParticipant: { session: { exam: { durasiStationDetik: 600 } } },
      }),
    },
  };

  await assert.rejects(
    () => getScenarioForParticipant("user-1", "st-4", { prisma: fakePrisma }),
    (err) => err.statusCode === 403 && err.code === "SCENARIO_NOT_YET_UNLOCKED"
  );
});

test("getScenarioForParticipant mengembalikan konfigurasi skenario dan sisa waktu resmi untuk station BERJALAN", async () => {
  const startMs = Date.parse("2026-12-02T08:00:00.000Z");
  const nowMs = Date.parse("2026-12-02T08:02:00.000Z");

  const fakePrisma = {
    station: {
      findUnique: async () => ({
        id: "st-1",
        urutan: 1,
        nama: "Skrining Resep",
        deskripsi: "Skrining resep rawat jalan",
        skenarioPath: "/simulations/station-01",
        versiSkenario: "1.0.0",
        isActive: true,
        skenarioConfig: {
          kodeSkenario: "SCN-01-SKRINING",
          ruangan: "Meja Resep",
          vignette: "Kasus interaksi obat",
          objekInteraktif: [{ id: "obj-resep", nama: "Resep", kategori: "Dokumen" }],
          aksiTersedia: [{ tipeAksi: "PERIKSA_RESEP", label: "Periksa Resep" }],
        },
      }),
    },
    stationAttempt: {
      findFirst: async () => ({
        id: "att-1",
        stationId: "st-1",
        status: "BERJALAN",
        mulaiAt: new Date(startMs),
        examParticipant: { session: { exam: { durasiStationDetik: 600 } } },
      }),
    },
  };

  const result = await getScenarioForParticipant("user-1", "st-1", {
    prisma: fakePrisma,
    nowMs,
  });

  assert.equal(result.attemptId, "att-1");
  assert.equal(result.sisaWaktuDetik, 480);
  assert.equal(result.scenario.kodeSkenario, "SCN-01-SKRINING");
  assert.equal(result.scenario.aksiTersedia.length, 1);
});

test("getParticipantAttemptDetail mengembalikan detail station aktif, skenario, dan log tindakan", async () => {
  const startMs = Date.parse("2026-12-02T08:00:00.000Z");
  const nowMs = Date.parse("2026-12-02T08:01:00.000Z");

  const fakePrisma = {
    stationAttempt: {
      findUnique: async () => ({
        id: "att-1",
        stationId: "st-1",
        urutanRotasi: 1,
        status: "BERJALAN",
        mulaiAt: new Date(startMs),
        selesaiAt: null,
        station: {
          id: "st-1",
          urutan: 1,
          nama: "Skrining Resep",
          deskripsi: "Skrining",
          skenarioPath: "/simulations/station-01",
          versiSkenario: "1.0.0",
          skenarioConfig: null,
        },
        actionLogs: [],
        examParticipant: {
          userId: "user-1",
          user: { id: "user-1", nama: "Nadia", email: "nadia@osce.id", role: "PESERTA", nomorPeserta: "OSCE-1" },
          session: {
            id: "ses-1",
            nama: "Gelombang 1",
            status: "BERJALAN",
            exam: { id: "exm-1", nama: "OSCE 2026", jumlahStation: 10, durasiStationDetik: 600, status: "BERJALAN" },
          },
        },
      }),
    },
  };

  const detail = await getParticipantAttemptDetail("user-1", "att-1", {
    prisma: fakePrisma,
    nowMs,
  });

  assert.equal(detail.attempt.sisaWaktuDetik, 540);
  assert.equal(detail.scenario.stationId, "st-1");
  assert.ok(detail.scenario.aksiTersedia.length > 0);
});
