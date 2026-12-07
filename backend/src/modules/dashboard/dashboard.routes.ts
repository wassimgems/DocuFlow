import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import * as dashboardController from "./dashboard.controller";

const router = Router();

router.get("/metrics", authenticate, dashboardController.getMetrics);

export default router;
