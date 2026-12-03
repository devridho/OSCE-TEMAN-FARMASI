import { useMemo } from "react";
import { readAuthSession } from "./auth";
import { getDemoUser } from "./mockRoleDashboards";

/**
 * Pengguna aktif untuk halaman suatu peran (mode tiruan).
 * Memakai sesi masuk bila perannya cocok; bila belum masuk, memakai akun contoh peran tsb
 * dan menandai `isDemoFallback` (penjagaan akses per peran ditangani task terpisah).
 */
export function useRoleUser(role) {
  return useMemo(() => {
    const session = readAuthSession();
    if (session?.user?.role === role) return { user: session.user, isDemoFallback: false };
    return { user: getDemoUser(role), isDemoFallback: true, signedInAs: session?.user || null };
  }, [role]);
}
