import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { logout, ROLE_LABEL } from "../../features/auth/auth";

/**
 * Tombol Keluar dengan konfirmasi. Alur: konfirmasi -> POST /api/auth/logout (tiruan) -> hapus sesi
 * lokal -> ke /masuk dengan pesan "Anda telah keluar". Peserta diingatkan bahwa waktu station terus
 * berjalan di server.
 */
export default function LogoutButton({ user, className = "" }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    cancelRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape" && !busy) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, busy]);

  const confirmLogout = async () => {
    setBusy(true);
    const simulateServerError = new URLSearchParams(window.location.search).get("simulasi") === "keluar-galat";
    const result = await logout({ simulateServerError });
    navigate("/masuk", { replace: true, state: { reason: "logout", warning: result.warning || null } });
  };

  return (
    <>
      <button type="button" className={`btn btn-secondary btn-sm role-logout-btn ${className}`} onClick={() => setOpen(true)}>
        Keluar
      </button>

      {open && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setOpen(false);
          }}
        >
          <div className="modal-dialog logout-dialog" role="alertdialog" aria-modal="true" aria-labelledby="logout-title" aria-describedby="logout-desc">
            <div className="modal-header">
              <h2 id="logout-title">Keluar dari akun?</h2>
            </div>
            <div id="logout-desc" className="logout-dialog-body">
              <p>
                Anda masuk sebagai <strong>{user?.nama || "pengguna"}</strong>
                {user?.role ? ` (${ROLE_LABEL[user.role]})` : ""}. Sesi di perangkat ini akan dihapus.
              </p>
              {user?.role === "PESERTA" && (
                <p className="logout-dialog-warning">
                  Bila ujian sedang berjalan, waktu station tetap berjalan di server meskipun Anda keluar. Masuk kembali
                  secepatnya untuk melanjutkan.
                </p>
              )}
            </div>
            <div className="modal-actions">
              <button ref={cancelRef} type="button" className="btn btn-secondary" onClick={() => setOpen(false)} disabled={busy}>
                Batal
              </button>
              <button type="button" className="btn btn-primary" onClick={confirmLogout} disabled={busy}>
                {busy ? "Mengeluarkan…" : "Ya, Keluar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
