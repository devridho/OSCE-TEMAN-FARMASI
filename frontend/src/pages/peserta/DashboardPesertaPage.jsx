import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import ActiveStationCard from "../../components/peserta/ActiveStationCard";
import ParticipantTopNav from "../../components/peserta/ParticipantTopNav";
import SessionWaitingPanel from "../../components/peserta/SessionWaitingPanel";
import StationTransitionBanner from "../../components/peserta/StationTransitionBanner";
import UnregisteredParticipantNotice from "../../components/peserta/UnregisteredParticipantNotice";
import {
  fetchMockActiveParticipantSession,
  startMockStationAttempt,
} from "../../features/peserta/mockParticipantSession";
import {
  advanceStationRotation,
  setActiveAttemptRemainingSeconds,
} from "../../features/peserta/stationRotation";
import { useAttemptTimePolling } from "../../hooks/useAttemptTimePolling";
import { useServerCountdown } from "../../hooks/useServerCountdown";

const SCENARIO_OPTIONS = [
  { id: "BERJALAN", label: "Sesi Berjalan" },
  { id: "TERJADWAL", label: "Menunggu Mulai" },
  { id: "SELESAI", label: "Ujian Selesai" },
  { id: "EMPTY", label: "Belum Terdaftar" },
  { id: "ERROR", label: "Simulasi Gagal Muat" },
];

const ATTEMPT_STATUS_META = {
  BERJALAN: { label: "Sedang Berjalan", className: "status-badge--running" },
  BELUM: { label: "Menunggu Giliran", className: "status-badge--pending" },
  TERKUNCI: { label: "Terkunci / Selesai", className: "status-badge--locked" },
  DINILAI: { label: "Sudah Dinilai", className: "status-badge--locked" },
};

function getInitials(fullName = "") {
  const tokens = String(fullName)
    .replace(/,.*$/, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return "PS";
  if (tokens.length === 1) return tokens[0].slice(0, 2).toUpperCase();
  return (tokens[0][0] + tokens[tokens.length - 1][0]).toUpperCase();
}

function formatDateId(isoDate) {
  if (!isoDate) return "-";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

function formatTimeWib(isoDate) {
  if (!isoDate) return "--:--:--";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(isoDate));
  } catch {
    return "--:--:--";
  }
}

export default function DashboardPesertaPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [scenario, setScenario] = useState("BERJALAN");
  const [startRotation, setStartRotation] = useState(1);
  const [socketConnected, setSocketConnected] = useState(false);
  const [sessionPayload, setSessionPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [enterStatus, setEnterStatus] = useState("idle");
  const [enterNotice, setEnterNotice] = useState("");
  const [enterError, setEnterError] = useState("");
  const [rotationNotice, setRotationNotice] = useState("");
  const [transitionState, setTransitionState] = useState(null); // { tone, title, message, countdownSeconds }
  const activeStationSectionRef = useRef(null);
  const autoRotateTimerRef = useRef(null);
  const consumedNavRotationRef = useRef(null);

  const focusActiveStationArea = useCallback(() => {
    window.requestAnimationFrame(() => {
      activeStationSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      activeStationSectionRef.current?.focus({ preventScroll: true });
    });
  }, []);

  const loadSession = useCallback(async (targetScenario, nomorRotasiAwal = 1) => {
    if (autoRotateTimerRef.current) {
      window.clearTimeout(autoRotateTimerRef.current);
      autoRotateTimerRef.current = null;
    }
    setLoading(true);
    setErrorMessage("");
    setEnterStatus("idle");
    setEnterNotice("");
    setEnterError("");
    setRotationNotice("");
    setTransitionState(null);
    try {
      const data = await fetchMockActiveParticipantSession(targetScenario, { nomorRotasiAwal });
      setSessionPayload(data);
      setLastSyncedAt(data.serverTime);
    } catch (err) {
      setSessionPayload(null);
      setErrorMessage(err.message || "Gagal memuat data sesi ujian dari server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Dashboard Peserta | OSCE Farma 3D";
    loadSession(scenario, startRotation);
  }, [scenario, startRotation, loadSession]);

  useEffect(() => {
    return () => {
      if (autoRotateTimerRef.current) {
        window.clearTimeout(autoRotateTimerRef.current);
      }
    };
  }, []);

  const activeAttempt = sessionPayload?.activeAttempt || null;
  const examDurationSec = sessionPayload?.exam?.durasiStationDetik || 600;

  const isActiveTimerRunning = Boolean(
    !loading &&
      !errorMessage &&
      sessionPayload?.session?.status === "BERJALAN" &&
      activeAttempt &&
      activeAttempt.status === "BERJALAN"
  );

  const activeTimer = useServerCountdown(
    activeAttempt?.sisaWaktuDetik ?? 0,
    isActiveTimerRunning,
    `${activeAttempt?.id || "none"}-${lastSyncedAt || ""}`
  );

  const handleTimeSyncFromPolling = useCallback((snapshot) => {
    setLastSyncedAt(snapshot.serverTime);
    setSessionPayload((prev) => {
      if (!prev?.activeAttempt || prev.activeAttempt.id !== snapshot.attemptId) return prev;
      const updatedAttempts = prev.attempts.map((item) =>
        item.id === snapshot.attemptId
          ? {
              ...item,
              status: snapshot.status,
              sisaWaktuDetik: snapshot.sisaWaktuDetik,
            }
          : item
      );
      const updatedActive = updatedAttempts.find((item) => item.id === snapshot.attemptId) || null;
      return {
        ...prev,
        serverTime: snapshot.serverTime,
        activeAttempt: updatedActive,
        attempts: updatedAttempts,
      };
    });
  }, []);

  const timePolling = useAttemptTimePolling({
    attempt: activeAttempt,
    durationSeconds: examDurationSec,
    enabled: isActiveTimerRunning,
    socketConnected,
    intervalMs: 10000,
    onSync: handleTimeSyncFromPolling,
  });

  const syncSourceLabel = socketConnected
    ? "Socket.IO real-time (stub)"
    : timePolling.isPolling
      ? "Fallback polling REST (menyinkronkan...)"
      : `Fallback polling REST setiap 10 dtk (sinkron #${timePolling.pollCount})`;

  const waitSeconds = useMemo(() => {
    if (sessionPayload?.session?.status !== "TERJADWAL" || !sessionPayload?.session?.mulaiAt) {
      return 0;
    }
    const diff = Math.floor(
      (new Date(sessionPayload.session.mulaiAt).getTime() -
        new Date(sessionPayload.serverTime).getTime()) /
        1000
    );
    return Math.max(0, diff);
  }, [sessionPayload]);

  const waitingTimer = useServerCountdown(
    waitSeconds,
    !loading && !errorMessage && sessionPayload?.session?.status === "TERJADWAL",
    `wait-${lastSyncedAt || ""}`
  );

  const scheduleStats = useMemo(() => {
    const attempts = sessionPayload?.attempts || [];
    const completed = attempts.filter(
      (item) =>
        item.status === "TERKUNCI" ||
        item.status === "DINILAI" ||
        (activeAttempt && item.id === activeAttempt.id && activeTimer.isExpired)
    ).length;
    const running =
      activeAttempt && !activeTimer.isExpired && sessionPayload?.session?.status === "BERJALAN"
        ? 1
        : 0;
    const pending = Math.max(0, attempts.length - completed - running);
    return { total: attempts.length, completed, running, pending };
  }, [sessionPayload, activeAttempt, activeTimer.isExpired]);

  const handleRotateStation = useCallback(() => {
    setSessionPayload((prev) => {
      const { nextPayload, event } = advanceStationRotation(prev, Date.now());
      if (event.type === "station_rotated") {
        setLastSyncedAt(nextPayload.serverTime);
        setEnterStatus("idle");
        setEnterNotice("");
        setEnterError("");
        setTransitionState(null);
        setRotationNotice(
          `Rotasi otomatis: Station ${event.lockedAttempt.urutanRotasi} telah dikunci. Anda sekarang berpindah ke Station ${event.nextAttempt.urutanRotasi} (${event.nextAttempt.station.nama}).`
        );
        focusActiveStationArea();
      } else if (event.type === "exam_finished") {
        setLastSyncedAt(nextPayload.serverTime);
        setEnterStatus("idle");
        setEnterNotice("");
        setEnterError("");
        setTransitionState(null);
        setRotationNotice(
          `Station terakhir (${event.lockedAttempt.urutanRotasi}) telah dikunci. Seluruh rangkaian 10 station selesai.`
        );
      }
      return nextPayload;
    });
  }, [focusActiveStationArea]);

  // Tangani kembalinya peserta secara otomatis dari halaman station setelah waktu habis
  useEffect(() => {
    const incomingLockedId = location.state?.autoRotatedFromAttemptId;
    if (
      !incomingLockedId ||
      loading ||
      !sessionPayload?.activeAttempt ||
      consumedNavRotationRef.current === incomingLockedId
    ) {
      return;
    }

    if (sessionPayload.activeAttempt.id === incomingLockedId) {
      consumedNavRotationRef.current = incomingLockedId;
      handleRotateStation();
      navigate("/peserta/dashboard", { replace: true, state: null });
    }
  }, [location.state, loading, sessionPayload, handleRotateStation, navigate]);

  useEffect(() => {
    if (
      loading ||
      errorMessage ||
      sessionPayload?.session?.status !== "BERJALAN" ||
      !activeAttempt ||
      !activeTimer.isExpired
    ) {
      return undefined;
    }

    setTransitionState({
      tone: "warning",
      title: `Waktu Station ${activeAttempt.urutanRotasi} Habis`,
      message:
        "Station dikunci oleh server. Sistem mengalihkan Anda secara otomatis ke station berikutnya.",
      countdownSeconds: 2,
    });

    autoRotateTimerRef.current = window.setTimeout(() => {
      handleRotateStation();
    }, 2000);

    return () => {
      if (autoRotateTimerRef.current) {
        window.clearTimeout(autoRotateTimerRef.current);
        autoRotateTimerRef.current = null;
      }
    };
  }, [
    loading,
    errorMessage,
    sessionPayload?.session?.status,
    activeAttempt,
    activeTimer.isExpired,
    handleRotateStation,
  ]);

  const handleActivateScheduledSession = useCallback(() => {
    setSessionPayload((prev) => {
      if (!prev || prev.session?.status !== "TERJADWAL" || !prev.attempts?.length) return prev;
      const nowIso = new Date().toISOString();
      const durationSec = prev.exam?.durasiStationDetik || 600;
      const updatedAttempts = prev.attempts.map((item, idx) =>
        idx === 0
          ? {
              ...item,
              status: "BERJALAN",
              mulaiAt: nowIso,
              sisaWaktuDetik: durationSec,
            }
          : item
      );
      setLastSyncedAt(nowIso);
      setTransitionState(null);
      setRotationNotice(
        `Sesi ${prev.session.nama} telah dimulai oleh server. Station 1 (${updatedAttempts[0].station.nama}) sekarang aktif dan siap dimasuki.`
      );
      focusActiveStationArea();
      return {
        ...prev,
        serverTime: nowIso,
        exam: { ...prev.exam, status: "BERJALAN" },
        session: { ...prev.session, status: "BERJALAN", mulaiAt: nowIso },
        participant: {
          ...prev.participant,
          currentStationIndex: 1,
          status: "BERJALAN",
          startedAt: nowIso,
        },
        activeAttempt: updatedAttempts[0],
        attempts: updatedAttempts,
      };
    });
  }, []);

  useEffect(() => {
    if (
      loading ||
      errorMessage ||
      sessionPayload?.session?.status !== "TERJADWAL" ||
      !waitingTimer.isExpired
    ) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      handleActivateScheduledSession();
    }, 1000);

    return () => window.clearTimeout(timeoutId);
  }, [
    loading,
    errorMessage,
    sessionPayload?.session?.status,
    waitingTimer.isExpired,
    handleActivateScheduledSession,
  ]);

  const handleFastForwardWaitToFiveSeconds = () => {
    setSessionPayload((prev) => {
      if (!prev || prev.session?.status !== "TERJADWAL") return prev;
      const nowMs = Date.now();
      const serverTime = new Date(nowMs).toISOString();
      setLastSyncedAt(serverTime);
      return {
        ...prev,
        serverTime,
        session: {
          ...prev.session,
          mulaiAt: new Date(nowMs + 5000).toISOString(),
        },
      };
    });
    setRotationNotice("Simulasi waktu tunggu dipercepat menjadi 00:05 menjelang sesi dimulai.");
  };

  const handleFastForwardToFiveSeconds = () => {
    setSessionPayload((prev) => {
      const updated = setActiveAttemptRemainingSeconds(prev, 5, Date.now());
      setLastSyncedAt(updated?.serverTime || null);
      return updated;
    });
    setRotationNotice("Simulasi timer dipercepat ke 00:05 untuk menguji penguncian dan rotasi otomatis.");
  };

  const handleEnterStation = async (attempt) => {
    if (!attempt || activeTimer.isExpired) return;
    setEnterStatus("loading");
    setEnterError("");
    setEnterNotice("");
    try {
      const response = await startMockStationAttempt(attempt, examDurationSec);
      setLastSyncedAt(response.serverTime);
      setSessionPayload((prev) => {
        if (!prev) return prev;
        const updatedAttempts = prev.attempts.map((item) =>
          item.id === response.attempt.id ? response.attempt : item
        );
        return {
          ...prev,
          serverTime: response.serverTime,
          activeAttempt: response.attempt,
          attempts: updatedAttempts,
        };
      });
      setEnterStatus("entered");
      setEnterNotice(
        `Station ${response.attempt.urutanRotasi} (${response.attempt.station.nama}) dimulai. Mengalihkan ke ruang simulasi...`
      );
      navigate(`/peserta/station/${response.attempt.id}`, {
        state: {
          attempt: response.attempt,
          exam: sessionPayload?.exam,
          session: sessionPayload?.session,
          user: sessionPayload?.user,
          serverTime: response.serverTime,
          scenarioConfig: response.scenarioConfig,
        },
      });
    } catch (err) {
      setEnterStatus("error");
      setEnterError(err.message || "Gagal memulai station di server.");
    }
  };

  const user = sessionPayload?.user;
  const exam = sessionPayload?.exam;
  const session = sessionPayload?.session;

  return (
    <div className="participant-shell">
      <ParticipantTopNav
        subtitle="Portal Peserta Ujian Apoteker"
        user={user}
        lastSyncedAt={lastSyncedAt}
        statusTone={
          errorMessage
            ? "danger"
            : activeTimer.urgency === "warning" || activeTimer.urgency === "critical"
              ? "warning"
              : "normal"
        }
      />

      <main className="dashboard-main">
        {/* Toolbar transparan untuk pengujian state frontend di atas data tiruan */}
        <section className="stub-toolbar" aria-label="Kontrol pratinjau data tiruan">
          <div className="stub-toolbar-label">
            <span className="stub-tag">DATA TIRUAN</span>
            <span>
              Pratinjau tampilan peserta sebelum integrasi API server. Pilih kondisi sesi untuk diuji:
            </span>
          </div>
          <div className="stub-controls" role="group" aria-label="Pilihan kondisi sesi">
            {SCENARIO_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`stub-btn ${scenario === opt.id ? "stub-btn--active" : ""}`}
                aria-pressed={scenario === opt.id}
                onClick={() => setScenario(opt.id)}
              >
                {opt.label}
              </button>
            ))}
            {session?.status === "TERJADWAL" && (
              <>
                <span className="stub-divider" aria-hidden="true" />
                <button
                  type="button"
                  className="stub-btn"
                  onClick={handleFastForwardWaitToFiveSeconds}
                >
                  Tunggu 00:05
                </button>
                <button
                  type="button"
                  className="stub-btn"
                  onClick={handleActivateScheduledSession}
                >
                  Mulai Sesi Sekarang
                </button>
              </>
            )}
            {session?.status === "BERJALAN" && activeAttempt && (
              <>
                <span className="stub-divider" aria-hidden="true" />
                <button
                  type="button"
                  className="stub-btn"
                  onClick={handleFastForwardToFiveSeconds}
                >
                  Sisa 00:05
                </button>
                <button type="button" className="stub-btn" onClick={handleRotateStation}>
                  Rotasi Berikutnya
                </button>
                <button
                  type="button"
                  className={`stub-btn ${!socketConnected ? "stub-btn--active" : ""}`}
                  aria-pressed={!socketConnected}
                  onClick={() => setSocketConnected((prev) => !prev)}
                >
                  {socketConnected ? "Mode Socket.IO (Uji Putus)" : "Mode Fallback Polling REST"}
                </button>
                <label className="stub-select-wrap">
                  <span>Rotasi Awal:</span>
                  <select
                    aria-label="Pilih nomor rotasi awal peserta"
                    className="stub-select"
                    value={startRotation}
                    onChange={(e) => setStartRotation(Number(e.target.value))}
                  >
                    {[1, 4, 7].map((num) => (
                      <option key={num} value={num}>
                        Station #{num}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </div>
        </section>

        {transitionState && (
          <StationTransitionBanner
            tone={transitionState.tone}
            title={transitionState.title}
            message={transitionState.message}
            countdownSeconds={transitionState.countdownSeconds}
            actionLabel="Pindah Sekarang"
            onAction={handleRotateStation}
          />
        )}

        {rotationNotice && !transitionState && (
          <StationTransitionBanner
            tone="info"
            title="Perpindahan Station Aktif"
            message={rotationNotice}
            onDismiss={() => setRotationNotice("")}
          />
        )}

        {loading && (
          <section className="loading-skeleton-grid" aria-busy="true" aria-label="Memuat jadwal station">
            <div className="state-panel">
              <h2>Memuat jadwal station dari server...</h2>
              <p>Sedang menyinkronkan sesi ujian aktif, urutan rotasi, dan sisa waktu resmi.</p>
            </div>
            <div className="skeleton-block" aria-hidden="true" />
            <div className="skeleton-block skeleton-block--tall" aria-hidden="true" />
          </section>
        )}

        {!loading && errorMessage && (
          <section className="state-panel state-panel--error" role="alert">
            <span className="status-badge status-badge--expired">Sinkronisasi Terputus</span>
            <h2>Jadwal station belum dapat ditampilkan</h2>
            <p>{errorMessage}</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => loadSession("BERJALAN")}
            >
              Muat Ulang Jadwal
            </button>
          </section>
        )}

        {!loading && !errorMessage && !session && (
          <UnregisteredParticipantNotice
            user={user}
            lastSyncedAt={lastSyncedAt}
            isChecking={loading}
            onRecheck={() => loadSession(scenario, startRotation)}
          />
        )}

        {!loading && !errorMessage && session && exam && (
          <>
            <section className="session-banner">
              <div className="session-heading">
                <h1>{exam.nama}</h1>
                <div className="session-meta-row">
                  <span>{session.nama}</span>
                  <span className="meta-divider" aria-hidden="true">
                    /
                  </span>
                  <span>{formatDateId(exam.tanggal)}</span>
                  <span className="meta-divider" aria-hidden="true">
                    /
                  </span>
                  <span>
                    {exam.jumlahStation} station ({Math.round(exam.durasiStationDetik / 60)} menit per
                    station)
                  </span>
                </div>
              </div>

              <div className="session-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={timePolling.isPolling}
                  onClick={() => {
                    if (session.status === "BERJALAN" && activeAttempt) {
                      timePolling.pollNow();
                    } else {
                      loadSession(scenario, startRotation);
                    }
                  }}
                >
                  {timePolling.isPolling ? "Menyinkronkan..." : "Sinkronkan Waktu Server"}
                </button>
              </div>
            </section>

            {/* Kondisi 1: Sesi terjadwal / belum dimulai */}
            {session.status === "TERJADWAL" && (
              <SessionWaitingPanel
                exam={exam}
                session={session}
                participant={sessionPayload.participant}
                firstAttempt={sessionPayload.attempts[0]}
                waitRemainingSeconds={waitingTimer.remainingSeconds}
                waitTotalSeconds={waitSeconds || 900}
                waitUrgency={waitingTimer.urgency}
                lastSyncedAt={lastSyncedAt}
                onRefreshStatus={() => loadSession(scenario, startRotation)}
              />
            )}

            {/* Kondisi 2: Semua station selesai */}
            {session.status === "SELESAI" && (
              <section className="state-panel" aria-label="Ujian telah selesai">
                <span className="status-badge status-badge--locked">Seluruh Station Selesai</span>
                <h2>Anda telah menyelesaikan 10 dari 10 station</h2>
                <p>
                  Seluruh catatan tindakan dan waktu pengerjaan telah terkunci di server. Anda dapat
                  meninjau daftar rotasi di bawah ini dan menunggu pengumuman hasil resmi dari panitia
                  ujian.
                </p>
              </section>
            )}

            {/* Kondisi 3: Sesi berjalan -> Kartu Station Aktif + Timer Server */}
            {session.status === "BERJALAN" && activeAttempt && (
              <div
                ref={activeStationSectionRef}
                tabIndex={-1}
                className="active-station-focus-target"
              >
                <ActiveStationCard
                  attempt={activeAttempt}
                  totalStations={exam.jumlahStation}
                  durationSeconds={examDurationSec}
                  remainingSeconds={activeTimer.remainingSeconds}
                  urgency={activeTimer.urgency}
                  isExpired={activeTimer.isExpired}
                  lastSyncedAt={lastSyncedAt}
                  syncSourceLabel={syncSourceLabel}
                  enterStatus={enterStatus}
                  enterNotice={enterNotice}
                  enterError={enterError}
                  onEnterStation={handleEnterStation}
                />
              </div>
            )}

            {/* Daftar Rotasi 10 Station */}
            <section className="schedule-section" aria-label="Jadwal rotasi 10 station">
              <div className="schedule-header">
                <h2>Jadwal Rotasi Station</h2>
                <div className="schedule-summary">
                  <span>
                    Selesai: <strong>{scheduleStats.completed}</strong>
                  </span>
                  <span>
                    Aktif: <strong>{scheduleStats.running}</strong>
                  </span>
                  <span>
                    Menunggu: <strong>{scheduleStats.pending}</strong>
                  </span>
                  <span>
                    Total: <strong>{scheduleStats.total}</strong>
                  </span>
                </div>
              </div>

              <div className="schedule-table-wrap">
                <table className="schedule-table">
                  <thead>
                    <tr>
                      <th scope="col">Rotasi</th>
                      <th scope="col">Nama Station &amp; Fokus Klinis</th>
                      <th scope="col">Durasi</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessionPayload.attempts.map((attempt) => {
                      const isCurrentActive =
                        session.status === "BERJALAN" &&
                        activeAttempt &&
                        attempt.id === activeAttempt.id;
                      const effectiveStatus =
                        isCurrentActive && activeTimer.isExpired ? "TERKUNCI" : attempt.status;
                      const badge =
                        ATTEMPT_STATUS_META[effectiveStatus] || ATTEMPT_STATUS_META.BELUM;

                      return (
                        <tr
                          key={attempt.id}
                          className={
                            isCurrentActive && !activeTimer.isExpired
                              ? "schedule-row--active"
                              : undefined
                          }
                        >
                          <td className="rotation-num">
                            #{String(attempt.urutanRotasi).padStart(2, "0")}
                          </td>
                          <td>
                            <div className="station-cell-title">{attempt.station.nama}</div>
                            <div className="station-cell-desc">{attempt.station.deskripsi}</div>
                          </td>
                          <td className="duration-cell">
                            {isCurrentActive && !activeTimer.isExpired
                              ? `Sisa ${activeTimer.formattedClock}`
                              : "10:00"}
                          </td>
                          <td>
                            <span className={`status-badge ${badge.className}`}>{badge.label}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>

      <footer className="participant-footer">
        <div className="participant-footer-inner">
          <span>OSCE Farma 3D</span>
          <span>Jalur utama: REST API (mode stub frontend)</span>
        </div>
      </footer>
    </div>
  );
}
