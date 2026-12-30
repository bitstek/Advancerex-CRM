import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middlewares/auth.middleware.js";
import { resolveBrokerMiddleware } from "../../middlewares/tenant.middleware.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import * as controller from "./reports.controller.js";

const router = Router();
router.get("/", asyncHandler(controller.list));
export default router;

export const v2ReportsRouter = Router();
v2ReportsRouter.use(resolveBrokerMiddleware, requireAuth, requireCsrf);

v2ReportsRouter.get("/dashboard", asyncHandler(controller.dashboardV2));
v2ReportsRouter.get("/reports", asyncHandler(controller.reportV2));
v2ReportsRouter.get(
  "/reports/export",
  asyncHandler(controller.exportReportCsvV2)
);
