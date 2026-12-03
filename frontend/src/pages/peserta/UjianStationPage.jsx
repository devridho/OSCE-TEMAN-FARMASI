import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import ExamRotationTimerWidget from "../../components/peserta/ExamRotationTimerWidget";
import ParticipantTopNav from "../../components/peserta/ParticipantTopNav";
import StationLockedState from "../../components/peserta/StationLockedState";
import StationTransitionBanner from "../../components/peserta/StationTransitionBanner";
import { fetchMockActiveParticipantSession } from "../../features/peserta/mockParticipantSession";
import { fetchMockStationScenario } from "../../features/peserta/mockStationScenarios";
import {
  advanceStationRotation,
  setActiveAttemptRemainingSeconds,
} from "../../features/peserta/stationRotation";
import { useAttemptTimePolling } from "../../hooks/useAttemptTimePolling";
import { formatSecondsToClock, useServerCountdown } from "../../hooks/useServerCountdown";

function formatShortClock(isoDate) {
  if (!isoDate) return "--:--:--";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

function jumpToStationNumber(payload, targetOrder, remainingSec = 420) {
  if (!payload?.attempts?.length) return payload;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const durationSec = payload.exam?.durasiStationDetik || 600;

  const updatedAttempts = payload.attempts.map((item) => {
    if (item.urutanRotasi < targetOrder) {
      return {
        ...item,
        status: "TERKUNCI",
        mulaiAt: item.mulaiAt || new Date(nowMs - durationSec * 1000).toISOString(),
        selesaiAt: item.selesaiAt || nowIso,
        sisaWaktuDetik: 0,
      };
    }
    if (item.urutanRotasi === targetOrder) {
      return {
        ...item,
        status: "BERJALAN",
        mulaiAt: new Date(nowMs - (durationSec - remainingSec) * 1000).toISOString(),
        selesaiAt: null,
        sisaWaktuDetik: remainingSec,
      };
    }
    return {
      ...item,
      status: "BELUM",
      mulaiAt: null,
      selesaiAt: null,
      sisaWaktuDetik: durationSec,
    };
  });

  const activeAttempt = updatedAttempts.find((item) => item.urutanRotasi === targetOrder) || null;
  return {
    ...payload,
    serverTime: nowIso,
    exam: { ...payload.exam, status: "BERJALAN" },
    session: { ...payload.session, status: "BERJALAN" },
    participant: {
      ...payload.participant,
      currentStationIndex: targetOrder,
      status: "BERJALAN",
      finishedAt: null,
    },
    activeAttempt,
    attempts: updatedAttempts,
  };
}

export default function UjianStationPage() {
  const navigate = useNavigate();
  const [sessionPayload, setSessionPayload] = useState(null);
  const [scenarioDetail, setScenarioDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [simulatePollError, setSimulatePollError] = useState(false);
  const [lockedAtByAttempt, setLockedAtByAttempt] = useState({});
  const [completedActionsByAttempt, setCompletedActionsByAttempt] = useState({});
  const [autoAdvanceSeconds, setAutoAdvanceSeconds] = useState(null);
  const [rotationHistoryNote, setRotationHistoryNote] = useState("");

  const loadExamRunner = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const data = await fetchMockActiveParticipantSession("BERJALAN");
      setSessionPayload(data);
      setLastSyncedAt(data.serverTime);
    } catch (err) {
      setSessionPayload(null);
      setErrorMessage(err.message || "Gagal memuat halaman ujian station.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Ujian Station (Rotasi 10 Station) | OSCE Farma 3D";
    loadExamRunner();
  }, [loadExamRunner]);

  const activeAttempt = sessionPayload?.activeAttempt || null;
  const exam = sessionPayload?.exam || null;
  const session = sessionPayload?.session || null;
  const user = sessionPayload?.user || null;
  const durationSec = exam?.durasiStationDetik || 600;

  useEffect(() => {
    if (!activeAttempt?.station?.id) {
      setScenarioDetail(null);
      return undefined;
    }

    let cancelled = false;
    fetchMockStationScenario(activeAttempt.station.id, activeAttempt.station).then((detail) => {
      if (!cancelled) setScenarioDetail(detail);
    });
    return () => {
      cancelled = true;
    };
  }, [activeAttempt?.station?.id, activeAttempt?.station]);

  const isRunning = Boolean(
    !loading &&
      !errorMessage &&
      session?.status === "BERJALAN" &&
      activeAttempt &&
      activeAttempt.status === "BERJALAN"
  );

  const countdown = useServerCountdown(
    activeAttempt?.sisaWaktuDetik ?? 0,
    isRunning,
    `${activeAttempt?.id || "none"}-${lastSyncedAt || ""}`
  );

  const handlePollSync = useCallback((snapshot) => {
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

  const polling = useAttemptTimePolling({
    attempt: activeAttempt,
    durationSeconds: durationSec,
    enabled: isRunning && !countdown.isExpired,
    socketConnected,
    intervalMs: 10000,
    adaptive: true,
    simulateError: simulatePollError,
    onSync: handlePollSync,
  });

  const isLocked =
    countdown.isExpired || activeAttempt?.status === "TERKUNCI" || activeAttempt?.status === "DINILAI";

  useEffect(() => {
    if (!isLocked || !activeAttempt?.id) return;
    setLockedAtByAttempt((prev) =>
      prev[activeAttempt.id] ? prev : { ...prev, [activeAttempt.id]: new Date().toISOString() }
    );
  }, [isLocked, activeAttempt?.id]);

  const nextUpcomingAttempt = useMemo(() => {
    if (!sessionPayload?.attempts?.length || !activeAttempt) return null;
    return (
      sessionPayload.attempts.find(
        (item) => item.urutanRotasi === activeAttempt.urutanRotasi + 1
      ) || null
    );
  }, [sessionPayload, activeAttempt]);

  const activeCompletedSet = useMemo(() => {
    if (!activeAttempt) return new Set();
    return new Set(completedActionsByAttempt[activeAttempt.id] || []);
  }, [completedActionsByAttempt, activeAttempt]);

  const handleRecordAction = (tipeAksi) => {
    if (!activeAttempt || isLocked) return;
    setCompletedActionsByAttempt((prev) => {
      const current = new Set(prev[activeAttempt.id] || []);
      current.add(tipeAksi);
      return { ...prev, [activeAttempt.id]: [...current] };
    });
  };

  const handleManualRotate = useCallback(() => {
    setAutoAdvanceSeconds(null);
    setSessionPayload((prev) => {
      const { nextPayload, event } = advanceStationRotation(prev, Date.now());
      if (nextPayload?.serverTime) setLastSyncedAt(nextPayload.serverTime);

      if (event.type === "station_rotated") {
        setRotationHistoryNote(
          `Rotasi otomatis berhasil: Station #${event.lockedAttempt.urutanRotasi} terkunci, sekarang aktif di Station #${event.nextAttempt.urutanRotasi} (${event.nextAttempt.station.nama}).`
        );
      } else if (event.type === "exam_finished") {
        navigate("/peserta/selesai", {
          state: {
            sessionPayload: nextPayload,
            completedActionsByAttempt,
          },
        });
      }
      return nextPayload;
    });
  }, [navigate, completedActionsByAttempt]);

  // Alur auto-pindah station & selesai: 3 detik setelah waktu habis -> rotasi otomatis / halaman Selesai
  useEffect(() => {
    if (
      loading ||
      errorMessage ||
      session?.status !== "BERJALAN" ||
      !activeAttempt ||
      !isLocked
    ) {
      setAutoAdvanceSeconds(null);
      return undefined;
    }

    setAutoAdvanceSeconds(3);
    const intervalId = window.setInterval(() => {
      setAutoAdvanceSeconds((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          window.clearInterval(intervalId);
          handleManualRotate();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [loading, errorMessage, session?.status, activeAttempt, isLocked, handleManualRotate]);

  const handleSetRemaining = (sec) => {
    setSessionPayload((prev) => {
      const updated = setActiveAttemptRemainingSeconds(prev, sec, Date.now());
      if (updated?.serverTime) setLastSyncedAt(updated.serverTime);
      return updated;
    });
  };

  const handleJumpStation = (order) => {
    setSessionPayload((prev) => {
      const updated = jumpToStationNumber(prev, order, order === 10 ? 25 : 420);
      if (updated?.serverTime) setLastSyncedAt(updated.serverTime);
      return updated;
    });
  };

  return (
    <div className="participant-shell">
      <ParticipantTopNav
        subtitle="Pelaksanaan Ujian 10 Station"
        user={user}
        lastSyncedAt={lastSyncedAt}
        statusTone={
          errorMessage
            ? "danger"
            : countdown.urgency === "warning" || countdown.urgency === "critical"
              ? "warning"
              : "normal"
        }
      />

      <main className="dashboard-main">
        <section className="stub-toolbar" aria-label="Kontrol pratinjau ujian station tiruan">
          <div className="stub-toolbar-label">
            <span className="stub-tag">DATA TIRUAN</span>
            <span>Pratinjau halaman ujian station (alur 10 station berurutan):</span>
          </div>
          <div className="stub-controls">
            <button type="button" className="stub-btn" onClick={() => handleJumpStation(3)}>
              Station #3
            </button>
            <button type="button" className="stub-btn" onClick={() => handleJumpStation(10)}>
              Station #10 (Terakhir)
            </button>
            {session?.status === "BERJALAN" && activeAttempt && (
              <>
                <button type="button" className="stub-btn" onClick={() => handleSetRemaining(5)}>
                  Sisa 00:05
                </button>
                <button type="button" className="stub-btn" onClick={() => handleSetRemaining(0)}>
                  Habiskan Waktu (00:00)
                </button>
                <button type="button" className="stub-btn" onClick={handleManualRotate}>
                  Rotasi Berikutnya
                </button>
              </>
            )}
            <button type="button" className="stub-btn" onClick={loadExamRunner}>
              Reset Sesi
            </button>
          </div>
        </section>

        {loading && (
          <section className="state-panel" aria-busy="true">
            <h2>Memuat sesi ujian station...</h2>
            <p>Menyinkronkan urutan 10 station dan sisa waktu resmi server.</p>
          </section>
        )}

        {!loading && errorMessage && (
          <section className="state-panel state-panel--error" role="alert">
            <span className="status-badge status-badge--expired">Gagal Memuat</span>
            <h2>Halaman ujian station belum tersedia</h2>
            <p>{errorMessage}</p>
            <button type="button" className="btn btn-primary" onClick={loadExamRunner}>
              Coba Muat Ulang
            </button>
          </section>
        )}

        {!loading && !errorMessage && session && exam && (
          <>
            {/* Pita progres rotasi 10 station */}
            <section className="rotation-rail-card" aria-label="Progres rotasi 10 station">
              <div className="rotation-rail-header">
                <div>
                  <h1>{exam.nama}</h1>
                  <p className="station-detail-label">
                    {session.nama} | {exam.jumlahStation} station x{" "}
                    {Math.round(durationSec / 60)} menit
                  </p>
                </div>
                <span className="station-sequence-label">
                  {session.status === "SELESAI"
                    ? "10 DARI 10 STATION SELESAI"
                    : `STATION ${activeAttempt?.urutanRotasi || 1} DARI ${exam.jumlahStation}`}
                </span>
              </div>

              <ol className="rotation-stepper">
                {sessionPayload.attempts.map((item) => {
                  const isCurrent =
                    session.status === "BERJALAN" && activeAttempt?.id === item.id;
                  const stateClass =
                    item.status === "TERKUNCI" || item.status === "DINILAI"
                      ? "rotation-step--done"
                      : isCurrent
                        ? "rotation-step--active"
                        : "rotation-step--pending";
                  return (
                    <li
                      key={item.id}
                      className={`rotation-step ${stateClass}`}
                      aria-current={isCurrent ? "step" : undefined}
                    >
                      <span className="rotation-step-num">#{item.urutanRotasi}</span>
                      <span className="rotation-step-name">{item.station.nama}</span>
                    </li>
                  );
                })}
              </ol>
            </section>

            {session.status === "BERJALAN" && activeAttempt && isLocked && (
              <StationTransitionBanner
                tone="warning"
                title={`Station ${activeAttempt.urutanRotasi} Terkunci: Waktu Habis`}
                message={
                  nextUpcomingAttempt
                    ? `Seluruh tindakan pada Station ${activeAttempt.urutanRotasi} telah ditutup. Berpindah otomatis ke Station ${nextUpcomingAttempt.urutanRotasi} (${nextUpcomingAttempt.station.nama})`
                    : "Seluruh tindakan pada station terakhir telah ditutup. Mengalihkan otomatis ke halaman Ujian Selesai"
                }
                countdownSeconds={autoAdvanceSeconds}
                actionLabel={
                  nextUpcomingAttempt
                    ? `Lanjut ke Station #${nextUpcomingAttempt.urutanRotasi}`
                    : "Buka Halaman Selesai"
                }
                onAction={handleManualRotate}
              />
            )}

            {rotationHistoryNote && !isLocked && (
              <StationTransitionBanner
                tone="info"
                title="Rotasi Otomatis Aktif"
                message={rotationHistoryNote}
                onDismiss={() => setRotationHistoryNote("")}
              />
            )}

            {session.status === "SELESAI" ? (
              <section className="state-panel" aria-label="Ringkasan ujian selesai">
                <span className="status-badge status-badge--locked">Ujian Selesai</span>
                <h2>Seluruh 10 station telah diselesaikan dan dikunci</h2>
                <p>
                  Semua tindakan simulasi Anda selama 10 station telah tersimpan. Anda dapat kembali
                  ke Dashboard Peserta untuk melihat ringkasan jadwal rotasi.
                </p>
                <Link to="/peserta/dashboard" className="btn btn-primary">
                  Kembali ke Dashboard Peserta
                </Link>
              </section>
            ) : (
              activeAttempt && (
                <section className="station-workspace-grid">
                  <div className="station-stage-card">
                    <div className="active-station-top">
                      <span className="station-sequence-label">
                        STATION {activeAttempt.urutanRotasi} DARI {exam.jumlahStation}
                      </span>
                      <span
                        className={`status-badge ${
                          isLocked ? "status-badge--expired" : "status-badge--running"
                        }`}
                      >
                        {isLocked ? "Waktu Habis (Terkunci)" : "Sedang Berjalan"}
                      </span>
                    </div>

                    <h2 className="station-stage-title">{activeAttempt.station.nama}</h2>
                    <p className="active-station-desc">
                      {scenarioDetail?.vignette || activeAttempt.station.deskripsi}
                    </p>

                    {isLocked ? (
                      <div className="godot-viewport-stub godot-viewport-stub--locked">
                        <StationLockedState
                          stationNumber={activeAttempt.urutanRotasi}
                          stationName={activeAttempt.station.nama}
                          lockedAt={lockedAtByAttempt[activeAttempt.id] || lastSyncedAt}
                          validActionCount={activeCompletedSet.size}
                          rejectedActionCount={0}
                          disabledActions={scenarioDetail?.aksiTersedia || []}
                          onReturnToDashboard={handleManualRotate}
                        />
                      </div>
                    ) : (
                      <>
                        <div className="exam-actions-box">
                          <div className="action-log-header">
                            <h3>Tindakan Station (Data Tiruan)</h3>
                            <span className="participant-id">
                              {activeCompletedSet.size} /{" "}
                              {scenarioDetail?.aksiTersedia?.length || 0} tercatat
                            </span>
                          </div>

                          <div className="mock-actions-grid">
                            {(scenarioDetail?.aksiTersedia || []).map((action) => {
                              const isDone = activeCompletedSet.has(action.tipeAksi);
                              return (
                                <button
                                  key={action.tipeAksi}
                                  type="button"
                                  className={`mock-action-btn ${
                                    isDone ? "mock-action-btn--done" : ""
                                  }`}
                                  onClick={() => handleRecordAction(action.tipeAksi)}
                                >
                                  <strong>
                                    {action.label} {isDone ? "(Tercatat)" : ""}
                                  </strong>
                                  <span>{action.detail}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="active-station-cta-row">
                          <Link
                            to={`/peserta/station/${activeAttempt.id}`}
                            state={{
                              attempt: activeAttempt,
                              exam,
                              session,
                              user,
                              serverTime: lastSyncedAt,
                            }}
                            className="btn btn-secondary"
                          >
                            Buka Workspace 3D Lengkap
                          </Link>
                        </div>
                      </>
                    )}
                  </div>

                  <aside className="station-side-column">
                    <ExamRotationTimerWidget
                      stationNumber={activeAttempt.urutanRotasi}
                      totalStations={exam.jumlahStation}
                      durationSeconds={durationSec}
                      remainingSeconds={countdown.remainingSeconds}
                      urgency={countdown.urgency}
                      isLocked={isLocked}
                      lastSyncedAt={lastSyncedAt}
                      socketConnected={socketConnected}
                      isPolling={polling.isPolling}
                      pollCount={polling.pollCount}
                      onToggleSocketMode={() => setSocketConnected((prev) => !prev)}
                      onManualSync={polling.pollNow}
                    />

                    <section className="action-log-card" aria-label="Status polling cadangan REST">
                      <div className="action-log-header">
                        <h2>Polling Cadangan REST</h2>
                        <span
                          className={`status-badge ${
                            polling.pollError
                              ? "status-badge--expired"
                              : polling.isFallbackActive
                                ? "status-badge--running"
                                : "status-badge--pending"
                          }`}
                        >
                          {polling.pollError
                            ? "Gagal Sinkron"
                            : polling.isFallbackActive
                              ? `Tiap ${Math.round(polling.effectiveIntervalMs / 1000)} dtk`
                              : "Siaga (Socket Aktif)"}
                        </span>
                      </div>

                      <p className="action-log-empty">
                        Saat koneksi real-time terputus, sistem otomatis memanggil{" "}
                        <code>GET /api/participant/attempts/:id/time</code> sebagai cadangan waktu
                        resmi.
                      </p>

                      <div className="action-queue-controls">
                        <button
                          type="button"
                          className={`stub-btn ${simulatePollError ? "stub-btn--active" : ""}`}
                          aria-pressed={simulatePollError}
                          onClick={() => setSimulatePollError((prev) => !prev)}
                        >
                          {simulatePollError ? "Pulihkan Polling REST" : "Uji Gagal Polling"}
                        </button>
                      </div>

                      {polling.pollError && (
                        <div className="inline-feedback inline-feedback--locked" role="alert">
                          {polling.pollError}
                        </div>
                      )}

                      {polling.pollHistory.length > 0 && (
                        <ul className="action-log-list">
                          {polling.pollHistory.map((item) => (
                            <li key={item.id} className="action-log-item">
                              <div className="action-log-item-top">
                                <span className="participant-id">
                                  {formatShortClock(item.serverTime)}
                                </span>
                                <span
                                  className={`status-badge ${
                                    item.ok ? "status-badge--locked" : "status-badge--expired"
                                  }`}
                                >
                                  {item.ok
                                    ? `Sisa ${formatSecondsToClock(item.sisaWaktuDetik)}`
                                    : "Gagal"}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section className="action-log-card" aria-label="Informasi rotasi berikutnya">
                      <h2>Rotasi Berikutnya</h2>
                      {nextUpcomingAttempt ? (
                        <>
                          <span className="station-sequence-label">
                            STATION #{nextUpcomingAttempt.urutanRotasi}
                          </span>
                          <strong>{nextUpcomingAttempt.station.nama}</strong>
                          <p className="action-log-empty">
                            {nextUpcomingAttempt.station.deskripsi}
                          </p>
                        </>
                      ) : (
                        <p className="action-log-empty">
                          Ini adalah station terakhir (10 dari 10). Setelah timer berakhir, sesi
                          ujian Anda akan ditutup otomatis.
                        </p>
                      )}
                    </section>
                  </aside>
                </section>
              )
            )}
          </>
        )}
      </main>
    </div>
  );
}
