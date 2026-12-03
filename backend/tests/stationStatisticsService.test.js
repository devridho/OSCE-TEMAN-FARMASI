import assert from "node:assert/strict";
import test from "node:test";
import { buildSessionResults } from "../src/services/sessionResultService.js";
import {
  buildStationStatistics,
  getStationStatistics,
  summarizeStationResults,
} from "../src/services/stationStatisticsService.js";
import { buildRawSession } from "./fixtures/sessionResultsFixture.js";

const NOW = Date.parse("2026-12-10T10:00:00.000Z");

test("summarizeStationResults menghitung rata-rata, median, simpangan, distribusi", () => {
  const participants = [
    { attempts: [{ stationId: "s", status: "DINILAI", nilai: 60 }] },
    { attempts: [{ stationId: "s", status: "DINILAI", nilai: 80 }] },
    { attempts: [{ stationId: "s", status: "DINILAI", nilai: 90 }] },
    { attempts: [{ stationId: "s", status: "DINILAI", nilai: 70 }] },
    { attempts: [{ stationId: "s", status: "TERKUNCI", nilai: null }] },
    { attempts: [{ stationId: "s", status: "BELUM", nilai: null }] },
  ];
  const s = summarizeStationResults("s", participants, 70);
  assert.equal(s.gradedCount, 4);
  assert.equal(s.average, 75);
  assert.equal(s.min, 60);
  assert.equal(s.max, 90);
  assert.equal(s.median, 75);
  assert.equal(s.stdDev, 11.2);
  assert.equal(s.belowPassing, 1);
  assert.equal(s.pendingGrade, 1);
  assert.equal(s.notStarted, 1);
  assert.equal(s.passRate, 75);
  assert.deepEqual(s.distribution.map((d) => d.count), [0, 1, 1, 1, 1]);

  const empty = summarizeStationResults("x", participants, 70);
  assert.equal(empty.average, null);
  assert.equal(empty.passRate, null);
});

test("buildStationStatistics menandai station tersulit & termudah", () => {
  const stats = buildStationStatistics(buildSessionResults(buildRawSession(), NOW));
  const byId = Object.fromEntries(stats.stations.map((s) => [s.id, s]));
  assert.equal(byId["st-1"].average, 75.3);
  assert.equal(byId["st-2"].average, 75);
  assert.equal(byId["st-3"].average, 74.3);
  assert.equal(byId["st-1"].pendingGrade, 1);
  assert.equal(stats.highlights.tersulit.stationId, "st-3");
  assert.equal(stats.highlights.termudah.stationId, "st-1");
  assert.equal(stats.highlights.totalDinilai, 7);
  assert.equal(stats.highlights.persenLulusKeseluruhan, 71);
  assert.equal(stats.totalParticipants, 3);
});

test("getStationStatistics memuat sesi atau 404", async () => {
  const prisma = { session: { findUnique: async () => buildRawSession() } };
  const res = await getStationStatistics("ses-1", { prisma, nowMs: NOW });
  assert.equal(res.stations.length, 3);
  const missing = { session: { findUnique: async () => null } };
  await assert.rejects(() => getStationStatistics("ses-x", { prisma: missing }), (err) => err.statusCode === 404);
});
