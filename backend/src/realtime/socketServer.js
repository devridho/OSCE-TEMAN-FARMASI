import { Server } from "socket.io";
import { prisma as defaultPrisma } from "../config/database.js";
import { env } from "../config/env.js";
import { resolveAuthUser } from "../middleware/authenticate.js";
import { assertSupervisorCanAccessSession } from "../services/supervisorMonitorService.js";
import { examRoom, participantRoom, sessionRoom, userRoom } from "./rooms.js";

let ioInstance = null;

function extractSocketToken(socket) {
  const fromAuth = socket.handshake?.auth?.token;
  if (fromAuth) return String(fromAuth).replace(/^Bearer\s+/i, "");

  const header = socket.handshake?.headers?.authorization || "";
  if (header.startsWith("Bearer ")) {
    return header.slice(7).trim();
  }
  return "";
}

export function createRealtimeEmitter(io) {
  return {
    /**
     * Pembaruan sisa waktu terarah ke ruang peserta individual (`participant:{attemptId}`).
     */
    emitTimerTick({
      attemptId,
      stationId,
      urutanRotasi = null,
      participantId = null,
      sisaDetik,
      serverTime,
    }) {
      if (!io || !attemptId) return;
      io.to(participantRoom(attemptId)).emit("timer:tick", {
        attemptId,
        stationId,
        urutanRotasi,
        participantId,
        sisaDetik,
        serverTime,
      });
    },

    /**
     * Siaran teragregasi status & sisa waktu seluruh peserta aktif dalam satu sesi
     * ke ruang pengawas (`session:{sessionId}`) dan admin (`exam:{examId}`).
     * Menghindari banjir 500 event terpisah per detik pada browser pengawas.
     */
    emitSessionMonitorTick({
      sessionId,
      examId = null,
      serverTime,
      participants = [],
    }) {
      if (!io || !sessionId) return;
      const payload = {
        sessionId,
        serverTime,
        activeCount: participants.length,
        participants,
      };
      io.to(sessionRoom(sessionId)).emit("session:monitor_tick", payload);
      if (examId) {
        io.to(examRoom(examId)).emit("session:monitor_tick", payload);
      }
    },

    emitStationLocked({
      attemptId,
      stationId,
      urutanRotasi = null,
      userId,
      sessionId,
      lockedAt,
      reason = "TIME_EXPIRED",
      serverTime,
    }) {
      if (!io || !attemptId) return;
      const payload = {
        attemptId,
        stationId,
        urutanRotasi,
        lockedAt: lockedAt || serverTime,
        reason,
        serverTime,
      };
      io.to(participantRoom(attemptId)).emit("station:locked", payload);
      if (userId) io.to(userRoom(userId)).emit("station:locked", payload);
      if (sessionId) io.to(sessionRoom(sessionId)).emit("station:locked", payload);
    },

    emitRotationNext({
      attemptId,
      userId,
      sessionId = null,
      stationBerikutnya = null,
      examFinished = false,
      serverTime,
    }) {
      if (!io) return;
      const payload = {
        attemptId,
        stationBerikutnya,
        examFinished,
        serverTime,
      };
      if (attemptId) io.to(participantRoom(attemptId)).emit("rotation:next", payload);
      if (userId) io.to(userRoom(userId)).emit("rotation:next", payload);
      if (sessionId) io.to(sessionRoom(sessionId)).emit("rotation:next", payload);
    },

    emitParticipantProgress({
      sessionId,
      examId,
      participantId,
      stationIndex,
      status,
      attemptId,
      serverTime,
    }) {
      if (!io) return;
      const payload = {
        participantId,
        stationIndex,
        status,
        attemptId,
        serverTime,
      };
      if (sessionId) io.to(sessionRoom(sessionId)).emit("participant:progress", payload);
      if (examId) io.to(examRoom(examId)).emit("participant:progress", payload);
    },

    emitSessionStatus({ sessionId, examId, status, serverTime }) {
      if (!io || !sessionId) return;
      const payload = { sessionId, status, serverTime };
      io.to(sessionRoom(sessionId)).emit("session:status", payload);
      if (examId) io.to(examRoom(examId)).emit("session:status", payload);
    },

    emitIncidentCreated({
      sessionId,
      examId = null,
      attemptId,
      incidentId = null,
      participantId = null,
      stationIndex = null,
      catatan,
      reportedBy,
      serverTime,
    }) {
      if (!io || !sessionId) return;
      const payload = {
        incidentId,
        attemptId,
        participantId,
        stationIndex,
        catatan,
        reportedBy,
        serverTime,
      };
      io.to(sessionRoom(sessionId)).emit("incident:created", payload);
      if (examId) io.to(examRoom(examId)).emit("incident:created", payload);
    },
  };
}

export function initSocketServer(httpServer, { prisma = defaultPrisma } = {}) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.corsOrigin,
      credentials: true,
    },
  });

  // Autentikasi soket memakai inti yang sama dengan HTTP: token dicabut / akun nonaktif ikut ditolak.
  io.use(async (socket, next) => {
    try {
      socket.user = await resolveAuthUser(extractSocketToken(socket), { prisma });
      return next();
    } catch (err) {
      return next(new Error(`${err.code || "INVALID_TOKEN"}: ${err.message || "Token Socket.IO tidak valid."}`));
    }
  });

  io.on("connection", (socket) => {
    if (socket.user?.id) {
      socket.join(userRoom(socket.user.id));
    }

    socket.on("participant:join", async (payload = {}, ack) => {
      if (socket.user?.role !== "PESERTA") {
        ack?.({ ok: false, error: "Hanya peserta yang dapat bergabung ke ruang attempt." });
        return;
      }
      const attemptId = payload?.attemptId;
      if (!attemptId || typeof attemptId !== "string") {
        ack?.({ ok: false, error: "attemptId wajib diisi." });
        return;
      }
      try {
        const attempt = await prisma.stationAttempt.findUnique({ where: { id: attemptId }, select: { examParticipant: { select: { userId: true } } } });
        if (attempt?.examParticipant?.userId !== socket.user.id) {
          ack?.({ ok: false, error: 'Akses attempt ditolak.' }); return;
        }
        await socket.join(participantRoom(attemptId));
        ack?.({ ok: true, room: participantRoom(attemptId) });
      } catch { ack?.({ ok: false, error: 'Ruang attempt tidak tersedia.' }); }
    });

    socket.on("participant:leave", (payload = {}, ack) => {
      const attemptId = payload?.attemptId;
      if (attemptId && typeof attemptId === "string") {
        socket.leave(participantRoom(attemptId));
      }
      ack?.({ ok: true });
    });

    socket.on("monitor:join", async (payload = {}, ack) => {
      if (!["PENGAWAS", "ADMIN"].includes(socket.user?.role)) {
        ack?.({ ok: false, error: "Hanya pengawas atau admin yang dapat memantau sesi." });
        return;
      }
      const sessionId = payload?.sessionId;
      if (!sessionId || typeof sessionId !== "string") {
        ack?.({ ok: false, error: "sessionId wajib diisi." });
        return;
      }

      try {
        await assertSupervisorCanAccessSession(socket.user, sessionId, { prisma });
        socket.join(sessionRoom(sessionId));
        ack?.({ ok: true, room: sessionRoom(sessionId) });
      } catch (err) {
        ack?.({ ok: false, error: err.message || "Akses ruang pantau sesi ditolak." });
      }
    });

    socket.on("monitor:leave", (payload = {}, ack) => {
      const sessionId = payload?.sessionId;
      if (sessionId && typeof sessionId === "string") {
        socket.leave(sessionRoom(sessionId));
      }
      ack?.({ ok: true });
    });
  });

  ioInstance = io;
  return io;
}

export function getRealtimeEmitter() {
  return createRealtimeEmitter(ioInstance);
}

/**
 * Putuskan semua soket milik pengguna (setelah logout / akun dinonaktifkan) agar kanal realtime
 * tidak tetap terbuka dengan token yang sudah dicabut. Klien menerima `auth:revoked` lebih dulu.
 */
export function disconnectUserSockets(userId, reason = "LOGOUT", io = ioInstance) {
  if (!io || !userId) return 0;
  const room = userRoom(userId);
  const count = io.sockets?.adapter?.rooms?.get(room)?.size || 0;
  io.to(room).emit("auth:revoked", { reason });
  io.in(room).disconnectSockets(true);
  return count;
}
