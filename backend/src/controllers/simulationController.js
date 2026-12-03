import { getScenarioForParticipant } from "../services/simulationScenarioService.js";

export async function getScenarioByStationHandler(req, res, next) {
  try {
    const result = await getScenarioForParticipant(req.user.id, req.params.stationId);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}
