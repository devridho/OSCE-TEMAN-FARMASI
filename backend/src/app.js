import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { checkDatabaseHealth } from "./config/database.js";
import { getSchedulerHealth } from "./jobs/examScheduler.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import adminRoutes from "./routes/adminRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import participantRoutes from "./routes/participantRoutes.js";
import simulationRoutes from "./routes/simulationRoutes.js";
import supervisorRoutes from "./routes/supervisorRoutes.js";
import { getServerClockSnapshot } from "./services/timerService.js";
import { requestContextMiddleware } from "./utils/requestContext.js";

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: env.corsOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "256kb" }));
  // Konteks IP & user agent untuk log audit (dibaca auditService tanpa meneruskan req).
  app.use(requestContextMiddleware);

  app.get("/api/health", async (_req, res) => {
    const clock = getServerClockSnapshot();
    let database = 'ok';
    try { await checkDatabaseHealth(); } catch { database = 'unavailable'; }
    const scheduler = getSchedulerHealth();
    const healthy = database === 'ok' && scheduler.isRunning && scheduler.lastTickAt && Date.now() - Date.parse(scheduler.lastTickAt) < 30000;
    res.status(healthy ? 200 : 503).json({
      status: healthy ? "ok" : 'unavailable',
      database,
      service: "osce-farma-3d-backend",
      serverTime: clock.serverTime,
      scheduler: { isRunning: scheduler.isRunning, lastTickAt: scheduler.lastTickAt, tickCount: scheduler.tickCount, totalErrors: scheduler.totalErrors },
    });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/participant", participantRoutes);
  app.use("/api/simulation", simulationRoutes);
  app.use("/api/supervisor", supervisorRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
