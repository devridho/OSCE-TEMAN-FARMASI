import { prisma as defaultPrisma } from "../config/database.js";
import {
  buildFallbackScenarioConfig,
  DEFAULT_STATIONS_DATA,
} from "../data/defaultStationScenarios.js";
import { createHttpError } from "../utils/httpError.js";
import {
  validateScenarioAssignmentPayload,
  validateStationIdentityPayload,
  validateStationReorderPayload,
} from "../validators/stationValidator.js";
import { resolveStatusAfterStationChange } from "./examReadinessService.js";
import { serializeExam } from "./examService.js";
import { recordAudit } from "./auditService.js";

const LOCKED_EXAM_STATUSES = new Set(["BERJALAN", "SELESAI"]);
const EXAM_INCLUDE = {
  creator: { select: { id: true, nama: true } },
  stations: { orderBy: { urutan: "asc" } },
};

async function loadEditableExam(db, examId) {
  const exam = await db.exam.findUnique({ where: { id: examId }, include: EXAM_INCLUDE });
  if (!exam) {
    throw createHttpError(404, "Paket ujian tidak ditemukan.", "EXAM_NOT_FOUND");
  }
  if (LOCKED_EXAM_STATUSES.has(exam.status)) {
    throw createHttpError(
      409,
      "Station tidak dapat diubah karena ujian sedang berjalan atau telah selesai.",
      "EXAM_LOCKED"
    );
  }
  return exam;
}

function assertUrutanWithinQuota(urutan, maxUrutan) {
  if (urutan > maxUrutan) {
    throw createHttpError(400, `Urutan station harus antara 1 sampai ${maxUrutan}.`, "INVALID_STATION_PAYLOAD", {
      urutan: [`Urutan station harus antara 1 sampai ${maxUrutan}.`],
    });
  }
}

/** Sisipkan id pada posisi urutan (1-based), dibatasi ke panjang daftar. */
function insertAt(ids, id, urutan) {
  const next = ids.filter((item) => item !== id);
  const index = Math.min(Math.max(urutan - 1, 0), next.length);
  next.splice(index, 0, id);
  return next;
}

/**
 * Terapkan urutan 1..N sesuai orderedIds tanpa melanggar unik (examId, urutan):
 * tahap 1 memindahkan ke nilai negatif sementara, tahap 2 menulis urutan final.
 */
export async function applyStationOrder(tx, examId, orderedIds) {
  for (let i = 0; i < orderedIds.length; i += 1) {
    await tx.station.update({ where: { id: orderedIds[i] }, data: { urutan: -(i + 1) } });
  }
  for (let i = 0; i < orderedIds.length; i += 1) {
    await tx.station.update({ where: { id: orderedIds[i] }, data: { urutan: i + 1 } });
  }
}

async function finish(tx, examId, user, aksi, metadata) {
  await recordAudit(tx, { userId: user.id, aksi, entitas: "Exam", entitasId: examId, metadata });
  let exam = await tx.exam.findUnique({ where: { id: examId }, include: EXAM_INCLUDE });

  // Ujian SIAP yang kehilangan kelengkapan akibat perubahan station turun otomatis ke DRAFT.
  const nextStatus = resolveStatusAfterStationChange(exam);
  let statusDemoted = false;
  if (nextStatus !== exam.status) {
    exam = await tx.exam.update({ where: { id: examId }, data: { status: nextStatus }, include: EXAM_INCLUDE });
    await recordAudit(tx, {
      userId: user.id,
      aksi: "EXAM_STATUS_CHANGED",
      entitas: "Exam",
      entitasId: examId,
      metadata: { dari: "SIAP", ke: nextStatus, alasan: "Kelengkapan station tidak lagi terpenuhi." },
    });
    statusDemoted = true;
  }
  return { exam: serializeExam(exam), statusDemoted };
}

/**
 * Tambah station: POST /api/admin/exams/:id/stations
 * Station baru disisipkan pada `urutan`, station lain bergeser; kuota = jumlahStation ujian.
 */
export async function createStation(user, examId, rawBody, { prisma = defaultPrisma } = {}) {
  const input = validateStationIdentityPayload(rawBody);

  return prisma.$transaction(async (tx) => {
    const exam = await loadEditableExam(tx, examId);
    if (exam.stations.length >= exam.jumlahStation) {
      throw createHttpError(
        409,
        `Kuota maksimal ${exam.jumlahStation} station sudah terpenuhi.`,
        "STATION_QUOTA_REACHED"
      );
    }
    assertUrutanWithinQuota(input.urutan, exam.jumlahStation);

    const tempUrutan = -(exam.stations.length + 100);
    const padded = String(input.urutan).padStart(2, "0");
    const created = await tx.station.create({
      data: {
        examId,
        urutan: tempUrutan,
        nama: input.nama,
        deskripsi: input.deskripsi,
        skenarioPath: `/simulations/station-${padded}`,
        versiSkenario: "1.0.0",
        skenarioConfig: buildFallbackScenarioConfig({ urutan: input.urutan, nama: input.nama, deskripsi: input.deskripsi }),
        isActive: input.isActive,
      },
    });

    const orderedIds = insertAt(
      exam.stations.map((st) => st.id),
      created.id,
      input.urutan
    );
    await applyStationOrder(tx, examId, orderedIds);

    const result = await finish(tx, examId, user, "STATION_CREATED", {
      stationId: created.id,
      nama: input.nama,
      urutan: orderedIds.indexOf(created.id) + 1,
    });
    return { ...result, stationId: created.id };
  });
}

/**
 * Ubah identitas/posisi station: PUT /api/admin/exams/:id/stations/:stationId
 */
export async function updateStation(user, examId, stationId, rawBody, { prisma = defaultPrisma } = {}) {
  const input = validateStationIdentityPayload(rawBody);

  return prisma.$transaction(async (tx) => {
    const exam = await loadEditableExam(tx, examId);
    const current = exam.stations.find((st) => st.id === stationId);
    if (!current) {
      throw createHttpError(404, "Station yang akan disunting tidak ditemukan.", "STATION_NOT_FOUND");
    }
    assertUrutanWithinQuota(input.urutan, Math.max(exam.stations.length, 1));

    await tx.station.update({
      where: { id: stationId },
      data: { nama: input.nama, deskripsi: input.deskripsi, isActive: input.isActive },
    });

    const orderedIds = insertAt(
      exam.stations.map((st) => st.id),
      stationId,
      input.urutan
    );
    if (orderedIds.some((id, idx) => exam.stations[idx]?.id !== id)) {
      await applyStationOrder(tx, examId, orderedIds);
    }

    return finish(tx, examId, user, "STATION_UPDATED", {
      stationId,
      nama: input.nama,
      urutanLama: current.urutan,
      urutanBaru: orderedIds.indexOf(stationId) + 1,
    });
  });
}

/**
 * Hapus station: DELETE /api/admin/exams/:id/stations/:stationId
 * Ditolak bila station sudah memiliki pengerjaan peserta; urutan sisanya dirapikan 1..N.
 */
export async function deleteStation(user, examId, stationId, { prisma = defaultPrisma } = {}) {
  return prisma.$transaction(async (tx) => {
    const exam = await loadEditableExam(tx, examId);
    const current = exam.stations.find((st) => st.id === stationId);
    if (!current) {
      throw createHttpError(404, "Station tidak ditemukan.", "STATION_NOT_FOUND");
    }

    const attemptCount = await tx.stationAttempt.count({ where: { stationId } });
    if (attemptCount > 0) {
      throw createHttpError(
        409,
        "Station sudah memiliki pengerjaan peserta sehingga tidak dapat dihapus. Nonaktifkan saja.",
        "STATION_IN_USE"
      );
    }

    await tx.station.delete({ where: { id: stationId } });
    const remainingIds = exam.stations.filter((st) => st.id !== stationId).map((st) => st.id);
    await applyStationOrder(tx, examId, remainingIds);

    return finish(tx, examId, user, "STATION_DELETED", { stationId, nama: current.nama });
  });
}

/** Katalog skenario bawaan (preset Godot) untuk pilihan penetapan di panel admin. */
export function listScenarioLibrary() {
  return {
    scenarios: DEFAULT_STATIONS_DATA.map((st) => {
      const config = st.skenarioConfig || buildFallbackScenarioConfig(st);
      return {
        kodeSkenario: config.kodeSkenario,
        judul: st.nama,
        skenarioPath: st.skenarioPath,
        versiSkenario: st.versiSkenario || "1.0.0",
        webExportUrl: config.webExportUrl,
        ruangan: config.ruangan || null,
        jumlahObjek: Array.isArray(config.objekInteraktif) ? config.objekInteraktif.length : 0,
        ringkasan: config.vignette || st.deskripsi,
      };
    }),
  };
}

/**
 * Susun skenarioConfig untuk penetapan: preset bawaan dipakai utuh bila path cocok;
 * path kustom mempertahankan detail interaktif lama namun memperbarui kode & URL ekspor web.
 */
export function buildAssignedScenarioConfig(station, skenarioPath) {
  const preset = DEFAULT_STATIONS_DATA.find((st) => st.skenarioPath === skenarioPath);
  if (preset) {
    return { config: preset.skenarioConfig || buildFallbackScenarioConfig(preset), isPreset: true };
  }
  const existing =
    station.skenarioConfig && typeof station.skenarioConfig === "object"
      ? station.skenarioConfig
      : buildFallbackScenarioConfig(station);
  const webExportUrl = /^https:\/\//.test(skenarioPath)
    ? skenarioPath
    : `${skenarioPath.replace(/\/+$/, "")}/index.html`;
  return { config: { ...existing, kodeSkenario: "SCN-CUSTOM", webExportUrl }, isPreset: false };
}

/**
 * Tetapkan skenario 3D station: PUT /api/admin/exams/:id/stations/:stationId/scenario
 * Body { skenarioPath, versiSkenario }. Ditolak saat ujian BERJALAN/SELESAI.
 */
export async function assignStationScenario(user, examId, stationId, rawBody, { prisma = defaultPrisma } = {}) {
  const input = validateScenarioAssignmentPayload(rawBody);

  return prisma.$transaction(async (tx) => {
    const exam = await loadEditableExam(tx, examId);
    const station = exam.stations.find((st) => st.id === stationId);
    if (!station) {
      throw createHttpError(404, "Station tidak ditemukan.", "STATION_NOT_FOUND");
    }

    const { config, isPreset } = buildAssignedScenarioConfig(station, input.skenarioPath);
    await tx.station.update({
      where: { id: stationId },
      data: {
        skenarioPath: input.skenarioPath,
        versiSkenario: input.versiSkenario,
        skenarioConfig: config,
      },
    });

    return finish(tx, examId, user, "STATION_SCENARIO_ASSIGNED", {
      stationId,
      skenarioPathLama: station.skenarioPath,
      skenarioPath: input.skenarioPath,
      versiSkenario: input.versiSkenario,
      kodeSkenario: config.kodeSkenario,
      isPreset,
    });
  });
}

/**
 * Atur urutan station: PATCH /api/admin/exams/:id/stations/order
 * Body { orderedIds } (urutan penuh) atau { stationId, direction: 'up'|'down' } (geser satu langkah).
 */
export async function reorderStations(user, examId, rawBody, { prisma = defaultPrisma } = {}) {
  const input = validateStationReorderPayload(rawBody);

  return prisma.$transaction(async (tx) => {
    const exam = await loadEditableExam(tx, examId);
    const currentIds = exam.stations.map((st) => st.id);
    let orderedIds;

    if (input.orderedIds) {
      const unique = new Set(input.orderedIds);
      const sameSet =
        unique.size === input.orderedIds.length &&
        input.orderedIds.length === currentIds.length &&
        currentIds.every((id) => unique.has(id));
      if (!sameSet) {
        throw createHttpError(
          400,
          "orderedIds harus memuat seluruh station ujian ini tepat satu kali.",
          "INVALID_STATION_ORDER"
        );
      }
      orderedIds = input.orderedIds;
    } else {
      const index = currentIds.indexOf(input.stationId);
      if (index === -1) {
        throw createHttpError(404, "Station tidak ditemukan.", "STATION_NOT_FOUND");
      }
      const swapIndex = input.direction === "up" ? index - 1 : index + 1;
      if (swapIndex < 0 || swapIndex >= currentIds.length) {
        throw createHttpError(
          400,
          "Station sudah berada di posisi paling ujung.",
          "INVALID_STATION_ORDER"
        );
      }
      orderedIds = [...currentIds];
      [orderedIds[index], orderedIds[swapIndex]] = [orderedIds[swapIndex], orderedIds[index]];
    }

    await applyStationOrder(tx, examId, orderedIds);
    return finish(tx, examId, user, "STATION_REORDERED", { orderedIds });
  });
}
