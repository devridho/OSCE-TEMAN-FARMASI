import { Router } from "express";
import { loginHandler, logoutHandler, meHandler } from "../controllers/authController.js";
import { authenticate } from "../middleware/authenticate.js";
import { loginRateLimiter } from "../middleware/rateLimit.js";

const router = Router();

router.post("/login", loginRateLimiter, loginHandler);
router.post("/logout", authenticate, logoutHandler);
router.get("/me", authenticate, meHandler);

export default router;
