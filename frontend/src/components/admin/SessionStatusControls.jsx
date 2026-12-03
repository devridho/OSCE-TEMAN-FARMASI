import React, { useEffect, useState } from "react";
import { getSessionStartChecks } from "../../features/admin/mockAdminSessions";

const ACTION_COPY = {
  start: {
    button: "Mulai Sesi",
    confirmTitle: "Mulai sesi sekarang?",
    confirmBody:
      "Timer terpusat akan berjalan dan seluruh peserta Terdaftar langsung masuk ke station awalnya. Aksi ini tidak dapat dibatalkan.",
    confirmCta: "Ya, Mulai Sesi",
    className: "btn btn-primary btn-sm",
  },
  cancel: {
    button: "Batalkan Sesi",
    confirmTitle: "Batalkan sesi gelombang ini?",
    confirmBody: "Sesi berubah menjadi Dibatalkan dan peserta tidak dapat mengikuti ujian pada gelombang ini.",
    confirmCta: "Ya, Batalkan",
    className: "btn btn-secondary btn-sm",
  },
  finish: {
    button: "Akhiri Sesi",
    confirmTitle: "Akhiri sesi yang sedang berjalan?",
    confirmBody: "Seluruh station dikunci dan status peserta ditandai Selesai.",
    confirmCta: "Ya, Akhiri Sesi",
    className: "btn btn-secondary btn-sm",
  },
};

/**
 * Kontrol status sesi: checklist syarat mulai, tombol Mulai/Batalkan/Akhiri dengan konfirmasi,
 * dan simulasi penolakan server (data tiruan untuk POST /api/admin/sessions/:id/start).
 */
export default function SessionStatusControls({
  session,
  exam,
  isBusy = false,
  actionError = "",
  onChangeStatus,
}) {
  const [pendingAction, setPendingAction] = useState("");
  const [simulateServerError, setSimulateServerError] = useState(false);

  useEffect(() => {
    setPendingAction("");
    setSimulateServerError(false);
  }, [session?.id, session?.status]);

  if (!session) return null;

  const { canStart, checks } = getSessionStartChecks(session, exam);
  const availableActions =
    session.status === "TERJADWAL" ? ["start", "cancel"] : session.status === "BERJALAN" ? ["finish"] : [];

  if (availableActions.length === 0) {
    return (
      <div className="admin-info-strip" role="status">
        Sesi sudah {session.status === "SELESAI" ? "Selesai" : "Dibatalkan"}; status tidak dapat diubah lagi.
      </div>
    );
  }

  const pending = pendingAction ? ACTION_COPY[pendingAction] : null;

  return (
    <section className="session-status-controls" aria-label="Kontrol status sesi">
      {session.status === "TERJADWAL" && (
        <ul className="session-start-checks" aria-label="Syarat memulai sesi">
          {checks.map((item) => (
            <li key={item.id}>
              <span
                className={`status-badge ${item.passed ? "status-badge--locked" : "status-badge--pending"}`}
              >
                {item.passed ? "OK" : "Belum"}
              </span>
              <span className="station-cell-desc">{item.label}</span>
            </li>
          ))}
        </ul>
      )}

      {pending ? (
        <div className="session-status-confirm" role="alertdialog" aria-label={pending.confirmTitle}>
          <strong>{pending.confirmTitle}</strong>
          <p className="station-cell-desc">{pending.confirmBody}</p>
          <label className="form-checkbox-label">
            <input
              type="checkbox"
              checked={simulateServerError}
              onChange={(e) => setSimulateServerError(e.target.checked)}
              disabled={isBusy}
            />
            <span>Simulasikan penolakan dari server</span>
          </label>
          <div className="waiting-actions-row">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={isBusy}
              onClick={async () => {
                const ok = await onChangeStatus?.(pendingAction, { simulateServerError });
                if (ok) setPendingAction("");
              }}
            >
              {isBusy ? "Memproses..." : pending.confirmCta}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={isBusy}
              onClick={() => setPendingAction("")}
            >
              Kembali
            </button>
          </div>
        </div>
      ) : (
        <div className="waiting-actions-row">
          {availableActions.map((action) => (
            <button
              key={action}
              type="button"
              className={ACTION_COPY[action].className}
              disabled={isBusy || (action === "start" && !canStart)}
              title={action === "start" && !canStart ? "Lengkapi syarat mulai sesi terlebih dahulu" : undefined}
              onClick={() => setPendingAction(action)}
            >
              {ACTION_COPY[action].button}
            </button>
          ))}
        </div>
      )}

      {actionError && (
        <div className="inline-feedback inline-feedback--locked" role="alert">
          {actionError}
        </div>
      )}
    </section>
  );
}
