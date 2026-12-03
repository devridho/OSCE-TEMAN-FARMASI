import { listAuditLogs } from "../services/auditLogQueryService.js";
import { createUser, listUsers, updateUser } from "../services/adminUserService.js";
import { requestContext } from "../services/authService.js";
import { createSession, listSessions } from "../services/adminSessionService.js";
import { createExam, listExams, updateExamStatus } from "../services/examService.js";
import {
  listParticipantDirectory,
  listSessionParticipants,
  registerSessionParticipants,
  removeSessionParticipant,
} from "../services/sessionParticipantService.js";
import {
  assignSessionSupervisors,
  listSessionSupervisors,
  listSupervisorDirectory,
  removeSessionSupervisor,
} from "../services/sessionSupervisorService.js";
import { getSessionStartChecks, startSession } from "../services/sessionLifecycleService.js";
import { getSessionStationBoard } from "../services/sessionStationBoardService.js";
import { saveStationResult } from "../services/resultService.js";
import { getParticipantResult, getSessionResults, listResultSessions } from "../services/sessionResultService.js";
import { getStationStatistics } from "../services/stationStatisticsService.js";
import { exportSessionResultsCsv } from "../services/resultExportService.js";
import {
  assignStationScenario,
  createStation,
  deleteStation,
  listScenarioLibrary,
  reorderStations,
  updateStation,
} from "../services/stationService.js";

export async function updateExamStatusHandler(req, res, next) {
  try {
    const result = await updateExamStatus(req.user, req.params.id, req.body);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export function listScenarioLibraryHandler(_req, res) {
  res.set("Cache-Control", "no-store");
  return res.status(200).json(listScenarioLibrary());
}

export async function assignStationScenarioHandler(req, res, next) {
  try {
    const result = await assignStationScenario(req.user, req.params.id, req.params.stationId, req.body);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function listExamsHandler(req, res, next) {
  try {
    const result = await listExams(req.user, req.query);
    res.set("Cache-Control", "no-store");
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function createExamHandler(req, res, next) {
  try {
    const result = await createExam(req.user, req.body);
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function createStationHandler(req, res, next) {
  try {
    const result = await createStation(req.user, req.params.id, req.body);
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function updateStationHandler(req, res, next) {
  try {
    const result = await updateStation(req.user, req.params.id, req.params.stationId, req.body);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function deleteStationHandler(req, res, next) {
  try {
    const result = await deleteStation(req.user, req.params.id, req.params.stationId);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function reorderStationsHandler(req, res, next) {
  try {
    const result = await reorderStations(req.user, req.params.id, req.body);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function listSessionsHandler(req, res, next) {
  try {
    const result = await listSessions(req.user, req.query);
    res.set("Cache-Control", "no-store");
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function createSessionHandler(req, res, next) {
  try {
    const result = await createSession(req.user, req.body);
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function listParticipantDirectoryHandler(req, res, next) {
  try {
    const result = await listParticipantDirectory(req.query);
    res.set("Cache-Control", "no-store");
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function listSessionParticipantsHandler(req, res, next) {
  try {
    const result = await listSessionParticipants(req.params.id);
    res.set("Cache-Control", "no-store");
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function registerSessionParticipantsHandler(req, res, next) {
  try {
    const result = await registerSessionParticipants(req.user, req.params.id, req.body);
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function removeSessionParticipantHandler(req, res, next) {
  try {
    const result = await removeSessionParticipant(req.user, req.params.id, req.params.participantId);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function listSupervisorDirectoryHandler(req, res, next) {
  try {
    const result = await listSupervisorDirectory(req.query);
    res.set("Cache-Control", "no-store");
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function listSessionSupervisorsHandler(req, res, next) {
  try {
    const result = await listSessionSupervisors(req.params.id);
    res.set("Cache-Control", "no-store");
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function assignSessionSupervisorsHandler(req, res, next) {
  try {
    const result = await assignSessionSupervisors(req.user, req.params.id, req.body);
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function removeSessionSupervisorHandler(req, res, next) {
  try {
    const result = await removeSessionSupervisor(req.user, req.params.id, req.params.assignmentId);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function getSessionStartChecksHandler(req, res, next) {
  try {
    const result = await getSessionStartChecks(req.params.id);
    res.set("Cache-Control", "no-store");
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function startSessionHandler(req, res, next) {
  try {
    const result = await startSession(req.user, req.params.id);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function getSessionStationBoardHandler(req, res, next) {
  try {
    const result = await getSessionStationBoard(req.params.id);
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

export async function listResultSessionsHandler(req, res, next) {
  try {
    const result = await listResultSessions(req.user);
    res.set("Cache-Control", "no-store");
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function getSessionResultsHandler(req, res, next) {
  try {
    const result = await getSessionResults(req.params.id, req.query);
    res.set("Cache-Control", "no-store");
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function getParticipantResultHandler(req, res, next) {
  try {
    const result = await getParticipantResult(req.params.id, req.params.participantId);
    res.set("Cache-Control", "no-store");
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function getStationStatisticsHandler(req, res, next) {
  try {
    const result = await getStationStatistics(req.params.id);
    res.set("Cache-Control", "no-store");
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function exportSessionResultsHandler(req, res, next) {
  try {
    const { filename, content, rowCount } = await exportSessionResultsCsv(req.user, req.params.id, req.query);
    res.set({
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Row-Count": String(rowCount),
    });
    return res.status(200).send(content);
  } catch (err) {
    return next(err);
  }
}

/* ---- Akun & Keamanan Akses: kelola akun pengguna ---- */

export async function listUsersHandler(req, res, next) {
  try {
    res.set("Cache-Control", "no-store");
    return res.status(200).json(await listUsers(req.query));
  } catch (err) {
    return next(err);
  }
}

export async function createUserHandler(req, res, next) {
  try {
    return res.status(201).json(await createUser(req.user, req.body, requestContext(req)));
  } catch (err) {
    return next(err);
  }
}

export async function updateUserHandler(req, res, next) {
  try {
    return res.status(200).json(await updateUser(req.user, req.params.id, req.body, requestContext(req)));
  } catch (err) {
    return next(err);
  }
}

/* ---- Akun & Keamanan Akses: log audit (hanya-baca) ---- */

export async function listAuditLogsHandler(req, res, next) {
  try {
    res.set("Cache-Control", "no-store");
    return res.status(200).json(await listAuditLogs(req.query));
  } catch (err) {
    return next(err);
  }
}
