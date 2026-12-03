import { Router } from "express";
import {
  assignStationScenarioHandler,
  createExamHandler,
  createSessionHandler,
  listSessionsHandler,
  listParticipantDirectoryHandler,
  listSessionParticipantsHandler,
  registerSessionParticipantsHandler,
  removeSessionParticipantHandler,
  listSupervisorDirectoryHandler,
  listSessionSupervisorsHandler,
  assignSessionSupervisorsHandler,
  removeSessionSupervisorHandler,
  getSessionStartChecksHandler,
  startSessionHandler,
  getSessionStationBoardHandler,
  saveStationResultHandler,
  listResultSessionsHandler,
  getSessionResultsHandler,
  getParticipantResultHandler,
  getStationStatisticsHandler,
  exportSessionResultsHandler,
  listScenarioLibraryHandler,
  createStationHandler,
  deleteStationHandler,
  listExamsHandler,
  reorderStationsHandler,
  updateExamStatusHandler,
  updateStationHandler,
  listUsersHandler,
  createUserHandler,
  updateUserHandler,
  listAuditLogsHandler,
} from "../controllers/adminController.js";
import { authenticate, authorize } from "../middleware/authenticate.js";

const router = Router();

router.use(authenticate, authorize("ADMIN"));

router.get("/exams", listExamsHandler);
router.post("/exams", createExamHandler);
router.patch("/exams/:id/status", updateExamStatusHandler);

router.post("/exams/:id/stations", createStationHandler);
router.patch("/exams/:id/stations/order", reorderStationsHandler);
router.put("/exams/:id/stations/:stationId", updateStationHandler);
router.delete("/exams/:id/stations/:stationId", deleteStationHandler);
router.put("/exams/:id/stations/:stationId/scenario", assignStationScenarioHandler);

router.get("/scenarios", listScenarioLibraryHandler);

router.get("/users", listUsersHandler);
router.post("/users", createUserHandler);
router.patch("/users/:id", updateUserHandler);

router.get("/audit-logs", listAuditLogsHandler);

router.get("/sessions", listSessionsHandler);
router.post("/sessions", createSessionHandler);

router.get("/participants/directory", listParticipantDirectoryHandler);
router.get("/sessions/:id/participants", listSessionParticipantsHandler);
router.post("/sessions/:id/participants", registerSessionParticipantsHandler);
router.delete("/sessions/:id/participants/:participantId", removeSessionParticipantHandler);

router.get("/supervisors/directory", listSupervisorDirectoryHandler);
router.get("/sessions/:id/supervisors", listSessionSupervisorsHandler);
router.post("/sessions/:id/supervisors", assignSessionSupervisorsHandler);
router.delete("/sessions/:id/supervisors/:assignmentId", removeSessionSupervisorHandler);

router.get("/sessions/:id/start-checks", getSessionStartChecksHandler);
router.post("/sessions/:id/start", startSessionHandler);
router.get("/sessions/:id/stations", getSessionStationBoardHandler);

router.put("/attempts/:id/result", saveStationResultHandler);
router.get("/results/sessions", listResultSessionsHandler);
router.get("/sessions/:id/results", getSessionResultsHandler);
router.get("/sessions/:id/results/stations", getStationStatisticsHandler);
router.get("/sessions/:id/results/export", exportSessionResultsHandler);
router.get("/sessions/:id/results/participants/:participantId", getParticipantResultHandler);

export default router;
