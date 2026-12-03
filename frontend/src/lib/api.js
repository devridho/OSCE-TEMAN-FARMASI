const STORAGE_KEY = "osce.auth";
export function session() {
  try {
    const value = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    return value?.token &&
      !value.token.startsWith("mock.") &&
      Date.parse(value.expiresAt) > Date.now()
      ? value
      : null;
  } catch {
    return null;
  }
}
export function saveSession(value) {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
}
export function clearSession() {
  sessionStorage.removeItem(STORAGE_KEY);
}
export async function api(
  path,
  { body, method = "GET", signal, raw = false } = {},
) {
  const token = session()?.token;
  const deadline = AbortSignal.timeout(15000);
  const response = await fetch(`/api${path}`, {
    method,
    signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    cache: "no-store",
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const error = Object.assign(
      new Error(
        data.error?.message || `Permintaan gagal (${response.status}).`,
      ),
      {
        status: response.status,
        code: data.error?.code,
        details: data.error?.details,
        ...data.error?.details,
        fieldErrors: data.error?.details?.fieldErrors,
      },
    );
    if (response.status === 401 && token && path !== "/auth/login") {
      clearSession();
      window.dispatchEvent(new Event("auth:expired"));
    }
    throw error;
  }
  return raw ? response : response.status === 204 ? null : response.json();
}
