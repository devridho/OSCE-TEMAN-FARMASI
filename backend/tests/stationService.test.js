import assert from "node:assert/strict";
import test from "node:test";
import {
  assignStationScenario,
  createStation,
  deleteStation,
  listScenarioLibrary,
  reorderStations,
  updateStation,
} from "../src/services/stationService.js";

const ADMIN = { id: "adm-1", role: "ADMIN", nama: "Administrator OSCE" };

/** Fake Prisma in-memory yang menegakkan unik (examId, urutan) seperti PostgreSQL. */
function createFakeStationDb({ status = "DRAFT", jumlahStation = 4, stationCount = 3, attempts = {} } = {}) {
  const exam = {
    id: "exm-1",
    nama: "Ujian Uji",
    tanggal: new Date("2026-12-20T00:00:00.000Z"),
    jumlahStation,
    durasiStationDetik: 600,
    status,
    createdBy: "adm-1",
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
  };
  let stations = Array.from({ length: stationCount }, (_, i) => ({
    id: `st-${i + 1}`,
    examId: "exm-1",
    urutan: i + 1,
    nama: `Station ${i + 1}`,
    deskripsi: "Deskripsi station uji",
    skenarioPath: `/simulations/station-0${i + 1}`,
    versiSkenario: "1.0.0",
    skenarioConfig: null,
    isActive: true,
  }));
  const audits = [];
  let seq = 100;

  const assertUnique = (id, urutan) => {
    if (stations.some((st) => st.id !== id && st.urutan === urutan)) {
      throw new Error(`Unique constraint failed on (examId, urutan=${urutan})`);
    }
  };

  const db = {
    exam: {
      findUnique: async ({ where }) =>
        where.id === exam.id
          ? {
              ...exam,
              creator: { id: "adm-1", nama: "Administrator OSCE" },
              stations: [...stations].sort((a, b) => a.urutan - b.urutan).map((s) => ({ ...s })),
            }
          : null,
      update: async ({ data }) => {
        Object.assign(exam, data);
        return db.exam.findUnique({ where: { id: exam.id } });
      },
    },
    station: {
      create: async ({ data }) => {
        assertUnique(null, data.urutan);
        const row = { id: `st-new-${(seq += 1)}`, ...data };
        stations.push(row);
        return { ...row };
      },
      update: async ({ where, data }) => {
        if (data.urutan !== undefined) assertUnique(where.id, data.urutan);
        stations = stations.map((st) => (st.id === where.id ? { ...st, ...data } : st));
        return stations.find((st) => st.id === where.id);
      },
      delete: async ({ where }) => {
        stations = stations.filter((st) => st.id !== where.id);
        return {};
      },
    },
    stationAttempt: {
      count: async ({ where }) => attempts[where.stationId] || 0,
    },
    auditLog: {
      create: async ({ data }) => {
        audits.push(data);
        return {};
      },
    },
  };
  db.$transaction = async (fn) => fn(db);
  return { prisma: db, audits, getStations: () => [...stations].sort((a, b) => a.urutan - b.urutan) };
}

test("createStation menyisipkan station pada urutan 1 dan menggeser station lain", async () => {
  const { prisma, audits, getStations } = createFakeStationDb();
  const result = await createStation(
    ADMIN,
    "exm-1",
    { urutan: 1, nama: "Station Baru", deskripsi: "Deskripsi kompetensi baru" },
    { prisma }
  );

  const order = getStations().map((s) => `${s.urutan}:${s.nama}`);
  assert.deepEqual(order, ["1:Station Baru", "2:Station 1", "3:Station 2", "4:Station 3"]);
  assert.equal(result.exam.stations.length, 4);
  assert.equal(result.exam.stations[0].skenarioPath, "/simulations/station-01");
  assert.ok(result.exam.stations[0].kodeSkenario);
  assert.equal(audits[0].aksi, "STATION_CREATED");
});

test("createStation menolak bila kuota penuh atau urutan melebihi jumlahStation", async () => {
  const full = createFakeStationDb({ jumlahStation: 3, stationCount: 3 });
  await assert.rejects(
    () => createStation(ADMIN, "exm-1", { urutan: 1, nama: "Lebih", deskripsi: "Deskripsi lebih kuota" }, { prisma: full.prisma }),
    (err) => err.statusCode === 409 && err.code === "STATION_QUOTA_REACHED"
  );

  const roomy = createFakeStationDb({ jumlahStation: 4, stationCount: 1 });
  await assert.rejects(
    () => createStation(ADMIN, "exm-1", { urutan: 9, nama: "Jauh", deskripsi: "Deskripsi urutan jauh" }, { prisma: roomy.prisma }),
    (err) => err.statusCode === 400 && Array.isArray(err.details.urutan)
  );
});

test("updateStation memindahkan station ke posisi baru dan memperbarui identitas", async () => {
  const { prisma, getStations } = createFakeStationDb();
  await updateStation(
    ADMIN,
    "exm-1",
    "st-3",
    { urutan: 1, nama: "Station Tiga Baru", deskripsi: "Deskripsi kompetensi diperbarui", isActive: false },
    { prisma }
  );
  const list = getStations();
  assert.deepEqual(list.map((s) => s.id), ["st-3", "st-1", "st-2"]);
  assert.equal(list[0].nama, "Station Tiga Baru");
  assert.equal(list[0].isActive, false);
});

test("reorderStations mendukung orderedIds penuh dan geser satu langkah", async () => {
  const { prisma, getStations } = createFakeStationDb();
  await reorderStations(ADMIN, "exm-1", { orderedIds: ["st-2", "st-3", "st-1"] }, { prisma });
  assert.deepEqual(getStations().map((s) => s.id), ["st-2", "st-3", "st-1"]);

  await reorderStations(ADMIN, "exm-1", { stationId: "st-1", direction: "up" }, { prisma });
  assert.deepEqual(getStations().map((s) => s.id), ["st-2", "st-1", "st-3"]);
  assert.deepEqual(getStations().map((s) => s.urutan), [1, 2, 3]);

  await assert.rejects(
    () => reorderStations(ADMIN, "exm-1", { orderedIds: ["st-1", "st-1", "st-2"] }, { prisma }),
    (err) => err.statusCode === 400 && err.code === "INVALID_STATION_ORDER"
  );
  await assert.rejects(
    () => reorderStations(ADMIN, "exm-1", { stationId: "st-2", direction: "up" }, { prisma }),
    (err) => err.statusCode === 400
  );
});

test("deleteStation merapikan urutan dan menolak station yang sudah dikerjakan", async () => {
  const { prisma, getStations } = createFakeStationDb({ attempts: { "st-1": 2 } });
  await deleteStation(ADMIN, "exm-1", "st-2", { prisma });
  assert.deepEqual(getStations().map((s) => `${s.urutan}:${s.id}`), ["1:st-1", "2:st-3"]);

  await assert.rejects(
    () => deleteStation(ADMIN, "exm-1", "st-1", { prisma }),
    (err) => err.statusCode === 409 && err.code === "STATION_IN_USE"
  );
});

test("perubahan station ditolak saat ujian BERJALAN dan 404 bila ujian tidak ada", async () => {
  const { prisma } = createFakeStationDb({ status: "BERJALAN" });
  await assert.rejects(
    () => reorderStations(ADMIN, "exm-1", { stationId: "st-2", direction: "up" }, { prisma }),
    (err) => err.statusCode === 409 && err.code === "EXAM_LOCKED"
  );
  await assert.rejects(
    () => deleteStation(ADMIN, "exm-x", "st-1", { prisma }),
    (err) => err.statusCode === 404 && err.code === "EXAM_NOT_FOUND"
  );
});

test("assignStationScenario memakai preset bawaan bila path cocok dan mencatat audit", async () => {
  const { prisma, audits, getStations } = createFakeStationDb();
  const result = await assignStationScenario(
    ADMIN,
    "exm-1",
    "st-2",
    { skenarioPath: "/simulations/station-03", versiSkenario: "1.2.0" },
    { prisma }
  );
  const st2 = getStations().find((s) => s.id === "st-2");
  assert.equal(st2.skenarioPath, "/simulations/station-03");
  assert.equal(st2.versiSkenario, "1.2.0");
  assert.equal(st2.skenarioConfig.kodeSkenario, "SCN-03-KONSELING-HT");
  assert.equal(result.exam.stations[1].kodeSkenario, "SCN-03-KONSELING-HT");
  assert.equal(audits[0].aksi, "STATION_SCENARIO_ASSIGNED");
  assert.equal(audits[0].metadata.isPreset, true);
});

test("assignStationScenario path kustom menghasilkan SCN-CUSTOM dan URL ekspor web", async () => {
  const { prisma, getStations } = createFakeStationDb();
  await assignStationScenario(
    ADMIN,
    "exm-1",
    "st-1",
    { skenarioPath: "/simulations/custom/apotek-rs/", versiSkenario: "2.0.1" },
    { prisma }
  );
  const st1 = getStations().find((s) => s.id === "st-1");
  assert.equal(st1.skenarioConfig.kodeSkenario, "SCN-CUSTOM");
  assert.equal(st1.skenarioConfig.webExportUrl, "/simulations/custom/apotek-rs/index.html");
  assert.ok(Array.isArray(st1.skenarioConfig.aksiTersedia));
});

test("assignStationScenario menolak path/versi tidak valid, station hilang, dan ujian terkunci", async () => {
  const { prisma } = createFakeStationDb();
  await assert.rejects(
    () => assignStationScenario(ADMIN, "exm-1", "st-1", { skenarioPath: "javascript:alert(1)", versiSkenario: "1.0" }, { prisma }),
    (err) =>
      err.statusCode === 400 &&
      err.code === "INVALID_SCENARIO_PAYLOAD" &&
      Array.isArray(err.details.skenarioPath) &&
      Array.isArray(err.details.versiSkenario)
  );
  await assert.rejects(
    () => assignStationScenario(ADMIN, "exm-1", "st-x", { skenarioPath: "/simulations/station-01", versiSkenario: "1.0.0" }, { prisma }),
    (err) => err.statusCode === 404 && err.code === "STATION_NOT_FOUND"
  );

  const locked = createFakeStationDb({ status: "SELESAI" });
  await assert.rejects(
    () => assignStationScenario(ADMIN, "exm-1", "st-1", { skenarioPath: "/simulations/station-01", versiSkenario: "1.0.0" }, { prisma: locked.prisma }),
    (err) => err.statusCode === 409 && err.code === "EXAM_LOCKED"
  );
});

test("listScenarioLibrary mengembalikan 10 preset skenario dengan kode unik", () => {
  const { scenarios } = listScenarioLibrary();
  assert.equal(scenarios.length, 10);
  assert.equal(new Set(scenarios.map((s) => s.kodeSkenario)).size, 10);
  assert.ok(scenarios.every((s) => s.skenarioPath.startsWith("/simulations/")));
});

test("menghapus station dari ujian SIAP yang lengkap menurunkan status ke DRAFT", async () => {
  const { prisma, audits } = createFakeStationDb({ status: "SIAP", jumlahStation: 3, stationCount: 3 });
  const result = await deleteStation(ADMIN, "exm-1", "st-3", { prisma });
  assert.equal(result.exam.status, "DRAFT");
  assert.equal(result.statusDemoted, true);
  assert.equal(result.exam.readiness.isReady, false);
  assert.ok(audits.some((a) => a.aksi === "EXAM_STATUS_CHANGED" && a.metadata.ke === "DRAFT"));
});
