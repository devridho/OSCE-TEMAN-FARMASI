import { prisma as defaultPrisma } from "../config/database.js";
import { createHttpError } from "../utils/httpError.js";
import { validateAssignSupervisorsPayload } from "../validators/supervisorValidator.js";
import { validateDirectoryQuery } from "../validators/participantValidator.js";
import { SESSION_INCLUDE, serializeSession } from "./adminSessionService.js";
import { recordAudit } from "./auditService.js";

const ACTIVE_SESSION_STATUSES = ["TERJADWAL", "BERJALAN"];
const SUPERVISOR_SELECT = { id: true, nama: true, email: true, kodePengawas: true };

async function loadSession(prisma, sessionId) {
  const session = await prisma.session.findUnique({ where: { id: sessionId }, include: SESSION_INCLUDE });
  if (!session) {
    throw createHttpError(404, "Sesi gelombang tidak ditemukan.", "SESSION_NOT_FOUND");
  }
  return session;
}

/**
 * Direktori akun pengawas aktif: GET /api/admin/supervisors/directory?q=&sessionId=
 * Bila `sessionId` diberikan, tiap baris diberi `alreadyAssigned` dan `conflict`
 * (sesi aktif lain yang jadwalnya beririsan) agar panel bisa menandai pengawas yang tidak tersedia.
 */
export async function listSupervisorDirectory(rawQuery = {}, { prisma = defaultPrisma } = {}) {
  const query = validateDirectoryQuery(rawQuery);
  const sessionId = typeof rawQuery.sessionId === "string" ? rawQuery.sessionId.trim() : "";

  const users = await prisma.user.findMany({
    where: {
      role: "PENGAWAS",
      isActive: true,
      ...(query.q
        ? {
            OR: [
              { nama: { contains: query.q, mode: "insensitive" } },
              { email: { contains: query.q, mode: "insensitive" } },
              { kodePengawas: { contains: query.q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ kodePengawas: "asc" }, { nama: "asc" }],
    take: query.limit,
    select: SUPERVISOR_SELECT,
  });

  let session = null;
  let conflicts = [];
  if (sessionId) {
    session = await loadSession(prisma, sessionId);
    conflicts = users.length
      ? await findScheduleConflicts(prisma, session, users.map((u) => u.id))
      : [];
  }

  return {
    supervisors: users.map((u) => {
      const conflict = conflicts.find((c) => c.userId === u.id);
      return {
        userId: u.id,
        nama: u.nama,
        email: u.email,
        kodePengawas: u.kodePengawas,
        ...(session
          ? {
              alreadyAssigned: session.supervisors.some((s) => s.userId === u.id),
              conflict: conflict ? { sessionId: conflict.session.id, namaSesi: conflict.session.nama } : null,
            }
          : {}),
      };
    }),
  };
}

function findScheduleConflicts(prisma, session, userIds) {
  return prisma.supervisorAssignment.findMany({
    where: {
      userId: { in: userIds },
      sessionId: { not: session.id },
      session: {
        status: { in: ACTIVE_SESSION_STATUSES },
        mulaiAt: { lt: session.selesaiAt },
        selesaiAt: { gt: session.mulaiAt },
      },
    },
    select: { userId: true, session: { select: { id: true, nama: true } } },
  });
}

/** Daftar pengawas satu sesi: GET /api/admin/sessions/:id/supervisors */
export async function listSessionSupervisors(sessionId, { prisma = defaultPrisma } = {}) {
  const session = await loadSession(prisma, sessionId);
  return { sessionId: session.id, status: session.status, supervisors: serializeSession(session).supervisors };
}

/**
 * Penugasan pengawas: POST /api/admin/sessions/:id/supervisors  { userIds?, kodePengawas? }
 *
 * - Sesi harus TERJADWAL atau BERJALAN.
 * - Akun/kode harus milik pengawas aktif; input ganda, sudah ditugaskan di sesi ini, atau
 *   mengawasi sesi aktif lain yang jadwalnya beririsan -> masalah ("issues").
 * Bila ada masalah, tidak ada yang disimpan (422 + details.issues).
 */
export async function assignSessionSupervisors(user, sessionId, rawBody, { prisma = defaultPrisma } = {}) {
  const input = validateAssignSupervisorsPayload(rawBody);

  return prisma.$transaction(async (tx) => {
    const session = await loadSession(tx, sessionId);
    const issues = [];

    if (!ACTIVE_SESSION_STATUSES.includes(session.status)) {
      issues.push({ type: "session", message: "Pengawas hanya dapat ditugaskan pada sesi Terjadwal atau Berjalan." });
    }

    const [byId, byKode] = await Promise.all([
      input.userIds.length
        ? tx.user.findMany({
            where: { id: { in: input.userIds }, role: "PENGAWAS", isActive: true },
            select: SUPERVISOR_SELECT,
          })
        : Promise.resolve([]),
      input.kodePengawas.length
        ? tx.user.findMany({
            where: { kodePengawas: { in: input.kodePengawas }, role: "PENGAWAS", isActive: true },
            select: SUPERVISOR_SELECT,
          })
        : Promise.resolve([]),
    ]);

    const candidates = [];
    input.userIds.forEach((id) => {
      const person = byId.find((u) => u.id === id);
      if (!person) issues.push({ type: "unknown", ref: id, message: `Akun pengawas ${id} tidak ditemukan.` });
      else candidates.push(person);
    });
    input.kodePengawas.forEach((kode) => {
      const person = byKode.find((u) => String(u.kodePengawas || "").toUpperCase() === kode);
      if (!person) issues.push({ type: "unknown", ref: kode, message: `Kode pengawas ${kode} tidak terdaftar di direktori.` });
      else candidates.push(person);
    });

    const seen = new Set();
    const unique = [];
    candidates.forEach((person) => {
      const ref = person.kodePengawas || person.id;
      if (seen.has(person.id)) {
        issues.push({ type: "duplicate-input", ref, message: `${ref} dipilih lebih dari sekali.` });
        return;
      }
      seen.add(person.id);
      if (session.supervisors.some((s) => s.userId === person.id)) {
        issues.push({ type: "duplicate-session", ref, message: `${ref} (${person.nama}) sudah ditugaskan di sesi ini.` });
        return;
      }
      unique.push(person);
    });

    const conflicts = unique.length ? await findScheduleConflicts(tx, session, unique.map((p) => p.id)) : [];
    const accepted = unique.filter((person) => {
      const conflict = conflicts.find((c) => c.userId === person.id);
      if (!conflict) return true;
      const ref = person.kodePengawas || person.id;
      issues.push({
        type: "duplicate-other",
        ref,
        message: `${ref} (${person.nama}) sudah mengawasi "${conflict.session.nama}" pada jam yang bentrok.`,
      });
      return false;
    });

    if (candidates.length === 0 && issues.length === 0) {
      issues.push({ type: "empty", message: "Pilih minimal satu pengawas untuk ditugaskan." });
    }
    if (issues.length > 0) {
      throw createHttpError(422, issues[0].message, "SUPERVISOR_ASSIGNMENT_INVALID", { issues });
    }

    await tx.supervisorAssignment.createMany({
      data: accepted.map((person) => ({ sessionId: session.id, userId: person.id, assignedBy: user.id })),
    });
    await recordAudit(tx, {
      userId: user.id,
      aksi: "SESSION_SUPERVISORS_ASSIGNED",
      entitas: "Session",
      entitasId: session.id,
      metadata: { jumlah: accepted.length, userIds: accepted.map((p) => p.id) },
    });

    const refreshed = await loadSession(tx, session.id);
    return { session: serializeSession(refreshed), added: accepted.length };
  });
}

/** Cabut penugasan pengawas (hanya saat TERJADWAL): DELETE /api/admin/sessions/:id/supervisors/:assignmentId */
export async function removeSessionSupervisor(user, sessionId, assignmentId, { prisma = defaultPrisma } = {}) {
  return prisma.$transaction(async (tx) => {
    const session = await loadSession(tx, sessionId);
    if (session.status !== "TERJADWAL") {
      throw createHttpError(
        409,
        "Penugasan pengawas hanya dapat dicabut saat sesi masih Terjadwal.",
        "SESSION_NOT_EDITABLE"
      );
    }
    const target = session.supervisors.find((s) => s.id === assignmentId);
    if (!target) {
      throw createHttpError(404, "Penugasan pengawas tidak ditemukan pada sesi ini.", "SUPERVISOR_NOT_FOUND");
    }

    await tx.supervisorAssignment.delete({ where: { id: assignmentId } });
    await recordAudit(tx, {
      userId: user.id,
      aksi: "SESSION_SUPERVISOR_REMOVED",
      entitas: "Session",
      entitasId: session.id,
      metadata: { assignmentId, userId: target.userId },
    });

    const refreshed = await loadSession(tx, session.id);
    return { session: serializeSession(refreshed) };
  });
}
