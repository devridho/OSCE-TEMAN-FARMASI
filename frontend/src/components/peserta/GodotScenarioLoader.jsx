import React, { useEffect, useState } from "react";
import StationLockedState from "./StationLockedState";

const LOAD_STAGES = [
  { progress: 22, label: "Memverifikasi manifest skenario & versi aset..." },
  { progress: 56, label: "Memuat runtime Godot 4.3 WebAssembly (stub)..." },
  { progress: 88, label: "Memuat adegan 3D ruangan & objek kefarmasian (.glb)..." },
  { progress: 100, label: "Modul simulasi 3D siap dijalankan." },
];

/**
 * Komponen pemuat modul simulasi 3D Godot 4.3 (mode mock/stub).
 * Menggambarkan siklus pemuatan nyata (initializing -> downloading -> ready / error / locked)
 * serta menjaga agar gangguan modul 3D tidak menghentikan timer maupun alur ujian REST.
 */
export default function GodotScenarioLoader({
  scenario,
  scenarioConfig,
  attemptId,
  stationNumber,
  stationName,
  lockedAt = null,
  validActionCount = 0,
  rejectedActionCount = 0,
  isLocked = false,
  simulateLoadError = false,
  onClearSimulatedError,
  onSelectObject,
  selectedObjectId = null,
  onTriggerAction,
  onReturnToDashboard,
  onBridgeReady,
}) {
  const [loadState, setLoadState] = useState("loading"); // loading | ready | error
  const [progress, setProgress] = useState(0);
  const [stageMessage, setStageMessage] = useState(LOAD_STAGES[0].label);
  const [reloadToken, setReloadToken] = useState(0);

  const scenarioKey = `${scenario?.stationId || "unknown"}-${scenario?.versiSkenario || "1.0.0"}-${reloadToken}-${simulateLoadError}`;

  useEffect(() => {
    if (!scenario) return undefined;

    setLoadState("loading");
    setProgress(LOAD_STAGES[0].progress);
    setStageMessage(LOAD_STAGES[0].label);

    const timers = [];

    timers.push(
      window.setTimeout(() => {
        setProgress(LOAD_STAGES[1].progress);
        setStageMessage(LOAD_STAGES[1].label);
      }, 220)
    );

    timers.push(
      window.setTimeout(() => {
        if (simulateLoadError) {
          setLoadState("error");
          setStageMessage("Berkas WebAssembly atau aset .glb gagal dimuat dari CDN statis.");
          return;
        }
        setProgress(LOAD_STAGES[2].progress);
        setStageMessage(LOAD_STAGES[2].label);
      }, 480)
    );

    if (!simulateLoadError) {
      timers.push(
        window.setTimeout(() => {
          setProgress(LOAD_STAGES[3].progress);
          setStageMessage(LOAD_STAGES[3].label);
          setLoadState("ready");
          onBridgeReady?.({
            attemptId,
            stationId: scenario.stationId,
            versiSkenario: scenario.versiSkenario,
            engine: "Godot 4.3 WebAssembly (Mock)",
          });
        }, 760)
      );
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [scenarioKey, scenario, attemptId, simulateLoadError, onBridgeReady]);

  const handleRetryLoad = () => {
    onClearSimulatedError?.();
    setReloadToken((n) => n + 1);
  };

  const resolvedPath =
    scenarioConfig?.skenarioPath || scenario?.skenarioPath || "/simulations/default";
  const resolvedVersion = scenarioConfig?.versiSkenario || scenario?.versiSkenario || "1.0.0";

  return (
    <section
      className={`godot-viewport-stub ${isLocked ? "godot-viewport-stub--locked" : ""}`}
      aria-label="Kontainer pemuat simulasi 3D Godot 4.3"
    >
      <div className="godot-viewport-meta">
        <div className="godot-meta-left">
          <span className="stub-tag">GODOT 4.3 WEB EXPORT (MOCK)</span>
          <span
            className={`status-badge ${
              isLocked
                ? "status-badge--expired"
                : loadState === "error"
                  ? "status-badge--expired"
                  : loadState === "ready"
                    ? "status-badge--locked"
                    : "status-badge--scheduled"
            }`}
          >
            {isLocked
              ? "Terkunci"
              : loadState === "error"
                ? "Gagal Muat 3D"
                : loadState === "ready"
                  ? "Siap Interaksi"
                  : `Memuat ${progress}%`}
          </span>
        </div>

        <span className="participant-id">
          {scenario?.kodeSkenario || "SCN"} | {resolvedPath} (v{resolvedVersion})
        </span>
      </div>

      {isLocked ? (
        <StationLockedState
          stationNumber={stationNumber}
          stationName={stationName}
          lockedAt={lockedAt}
          validActionCount={validActionCount}
          rejectedActionCount={rejectedActionCount}
          disabledActions={scenario?.aksiTersedia || []}
          onReturnToDashboard={onReturnToDashboard}
        />
      ) : loadState === "loading" ? (
        <div className="godot-loader-box" aria-busy="true">
          <p className="godot-loader-title">{stageMessage}</p>
          <div
            className="timer-progress-track"
            role="progressbar"
            aria-label="Progres pemuatan modul 3D Godot"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="timer-progress-fill" style={{ width: `${progress}%` }} />
          </div>
          <p className="godot-loader-meta">
            Sumber berkas statis (stub): {scenario?.webExportUrl || "/godot-exports/index.html"}
          </p>
        </div>
      ) : loadState === "error" ? (
        <div className="godot-error-box" role="alert">
          <h2>Modul simulasi 3D tidak dapat dimuat</h2>
          <p>
            {stageMessage} Timer dan status ujian Anda tetap berjalan aman melalui jalur REST API.
            Muat ulang modul 3D untuk melanjutkan interaksi.
          </p>
          <div className="godot-error-actions">
            <button type="button" className="btn btn-primary" onClick={handleRetryLoad}>
              Muat Ulang Modul 3D
            </button>
          </div>
        </div>
      ) : (
        <div className="godot-stage-ready">
          {/* Pilihan objek interaktif di dalam ruangan 3D */}
          <div className="godot-room-strip">
            <span className="station-detail-label">
              Objek interaktif di {scenario?.ruangan || "ruang simulasi"}:
            </span>
            <div className="godot-object-chips" role="group" aria-label="Objek 3D dalam ruangan">
              {(scenario?.objekInteraktif || []).map((obj) => {
                const isSelected = selectedObjectId === obj.id;
                return (
                  <button
                    key={obj.id}
                    type="button"
                    className={`stub-btn ${isSelected ? "stub-btn--active" : ""}`}
                    aria-pressed={isSelected}
                    onClick={() => onSelectObject?.(isSelected ? null : obj.id)}
                  >
                    {obj.nama} ({obj.kategori})
                  </button>
                );
              })}
            </div>
          </div>

          <p className="godot-viewport-note">
            Pilih tindakan klinis di bawah ini untuk menyimulasikan pengiriman aksi dari Godot 4.3 ke
            backend REST API.
            {selectedObjectId ? " Menampilkan tindakan untuk objek terpilih." : ""}
          </p>

          <div className="mock-actions-grid">
            {(scenario?.aksiTersedia || [])
              .filter((action) => !selectedObjectId || action.objekId === selectedObjectId)
              .map((action) => (
                <button
                  key={action.tipeAksi}
                  type="button"
                  className="mock-action-btn"
                  onClick={() => onTriggerAction?.(action)}
                >
                  <strong>{action.label}</strong>
                  <span>{action.detail}</span>
                </button>
              ))}
          </div>
        </div>
      )}
    </section>
  );
}
