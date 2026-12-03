import { prisma as defaultPrisma } from "../config/database.js";
import { createHttpError } from "../utils/httpError.js";
import {
  validateDirectoryQuery,
  validateRegisterParticipantsPayload,
} from "../validators/participantValidator.js";
import { SESSION_INCLUDE, serializeSession } from "./adminSessionService.js";
import { recordAudit } from "./auditService.js";

const ACTIVE_SESSION_STATUSES = ["TERJADWAL", "BERJALAN"];

async function loadSession(prisma, sessionId) {
  const session = await prisma.session.findUnique({ where: { id: sessionId }, include: SESSION_INCLUDE });
  if (!session) {
    throw createHttpError(404, "Sesi gelombang tidak ditemukan.", "SESSION_NOT_FOUND");
  }
  return session;
}

function seatSummary(session) {
  const terisi = session.participants?.length || 0;
  return { kapasitas: session.kapasitas, terisi, sisaKursi: Math.max(session.kapasitas - terisi, 0) };
}

/**
 * Direktori akun peserta aktif untuk pemilih peserta: GET /api/admin/participants/directory?q=
 * Pencarian pada nama, email, atau nomor peserta.
 */
export async function listParticipantDirectory(rawQuery, { prisma = defaultPrisma } = {}) {
  const query = validateDirectoryQuery(rawQuery);
  const users = await prisma.user.findMany({
    where: {
      role: "PESERTA",
      isActive: true,
      ...(query.q
        ? {
            OR: [
              { nama: { contains: query.q, mode: "insensitive" } },
              { email: { contains: query.q, mode: "insensitive" } },
              { nomorPeserta: { contains: query.q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ nomorPeserta: "asc" }, { nama: "asc" }],
    take: query.limit,
    select: { id: true, nama: true, email: true, nomorPeserta: true },
  });
  return {
    participants: users.map((u) => ({ userId: u.id, nomorPeserta: u.nomorPeserta, nama: u.nama, email: u.email })),
  };
}

/** Daftar peserta satu sesi: GET /api/admin/sessions/:id/participants */
export async function listSessionParticipants(sessionId, { prisma = defaultPrisma } = {}) {
  const session = await loadSession(prisma, sessionId);
  const serialized = serializeSession(session);
  return { sessionId: session.id, status: session.status, ...seatSummary(session), participants: serialized.participants };
}

/**
 * Pendaftaran peserta ke sesi: POST /api/admin/sessions/:id/participants  { userIds?, nomorPeserta? }
 *
 * Aturan (sama dengan validasi panel admin):
 * - Sesi harus TERJADWAL.
 * - Akun/nomor harus milik peserta aktif; input ganda, sudah terdaftar di sesi ini, atau terdaftar
 *   di sesi aktif lain dengan ujian sama / jadwal beririsan -> masalah ("issues").
 * - Jumlah yang diterima tidak boleh melebihi sisa kapasitas.
 * Bila ada masalah apa pun, tidak ada yang disimpan (422 + details.issues). Station awal dibagi
 * bergilir 1..jumlahStation melanjutkan jumlah peserta yang sudah ada.
 */
export async function registerSessionParticipants(user, sessionId, rawBody, { prisma = defaultPrisma } = {}) {
  const input = validateRegisterParticipantsPayload(rawBody);

  return prisma.$transaction(async (tx) => {
    const session = await loadSession(tx, sessionId);
    const issues = [];

    if (session.status !== "TERJADWAL") {
      issues.push({ type: "session", message: "Peserta hanya dapat didaftarkan ketika sesi masih berstatus Terjadwal." });
    }

    const lookups = [];
    if (input.userIds.length) {
      lookups.push(
        tx.user.findMany({
          where: { id: { in: input.userIds }, role: "PESERTA", isActive: true },
          select: { id: true, nama: true, email: true, nomorPeserta: true },
        })
      );
    } else lookups.push(Promise.resolve([]));
    if (input.nomorPeserta.length) {
      lookups.push(
        tx.user.findMany({
          where: {
            role: "PESERTA",
            isActive: true,
            OR: input.nomorPeserta.map((nomor) => ({ nomorPeserta: { equals: nomor, mode: "insensitive" } })),
          },
          select: { id: true, nama: true, email: true, nomorPeserta: true },
        })
      );
    } else lookups.push(Promise.resolve([]));
    const [byId, byNomor] = await Promise.all(lookups);

    const candidates = [];
    input.userIds.forEach((id) => {
      const person = byId.find((u) => u.id === id);
      if (!person) issues.push({ type: "unknown", ref: id, message: `Akun peserta ${id} tidak ditemukan.` });
      else candidates.push(person);
    });
    input.nomorPeserta.forEach((nomor) => {
      const matches = byNomor.filter((u) => String(u.nomorPeserta || "").toUpperCase() === nomor);
      if (matches.length === 0) {
        issues.push({ type: "unknown", ref: nomor, message: `Nomor peserta ${nomor} tidak terdaftar di direktori.` });
      } else if (matches.length > 1) {
        issues.push({ type: "ambiguous", ref: nomor, message: `Nomor peserta ${nomor} dipakai lebih dari satu akun.` });
      } else candidates.push(matches[0]);
    });

    const seen = new Set();
    const unique = [];
    candidates.forEach((person) => {
      const ref = person.nomorPeserta || person.id;
      if (seen.has(person.id)) {
        issues.push({ type: "duplicate-input", ref, message: `${ref} dimasukkan lebih dari sekali.` });
        return;
      }
      seen.add(person.id);
      if (session.participants.some((p) => p.userId === person.id)) {
        issues.push({ type: "duplicate-session", ref, message: `${ref} (${person.nama}) sudah terdaftar di sesi ini.` });
        return;
      }
      unique.push(person);
    });

    const conflicts = unique.length
      ? await tx.examParticipant.findMany({
          where: {
            userId: { in: unique.map((p) => p.id) },
            sessionId: { not: session.id },
            session: {
              status: { in: ACTIVE_SESSION_STATUSES },
              OR: [
                { examId: session.examId },
                { mulaiAt: { lt: session.selesaiAt }, selesaiAt: { gt: session.mulaiAt } },
              ],
            },
          },
          select: { userId: true, session: { select: { id: true, nama: true, examId: true } } },
        })
      : [];

    const accepted = unique.filter((person) => {
      const conflict = conflicts.find((c) => c.userId === person.id);
      if (!conflict) return true;
      const ref = person.nomorPeserta || person.id;
      issues.push({
        type: "duplicate-other",
        ref,
        message: `${ref} (${person.nama}) sudah terdaftar di "${conflict.session.nama}" yang ${
          conflict.session.examId === session.examId ? "memakai paket ujian sama" : "jadwalnya bentrok"
        }.`,
      });
      return false;
    });

    const seats = seatSummary(session);
    const overflow = Math.max(accepted.length - seats.sisaKursi, 0);
    if (overflow > 0) {
      issues.push({
        type: "capacity",
        message: `Kuota sesi terlampaui: ${accepted.length} peserta dipilih, tersisa ${seats.sisaKursi} kursi dari ${seats.kapasitas}. Kurangi ${overflow} peserta.`,
      });
    }
    if (candidates.length === 0 && issues.length === 0) {
      issues.push({ type: "empty", message: "Pilih minimal satu peserta untuk didaftarkan." });
    }

    if (issues.length > 0) {
      throw createHttpError(422, issues[0].message, "PARTICIPANT_REGISTRATION_INVALID", {
        issues,
        sisaKursi: seats.sisaKursi,
        overflow,
      });
    }

    const jumlahStation = Math.max(session.exam?.jumlahStation || 10, 1);
    const offset = seats.terisi;
    await tx.examParticipant.createMany({
      data: accepted.map((person, idx) => ({
        sessionId: session.id,
        userId: person.id,
        nomorRotasiAwal: ((offset + idx) % jumlahStation) + 1,
        currentStationIndex: 0,
        status: "TERDAFTAR",
        registeredBy: user.id,
      })),
    });

    await recordAudit(tx, {
      userId: user.id,
      aksi: "SESSION_PARTICIPANTS_REGISTERED",
      entitas: "Session",
      entitasId: session.id,
      metadata: { jumlah: accepted.length, userIds: accepted.map((p) => p.id) },
    });

    const refreshed = await loadSession(tx, session.id);
    return { session: serializeSession(refreshed), added: accepted.length, ...seatSummary(refreshed) };
  });
}

/** Keluarkan peserta dari sesi TERJADWAL: DELETE /api/admin/sessions/:id/participants/:participantId */
export async function removeSessionParticipant(user, sessionId, participantId, { prisma = defaultPrisma } = {}) {
  return prisma.$transaction(async (tx) => {
    const session = await loadSession(tx, sessionId);
    if (session.status !== "TERJADWAL") {
      throw createHttpError(
        409,
        "Peserta hanya dapat dikeluarkan dari sesi yang masih Terjadwal.",
        "SESSION_NOT_EDITABLE"
      );
    }
    const target = session.participants.find((p) => p.id === participantId);
    if (!target) {
      throw createHttpError(404, "Peserta tidak terdaftar pada sesi ini.", "PARTICIPANT_NOT_FOUND");
    }

    await tx.examParticipant.delete({ where: { id: participantId } });
    await recordAudit(tx, {
      userId: user.id,
      aksi: "SESSION_PARTICIPANT_REMOVED",
      entitas: "Session",
      entitasId: session.id,
      metadata: { participantId, userId: target.userId },
    });

    const refreshed = await loadSession(tx, session.id);
    return { session: serializeSession(refreshed), ...seatSummary(refreshed) };
  });
}
