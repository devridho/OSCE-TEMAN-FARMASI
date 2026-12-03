import assert from "node:assert/strict";
import test from "node:test";
import { createRealtimeEmitter } from "../src/realtime/socketServer.js";

function createFakeIo() {
  const events = [];
  const io = {
    to(room) {
      return {
        emit(event, payload) {
          events.push({ room, event, payload });
        },
      };
    },
  };
  return { io, events };
}

test("createRealtimeEmitter memancarkan timer:tick terarah ke room participant dan session:monitor_tick teragregasi ke room session", () => {
  const { io, events } = createFakeIo();
  const emitter = createRealtimeEmitter(io);

  emitter.emitTimerTick({
    attemptId: "att-1",
    stationId: "st-1",
    urutanRotasi: 1,
    participantId: "ep-1",
    sisaDetik: 120,
    serverTime: "2026-12-02T08:08:00.000Z",
  });

  emitter.emitSessionMonitorTick({
    sessionId: "ses-1",
    examId: "exm-1",
    serverTime: "2026-12-02T08:08:00.000Z",
    participants: [
      { participantId: "ep-1", attemptId: "att-1", stationId: "st-1", urutanRotasi: 1, sisaDetik: 120, status: "BERJALAN" },
      { participantId: "ep-2", attemptId: "att-2", stationId: "st-2", urutanRotasi: 2, sisaDetik: 340, status: "BERJALAN" },
    ],
  });

  assert.equal(events[0].room, "participant:att-1");
  assert.equal(events[0].event, "timer:tick");

  const monitorEvents = events.filter((e) => e.event === "session:monitor_tick");
  assert.equal(monitorEvents.length, 2);
  assert.deepEqual(
    monitorEvents.map((e) => e.room),
    ["session:ses-1", "exam:exm-1"]
  );
  assert.equal(monitorEvents[0].payload.activeCount, 2);
});

test("createRealtimeEmitter memancarkan station:locked dan rotation:next ke semua room relevan", () => {
  const { io, events } = createFakeIo();
  const emitter = createRealtimeEmitter(io);

  emitter.emitStationLocked({
    attemptId: "att-1",
    stationId: "st-1",
    urutanRotasi: 1,
    userId: "u-1",
    sessionId: "ses-1",
    reason: "TIME_EXPIRED",
    serverTime: "2026-12-02T08:10:00.000Z",
  });

  emitter.emitRotationNext({
    attemptId: "att-1",
    userId: "u-1",
    sessionId: "ses-1",
    stationBerikutnya: { attemptId: "att-2", urutanRotasi: 2 },
    examFinished: false,
    serverTime: "2026-12-02T08:10:00.000Z",
  });

  const lockedRooms = events.filter((e) => e.event === "station:locked").map((e) => e.room);
  const rotationRooms = events.filter((e) => e.event === "rotation:next").map((e) => e.room);

  assert.deepEqual(lockedRooms, ["participant:att-1", "user:u-1", "session:ses-1"]);
  assert.deepEqual(rotationRooms, ["participant:att-1", "user:u-1", "session:ses-1"]);
});
