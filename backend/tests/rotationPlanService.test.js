import assert from "node:assert/strict";
import test from "node:test";
import {
  buildStationAttemptBlueprints,
  computeBalancedStartRotation,
  generateCyclicRotationOrder,
  resolveStationDurationSeconds,
} from "../src/services/rotationPlanService.js";

const SAMPLE_STATIONS = Array.from({ length: 10 }, (_, idx) => ({
  id: `st-${idx + 1}`,
  urutan: idx + 1,
  nama: `Station ${idx + 1}`,
  isActive: true,
}));

test("generateCyclicRotationOrder merotasi 10 station secara siklik dari nomorRotasiAwal", () => {
  const ordered = generateCyclicRotationOrder(SAMPLE_STATIONS, 4);
  assert.equal(ordered.length, 10);
  assert.deepEqual(
    ordered.map((s) => s.urutan),
    [4, 5, 6, 7, 8, 9, 10, 1, 2, 3]
  );
});

test("buildStationAttemptBlueprints menghasilkan urutanRotasi 1..10 tanpa duplikat stationId", () => {
  const blueprints = buildStationAttemptBlueprints({
    stations: SAMPLE_STATIONS,
    nomorRotasiAwal: 7,
    durationSeconds: 600,
  });

  assert.equal(blueprints.length, 10);
  assert.equal(blueprints[0].stationId, "st-7");
  assert.equal(blueprints[0].urutanRotasi, 1);
  assert.equal(blueprints[9].stationId, "st-6");
  assert.equal(blueprints[9].urutanRotasi, 10);
  assert.equal(new Set(blueprints.map((b) => b.stationId)).size, 10);
});

test("computeBalancedStartRotation membagi 500 peserta secara merata ke 10 station awal", () => {
  const buckets = new Map();
  for (let i = 0; i < 500; i += 1) {
    const start = computeBalancedStartRotation(i, 10);
    buckets.set(start, (buckets.get(start) || 0) + 1);
  }
  assert.equal(buckets.size, 10);
  for (let s = 1; s <= 10; s += 1) {
    assert.equal(buckets.get(s), 50);
  }
});

test("resolveStationDurationSeconds memprioritaskan override durasiRotasiDetik sesi", () => {
  assert.equal(resolveStationDurationSeconds({ durasiRotasiDetik: 480 }, { durasiStationDetik: 600 }), 480);
  assert.equal(resolveStationDurationSeconds({ durasiRotasiDetik: null }, { durasiStationDetik: 600 }), 600);
});
