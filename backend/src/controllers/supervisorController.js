import { saveStationResult } from "../services/resultService.js";
import { createSupervisorIncident, listSessionIncidents } from "../services/incidentService.js";
import {
  getSupervisorSessionMonitor,
  listSupervisorAssignedSessions,
} from "../services/supervisorMonitorService.js";

export async function listSupervisorSessionsHandler(req, res, next) {
  try {
    const result = await listSupervisorAssignedSessions(req.user);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function getSessionMonitorHandler(req, res, next) {
  try {
    const snapshot = await getSupervisorSessionMonitor(req.user, req.params.id, {
      filters: {
        status: req.query.status || "ALL",
        station: req.query.station || "ALL",
        q: req.query.q || "",
      },
    });
    res.set("Cache-Control", "no-store");
    return res.status(200).json(snapshot);
  } catch (err) {
    return next(err);
  }
}

export async function createIncidentHandler(req, res, next) {
  try {
    const result = await createSupervisorIncident(req.user, req.params.id, req.body);
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function listSessionIncidentsHandler(req, res, next) {
  try {
    const result = await listSessionIncidents(req.user, req.params.id, {
      filters: {
        participantId: req.query.participantId || "ALL",
        stationIndex: req.query.stationIndex || req.query.station || "ALL",
        stationId: req.query.stationId || "ALL",
        q: req.query.q || "",
      },
    });
    res.set("Cache-Control", "no-store");
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function saveStationResultHandler(req, res, next) {
  try {
    const result = await saveStationResult(req.user, req.params.id, req.body);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}
