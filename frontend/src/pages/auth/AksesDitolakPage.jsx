import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import RoleTopBar from "../../components/common/RoleTopBar";
import { ROLE_HOME, ROLE_LABEL } from "../../features/auth/auth";

/** Halaman 403: akun yang masuk tidak berhak membuka halaman peran lain. */
export default function AksesDitolakPage({ user, attemptedPath }) {
  useEffect(() => {
    const prev = document.title;
    document.title = "Akses Ditolak | OSCE Farma 3D";
    return () => {
      document.title = prev;
    };
  }, []);

  return (
    <div className="participant-shell">
      <RoleTopBar user={user} />
      <main className="dashboard-main">
        <div className="state-panel state-panel--error" role="alert">
          <span className="stub-tag">403 · AKSES DITOLAK</span>
          <h2>Halaman ini bukan untuk peran {ROLE_LABEL[user?.role] || "Anda"}</h2>
          <p>
            Akun <strong>{user?.nama}</strong> tidak memiliki izin membuka <code>{attemptedPath}</code>. Setiap peran
            hanya dapat mengakses menunya sendiri.
          </p>
          <Link to={ROLE_HOME[user?.role] || "/masuk"} className="btn btn-primary">
            Kembali ke Dashboard {ROLE_LABEL[user?.role] || ""}
          </Link>
        </div>
      </main>
    </div>
  );
}
