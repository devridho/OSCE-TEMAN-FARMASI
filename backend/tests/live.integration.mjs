// Requires npm run local. Creates isolated QA records; never alters existing exam data.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { io } from "../../frontend/node_modules/socket.io-client/build/esm/index.js";
const credentials = JSON.parse(
  readFileSync(new URL("../../.local/database.json", import.meta.url)),
);
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: `postgresql://osce:${credentials.password}@127.0.0.1:55432/osce_local`,
    },
  },
});
const base = "http://127.0.0.1:4000/api",
  stamp = Date.now(),
  checks = [],
  sockets = [];
const password = "QaOsce2026!";
async function request(path, token, method = "GET", body, expected = 200) {
  const r = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await r.json();
  assert.equal(
    r.status,
    expected,
    `${method} ${path}: ${JSON.stringify(data)}`,
  );
  return data;
}
const pass = (name) => {
  checks.push(name);
  console.log("PASS", name);
};
async function until(fn) {
  for (let i = 0; i < 30; i++) {
    const value = await fn();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw Error("Timed out waiting for server state");
}
async function connect(token) {
  const socket = io("http://127.0.0.1:4000", {
    auth: { token },
    transports: ["websocket"],
  });
  sockets.push(socket);
  await new Promise((ok, fail) => {
    socket.once("connect", ok);
    socket.once("connect_error", fail);
    setTimeout(() => fail(Error("Socket timeout")), 5000).unref();
  });
  return socket;
}
const ack = (socket, event, payload) =>
  new Promise((ok, fail) =>
    socket
      .timeout(5000)
      .emit(event, payload, (error, result) =>
        error ? fail(error) : ok(result),
      ),
  );
try {
  assert.equal((await request("/health")).database, "ok");
  pass("Database and scheduler healthy");
  const admin = await request("/auth/login", null, "POST", {
    email: "admin@osce.id",
    password: "OsceFarma123!",
  });
  const users = [];
  for (let i = 0; i < 3; i++) {
    const role = i === 2 ? "PENGAWAS" : "PESERTA";
    const body = {
      nama: `QA Integrasi ${stamp} ${i}`,
      email: `qa-${stamp}-${i}@osce.id`,
      password,
      role,
      isActive: true,
      ...(i === 2
        ? {
            kodePengawas: `PGW-${String(500 + (stamp % 400)).padStart(3, "0")}`,
          }
        : {
            nomorPeserta: `OSCE-2099-${String((stamp % 4000) + i).padStart(4, "0")}`,
          }),
    };
    const created = await request(
      "/admin/users",
      admin.token,
      "POST",
      body,
      201,
    );
    users.push(created.user);
  }
  const participant = await request("/auth/login", null, "POST", {
      email: users[0].email,
      password,
    }),
    other = await request("/auth/login", null, "POST", {
      email: users[1].email,
      password,
    }),
    supervisor = await request("/auth/login", null, "POST", {
      email: users[2].email,
      password,
    });
  await request("/admin/exams", participant.token, "GET", null, 403);
  pass("Real login and backend role enforcement");
  const { exam } = await request(
    "/admin/exams",
    admin.token,
    "POST",
    {
      nama: `QA Integrasi ${stamp}`,
      tanggal: "2026-12-03",
      jumlahStation: 10,
      durasiStationDetik: 600,
      autoPopulateStations: true,
    },
    201,
  );
  assert.equal(exam.stations.length, 10);
  await request(`/admin/exams/${exam.id}/status`, admin.token, "PATCH", {
    status: "SIAP",
  });
  assert.ok(
    (await request("/admin/exams", admin.token)).exams.some(
      (e) => e.id === exam.id,
    ),
  );
  pass("Create and persist 10-station exam");
  const { session } = await request(
    "/admin/sessions",
    admin.token,
    "POST",
    {
      examId: exam.id,
      namaSesi: `QA Sesi ${stamp}`,
      waktuMulai: new Date(Date.now() + 3600000).toISOString(),
      waktuSelesai: new Date(Date.now() + 14400000).toISOString(),
      durasiRotasiDetik: 600,
      kapasitasMaksimal: 500,
    },
    201,
  );
  await request(
    `/admin/sessions/${session.id}/participants`,
    admin.token,
    "POST",
    { userIds: users.slice(0, 2).map((u) => u.id) },
    201,
  );
  await request(
    `/admin/sessions/${session.id}/supervisors`,
    admin.token,
    "POST",
    { userIds: [users[2].id] },
    201,
  );
  await request(`/admin/sessions/${session.id}/start`, admin.token, "POST");
  const active = await request(
      "/participant/sessions/active",
      participant.token,
    ),
    foreign = await request("/participant/sessions/active", other.token);
  assert.equal(active.attempts.length, 10);
  assert.equal(active.activeAttempt.status, "BERJALAN");
  pass("Register participants/supervisor and start session");
  const attempt = active.activeAttempt;
  const ps = await connect(participant.token),
    ss = await connect(supervisor.token);
  assert.equal(
    (await ack(ps, "participant:join", { attemptId: foreign.activeAttempt.id }))
      .ok,
    false,
  );
  assert.equal(
    (await ack(ps, "participant:join", { attemptId: attempt.id })).ok,
    true,
  );
  assert.equal(
    (await ack(ss, "monitor:join", { sessionId: session.id })).ok,
    true,
  );
  const events = [];
  ps.on("timer:tick", (p) => events.push(["timer", p]));
  ss.on("session:monitor_tick", (p) => events.push(["monitor", p]));
  await until(
    () =>
      events.some((e) => e[0] === "timer") &&
      events.some((e) => e[0] === "monitor"),
  );
  pass("Authenticated Socket.IO ticks and foreign room denial");
  await request(
    `/participant/attempts/${foreign.activeAttempt.id}`,
    participant.token,
    "GET",
    null,
    403,
  );
  await request(
    `/participant/attempts/${attempt.id}/start`,
    participant.token,
    "POST",
  );
  const detail = await request(
    `/participant/attempts/${attempt.id}`,
    participant.token,
  );
  const action = {
    tipeAksi: detail.scenario.aksiTersedia[0].tipeAksi,
    payload: {},
    clientTimestamp: new Date().toISOString(),
    idempotencyKey: crypto.randomUUID(),
  };
  await request(
    `/participant/attempts/${attempt.id}/actions`,
    participant.token,
    "POST",
    action,
    201,
  );
  await request(
    `/participant/attempts/${attempt.id}/actions`,
    participant.token,
    "POST",
    action,
    200,
  );
  assert.equal(
    await prisma.actionLog.count({
      where: {
        stationAttemptId: attempt.id,
        idempotencyKey: action.idempotencyKey,
      },
    }),
    1,
  );
  pass("Action persistence and idempotent retry");
  await request(
    `/supervisor/attempts/${attempt.id}/incidents`,
    supervisor.token,
    "POST",
    { catatan: "QA insiden integrasi tersimpan di PostgreSQL." },
    201,
  );
  assert.equal(
    (
      await request(
        `/supervisor/sessions/${session.id}/incidents`,
        supervisor.token,
      )
    ).incidents.length,
    1,
  );
  pass("Supervisor incident persistence");
  // Only the newly-created QA attempt clock is advanced, avoiding a 100-minute test.
  await prisma.stationAttempt.update({
    where: { id: attempt.id },
    data: { mulaiAt: new Date(Date.now() - 601000) },
  });
  await request(
    `/participant/attempts/${attempt.id}/actions`,
    participant.token,
    "POST",
    { ...action, idempotencyKey: crypto.randomUUID() },
    409,
  );
  await until(async () => {
    const p = await request("/participant/sessions/active", participant.token);
    return p.activeAttempt?.urutanRotasi === 2;
  });
  pass("Expired action rejected and server rotates station");
  await request(`/admin/attempts/${attempt.id}/result`, admin.token, "PUT", {
    nilai: 85,
    catatan: "QA penilaian tersimpan.",
  });
  const results = await request(
    `/admin/sessions/${session.id}/results`,
    admin.token,
  );
  assert.equal(
    results.participants
      .find((p) => p.userId === users[0].id)
      .attempts.find((a) => a.attemptId === attempt.id).nilai,
    85,
  );
  pass("Grade persisted in result recap");
  const csv = await fetch(
    `${base}/admin/sessions/${session.id}/results/export`,
    { headers: { Authorization: `Bearer ${admin.token}` } },
  );
  assert.equal(csv.status, 200);
  assert.ok((await csv.text()).includes(users[0].nama));
  pass("CSV export from database");
  assert.ok((await request("/admin/audit-logs?q=QA", admin.token)).total > 0);
  pass("Audit log persisted");
  await request("/auth/logout", participant.token, "POST");
  await request(
    "/participant/sessions/active",
    participant.token,
    "GET",
    null,
    401,
  );
  pass("Logout revokes token");
  mkdirSync(new URL("../../.qa/", import.meta.url), { recursive: true });
  writeFileSync(
    new URL("../../.qa/live-fixture.json", import.meta.url),
    JSON.stringify(
      {
        sessionId: session.id,
        examId: exam.id,
        users: users.map(({ id, email, nama }) => ({ id, email, nama })),
        password,
        attemptId: attempt.id,
      },
      null,
      2,
    ),
  );
} finally {
  for (const socket of sockets) socket.disconnect();
  await prisma.$disconnect();
  writeFileSync(
    new URL("../../.qa/live-integration-results.json", import.meta.url),
    JSON.stringify(checks, null, 2),
  );
}
