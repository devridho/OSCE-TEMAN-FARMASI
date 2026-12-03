import dotenv from "dotenv";

dotenv.config();

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || "development",
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:5173",
  databaseUrl: process.env.DATABASE_URL || "",
  jwtSecret:
    process.env.JWT_SECRET || "dev-only-insecure-osce-farma-3d-secret-change-in-production",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "12h",
  schedulerTickMs: Math.max(250, Number(process.env.SCHEDULER_TICK_MS || 1000)),
};
