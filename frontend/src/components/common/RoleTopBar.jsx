import React from "react";
import { ROLE_LABEL } from "../../features/auth/auth";
import LogoutButton from "./LogoutButton";
import RoleNavMenu from "./RoleNavMenu";

function getInitials(fullName = "") {
  const tokens = String(fullName).replace(/,.*$/, "").replace(/^apt\.\s*/i, "").trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return "OS";
  if (tokens.length === 1) return tokens[0].slice(0, 2).toUpperCase();
  return (tokens[0][0] + tokens[tokens.length - 1][0]).toUpperCase();
}

/**
 * Bilah atas per peran: tautan navigasi sesuai peran, identitas pengguna yang masuk, dan tombol Keluar.
 */
export default function RoleTopBar({ user, subtitle }) {
  const role = user?.role;

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="topbar-left">
          <div className="brand-group">
            <span className="brand-mark" aria-hidden="true">OF</span>
            <div>
              <div className="brand-title">OSCE Farma 3D</div>
              <div className="brand-subtitle">{subtitle || `Portal ${ROLE_LABEL[role] || ""}`}</div>
            </div>
          </div>
          <RoleNavMenu role={role} />
        </div>

        {user && (
          <div className="topbar-meta">
            <div className="participant-chip">
              <span className="participant-avatar" aria-hidden="true">{getInitials(user.nama)}</span>
              <div>
                <div className="participant-name">{user.nama}</div>
                <div className="participant-id">
                  {ROLE_LABEL[role]}
                  {user.nomorPeserta ? ` · ${user.nomorPeserta}` : ""}
                </div>
              </div>
            </div>
            <LogoutButton user={user} />
          </div>
        )}
      </div>
    </header>
  );
}
