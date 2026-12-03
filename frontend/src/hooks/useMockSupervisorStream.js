import { useEffect, useRef } from "react";
import { STATION_TITLES } from "../features/pengawas/mockSupervisorMonitor";

/**
 * Simulasi stream Socket.IO real-time (`timer:tick`, `participant:progress`, `rotation:next`)
 * untuk papan pantau pengawas pada mode data tiruan.
 * Berhenti otomatis saat paused atau saat simulasi koneksi terputus aktif.
 */
export function useMockSupervisorStream({
  enabled = false,
  paused = false,
  disconnected = false,
  selectedSessionId = "",
  onTickSessions,
  onStreamEvent,
}) {
  const tickCounterRef = useRef(0);
  const onTickRef = useRef(onTickSessions);
  const onEventRef = useRef(onStreamEvent);

  useEffect(() => {
    onTickRef.current = onTickSessions;
  }, [onTickSessions]);

  useEffect(() => {
    onEventRef.current = onStreamEvent;
  }, [onStreamEvent]);

  useEffect(() => {
    if (!enabled || paused || disconnected || !selectedSessionId) {
      return undefined;
    }

    const timerId = window.setInterval(() => {
      tickCounterRef.current += 1;
      const tickNum = tickCounterRef.current;
      const nowIso = new Date().toISOString();

      onTickRef.current?.((prevSessions) =>
        prevSessions.map((ses) => {
          if (ses.id !== selectedSessionId || ses.status !== "BERJALAN") return ses;

          let actionBumped = false;
          const nextParticipants = ses.participants.map((p) => {
            if (p.status !== "BERJALAN") return p;

            const nextSec = Math.max(0, (p.sisaWaktuDetik ?? 0) - 1);

            // Waktu habis -> rotasi otomatis ke station berikutnya atau SELESAI
            if (nextSec === 0) {
              if (p.currentStationIndex >= 10) {
                onEventRef.current?.({
                  id: `evt-${p.participantId}-${Date.now()}`,
                  time: nowIso,
                  message: `${p.nama} (${p.nomorPeserta}) menyelesaikan Station #10. Status: SELESAI.`,
                });
                return {
                  ...p,
                  status: "SELESAI",
                  sisaWaktuDetik: 0,
                  lastActivityAt: nowIso,
                };
              }

              const nextStationIdx = p.currentStationIndex + 1;
              const nextStationName =
                STATION_TITLES[(nextStationIdx - 1) % STATION_TITLES.length];
              onEventRef.current?.({
                id: `evt-${p.participantId}-${Date.now()}`,
                time: nowIso,
                message: `Rotasi otomatis: ${p.nama} berpindah ke Station #${nextStationIdx} (${nextStationName}).`,
              });
              return {
                ...p,
                currentStationIndex: nextStationIdx,
                activeAttemptId: `att-${p.participantId}-${String(nextStationIdx).padStart(2, "0")}`,
                activeStationName: nextStationName,
                sisaWaktuDetik: 600,
                lastActivityAt: nowIso,
              };
            }

            // Setiap 7 detik, satu peserta aktif mensimulasikan pengiriman aksi baru
            if (!actionBumped && tickNum % 7 === 0) {
              actionBumped = true;
              return {
                ...p,
                sisaWaktuDetik: nextSec,
                actionCount: (p.actionCount || 0) + 1,
                lastActivityAt: nowIso,
              };
            }

            return {
              ...p,
              sisaWaktuDetik: nextSec,
            };
          });

          return {
            ...ses,
            participants: nextParticipants,
          };
        }),
        nowIso
      );
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [enabled, paused, disconnected, selectedSessionId]);
}
