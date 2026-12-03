import { prisma as defaultPrisma } from "../config/database.js";
import { buildTemplateStations } from "../data/defaultStationScenarios.js";
import { createHttpError } from "../utils/httpError.js";
import {
  validateCreateExamPayload,
  validateExamStatusPayload,
  validateListExamQuery,
} from "../validators/examValidator.js";
import { evaluateExamReadiness } from "./examReadinessService.js";
import { getServerClockSnapshot } from "./timerService.js";
import { recordAudit } from "./auditService.js";

/** Bentuk respons ujian untuk panel admin (tanggal sebagai YYYY-MM-DD). */
export function serializeExam(exam) {
  if (!exam) return null;
  const tanggal =
    exam.tanggal instanceof Date ? exam.tanggal.toISOString().slice(0, 10) : String(exam.tanggal || "");
  return {
    id: exam.id,
    nama: exam.nama,
    tanggal,
    jumlahStation: exam.jumlahStation,
    durasiStationDetik: exam.durasiStationDetik,
    status: exam.status,
    createdBy: exam.creator?.nama || exam.createdBy,
    createdAt: exam.createdAt instanceof Date ? exam.createdAt.toISOString() : exam.createdAt,
    stations: (exam.stations || [])
      .slice()
      .sort((a, b) => a.urutan - b.urutan)
      .map((st) => {
        const config = st.skenarioConfig && typeof st.skenarioConfig === "object" ? st.skenarioConfig : {};
        return {
          id: st.id,
          examId: st.examId,
          urutan: st.urutan,
          nama: st.nama,
          deskripsi: st.deskripsi,
          skenarioPath: st.skenarioPath,
          versiSkenario: st.versiSkenario,
          kodeSkenario: config.kodeSkenario || null,
          webExportUrl: config.webExportUrl || null,
          isActive: st.isActive,
        };
      }),
    readiness: evaluateExamReadiness(exam),
  };
}

export { buildTemplateStations };

/**
 * Daftar paket ujian untuk panel admin: GET /api/admin/exams?q=&status=
 *
 * - Pencarian nama ujian (contains, tanpa membedakan huruf besar/kecil).
 * - Filter status opsional; urut terbaru dibuat lebih dulu.
 * - Menyertakan station berurutan agar panel dapat menghitung kelengkapan.
 */
export async function listExams(user, rawQuery, { prisma = defaultPrisma, nowMs = Date.now() } = {}) {
  const query = validateListExamQuery(rawQuery);

  const where = {
    ...(query.q ? { nama: { contains: query.q, mode: "insensitive" } } : {}),
    ...(query.status !== "ALL" ? { status: query.status } : {}),
  };

  const exams = await prisma.exam.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    include: {
      creator: { select: { id: true, nama: true } },
      stations: { orderBy: { urutan: "asc" } },
    },
  });

  return {
    serverTime: getServerClockSnapshot(nowMs).serverTime,
    admin: user ? { id: user.id, nama: user.nama, email: user.email, role: user.role } : null,
    filters: query,
    exams: exams.map(serializeExam),
  };
}

/**
 * Membuat paket ujian baru: POST /api/admin/exams
 *
 * - Validasi Zod (nama 5–120, tanggal YYYY-MM-DD, jumlahStation 1–20, durasi 60–3600 detik).
 * - Menolak nama ujian duplikat (tanpa membedakan huruf besar/kecil) dengan 409.
 * - Status awal selalu DRAFT; station dapat diisi otomatis dari template bila diminta.
 * - Menyimpan Exam + AuditLog secara atomik.
 */
export async function createExam(user, rawBody, { prisma = defaultPrisma } = {}) {
  const input = validateCreateExamPayload(rawBody);

  const duplicate = await prisma.exam.findFirst({
    where: { nama: { equals: input.nama, mode: "insensitive" } },
    select: { id: true },
  });
  if (duplicate) {
    throw createHttpError(409, "Nama ujian sudah terdaftar pada daftar paket ujian.", "EXAM_NAME_TAKEN", {
      nama: ["Nama ujian sudah terdaftar pada daftar paket ujian."],
    });
  }

  const created = await prisma.$transaction(async (tx) => {
    const exam = await tx.exam.create({
      data: {
        nama: input.nama,
        tanggal: new Date(`${input.tanggal}T00:00:00.000Z`),
        jumlahStation: input.jumlahStation,
        durasiStationDetik: input.durasiStationDetik,
        status: "DRAFT",
        createdBy: user.id,
        ...(input.autoPopulateStations
          ? { stations: { create: buildTemplateStations(input.jumlahStation) } }
          : {}),
      },
      include: {
        creator: { select: { id: true, nama: true } },
        stations: { orderBy: { urutan: "asc" } },
      },
    });

    await recordAudit(tx, {
      userId: user.id,
      aksi: "EXAM_CREATED",
      entitas: "Exam",
      entitasId: exam.id,
      metadata: {
        nama: exam.nama,
        jumlahStation: exam.jumlahStation,
        durasiStationDetik: exam.durasiStationDetik,
        autoPopulateStations: input.autoPopulateStations,
      },
    });

    return exam;
  });

  return { exam: serializeExam(created) };
}

/**
 * Ubah status kesiapan ujian: PATCH /api/admin/exams/:id/status  { status: 'SIAP' | 'DRAFT' }
 *
 * - DRAFT -> SIAP hanya bila evaluateExamReadiness().isReady (422 + daftar syarat bila belum).
 * - SIAP -> DRAFT ditolak bila ada sesi yang sedang BERJALAN.
 * - Ujian BERJALAN/SELESAI tidak dapat diubah lewat endpoint ini (409).
 */
export async function updateExamStatus(user, examId, rawBody, { prisma = defaultPrisma } = {}) {
  const input = validateExamStatusPayload(rawBody);

  return prisma.$transaction(async (tx) => {
    const exam = await tx.exam.findUnique({
      where: { id: examId },
      include: {
        creator: { select: { id: true, nama: true } },
        stations: { orderBy: { urutan: "asc" } },
      },
    });
    if (!exam) {
      throw createHttpError(404, "Paket ujian tidak ditemukan.", "EXAM_NOT_FOUND");
    }
    if (exam.status === "BERJALAN" || exam.status === "SELESAI") {
      throw createHttpError(
        409,
        "Status ujian yang sedang berjalan atau selesai tidak dapat diubah.",
        "EXAM_LOCKED"
      );
    }
    if (exam.status === input.status) {
      return { exam: serializeExam(exam), changed: false };
    }

    if (input.status === "SIAP") {
      const readiness = evaluateExamReadiness(exam);
      if (!readiness.isReady) {
        throw createHttpError(
          422,
          `Ujian belum memenuhi syarat Siap (${readiness.configuredCount}/${readiness.targetCount} station).`,
          "EXAM_NOT_READY",
          { checks: readiness.checks.filter((check) => !check.passed) }
        );
      }
    } else {
      const runningSessions = await tx.session.count({ where: { examId, status: "BERJALAN" } });
      if (runningSessions > 0) {
        throw createHttpError(
          409,
          "Ujian memiliki sesi yang sedang berjalan sehingga tidak dapat dikembalikan ke Draft.",
          "EXAM_HAS_RUNNING_SESSION"
        );
      }
    }

    const updated = await tx.exam.update({
      where: { id: examId },
      data: { status: input.status },
      include: {
        creator: { select: { id: true, nama: true } },
        stations: { orderBy: { urutan: "asc" } },
      },
    });

    await recordAudit(tx, {
      userId: user.id,
      aksi: "EXAM_STATUS_CHANGED",
      entitas: "Exam",
      entitasId: examId,
      metadata: { dari: exam.status, ke: input.status },
    });

    return { exam: serializeExam(updated), changed: true };
  });
}
