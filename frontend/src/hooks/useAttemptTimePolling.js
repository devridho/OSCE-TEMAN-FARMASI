import { useCallback, useEffect, useRef, useState } from "react";
import { fetchMockAttemptRemainingTime } from "../features/peserta/mockParticipantSession";

/**
 * Fallback polling REST untuk GET /api/participant/attempts/:id/time dan /api/participant/status/poll.
 * Sesuai PRD: real-time (Socket.IO) bukan jalur kritis. Jika kanal real-time terputus,
 * hook ini otomatis melakukan polling berkala dengan interval adaptif (3 dtk saat <= 30 dtk,
 * 10 dtk saat normal) dan menyimpan riwayat sinkronisasi terakhir.
 */
export function useAttemptTimePolling({
  attempt,
  durationSeconds = 600,
  enabled = false,
  socketConnected = false,
  intervalMs = 10000,
  adaptive = true,
  simulateError = false,
  onSync,
}) {
  const [isPolling, setIsPolling] = useState(false);
  const [pollCount, setPollCount] = useState(0);
  const [lastPollAt, setLastPollAt] = useState(null);
  const [pollError, setPollError] = useState("");
  const [pollHistory, setPollHistory] = useState([]);

  const attemptRef = useRef(attempt);
  const onSyncRef = useRef(onSync);
  const simulateErrorRef = useRef(simulateError);

  useEffect(() => {
    attemptRef.current = attempt;
  }, [attempt]);

  useEffect(() => {
    onSyncRef.current = onSync;
  }, [onSync]);

  useEffect(() => {
    simulateErrorRef.current = simulateError;
  }, [simulateError]);

  const effectiveIntervalMs =
    adaptive && attempt && (attempt.sisaWaktuDetik ?? durationSeconds) <= 30
      ? Math.min(intervalMs, 3000)
      : intervalMs;

  const pollNow = useCallback(async () => {
    const currentAttempt = attemptRef.current;
    if (!currentAttempt) return null;

    setIsPolling(true);
    setPollError("");
    try {
      if (simulateErrorRef.current) {
        throw new Error("Polling REST cadangan gagal menjangkau server (simulasi gangguan jaringan).");
      }

      const snapshot = await fetchMockAttemptRemainingTime(currentAttempt, durationSeconds);
      setLastPollAt(snapshot.serverTime);
      setPollCount((count) => count + 1);
      setPollHistory((prev) => [
        {
          id: `${snapshot.attemptId}-${Date.now()}`,
          serverTime: snapshot.serverTime,
          sisaWaktuDetik: snapshot.sisaWaktuDetik,
          status: snapshot.status,
          ok: true,
        },
        ...prev.slice(0, 4),
      ]);
      onSyncRef.current?.(snapshot);
      return snapshot;
    } catch (err) {
      const message = err.message || "Gagal menyinkronkan waktu dari REST fallback.";
      setPollError(message);
      setPollHistory((prev) => [
        {
          id: `err-${Date.now()}`,
          serverTime: new Date().toISOString(),
          sisaWaktuDetik: currentAttempt.sisaWaktuDetik ?? 0,
          status: "ERROR",
          ok: false,
          error: message,
        },
        ...prev.slice(0, 4),
      ]);
      return null;
    } finally {
      setIsPolling(false);
    }
  }, [durationSeconds]);

  const shouldFallbackPoll = Boolean(enabled && !socketConnected && attempt?.id);

  useEffect(() => {
    if (!shouldFallbackPoll) return undefined;

    pollNow();

    const timerId = window.setInterval(() => {
      pollNow();
    }, effectiveIntervalMs);

    return () => window.clearInterval(timerId);
  }, [shouldFallbackPoll, attempt?.id, effectiveIntervalMs, pollNow]);

  const syncChannel = !enabled
    ? "idle"
    : socketConnected
      ? "socket"
      : pollError
        ? "rest_error"
        : "rest_polling";

  return {
    syncChannel,
    effectiveIntervalMs,
    isFallbackActive: shouldFallbackPoll,
    isPolling,
    pollCount,
    lastPollAt,
    pollError,
    pollHistory,
    pollNow,
  };
}
