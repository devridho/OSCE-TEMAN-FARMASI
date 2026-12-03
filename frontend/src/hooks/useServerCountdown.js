import { useEffect, useState } from "react";

export function formatSecondsToClock(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds || 0));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  if (hours > 0) {
    return [hours, minutes, seconds].map((val) => String(val).padStart(2, "0")).join(":");
  }
  return [minutes, seconds].map((val) => String(val).padStart(2, "0")).join(":");
}

/**
 * Hook hitung mundur yang mengacu pada sisa detik resmi dari server.
 * Parameter `syncKey` (mis. serverTime atau attemptId) memaksa anchor diperbarui
 * setiap kali snapshot baru diterima dari REST API atau event Socket.IO `timer:tick`.
 */
export function useServerCountdown(initialSeconds, isRunning, syncKey = "") {
  const normalizedInitial = Math.max(0, Math.floor(initialSeconds ?? 0));
  const [remainingSeconds, setRemainingSeconds] = useState(normalizedInitial);

  useEffect(() => {
    setRemainingSeconds(normalizedInitial);
  }, [normalizedInitial, syncKey]);

  useEffect(() => {
    if (!isRunning) return undefined;

    const anchorMonotonicMs = performance.now();
    const anchorSeconds = normalizedInitial;

    const tick = () => {
      const elapsedSec = Math.floor((performance.now() - anchorMonotonicMs) / 1000);
      const nextValue = Math.max(0, anchorSeconds - elapsedSec);
      setRemainingSeconds(nextValue);
      return nextValue;
    };

    if (tick() === 0) return undefined;

    const intervalId = window.setInterval(() => {
      if (tick() === 0) {
        window.clearInterval(intervalId);
      }
    }, 250);

    return () => window.clearInterval(intervalId);
  }, [normalizedInitial, isRunning, syncKey]);

  const urgency =
    remainingSeconds === 0
      ? "expired"
      : remainingSeconds <= 30
        ? "critical"
        : remainingSeconds <= 120
          ? "warning"
          : "normal";

  return {
    remainingSeconds,
    formattedClock: formatSecondsToClock(remainingSeconds),
    isExpired: remainingSeconds === 0,
    urgency,
  };
}
