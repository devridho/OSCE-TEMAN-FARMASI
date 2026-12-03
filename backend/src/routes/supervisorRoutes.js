import { Router } from "express";
import {
  createIncidentHandler,
  getSessionMonitorHandler,
  listSessionIncidentsHandler,
  listSupervisorSessionsHandler,
  saveStationResultHandler,
} from "../controllers/supervisorController.js";
import { authenticate, authorize } from "../middleware/authenticate.js";

const router = Router();

router.use(authenticate, authorize("PENGAWAS", "ADMIN"));

router.get("/sessions", listSupervisorSessionsHandler);
router.get("/sessions/:id/monitor", getSessionMonitorHandler);
router.get("/sessions/:id/incidents", listSessionIncidentsHandler);
router.post("/attempts/:id/incidents", createIncidentHandler);
router.put("/attempts/:id/result", saveStationResultHandler);

export default router;
