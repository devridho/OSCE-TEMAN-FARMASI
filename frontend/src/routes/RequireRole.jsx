import React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { getAuthSessionState, ROLE_HOME } from "../features/auth/auth";
import AksesDitolakPage from "../pages/auth/AksesDitolakPage";

/**
 * Penjaga rute per peran (tiruan; di server ditegakkan oleh authenticate + authorize(role)).
 * - Belum masuk      -> /masuk (menyimpan halaman tujuan di state.from)
 * - Token kedaluwarsa -> /masuk dengan pesan "sesi berakhir"
 * - Peran tidak cocok -> halaman Akses Ditolak (403)
 */
export default function RequireRole({ roles }) {
  const location = useLocation();
  const { status, session } = getAuthSessionState();
  const from = `${location.pathname}${location.search}`;

  if (status !== "active") {
    return <Navigate to="/masuk" replace state={{ from, reason: status === "expired" ? "expired" : "required" }} />;
  }
  if (!roles.includes(session.user.role)) {
    return <AksesDitolakPage user={session.user} attemptedPath={location.pathname} />;
  }
  return <Outlet />;
}

/** Arahkan `/` dan path tak dikenal ke beranda peran (atau /masuk bila belum masuk). */
export function RoleHomeRedirect() {
  const { status, session } = getAuthSessionState();
  if (status !== "active") return <Navigate to="/masuk" replace />;
  return <Navigate to={ROLE_HOME[session.user.role] || "/masuk"} replace />;
}
