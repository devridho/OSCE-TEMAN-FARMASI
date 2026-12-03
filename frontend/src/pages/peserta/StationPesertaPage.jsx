import React, { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import ActionFeedbackHistoryPanel from "../../components/peserta/ActionFeedbackHistoryPanel";
import GodotScenarioLoader from "../../components/peserta/GodotScenarioLoader";
import InteractiveActionQueuePanel from "../../components/peserta/InteractiveActionQueuePanel";
import StationConnectionBanner from "../../components/peserta/StationConnectionBanner";
import StationTimerPanel from "../../components/peserta/StationTimerPanel";
import StationTransitionBanner from "../../components/peserta/StationTransitionBanner";
import {
  createActionIdempotencyKey,
  submitMockStationAction,
} from "../../features/peserta/mockActionQueue";
import { fetchMockActiveParticipantSession } from "../../features/peserta/mockParticipantSession";
import { fetchMockStationScenario } from "../../features/peserta/mockStationScenarios";
import { useAttemptTimePolling } from "../../hooks/useAttemptTimePolling";
import { useServerCountdown } from "../../hooks/useServerCountdown";

export default function StationPesertaPage() {
  const { attemptId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const navState = location.state || null;

  const [stationData, setStationData] = useState(() =>
    navState?.attempt && navState.attempt.id === attemptId ? navState : null
  );
  const [scenarioDetail, setScenarioDetail] = useState(null);
  const [scenarioLoading, setScenarioLoading] = useState(false);
  const [scenarioError, setScenarioError] = useState("");
  const [scenarioRetryToken, setScenarioRetryToken] = useState(0);
  const [simulate3DError, setSimulate3DError] = useState(false);
  const [selectedObjectId, setSelectedObjectId] = useState(null);
  const [loading, setLoading] = useState(!stationData);
  const [errorMessage, setErrorMessage] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState(navState?.serverTime || null);
  const [actionLogs, setActionLogs] = useState([]);
  const [browserOffline, setBrowserOffline] = useState(
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [isFlushingQueue, setIsFlushingQueue] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [rejectedNotice, setRejectedNotice] = useState("");
  const [autoReturnSeconds, setAutoReturnSeconds] = useState(null);
  const [autoReturnCancelled, setAutoReturnCancelled] = useState(false);

  useEffect(() => {
    if (stationData?.attempt?.id === attemptId) {
      document.title = `Station ${stationData.attempt.urutanRotasi} | OSCE Farma 3D`;
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMessage("");

    fetchMockActiveParticipantSession("BERJALAN")
      .then((payload) => {
        if (cancelled) return;
        const matched =
          payload.attempts.find((item) => item.id === attemptId) || payload.activeAttempt;
        if (!matched) {
          setErrorMessage("Data station tidak ditemukan untuk ID yang diminta.");
          return;
        }
        setStationData({
          attempt: matched,
          exam: payload.exam,
          session: payload.session,
          user: payload.user,
          serverTime: payload.serverTime,
          scenarioConfig: {
            stationId: matched.station.id,
            skenarioPath: matched.station.skenarioPath,
            versiSkenario: matched.station.versiSkenario,
            durasiStationDetik: payload.exam.durasiStationDetik,
          },
        });
        setLastSyncedAt(payload.serverTime);
        document.title = `Station ${matched.urutanRotasi} | OSCE Farma 3D`;
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMessage(err.message || "Gagal memuat halaman station tiruan.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [attemptId, stationData]);

  const attempt = stationData?.attempt || null;
  const exam = stationData?.exam || null;
  const user = stationData?.user || null;
  const scenarioConfig = stationData?.scenarioConfig || null;
  const durationSec = exam?.durasiStationDetik || 600;

  const isDisconnected = browserOffline || simulateOffline;

  useEffect(() => {
    const handleOnline = () => setBrowserOffline(false);
    const handleOffline = () => setBrowserOffline(true);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Muat detail skenario 3D tiruan (kontrak GET /api/simulation/scenarios/:stationId)
  useEffect(() => {
    if (!attempt?.station?.id) return undefined;
    let cancelled = false;
    setScenarioLoading(true);
    setScenarioError("");

    fetchMockStationScenario(attempt.station.id, attempt.station)
      .then((detail) => {
        if (!cancelled) setScenarioDetail(detail);
      })
      .catch((err) => {
        if (!cancelled) {
          setScenarioError(err.message || "Gagal memuat konfigurasi skenario 3D.");
        }
      })
      .finally(() => {
        if (!cancelled) setScenarioLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [attempt?.station?.id, attempt?.station, scenarioRetryToken]);

  const isRunning = Boolean(
    !loading &&
      !errorMessage &&
      attempt &&
      attempt.status === "BERJALAN" &&
      (attempt.sisaWaktuDetik ?? 0) > 0
  );

  const countdown = useServerCountdown(
    attempt?.sisaWaktuDetik ?? 0,
    isRunning,
    `${attempt?.id || "none"}-${lastSyncedAt || ""}`
  );

  const handlePollSync = useCallback((snapshot) => {
    setLastSyncedAt(snapshot.serverTime);
    setStationData((prev) => {
      if (!prev?.attempt || prev.attempt.id !== snapshot.attemptId) return prev;
      return {
        ...prev,
        serverTime: snapshot.serverTime,
        attempt: {
          ...prev.attempt,
          status: snapshot.status,
          sisaWaktuDetik: snapshot.sisaWaktuDetik,
        },
      };
    });
  }, []);

  const polling = useAttemptTimePolling({
    attempt,
    durationSeconds: durationSec,
    enabled: isRunning && !countdown.isExpired,
    socketConnected: false,
    intervalMs: 10000,
    onSync: handlePollSync,
  });

  const isLocked =
    countdown.isExpired || attempt?.status === "TERKUNCI" || attempt?.status === "DINILAI";

  const goToDashboardForNextStation = useCallback(() => {
    navigate("/peserta/dashboard", {
      state: { autoRotatedFromAttemptId: attempt?.id || null },
    });
  }, [navigate, attempt?.id]);

  // Transisi otomatis kembali ke dashboard untuk rotasi station saat waktu habis
  useEffect(() => {
    if (!isLocked || autoReturnCancelled || !attempt?.id) {
      setAutoReturnSeconds(null);
      return undefined;
    }

    setAutoReturnSeconds(3);
    const intervalId = window.setInterval(() => {
      setAutoReturnSeconds((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          window.clearInterval(intervalId);
          goToDashboardForNextStation();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [isLocked, autoReturnCancelled, attempt?.id, goToDashboardForNextStation]);

  const dispatchActionEntry = useCallback(
    async (entry, forceOffline = false) => {
      setActionLogs((prev) =>
        prev.map((item) =>
          item.idempotencyKey === entry.idempotencyKey
            ? { ...item, deliveryStatus: "sending", reason: "Mengirim ke server REST (stub)..." }
            : item
        )
      );

      try {
        const res = await submitMockStationAction({
          attemptId: attempt?.id,
          tipeAksi: entry.tipeAksi,
          payload: entry.payload,
          clientTimestamp: entry.clientTimestamp,
          idempotencyKey: entry.idempotencyKey,
          isStationLocked: isLocked,
          simulateNetworkDrop: forceOffline,
        });

        if (!res.isValid) {
          setRejectedNotice(`Tindakan "${entry.label}" ditolak: ${res.reason}`);
        } else {
          setRejectedNotice("");
        }

        setActionLogs((prev) =>
          prev.map((item) =>
            item.idempotencyKey === entry.idempotencyKey
              ? {
                  ...item,
                  serverTimestamp: res.serverTimestamp,
                  isValid: res.isValid,
                  deduplicated: res.deduplicated,
                  deliveryStatus: res.isValid ? "confirmed" : "rejected",
                  reason: res.reason,
                }
              : item
          )
        );
      } catch (err) {
        setActionLogs((prev) =>
          prev.map((item) =>
            item.idempotencyKey === entry.idempotencyKey
              ? {
                  ...item,
                  deliveryStatus: "queued",
                  reason: err.message || "Tersimpan di antrean lokal.",
                }
              : item
          )
        );
      }
    },
    [attempt?.id, isLocked]
  );

  const handleTriggerMockAction = (action) => {
    const clientTimestamp = new Date().toISOString();
    const idempotencyKey = createActionIdempotencyKey(attempt?.id, action.tipeAksi);
    const newEntry = {
      idempotencyKey,
      tipeAksi: action.tipeAksi,
      label: action.label,
      payload: { objekId: action.objekId || null },
      clientTimestamp,
      serverTimestamp: null,
      isValid: null,
      deduplicated: false,
      deliveryStatus: "sending",
      reason: "Menyiapkan pengiriman...",
    };

    setActionLogs((prev) => [newEntry, ...prev]);
    dispatchActionEntry(newEntry, isDisconnected);
  };

  const handleFlushQueue = async () => {
    const queuedEntries = actionLogs.filter((item) => item.deliveryStatus === "queued");
    if (queuedEntries.length === 0) return;

    setIsFlushingQueue(true);
    for (const entry of queuedEntries) {
      await dispatchActionEntry(entry, false);
    }
    setIsFlushingQueue(false);
  };

  const handleReconnect = async () => {
    setIsReconnecting(true);
    setSimulateOffline(false);
    await polling.pollNow();
    if (!browserOffline) {
      await handleFlushQueue();
    }
    setIsReconnecting(false);
  };

  const handleRetrySingleEntry = (idempotencyKey) => {
    const target = actionLogs.find((item) => item.idempotencyKey === idempotencyKey);
    if (!target) return;
    dispatchActionEntry(target, isDisconnected);
  };

  const handleSetMockRemainingSeconds = (seconds) => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const clamped = Math.max(0, Math.floor(seconds));
    const startedAtIso = new Date(nowMs - (durationSec - clamped) * 1000).toISOString();
    setLastSyncedAt(nowIso);
    setStationData((prev) => {
      if (!prev?.attempt) return prev;
      return {
        ...prev,
        serverTime: nowIso,
        attempt: {
          ...prev.attempt,
          status: clamped === 0 ? "TERKUNCI" : "BERJALAN",
          mulaiAt: startedAtIso,
          sisaWaktuDetik: clamped,
        },
      };
    });
  };

  const handleSimulateTimeUp = () => {
    handleSetMockRemainingSeconds(0);
  };

  return (
    <div className="participant-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-group">
            <span className="brand-mark" aria-hidden="true">
              OF
            </span>
            <div>
              <div className="brand-title">OSCE Farma 3D</div>
              <div className="brand-subtitle">
                {attempt
                  ? `Ruang Station ${attempt.urutanRotasi} dari ${exam?.jumlahStation || 10}`
                  : "Ruang Simulasi Station"}
              </div>
            </div>
          </div>

          <div className="topbar-meta">
            <Link to="/peserta/dashboard" className="btn btn-secondary">
              Kembali ke Dashboard
            </Link>
            {user && (
              <div className="participant-chip">
                <div>
                  <div className="participant-name">{user.nama}</div>
                  <div className="participant-id">{user.nomorPeserta}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="dashboard-main">
        {loading && (
          <section className="state-panel" aria-busy="true">
            <h2>Memuat ruang simulasi station...</h2>
            <p>Menyiapkan konfigurasi skenario 3D dan menyinkronkan sisa waktu resmi server.</p>
          </section>
        )}

        {!loading && errorMessage && (
          <section className="state-panel state-panel--error" role="alert">
            <span className="status-badge status-badge--expired">Gagal Memuat Station</span>
            <h2>Halaman station tidak dapat dibuka</h2>
            <p>{errorMessage}</p>
            <Link to="/peserta/dashboard" className="btn btn-primary">
              Kembali ke Dashboard Peserta
            </Link>
          </section>
        )}

        {!loading && !errorMessage && attempt && (
          <>
            <section className="stub-toolbar" aria-label="Kontrol pratinjau station tiruan">
              <div className="stub-toolbar-label">
                <span className="stub-tag">STATION TIRUAN</span>
                <span>
                  Halaman placeholder simulasi Godot 4.3 sebelum integrasi WebAssembly dan REST
                  asli.
                </span>
              </div>
              <div className="stub-controls">
                {!isLocked && (
                  <>
                    <button
                      type="button"
                      className={`stub-btn ${isDisconnected ? "stub-btn--active" : ""}`}
                      aria-pressed={isDisconnected}
                      onClick={() => setSimulateOffline((prev) => !prev)}
                    >
                      {isDisconnected ? "Pulihkan Koneksi" : "Uji Koneksi Terputus"}
                    </button>
                    <button
                      type="button"
                      className={`stub-btn ${simulate3DError ? "stub-btn--active" : ""}`}
                      aria-pressed={simulate3DError}
                      onClick={() => setSimulate3DError((prev) => !prev)}
                    >
                      {simulate3DError ? "Pulihkan Modul 3D" : "Uji Gagal Muat 3D"}
                    </button>
                    <button
                      type="button"
                      className="stub-btn"
                      onClick={() => handleSetMockRemainingSeconds(115)}
                    >
                      Sisa 01:55
                    </button>
                    <button
                      type="button"
                      className="stub-btn"
                      onClick={() => handleSetMockRemainingSeconds(15)}
                    >
                      Sisa 00:15
                    </button>
                    <button
                      type="button"
                      className="stub-btn"
                      onClick={handleSimulateTimeUp}
                    >
                      Uji Waktu Habis (Kunci Station)
                    </button>
                  </>
                )}
              </div>
            </section>

            {isDisconnected && (
              <StationConnectionBanner
                variant="disconnected"
                queuedActionCount={
                  actionLogs.filter((entry) => entry.deliveryStatus === "queued").length
                }
                isRetrying={isReconnecting}
                onRetry={handleReconnect}
              />
            )}

            {scenarioError && (
              <StationConnectionBanner
                variant="load_error"
                detail={scenarioError}
                isRetrying={scenarioLoading}
                onRetry={() => setScenarioRetryToken((n) => n + 1)}
                showDashboardLink
              />
            )}

            {isLocked && !autoReturnCancelled && (
              <StationTransitionBanner
                tone="warning"
                title={`Station ${attempt.urutanRotasi} Terkunci`}
                message="Waktu pengerjaan berakhir. Mengalihkan otomatis ke Dashboard untuk membuka station aktif berikutnya"
                countdownSeconds={autoReturnSeconds}
                actionLabel="Buka Station Berikutnya"
                onAction={goToDashboardForNextStation}
                secondaryLabel="Tetap di Halaman Ini"
                onSecondary={() => setAutoReturnCancelled(true)}
              />
            )}

            <section className="station-workspace-grid">
              {/* Kolom utama: Viewport simulasi 3D Godot (stub) + instruksi klinis */}
              <div className="station-stage-card">
                <div className="active-station-top">
                  <span className="station-sequence-label">
                    STATION {attempt.urutanRotasi} DARI {exam?.jumlahStation || 10}
                  </span>
                  <span
                    className={`status-badge ${
                      isLocked ? "status-badge--expired" : "status-badge--running"
                    }`}
                  >
                    {isLocked ? "Terkunci (Waktu Habis)" : "Simulasi Aktif"}
                  </span>
                </div>

                <h1 className="station-stage-title">{attempt.station.nama}</h1>
                <p className="active-station-desc">
                  {scenarioDetail?.vignette || attempt.station.deskripsi}
                </p>

                {scenarioDetail && (
                  <div className="scenario-brief-grid" aria-label="Ringkasan kasus dan ruang simulasi">
                    <div className="scenario-brief-box">
                      <span className="station-detail-label">Profil Pasien Simulasi</span>
                      <strong className="station-detail-value">
                        {scenarioDetail.pasien.nama} ({scenarioDetail.pasien.usia})
                      </strong>
                      <span className="scenario-brief-sub">
                        Keluhan: {scenarioDetail.pasien.keluhanUtama} | Alergi:{" "}
                        {scenarioDetail.pasien.riwayatAlergi}
                      </span>
                    </div>
                    <div className="scenario-brief-box">
                      <span className="station-detail-label">Ruang &amp; Objek 3D</span>
                      <strong className="station-detail-value">{scenarioDetail.ruangan}</strong>
                      <span className="scenario-brief-sub">
                        Objek tersedia:{" "}
                        {scenarioDetail.objekInteraktif.map((obj) => obj.nama).join(", ")}
                      </span>
                    </div>
                  </div>
                )}

                {scenarioLoading && !scenarioDetail ? (
                  <div className="godot-viewport-stub" aria-busy="true">
                    <p className="godot-viewport-note">
                      Mengambil konfigurasi skenario 3D dari stub API...
                    </p>
                  </div>
                ) : (
                  <GodotScenarioLoader
                    scenario={scenarioDetail}
                    scenarioConfig={scenarioConfig}
                    attemptId={attempt.id}
                    stationNumber={attempt.urutanRotasi}
                    stationName={attempt.station.nama}
                    lockedAt={attempt.selesaiAt || lastSyncedAt}
                    validActionCount={
                      actionLogs.filter(
                        (entry) => entry.deliveryStatus === "confirmed" && entry.isValid
                      ).length
                    }
                    rejectedActionCount={
                      actionLogs.filter(
                        (entry) => entry.deliveryStatus === "rejected" || entry.isValid === false
                      ).length
                    }
                    isLocked={isLocked}
                    simulateLoadError={simulate3DError}
                    onClearSimulatedError={() => setSimulate3DError(false)}
                    selectedObjectId={selectedObjectId}
                    onSelectObject={setSelectedObjectId}
                    onTriggerAction={handleTriggerMockAction}
                    onReturnToDashboard={goToDashboardForNextStation}
                  />
                )}

                {rejectedNotice && (
                  <div className="inline-feedback inline-feedback--locked" role="alert">
                    {rejectedNotice}
                  </div>
                )}

                <ActionFeedbackHistoryPanel
                  entries={actionLogs}
                  availableActions={scenarioDetail?.aksiTersedia || []}
                />
              </div>

              {/* Kolom samping: Timer Server + Log Tindakan Tiruan */}
              <aside className="station-side-column">
                <StationTimerPanel
                  stationNumber={attempt.urutanRotasi}
                  totalStations={exam?.jumlahStation || 10}
                  remainingSeconds={countdown.remainingSeconds}
                  totalSeconds={durationSec}
                  urgency={countdown.urgency}
                  isLocked={isLocked}
                  lastSyncedAt={lastSyncedAt}
                  isPolling={polling.isPolling}
                  pollCount={polling.pollCount}
                  socketConnected={false}
                  onManualSync={polling.pollNow}
                />

                <InteractiveActionQueuePanel
                  entries={actionLogs}
                  isStationLocked={isLocked}
                  simulateOffline={isDisconnected}
                  isFlushing={isFlushingQueue}
                  onToggleOffline={() => setSimulateOffline((prev) => !prev)}
                  onFlushQueue={handleFlushQueue}
                  onRetryEntry={handleRetrySingleEntry}
                />
              </aside>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
