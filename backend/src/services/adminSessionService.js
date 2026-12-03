import { prisma as defaultPrisma } from "../config/database.js";
import { createHttpError } from "../utils/httpError.js";
import { validateCreateSessionPayload, validateListSessionQuery } from "../validators/sessionValidator.js";
import { getServerClockSnapshot } from "./timerService.js";
import { recordAudit } from "./auditService.js";

/** Status peserta DB -> label kontrak panel admin (BERJALAN ditampilkan sebagai SEDANG_UJIAN). */
const PARTICIPANT_STATUS_OUT = {
  TERDAFTAR: "TERDAFTAR",
  BERJALAN: "SEDANG_UJIAN",
  SELESAI: "SELESAI",
  TIDAK_HADIR: "TIDAK_HADIR",
};

export const SESSION_INCLUDE = {
  exam: { select: { id: true, nama: true, jumlahStation: true, durasiStationDetik: true, status: true } },
  participants: {
    orderBy: [{ nomorRotasiAwal: "asc" }, { createdAt: "asc" }],
    include: { user: { select: { id: true, nama: true, email: true, nomorPeserta: true } } },
  },
  supervisors: {
    orderBy: { createdAt: "asc" },
    include: { user: { select: { id: true, nama: true, email: true, kodePengawas: true } } },
  },
};

const toIso = (value) => (value instanceof Date ? value.toISOString() : value ?? null);

/** Bentuk respons sesi sesuai kontrak frontend Kelola Sesi & Peserta. */
export function serializeSession(session) {
  if (!session) return null;
  return {
    id: session.id,
    examId: session.examId,
    examNama: session.exam?.nama || null,
    namaSesi: session.nama,
    waktuMulai: toIso(session.mulaiAt),
    waktuSelesai: toIso(session.selesaiAt),
    durasiRotasiDetik: session.durasiRotasiDetik ?? session.exam?.durasiStationDetik ?? 600,
    kapasitasMaksimal: session.kapasitas,
    status: session.status,
    dimulaiAt: toIso(session.dimulaiAt),
    diakhiriAt: toIso(session.diakhiriAt),
    dibatalkanAt: toIso(session.dibatalkanAt),
    alasanBatal: session.alasanBatal ?? null,
    participants: (session.participants || []).map((p) => ({
      id: p.id,
      userId: p.userId,
      nomorPeserta: p.user?.nomorPeserta || null,
      nama: p.user?.nama || null,
      email: p.user?.email || null,
      urutanMulaiStation: p.nomorRotasiAwal,
      stationAktifIndex: p.currentStationIndex,
      status: PARTICIPANT_STATUS_OUT[p.status] || p.status,
    })),
    supervisors: (session.supervisors || []).map((s) => ({
      id: s.id,
      userId: s.userId,
      nama: s.user?.nama || null,
      email: s.user?.email || null,
      kodePengawas: s.user?.kodePengawas ?? null,
      assignedAt: toIso(s.createdAt),
    })),
  };
}

function serializeExamOption(exam) {
  return {
    id: exam.id,
    nama: exam.nama,
    jumlahStation: exam.jumlahStation,
    durasiStationDetik: exam.durasiStationDetik,
    status: exam.status,
  };
}

/** Admin yang sedang login, dalam bentuk ringkas untuk respons panel. */
export function serializeAdmin(user) {
  return user ? { id: user.id, nama: user.nama, email: user.email, role: user.role } : null;
}

/**
 * Daftar sesi gelombang untuk panel admin: GET /api/admin/sessions?q=&examId=&status=
 * Mengembalikan pula opsi paket ujian untuk dropdown form "Buat Sesi".
 */
export async function listSessions(user, rawQuery, { prisma = defaultPrisma, nowMs = Date.now() } = {}) {
  const query = validateListSessionQuery(rawQuery);

  const where = {
    ...(query.q ? { nama: { contains: query.q, mode: "insensitive" } } : {}),
    ...(query.examId ? { examId: query.examId } : {}),
    ...(query.status !== "ALL" ? { status: query.status } : {}),
  };

  const [sessions, exams] = await Promise.all([
    prisma.session.findMany({ where, orderBy: [{ mulaiAt: "desc" }], include: SESSION_INCLUDE }),
    prisma.exam.findMany({
      orderBy: [{ createdAt: "desc" }],
      select: { id: true, nama: true, jumlahStation: true, durasiStationDetik: true, status: true },
    }),
  ]);

  return {
    serverTime: getServerClockSnapshot(nowMs).serverTime,
    admin: serializeAdmin(user),
    filters: query,
    exams: exams.map(serializeExamOption),
    sessions: sessions.map(serializeSession),
  };
}

/**
 * Membuat sesi gelombang baru: POST /api/admin/sessions
 *
 * - Paket ujian harus ada dan berstatus SIAP/BERJALAN (DRAFT & SELESAI ditolak 422).
 * - Rentang waktu harus cukup untuk seluruh rotasi (jumlahStation x durasiRotasiDetik).
 * - Nama sesi unik per paket ujian (tanpa membedakan huruf; sesi DIBATALKAN diabaikan) -> 409.
 * - Status awal selalu TERJADWAL; Session + AuditLog disimpan atomik.
 */
export async function createSession(user, rawBody, { prisma = defaultPrisma } = {}) {
  const input = validateCreateSessionPayload(rawBody);

  const exam = await prisma.exam.findUnique({
    where: { id: input.examId },
    select: { id: true, nama: true, jumlahStation: true, durasiStationDetik: true, status: true },
  });
  if (!exam) {
    throw createHttpError(404, "Paket ujian tidak ditemukan.", "EXAM_NOT_FOUND", {
      examId: ["Pilih paket ujian OSCE yang valid."],
    });
  }
  if (exam.status === "DRAFT" || exam.status === "SELESAI") {
    const message =
      exam.status === "DRAFT"
        ? "Paket ujian berstatus Draft belum lengkap stationnya. Ubah menjadi Siap terlebih dahulu."
        : "Paket ujian yang sudah selesai tidak dapat dibuatkan sesi baru.";
    throw createHttpError(422, message, "EXAM_NOT_ELIGIBLE", { examId: [message] });
  }

  const durationSec = Math.floor((input.selesaiAt.getTime() - input.mulaiAt.getTime()) / 1000);
  const neededSec = exam.jumlahStation * input.durasiRotasiDetik;
  if (durationSec < neededSec) {
    const message = `Rentang waktu sesi (${Math.round(durationSec / 60)} mnt) lebih singkat dari total ${exam.jumlahStation} rotasi (${Math.round(neededSec / 60)} mnt).`;
    throw createHttpError(400, message, "INVALID_SESSION_PAYLOAD", { waktuSelesai: [message] });
  }

  const duplicate = await prisma.session.findFirst({
    where: {
      examId: exam.id,
      status: { not: "DIBATALKAN" },
      nama: { equals: input.namaSesi, mode: "insensitive" },
    },
    select: { id: true },
  });
  if (duplicate) {
    const message = "Nama sesi sudah digunakan pada paket ujian yang sama.";
    throw createHttpError(409, message, "SESSION_NAME_TAKEN", { namaSesi: [message] });
  }

  const created = await prisma.$transaction(async (tx) => {
    const session = await tx.session.create({
      data: {
        examId: exam.id,
        nama: input.namaSesi,
        mulaiAt: input.mulaiAt,
        selesaiAt: input.selesaiAt,
        durasiRotasiDetik: input.durasiRotasiDetik,
        kapasitas: input.kapasitasMaksimal,
        status: "TERJADWAL",
        createdBy: user.id,
      },
      include: SESSION_INCLUDE,
    });

    await recordAudit(tx, {
      userId: user.id,
      aksi: "SESSION_CREATED",
      entitas: "Session",
      entitasId: session.id,
      metadata: {
        examId: exam.id,
        nama: session.nama,
        mulaiAt: toIso(session.mulaiAt),
        selesaiAt: toIso(session.selesaiAt),
        kapasitas: session.kapasitas,
        durasiRotasiDetik: session.durasiRotasiDetik,
      },
    });

    return session;
  });

  return { session: serializeSession(created) };
}
