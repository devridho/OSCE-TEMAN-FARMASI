import React from "react";
import { Route, Routes } from "react-router-dom";
import MasukPage from "../pages/auth/MasukPage";
import RequireRole, { RoleHomeRedirect } from "./RequireRole";
import LiveShell from "../pages/live/LiveShell";
import {
  AdminDashboard,
  Exams,
  Sessions,
  Users,
  Audit,
  Results,
} from "../pages/live/AdminPages";
import { Participant, Station, Monitor } from "../pages/live/ExamPages";
export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/masuk" element={<MasukPage />} />
      <Route path="/" element={<RoleHomeRedirect />} />
      <Route element={<RequireRole roles={["ADMIN"]} />}>
        <Route element={<LiveShell />}>
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/admin/ujian" element={<Exams />} />
          <Route path="/admin/sesi" element={<Sessions />} />
          <Route path="/admin/akun" element={<Users />} />
          <Route path="/admin/audit" element={<Audit />} />
          <Route path="/admin/rekap" element={<Results />} />
        </Route>
      </Route>
      <Route element={<RequireRole roles={["PESERTA"]} />}>
        <Route element={<LiveShell />}>
          <Route path="/peserta/dashboard" element={<Participant />} />
          <Route path="/peserta/ujian" element={<Participant />} />
          <Route path="/peserta/selesai" element={<Participant />} />
          <Route path="/peserta/station/:attemptId" element={<Station />} />
        </Route>
      </Route>
      <Route element={<RequireRole roles={["PENGAWAS"]} />}>
        <Route element={<LiveShell />}>
          <Route path="/pengawas/dashboard" element={<Monitor />} />
          <Route path="/pengawas/pantau" element={<Monitor />} />
        </Route>
      </Route>
      <Route path="*" element={<RoleHomeRedirect />} />
    </Routes>
  );
}
