import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { buildTemplateStations } from "../src/data/defaultStationScenarios.js";
import { resolveSeedPassword, SEED_ADMIN, SEED_PENGAWAS, SEED_PESERTA } from "./seedAccounts.js";

const prisma = new PrismaClient();

/**
 * Seed idempoten (aman dijalankan berulang):
 * - Akun admin, 5 pengawas, dan 10 peserta contoh (termasuk 1 akun nonaktif), upsert berdasarkan email.
 *   Akun yang sudah ada TIDAK diubah (kata sandi/status hasil perubahan admin tetap aman).
 *   Akun baru dicatat di AuditLog sebagai USER_CREATED (sumber: seed).
 * - Kata sandi awal: SEED_DEFAULT_PASSWORD, atau kata sandi demo di luar production (lihat seedAccounts.js).
 * - Tiga paket ujian contoh dengan skenario simulasi bawaan (find-or-create berdasarkan nama):
 *   BERJALAN (10 station + sesi berjalan), SIAP (10 station), DRAFT (4 station).
 * - Sesi, peserta, dan insiden contoh hanya dibuat saat ujian BERJALAN pertama kali dibuat.
 */

function dateOnly(offsetDays = 0) {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d;
}

async function upsertUser(
  { nama, email, role, nomorPeserta = null, kodePengawas = null, isActive = true },
  passwordHash,
  createdBy = null
) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    // Lengkapi kode pengawas pada akun lama bila belum ada dan kodenya belum dipakai akun lain.
    if (kodePengawas && !existing.kodePengawas) {
      const taken = await prisma.user.findUnique({ where: { kodePengawas } });
      if (!taken) return prisma.user.update({ where: { id: existing.id }, data: { kodePengawas } });
    }
    return existing;
  }

  const now = new Date();
  const user = await prisma.user.create({
    data: {
      nama,
      email,
      passwordHash,
      role,
      nomorPeserta,
      kodePengawas,
      isActive,
      deactivatedAt: isActive ? null : now,
      passwordChangedAt: now,
      createdBy,
    },
  });
  await prisma.auditLog.create({
    data: {
      userId: createdBy,
      aksi: "USER_CREATED",
      entitas: "User",
      entitasId: user.id,
      metadata: { nama, role, nomorPeserta, kodePengawas, isActive, sumber: "seed" },
    },
  });
  return user;
}

/** Find-or-create ujian berdasarkan nama; station diisi dari template skenario bawaan. */
async function ensureExam({ nama, tanggal, status, stationCount }, adminId) {
  const existing = await prisma.exam.findFirst({
    where: { nama },
    include: { stations: { orderBy: { urutan: "asc" } } },
  });
  if (existing) return { exam: existing, created: false };

  const exam = await prisma.exam.create({
    data: {
      nama,
      tanggal,
      jumlahStation: 10,
      durasiStationDetik: 600,
      status,
      createdBy: adminId,
      stations: { create: buildTemplateStations(10).slice(0, stationCount) },
    },
    include: { stations: { orderBy: { urutan: "asc" } } },
  });
  return { exam, created: true };
}

async function seedRunningSession(exam, pengawas, peserta, adminId) {
  const startMs = Date.now() - 2 * 60 * 1000;
  const session = await prisma.session.create({
    data: {
      examId: exam.id,
      nama: "Gelombang 1 (Sesi Pagi)",
      mulaiAt: new Date(startMs),
      selesaiAt: new Date(startMs + 100 * 60 * 1000),
      status: "BERJALAN",
      dimulaiAt: new Date(startMs),
      kapasitas: 500,
      createdBy: adminId,
      supervisors: { create: { userId: pengawas.id, assignedBy: adminId } },
    },
  });

  const examParticipant = await prisma.examParticipant.create({
    data: {
      sessionId: session.id,
      userId: peserta.id,
      nomorRotasiAwal: 1,
      registeredBy: adminId,
      currentStationIndex: 1,
      status: "BERJALAN",
      startedAt: new Date(startMs),
      stationAttempts: {
        create: exam.stations.map((station, index) => ({
          stationId: station.id,
          urutanRotasi: index + 1,
          mulaiAt: index === 0 ? new Date(startMs) : null,
          status: index === 0 ? "BERJALAN" : "BELUM",
          sisaWaktuDetik: index === 0 ? 480 : exam.durasiStationDetik,
        })),
      },
    },
    include: { stationAttempts: { orderBy: { urutanRotasi: "asc" } } },
  });

  if (examParticipant.stationAttempts[0]) {
    await prisma.incident.create({
      data: {
        stationAttemptId: examParticipant.stationAttempts[0].id,
        reportedBy: pengawas.id,
        catatan: "Contoh catatan pengawas: koneksi perangkat peserta stabil setelah sinkronisasi awal.",
      },
    });
  }

  return { session, examParticipant };
}

async function main() {
  const defaultPasswordHash = await bcrypt.hash(resolveSeedPassword(), 10);

  const admin = await upsertUser(SEED_ADMIN, defaultPasswordHash);
  const pengawasList = [];
  for (const p of SEED_PENGAWAS) {
    pengawasList.push(await upsertUser({ ...p, role: "PENGAWAS" }, defaultPasswordHash, admin.id));
  }
  const pesertaList = [];
  for (const p of SEED_PESERTA) {
    pesertaList.push(await upsertUser({ ...p, role: "PESERTA" }, defaultPasswordHash, admin.id));
  }

  const running = await ensureExam(
    { nama: "Ujian OSCE Apoteker Gelombang Nasional 2026", tanggal: dateOnly(0), status: "BERJALAN", stationCount: 10 },
    admin.id
  );
  const ready = await ensureExam(
    { nama: "Tryout OSCE Apoteker Periode Desember 2026", tanggal: dateOnly(7), status: "SIAP", stationCount: 10 },
    admin.id
  );
  const draft = await ensureExam(
    { nama: "Ujian OSCE Remedial Semester Ganjil", tanggal: dateOnly(15), status: "DRAFT", stationCount: 4 },
    admin.id
  );

  let sessionInfo = null;
  if (running.created) {
    const { session, examParticipant } = await seedRunningSession(running.exam, pengawasList[0], pesertaList[0], admin.id);
    sessionInfo = { sessionId: session.id, examParticipantId: examParticipant.id };
  }

  console.log("Seed selesai:", {
    admin: admin.email,
    pengawas: pengawasList.map((u) => u.email),
    peserta: pesertaList.map((u) => `${u.email}${u.isActive ? "" : " (nonaktif)"}`),
    exams: [running, ready, draft].map(({ exam, created }) => ({
      id: exam.id,
      nama: exam.nama,
      status: exam.status,
      station: exam.stations.length,
      dibuatBaru: created,
    })),
    ...(sessionInfo || { catatan: "Sesi contoh sudah ada dari seed sebelumnya; tidak dibuat ulang." }),
  });
}

main()
  .catch((err) => {
    console.error("Seed gagal:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
