import { api, session, saveSession, clearSession } from "../../lib/api";
export const ROLE_HOME = {
  ADMIN: "/admin/dashboard",
  PENGAWAS: "/pengawas/dashboard",
  PESERTA: "/peserta/dashboard",
};
export const ROLE_LABEL = {
  ADMIN: "Admin",
  PENGAWAS: "Pengawas",
  PESERTA: "Peserta",
};
export const DEMO_SHORTCUTS = [];
export const DEMO_PASSWORD = "";
export function validateLoginForm({ email = "", password = "" } = {}) {
  const errors = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    errors.email = "Masukkan alamat email yang valid.";
  if (!password) errors.password = "Kata sandi wajib diisi.";
  return {
    isValid: !Object.keys(errors).length,
    errors,
    email: email.trim().toLowerCase(),
  };
}
export const login = (body) => api("/auth/login", { method: "POST", body });
export const saveAuthSession = saveSession;
export const readAuthSession = session;
export const clearAuthSession = clearSession;
export function getAuthSessionState() {
  const value = session();
  return { status: value ? "active" : "none", session: value };
}
export function getLockoutRemainingSeconds() {
  return 0;
}
export function resolvePostLoginPath(role, from) {
  const prefix = ROLE_HOME[role]?.split("/")[1];
  return typeof from === "string" && from.startsWith(`/${prefix}/`)
    ? from
    : ROLE_HOME[role] || "/masuk";
}
export async function logout() {
  try {
    await api("/auth/logout", { method: "POST" });
    return { ok: true };
  } catch {
    return {
      ok: false,
      warning: "Server tidak terhubung. Sesi lokal sudah dihapus.",
    };
  } finally {
    clearSession();
  }
}
