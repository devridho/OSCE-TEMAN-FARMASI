import { Router } from "express";
import { getScenarioByStationHandler } from "../controllers/simulationController.js";
import { authenticate, authorize } from "../middleware/authenticate.js";

const router = Router();

router.use(authenticate, authorize("PESERTA"));

router.get("/scenarios/:stationId", getScenarioByStationHandler);

export default router;
