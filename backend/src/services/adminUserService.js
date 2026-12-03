import bcrypt from "bcryptjs";
import { prisma as defaultPrisma } from "../config/database.js";
import { invalidateAuthCache } from "../middleware/authenticate.js";
import { disconnectUserSockets } from "../realtime/socketServer.js";
import { createHttpError } from "../utils/httpError.js";
import { recordAudit } from "./auditService.js";
import { validateCreateUserPayload, validateListUserQuery, validateUpdateUserPayload } from "../validators/userValidator.js";

/**
 * API admin kelola akun pengguna:
 *   GET   /api/admin/users        -> { users, total, page, pageSize, totalPages, counts }
 *   POST  /api/admin/users        -> 201 { user }
 *   PATCH /api/admin/users/:id    -> 200 { user, diubah }
 * passwordHash & field keamanan internal tidak pernah dikirim. Semua perubahan dicatat di AuditLog.
 */

const ADMIN_USER_SELECT = {
  id: true,
  nama: true,
  email: true,
  role: true,
  nomorPeserta: true,
  kodePengawas: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
};

const UNIQUE_FIELDS = [
  ["email", "Email sudah dipakai akun lain."],
  ["nomorPeserta", "Nomor peserta sudah dipakai akun lain."],
  ["kodePengawas", "Kode pengawas sudah dipakai akun lain."],
];

const TRACKED_FIELDS = ["nama", "email", "role", "nomorPeserta", "kodePengawas", "isActive"];

export function toAdminUser(user) {
  return {
    id: user.id,
    nama: user.nama,
    email: user.email,
    role: user.role,
    nomorPeserta: user.nomorPeserta || null,
    kodePengawas: user.kodePengawas || null,
    isActive: Boolean(user.isActive),
    lastLoginAt: user.lastLoginAt ? new Date(user.lastLoginAt).toISOString() : null,
    createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : null,
    updatedAt: user.updatedAt ? new Date(user.updatedAt).toISOString() : null,
  };
}

function conflict(fieldErrors, message = "Data akun bentrok dengan akun lain.") {
  return createHttpError(409, message, "USER_CONFLICT", { fieldErrors });
}

/** Cek keunikan sebelum menulis agar pesan per-field jelas (constraint DB tetap jadi pengaman akhir). */
async function assertUnique(prisma, data, excludeId = null) {
  const fieldErrors = {};
  for (const [field, message] of UNIQUE_FIELDS) {
    const value = data[field];
    if (!value) continue;
    const found = await prisma.user.findFirst({
      where: { [field]: field === "email" ? { equals: value, mode: "insensitive" } : value, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
      select: { id: true },
    });
    if (found) fieldErrors[field] = message;
  }
  if (Object.keys(fieldErrors).length) throw conflict(fieldErrors);
}

/** Ubah galat unik Prisma (balapan dua admin) menjadi 409 yang sama. */
function mapUniqueViolation(err) {
  if (err?.code !== "P2002") return err;
  const target = [].concat(err.meta?.target || []).join(",");
  const entry = UNIQUE_FIELDS.find(([field]) => target.includes(field));
  return conflict(entry ? { [entry[0]]: entry[1] } : {});
}

async function writeAudit(prisma, actor, aksi, entitasId, metadata, ctx) {
  await recordAudit(prisma, {
    userId: actor?.id || null,
    aksi,
    entitas: "User",
    entitasId,
    metadata,
    ip: ctx.ip ?? undefined,
    userAgent: ctx.userAgent ?? undefined,
  });
}

export async function listUsers(rawQuery, { prisma = defaultPrisma } = {}) {
  const query = validateListUserQuery(rawQuery);
  const where = {
    ...(query.role ? { role: query.role } : {}),
    ...(query.status ? { isActive: query.status === "AKTIF" } : {}),
    ...(query.q
      ? {
          OR: ["nama", "email", "nomorPeserta", "kodePengawas"].map((field) => ({
            [field]: { contains: query.q, mode: "insensitive" },
          })),
        }
      : {}),
  };

  const [total, grouped] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.groupBy({ by: ["role", "isActive"], _count: { _all: true } }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
  const page = Math.min(query.page, totalPages);
  const users = await prisma.user.findMany({
    where,
    select: ADMIN_USER_SELECT,
    orderBy: query.sort === "terbaru" ? [{ createdAt: "desc" }, { id: "asc" }] : [{ nama: "asc" }, { id: "asc" }],
    skip: (page - 1) * query.pageSize,
    take: query.pageSize,
  });

  const counts = { total: 0, ADMIN: 0, PENGAWAS: 0, PESERTA: 0, aktif: 0, nonaktif: 0 };
  grouped.forEach((g) => {
    const n = g._count._all;
    counts.total += n;
    counts[g.role] += n;
    counts[g.isActive ? "aktif" : "nonaktif"] += n;
  });

  return { users: users.map(toAdminUser), total, page, pageSize: query.pageSize, totalPages, counts };
}

export async function createUser(
  admin,
  body,
  { prisma = defaultPrisma, now = Date.now(), hash = (pw) => bcrypt.hash(pw, 10), ip = null, userAgent = null } = {}
) {
  const data = validateCreateUserPayload(body);
  await assertUnique(prisma, data);

  const passwordHash = await hash(data.password);
  let user;
  try {
    user = await prisma.user.create({
      data: {
        nama: data.nama,
        email: data.email,
        role: data.role,
        nomorPeserta: data.nomorPeserta,
        kodePengawas: data.kodePengawas,
        isActive: data.isActive,
        passwordHash,
        passwordChangedAt: new Date(now),
        deactivatedAt: data.isActive ? null : new Date(now),
        createdBy: admin.id,
      },
      select: ADMIN_USER_SELECT,
    });
  } catch (err) {
    throw mapUniqueViolation(err);
  }

  await writeAudit(
    prisma,
    admin,
    "USER_CREATED",
    user.id,
    { nama: user.nama, role: user.role, nomorPeserta: user.nomorPeserta, kodePengawas: user.kodePengawas, isActive: user.isActive },
    { ip, userAgent }
  );
  return { user: toAdminUser(user) };
}

/** Penjaga perubahan yang bisa merusak ujian yang sedang/akan berjalan. */
async function assertSafeTransition(prisma, existing, next) {
  if (next.role !== existing.role) {
    if (existing.role === "PESERTA") {
      const registrations = await prisma.examParticipant.count({ where: { userId: existing.id } });
      if (registrations > 0) {
        throw conflict(
          { role: `Peran tidak dapat diubah: peserta sudah terdaftar di ${registrations} sesi ujian.` },
          "Peran akun tidak dapat diubah."
        );
      }
    }
    if (existing.role === "PENGAWAS") {
      const assignments = await prisma.supervisorAssignment.count({
        where: { userId: existing.id, session: { status: { in: ["TERJADWAL", "BERJALAN"] } } },
      });
      if (assignments > 0) {
        throw conflict(
          { role: `Peran tidak dapat diubah: pengawas masih ditugaskan di ${assignments} sesi aktif/terjadwal. Cabut penugasannya dulu.` },
          "Peran akun tidak dapat diubah."
        );
      }
    }
  }

  if (existing.isActive && !next.isActive && existing.role === "PESERTA") {
    const running = await prisma.examParticipant.count({ where: { userId: existing.id, status: "BERJALAN" } });
    if (running > 0) {
      throw conflict(
        { isActive: "Peserta sedang mengerjakan ujian. Nonaktifkan setelah sesinya selesai." },
        "Akun tidak dapat dinonaktifkan saat ujian berjalan."
      );
    }
  }
}

export async function updateUser(
  admin,
  userId,
  body,
  {
    prisma = defaultPrisma,
    now = Date.now(),
    ip = null,
    userAgent = null,
    invalidateCache = invalidateAuthCache,
    disconnectSockets = disconnectUserSockets,
  } = {}
) {
  const existing = await prisma.user.findUnique({ where: { id: String(userId || "") }, select: { ...ADMIN_USER_SELECT, tokenVersion: true } });
  if (!existing) throw createHttpError(404, "Akun tidak ditemukan.", "USER_NOT_FOUND");

  const next = validateUpdateUserPayload(body, existing);

  if (existing.id === admin.id) {
    const fieldErrors = {};
    if (next.role !== existing.role) fieldErrors.role = "Anda tidak dapat mengubah peran akun Anda sendiri.";
    if (!next.isActive) fieldErrors.isActive = "Anda tidak dapat menonaktifkan akun Anda sendiri.";
    if (Object.keys(fieldErrors).length) {
      throw createHttpError(400, "Perubahan pada akun sendiri ditolak.", "VALIDATION_ERROR", { fieldErrors });
    }
  }

  const diubah = TRACKED_FIELDS.filter((field) => (existing[field] ?? null) !== (next[field] ?? null));
  if (diubah.length === 0) return { user: toAdminUser(existing), diubah };

  await assertUnique(
    prisma,
    Object.fromEntries(diubah.filter((f) => ["email", "nomorPeserta", "kodePengawas"].includes(f)).map((f) => [f, next[f]])),
    existing.id
  );
  await assertSafeTransition(prisma, existing, next);

  const deactivated = existing.isActive && !next.isActive;
  const reactivated = !existing.isActive && next.isActive;
  const roleChanged = next.role !== existing.role;
  // Token lama dicabut bila akun dinonaktifkan atau perannya berubah (menu & izin berbeda).
  const revokeTokens = deactivated || roleChanged;

  let updated;
  try {
    updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        ...Object.fromEntries(diubah.map((f) => [f, next[f]])),
        // Kode milik peran lama dikosongkan bila peran berubah.
        nomorPeserta: next.nomorPeserta,
        kodePengawas: next.kodePengawas,
        ...(deactivated ? { deactivatedAt: new Date(now) } : {}),
        ...(reactivated ? { deactivatedAt: null, failedLoginCount: 0, lockedUntil: null } : {}),
        ...(revokeTokens ? { tokenVersion: { increment: 1 } } : {}),
      },
      select: ADMIN_USER_SELECT,
    });
  } catch (err) {
    throw mapUniqueViolation(err);
  }

  invalidateCache(existing.id);
  if (revokeTokens) disconnectSockets(existing.id, deactivated ? "ACCOUNT_INACTIVE" : "ROLE_CHANGED");

  const sebelum = Object.fromEntries(diubah.map((f) => [f, existing[f] ?? null]));
  const sesudah = Object.fromEntries(diubah.map((f) => [f, updated[f] ?? null]));
  await writeAudit(
    prisma,
    admin,
    deactivated ? "USER_DEACTIVATED" : "USER_UPDATED",
    existing.id,
    { nama: updated.nama, diubah, sebelum, sesudah, ...(revokeTokens ? { tokenDicabut: true } : {}) },
    { ip, userAgent }
  );

  return { user: toAdminUser(updated), diubah };
}
