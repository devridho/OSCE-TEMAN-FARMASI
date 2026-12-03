import React, { useEffect } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import RoleTopBar from "../../components/common/RoleTopBar";
import { api, session } from "../../lib/api";
import "../../styles/live.css";
export default function LiveShell() {
  const navigate = useNavigate();
  useEffect(() => {
    const expired = () =>
      navigate("/masuk", { replace: true, state: { reason: "expired" } });
    window.addEventListener("auth:expired", expired);
    api("/auth/me").catch(() => {});
    return () => window.removeEventListener("auth:expired", expired);
  }, [navigate]);
  return (
    <div className="participant-shell">
      <RoleTopBar user={session()?.user} />
      <main className="dashboard-main live-main">
        <Outlet />
      </main>
    </div>
  );
}
