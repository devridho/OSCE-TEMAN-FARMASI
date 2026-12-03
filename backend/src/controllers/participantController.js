import {
  getParticipantAttemptActionHistory,
  submitParticipantAction,
} from "../services/actionService.js";
import {
  checkParticipantActiveEnrollment,
  getActiveParticipantSession,
  getParticipantAttemptTime,
  getParticipantPollingStatus,
  getParticipantScheduleAndWait,
} from "../services/participantSessionService.js";
import { getParticipantAttemptDetail } from "../services/simulationScenarioService.js";
import { startParticipantStationAttempt } from "../services/stationStartService.js";

export async function getActiveSessionHandler(req, res, next) {
  try {
    const payload = await getActiveParticipantSession(req.user.id);
    return res.status(200).json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function getSessionScheduleHandler(req, res, next) {
  try {
    const payload = await getParticipantScheduleAndWait(req.user.id);
    return res.status(200).json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function getEnrollmentStatusHandler(req, res, next) {
  try {
    const payload = await checkParticipantActiveEnrollment(req.user.id);
    return res.status(200).json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function getPollingStatusHandler(req, res, next) {
  try {
    const payload = await getParticipantPollingStatus(req.user.id);
    res.set("Cache-Control", "no-store");
    return res.status(200).json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function getAttemptDetailHandler(req, res, next) {
  try {
    const detail = await getParticipantAttemptDetail(req.user.id, req.params.id);
    return res.status(200).json(detail);
  } catch (err) {
    return next(err);
  }
}

export async function getAttemptTimeHandler(req, res, next) {
  try {
    const snapshot = await getParticipantAttemptTime(req.user.id, req.params.id);
    res.set("Cache-Control", "no-store");
    return res.status(200).json(snapshot);
  } catch (err) {
    return next(err);
  }
}

export async function startAttemptHandler(req, res, next) {
  try {
    const result = await startParticipantStationAttempt(req.user.id, req.params.id);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function submitActionHandler(req, res, next) {
  try {
    const result = await submitParticipantAction(req.user.id, req.params.id, req.body, {
      headerIdempotencyKey: req.headers["idempotency-key"] || "",
    });
    const { httpStatus, ...payload } = result;
    return res.status(httpStatus).json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function getActionHistoryHandler(req, res, next) {
  try {
    const history = await getParticipantAttemptActionHistory(req.user.id, req.params.id, {
      filter: req.query.status || "all",
    });
    return res.status(200).json(history);
  } catch (err) {
    return next(err);
  }
}
