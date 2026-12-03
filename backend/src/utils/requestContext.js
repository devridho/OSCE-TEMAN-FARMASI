import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Konteks per permintaan HTTP (IP, user agent) yang bisa dibaca service mana pun tanpa meneruskan
 * `req` — dipakai auditService agar setiap catatan audit memuat asal permintaan.
 */
const storage = new AsyncLocalStorage();

export function buildRequestContext(req) {
  return {
    ip: String(req?.ip || req?.socket?.remoteAddress || "").slice(0, 45) || null,
    userAgent: String(req?.headers?.["user-agent"] || "").slice(0, 300) || null,
  };
}

export function requestContextMiddleware(req, _res, next) {
  storage.run(buildRequestContext(req), () => next());
}

export function getRequestContext() {
  return storage.getStore() || null;
}

/** Jalankan fungsi dalam konteks tertentu (pengujian / pekerjaan latar). */
export function runWithRequestContext(context, fn) {
  return storage.run(context, fn);
}
