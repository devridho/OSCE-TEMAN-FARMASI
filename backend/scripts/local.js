import EmbeddedPostgres from "embedded-postgres";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const backend = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const local = resolve(backend, "../.local");
mkdirSync(local, { recursive: true });
const credentialsFile = resolve(local, "database.json");
if (!existsSync(credentialsFile))
  writeFileSync(
    credentialsFile,
    JSON.stringify({
      password: randomBytes(24).toString("hex"),
      jwt: randomBytes(48).toString("hex"),
    }),
    { mode: 0o600 },
  );
const credentials = JSON.parse(readFileSync(credentialsFile, "utf8"));
const databaseDir = resolve(local, "postgres");
const pg = new EmbeddedPostgres({
  databaseDir,
  user: "osce",
  password: credentials.password,
  port: 55432,
  persistent: true,
  authMethod: "scram-sha-256",
  postgresFlags: ["-h", "127.0.0.1"],
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  onLog: () => {},
  onError: () => {},
});
if (!existsSync(resolve(databaseDir, "PG_VERSION"))) await pg.initialise();
await pg.start();
const client = pg.getPgClient();
await client.connect();
if (
  !(
    await client.query("SELECT 1 FROM pg_database WHERE datname = 'osce_local'")
  ).rowCount
)
  await client.query("CREATE DATABASE osce_local");
await client.end();
const childEnv = {
  ...process.env,
  DATABASE_URL: `postgresql://osce:${credentials.password}@127.0.0.1:55432/osce_local?schema=public`,
  JWT_SECRET: credentials.jwt,
  PORT: "4000",
  CORS_ORIGIN: "http://localhost:5173",
};
const run = (args) =>
  new Promise((ok, fail) => {
    const child = spawn(process.execPath, args, {
      cwd: backend,
      env: childEnv,
      stdio: "inherit",
      windowsHide: true,
    });
    child.on("error", fail);
    child.on("exit", (code) =>
      code === 0 ? ok() : fail(new Error(`Proses gagal: ${args[0]} (${code})`)),
    );
  });
let api;
let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  api?.kill();
  await pg.stop();
  process.exit(0);
}
process.on("SIGINT", close);
process.on("SIGTERM", close);
try {
  await run(["node_modules/prisma/build/index.js", "generate"]);
  if (process.argv.includes("--repair-initial-bom"))
    await run([
      "node_modules/prisma/build/index.js",
      "migrate",
      "resolve",
      "--rolled-back",
      "20261202000100_init_osce_schema",
    ]);
  await run(["node_modules/prisma/build/index.js", "migrate", "deploy"]);
  await run(["prisma/seed.js"]);
  console.log(
    "PostgreSQL lokal siap pada 127.0.0.1:55432. Data persisten di .local/postgres.",
  );
  api = spawn(process.execPath, ["src/index.js"], {
    cwd: backend,
    env: childEnv,
    stdio: "inherit",
    windowsHide: true,
  });
  api.on("exit", close);
} catch (error) {
  console.error(error.message);
  await pg.stop();
  process.exitCode = 1;
}
