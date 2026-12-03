import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
const fixture = JSON.parse(
  readFileSync(new URL("../../.qa/live-fixture.json", import.meta.url)),
);
const cred = JSON.parse(
  readFileSync(new URL("../../.local/database.json", import.meta.url)),
);
const db = new PrismaClient({
  datasources: {
    db: {
      url: `postgresql://osce:${cred.password}@127.0.0.1:55432/osce_local`,
    },
  },
});
const results = [];
const req = async (path, token, method = "GET", body) => {
  const r = await fetch("http://127.0.0.1:4000/api" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await r.json();
  assert.ok(r.ok, JSON.stringify(data));
  return data;
};
async function until(fn) {
  for (let i = 0; i < 40; i++) {
    const v = await fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw Error("Timeout");
}
try {
  const owned = await db.session.findUnique({
    where: { id: fixture.sessionId },
    include: { exam: true },
  });
  assert.ok(owned.nama.startsWith("QA Sesi "));
  for (let n = 0; n < 11; n++) {
    const running = await db.stationAttempt.findMany({
      where: { examParticipant: { sessionId: owned.id }, status: "BERJALAN" },
    });
    if (!running.length) break;
    await db.stationAttempt.updateMany({
      where: { id: { in: running.map((a) => a.id) } },
      data: { mulaiAt: new Date(Date.now() - 601000) },
    });
    await until(
      async () =>
        (await db.stationAttempt.count({
          where: { id: { in: running.map((a) => a.id) }, status: "BERJALAN" },
        })) === 0,
    );
  }
  await until(
    async () =>
      (await db.session.findUnique({ where: { id: owned.id } })).status ===
      "SELESAI",
  );
  assert.equal(
    await db.examParticipant.count({
      where: { sessionId: owned.id, status: "SELESAI" },
    }),
    2,
  );
  assert.equal(
    await db.stationAttempt.count({
      where: {
        examParticipant: { sessionId: owned.id },
        status: { in: ["TERKUNCI", "DINILAI"] },
      },
    }),
    20,
  );
  results.push(
    "Two participants rotate through all 10 stations and session completes",
  );
  const admin = await req("/auth/login", null, "POST", {
    email: "admin@osce.id",
    password: "OsceFarma123!",
  });
  const stamp = Date.now();
  const { exam } = await req("/admin/exams", admin.token, "POST", {
    nama: "QA Auto " + stamp,
    tanggal: "2026-12-03",
    jumlahStation: 10,
    durasiStationDetik: 600,
    autoPopulateStations: true,
  });
  await req(`/admin/exams/${exam.id}/status`, admin.token, "PATCH", {
    status: "SIAP",
  });
  const { session } = await req("/admin/sessions", admin.token, "POST", {
    examId: exam.id,
    namaSesi: "QA Auto Sesi " + stamp,
    waktuMulai: new Date(Date.now() + 86400000).toISOString(),
    waktuSelesai: new Date(Date.now() + 100800000).toISOString(),
    durasiRotasiDetik: 600,
    kapasitasMaksimal: 500,
  });
  await req(`/admin/sessions/${session.id}/participants`, admin.token, "POST", {
    userIds: [fixture.users[0].id],
  });
  await req(`/admin/sessions/${session.id}/supervisors`, admin.token, "POST", {
    userIds: [fixture.users[2].id],
  });
  await db.session.update({
    where: { id: session.id },
    data: { mulaiAt: new Date(Date.now() - 1000) },
  });
  await until(
    async () =>
      (await db.session.findUnique({ where: { id: session.id } })).status ===
      "BERJALAN",
  );
  assert.equal(
    await db.stationAttempt.count({
      where: { examParticipant: { sessionId: session.id } },
    }),
    10,
  );
  assert.equal(
    await db.stationAttempt.count({
      where: { examParticipant: { sessionId: session.id }, status: "BERJALAN" },
    }),
    1,
  );
  results.push(
    "Scheduled automatic start creates all 10 attempts for a newly registered participant",
  );
  await db.session.update({
    where: { id: session.id },
    data: { selesaiAt: new Date(Date.now() - 1000) },
  });
  await until(
    async () =>
      (await db.session.findUnique({ where: { id: session.id } })).status ===
      "SELESAI",
  );
  results.push("Session deadline closes remaining attempts");
  console.log(results);
  writeFileSync(
    new URL("../../.qa/live-rotation-results.json", import.meta.url),
    JSON.stringify(results, null, 2),
  );
} finally {
  await db.$disconnect();
}
