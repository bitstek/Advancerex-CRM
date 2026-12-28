import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middlewares/auth.middleware.js";
import { resolveBrokerMiddleware } from "../../middlewares/tenant.middleware.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import * as leadsController from "./leads.controller.js";

const router = Router();
router.get("/", asyncHandler(leadsController.list));
export default router;

export const v2LeadsRouter = Router();
v2LeadsRouter.use(resolveBrokerMiddleware, requireAuth, requireCsrf);

v2LeadsRouter.get("/leads", asyncHandler(leadsController.listV2));
v2LeadsRouter.post("/leads", asyncHandler(leadsController.createV2));
v2LeadsRouter.get("/leads/:id", asyncHandler(leadsController.detailV2));
v2LeadsRouter.patch("/leads/:id", asyncHandler(leadsController.patchV2));
v2LeadsRouter.post(
  "/leads/:id/activities",
  asyncHandler(leadsController.addActivityV2)
);
