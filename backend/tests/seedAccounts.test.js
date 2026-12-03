import assert from "node:assert/strict";
import { test } from "node:test";
import { DEMO_SEED_PASSWORD, listSeedAccounts, resolveSeedPassword } from "../prisma/seedAccounts.js";

test("akun seed: email, nomor peserta, dan kode pengawas unik serta berformat benar", () => {
  const accounts = listSeedAccounts();
  const emails = accounts.map((a) => a.email.toLowerCase());
  assert.equal(new Set(emails).size, emails.length, "email duplikat");

  const nomor = accounts.filter((a) => a.role === "PESERTA").map((a) => a.nomorPeserta);
  assert.equal(new Set(nomor).size, nomor.length, "nomor peserta duplikat");
  nomor.forEach((n) => assert.match(n, /^OSCE-\d{4}-\d{4}$/));

  const kode = accounts.filter((a) => a.role === "PENGAWAS").map((a) => a.kodePengawas);
  assert.equal(new Set(kode).size, kode.length, "kode pengawas duplikat");
  kode.forEach((k) => assert.match(k, /^PGW-\d{3}$/));

  accounts.forEach((a) => {
    assert.ok(["ADMIN", "PENGAWAS", "PESERTA"].includes(a.role));
    assert.match(a.email, /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/);
    if (a.role !== "PESERTA") assert.equal(a.nomorPeserta, null);
    if (a.role !== "PENGAWAS") assert.equal(a.kodePengawas, null);
  });
});

test("akun seed: tiga akun demo halaman masuk aktif dan satu akun nonaktif", () => {
  const byEmail = Object.fromEntries(listSeedAccounts().map((a) => [a.email, a]));
  assert.equal(byEmail["admin@osce.id"].role, "ADMIN");
  assert.equal(byEmail["pengawas@osce.id"].role, "PENGAWAS");
  assert.equal(byEmail["peserta@osce.id"].role, "PESERTA");
  ["admin@osce.id", "pengawas@osce.id", "peserta@osce.id"].forEach((e) => assert.equal(byEmail[e].isActive, true));
  assert.equal(byEmail["nonaktif@osce.id"].isActive, false);
  assert.equal(listSeedAccounts().filter((a) => !a.isActive).length, 1);
});

test("kata sandi seed: demo di pengembangan, wajib env di production", () => {
  assert.equal(resolveSeedPassword({ NODE_ENV: "development" }), DEMO_SEED_PASSWORD);
  assert.equal(resolveSeedPassword({}), DEMO_SEED_PASSWORD);
  assert.throws(() => resolveSeedPassword({ NODE_ENV: "production" }), /wajib menyetel SEED_DEFAULT_PASSWORD/);
  assert.throws(
    () => resolveSeedPassword({ NODE_ENV: "production", SEED_DEFAULT_PASSWORD: "Pendek123" }),
    /minimal 12 karakter/
  );
  assert.equal(
    resolveSeedPassword({ NODE_ENV: "production", SEED_DEFAULT_PASSWORD: "PanjangSekali2026" }),
    "PanjangSekali2026"
  );
  assert.throws(() => resolveSeedPassword({ SEED_DEFAULT_PASSWORD: "tanpaangka" }), /huruf serta angka/);
});
