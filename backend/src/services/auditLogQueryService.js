import { prisma as defaultPrisma } from "../config/database.js";
import { validateAuditLogQuery } from "../validators/auditValidator.js";
import { actionsForCategory, AUDIT_ACTIONS, AUDIT_CATEGORIES } from "./auditService.js";

/**
 * GET /api/admin/audit-logs (khusus Admin, hanya-baca).
 * Respons selaras dengan halaman Log Audit frontend:
 *   { logs: [{ id, aksi, entitas, entitasId, metadata, createdAt, ip, user: { id, nama, role } | null }],
 *     total, page, pageSize, totalPages,
 *     counts: { total, peringatan, perKategori },
 *     facets: { pelaku: [{ id, nama, role, jumlah }], aksi: [{ aksi, kategori, warn, jumlah }] } }
 * Semua filter digabung dengan AND. Pencarian `q` mencakup kode aksi, entitas, ID entitas, IP, dan
 * nama/email pelaku (isi metadata tidak dicari agar query tetap memakai indeks).
 */

const ROLE_ORDER = { ADMIN: 0, PENGAWAS: 1, PESERTA: 2 };

export function buildAuditWhere(query) {
  const and = [];

  if (query.kategori) and.push({ aksi: { in: actionsForCategory(query.kategori) } });
  if (query.aksi) and.push({ aksi: query.aksi });

  if (query.peran === "SISTEM") and.push({ userId: null });
  else if (query.peran) and.push({ user: { role: query.peran } });
  if (query.pelaku) and.push({ userId: query.pelaku });

  if (query.dari || query.sampaiEksklusif) {
    and.push({
      createdAt: {
        ...(query.dari ? { gte: query.dari } : {}),
        ...(query.sampaiEksklusif ? { lt: query.sampaiEksklusif } : {}),
      },
    });
  }

  if (query.q) {
    const contains = { contains: query.q, mode: "insensitive" };
    and.push({
      OR: [
        { aksi: contains },
        { entitas: contains },
        { entitasId: contains },
        { ip: contains },
        { user: { nama: contains } },
        { user: { email: contains } },
      ],
    });
  }

  return and.length ? { AND: and } : {};
}

function toLogDto(log) {
  return {
    id: log.id,
    aksi: log.aksi,
    entitas: log.entitas,
    entitasId: log.entitasId,
    metadata: log.metadata ?? {},
    createdAt: new Date(log.createdAt).toISOString(),
    ip: log.ip || null,
    user: log.user ? { id: log.user.id, nama: log.user.nama, role: log.user.role } : null,
  };
}

/** Ringkasan seluruh log (tanpa filter) untuk chip kategori, jumlah peringatan, dan pilihan filter. */
async function buildSummary(prisma) {
  const [byAction, byActor] = await Promise.all([
    prisma.auditLog.groupBy({ by: ["aksi"], _count: { _all: true } }),
    prisma.auditLog.groupBy({ by: ["userId"], where: { userId: { not: null } }, _count: { _all: true } }),
  ]);

  const perKategori = Object.fromEntries(AUDIT_CATEGORIES.map((k) => [k, 0]));
  let total = 0;
  let peringatan = 0;
  byAction.forEach((row) => {
    const n = row._count._all;
    total += n;
    const meta = AUDIT_ACTIONS[row.aksi];
    if (meta) {
      perKategori[meta.kategori] += n;
      if (meta.warn) peringatan += n;
    }
  });

  const actorIds = byActor.map((row) => row.userId);
  const actors = actorIds.length
    ? await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, nama: true, role: true } })
    : [];
  const countById = new Map(byActor.map((row) => [row.userId, row._count._all]));

  return {
    counts: { total, peringatan, perKategori },
    facets: {
      pelaku: actors
        .map((a) => ({ ...a, jumlah: countById.get(a.id) || 0 }))
        .sort((a, b) => (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9) || a.nama.localeCompare(b.nama, "id")),
      aksi: byAction
        .filter((row) => AUDIT_ACTIONS[row.aksi])
        .map((row) => ({ aksi: row.aksi, ...AUDIT_ACTIONS[row.aksi], jumlah: row._count._all }))
        .sort((a, b) => Object.keys(AUDIT_ACTIONS).indexOf(a.aksi) - Object.keys(AUDIT_ACTIONS).indexOf(b.aksi)),
    },
  };
}

export async function listAuditLogs(rawQuery, { prisma = defaultPrisma } = {}) {
  const query = validateAuditLogQuery(rawQuery);
  const where = buildAuditWhere(query);

  const [total, summary] = await Promise.all([prisma.auditLog.count({ where }), buildSummary(prisma)]);
  const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
  const page = Math.min(query.page, totalPages);

  const logs = await prisma.auditLog.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * query.pageSize,
    take: query.pageSize,
    include: { user: { select: { id: true, nama: true, role: true } } },
  });

  return {
    logs: logs.map(toLogDto),
    total,
    page,
    pageSize: query.pageSize,
    totalPages,
    ...summary,
  };
}
