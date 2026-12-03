import { getProfile, login, logout, requestContext } from "../services/authService.js";

export async function loginHandler(req, res, next) {
  try {
    const result = await login(req.body, requestContext(req));
    res.set("Cache-Control", "no-store");
    return res.status(200).json(result);
  } catch (err) {
    if (err?.code === "TOO_MANY_ATTEMPTS" && err.details?.retryAfterSeconds) {
      res.set("Retry-After", String(err.details.retryAfterSeconds));
    }
    return next(err);
  }
}

export async function logoutHandler(req, res, next) {
  try {
    const result = await logout(req.user, requestContext(req));
    res.set("Cache-Control", "no-store");
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export function meHandler(req, res) {
  res.set("Cache-Control", "no-store");
  return res.status(200).json(getProfile(req.user));
}
