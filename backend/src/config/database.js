import { PrismaClient } from "@prisma/client";
import { env } from "./env.js";

const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.__oscePrismaClient ||
  new PrismaClient({
    log: env.nodeEnv === "development" ? ["warn", "error"] : ["error"],
  });

if (env.nodeEnv !== "production") {
  globalForPrisma.__oscePrismaClient = prisma;
}

export async function checkDatabaseHealth() {
  await prisma.$queryRaw`SELECT 1`;
  return true;
}
