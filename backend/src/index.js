import http from "node:http";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { startExamScheduler } from "./jobs/examScheduler.js";
import { initSocketServer } from "./realtime/socketServer.js";

// Token ditandatangani dengan JWT_SECRET; nilai cadangan di config/env.js hanya untuk pengembangan.
if (env.nodeEnv === "production" && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  console.error("[OSCE Farma 3D Backend] JWT_SECRET wajib disetel (minimal 32 karakter) di production.");
  process.exit(1);
}

const app = createApp();
const server = http.createServer(app);

initSocketServer(server);
const stopScheduler = startExamScheduler({ intervalMs: env.schedulerTickMs });

server.listen(env.port, () => {
  console.log(
    `[OSCE Farma 3D Backend] REST & Socket.IO berjalan pada port ${env.port} (${env.nodeEnv})`
  );
});

function gracefulShutdown() {
  stopScheduler();
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGTERM", gracefulShutdown);
process.on("SIGINT", gracefulShutdown);
