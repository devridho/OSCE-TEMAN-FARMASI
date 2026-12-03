import React from "react";
import { readAuthSession } from "../../features/auth/auth";
import LogoutButton from "../common/LogoutButton";
import RoleNavMenu from "../common/RoleNavMenu";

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

export default function ParticipantTopNav({
  subtitle = "Portal Peserta Ujian Apoteker",
  user = null,
  lastSyncedAt = null,
  statusTone = "normal", // normal | warning | danger
  role = "PESERTA", // peran pemilik halaman (dipakai bila belum masuk)
}) {
  const session = readAuthSession();
  // Menu mengikuti peran akun yang masuk; tanpa sesi (mode tiruan) memakai peran halaman.
  const navRole = session?.user?.role || role;
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="topbar-left">
          <div className="brand-group">
            <span className="brand-mark" aria-hidden="true">
              OF
            </span>
            <div>
              <div className="brand-title">OSCE Farma 3D</div>
              <div className="brand-subtitle">{subtitle}</div>
            </div>
          </div>

          <RoleNavMenu role={navRole} />
        </div>

        <div className="topbar-meta">
          <div className="server-clock-chip" aria-live="polite">
            <span
              className={`status-dot ${
                statusTone === "danger"
                  ? "status-dot--danger"
                  : statusTone === "warning"
                    ? "status-dot--warning"
                    : ""
              }`}
              aria-hidden="true"
            />
            <span>Sinkron server:</span>
            <span className="server-clock-value">{formatTimeWib(lastSyncedAt)}</span>
          </div>

          {user && (
            <div className="participant-chip">
              <span className="participant-avatar" aria-hidden="true">
                {getInitials(user.nama)}
              </span>
              <div>
                <div className="participant-name">{user.nama}</div>
                <div className="participant-id">{user.nomorPeserta}</div>
              </div>
            </div>
          )}
          {session && <LogoutButton user={session.user} />}
        </div>
      </div>
    </header>
  );
}
