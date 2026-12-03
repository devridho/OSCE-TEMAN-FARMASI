import assert from "node:assert/strict";
import test from "node:test";
import {
  buildExportFilename,
  exportSessionResultsCsv,
  toCsvCell,
} from "../src/services/resultExportService.js";
import { buildRawSession } from "./fixtures/sessionResultsFixture.js";

const ADMIN = { id: "adm-1", role: "ADMIN", nama: "Administrator OSCE" };
const NOW = Date.parse("2026-12-10T10:00:00.000Z");

function fakePrisma(raw = buildRawSession()) {
  const audits = [];
  return {
    audits,
    session: { findUnique: async () => raw },
    auditLog: { create: async ({ data }) => audits.push(data) },
  };
}

test("toCsvCell meng-escape kutip/koma dan menetralkan formula injection", () => {
  assert.equal(toCsvCell('Nama, "Panggilan"'), '"Nama, ""Panggilan"""');
  assert.equal(toCsvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(toCsvCell("@cmd"), "'@cmd");
  assert.equal(toCsvCell(null), "");
  assert.equal(toCsvCell(80.5), "80.5");
});

test("ekspor peserta: BOM, header S01..Sn, sel kosong/'Belum dinilai', status, audit", async () => {
  const prisma = fakePrisma();
  const out = await exportSessionResultsCsv(ADMIN, "ses-1", {}, { prisma, nowMs: NOW });
  assert.ok(out.content.startsWith("﻿"));
  const lines = out.content.slice(1).split("\r\n");
  assert.equal(lines[0], "No. Peserta,Nama,Email,S01,S02,S03,Rata-rata,Station Lulus Ambang,Station Dinilai,Status");
  assert.equal(lines[1], "OSCE-1,Ayu,ayu@osce.id,80,90,70,80,3,3,Lulus");
  assert.equal(lines[2], "OSCE-2,Bima,bima@osce.id,70.5,60,65,65.2,1,3,Tidak Lulus");
  assert.equal(lines[3], "OSCE-3,Citra,citra@osce.id,Belum dinilai,,88,88,1,1,Dalam Proses");
  assert.equal(out.rowCount, 3);
  assert.equal(out.filename, "rekap-peserta-gelombang-1-2026-12-10.csv");
  assert.deepEqual(prisma.audits[0].metadata, { type: "peserta", rowCount: 3 });
  assert.equal(prisma.audits[0].aksi, "RESULTS_EXPORTED");
});

test("ekspor station: ringkasan per station termasuk median", async () => {
  const out = await exportSessionResultsCsv(ADMIN, "ses-1", { type: "STATION" }, { prisma: fakePrisma(), nowMs: NOW });
  const lines = out.content.slice(1).split("\r\n");
  assert.equal(
    lines[0],
    "Station,Nama Station,Kode Skenario,Rata-rata,Nilai Min,Nilai Maks,Median,Persen Lulus Ambang,Di Bawah Ambang,Dinilai,Menunggu Nilai,Belum Dikerjakan"
  );
  assert.equal(lines[1], "S01,Station 1,SCN-01,75.3,70.5,80,75.3,100,0,2,1,0");
  assert.equal(out.rowCount, 3);
});

test("ekspor menolak jenis tidak dikenal, sesi tanpa peserta, dan sesi hilang", async () => {
  await assert.rejects(
    () => exportSessionResultsCsv(ADMIN, "ses-1", { type: "xlsx" }, { prisma: fakePrisma() }),
    (err) => err.statusCode === 400 && err.code === "INVALID_EXPORT_TYPE"
  );
  const empty = buildRawSession();
  empty.participants = [];
  const prisma = fakePrisma(empty);
  await assert.rejects(
    () => exportSessionResultsCsv(ADMIN, "ses-1", {}, { prisma }),
    (err) => err.statusCode === 422 && err.code === "NO_RESULTS"
  );
  assert.equal(prisma.audits.length, 0);
  await assert.rejects(
    () => exportSessionResultsCsv(ADMIN, "ses-x", {}, { prisma: fakePrisma(null) }),
    (err) => err.statusCode === 404
  );
});

test("buildExportFilename menghasilkan slug ASCII aman", () => {
  assert.equal(buildExportFilename("station", 'Gelombang "Pagi" / Ruang É', NOW), "rekap-station-gelombang-pagi-ruang-e-2026-12-10.csv");
  assert.equal(buildExportFilename("peserta", "", NOW), "rekap-peserta-sesi-2026-12-10.csv");
});
