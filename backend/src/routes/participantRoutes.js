import { Router } from "express";
import {
  getActionHistoryHandler,
  getActiveSessionHandler,
  getAttemptDetailHandler,
  getAttemptTimeHandler,
  getEnrollmentStatusHandler,
  getPollingStatusHandler,
  getSessionScheduleHandler,
  startAttemptHandler,
  submitActionHandler,
} from "../controllers/participantController.js";
import { authenticate, authorize } from "../middleware/authenticate.js";
import { participantActionRateLimiter } from "../middleware/rateLimit.js";

const router = Router();

router.use(authenticate, authorize("PESERTA"));

router.get("/sessions/active", getActiveSessionHandler);
router.get("/sessions/schedule", getSessionScheduleHandler);
router.get("/sessions/enrollment", getEnrollmentStatusHandler);
router.get("/status/poll", getPollingStatusHandler);
router.get("/attempts/:id", getAttemptDetailHandler);
router.get("/attempts/:id/time", getAttemptTimeHandler);
router.post("/attempts/:id/start", startAttemptHandler);
router.get("/attempts/:id/actions", getActionHistoryHandler);
router.post("/attempts/:id/actions", participantActionRateLimiter, submitActionHandler);

export default router;
