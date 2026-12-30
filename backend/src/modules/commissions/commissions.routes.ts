import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middlewares/auth.middleware.js";
import { resolveBrokerMiddleware } from "../../middlewares/tenant.middleware.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import * as controller from "./commissions.controller.js";

const router = Router();
router.get("/", asyncHandler(controller.list));
export default router;

export const v2CommissionsRouter = Router();
v2CommissionsRouter.use(resolveBrokerMiddleware, requireAuth, requireCsrf);

v2CommissionsRouter.get("/grids", asyncHandler(controller.listGridsV2));
v2CommissionsRouter.post("/grids", asyncHandler(controller.createGridV2));
v2CommissionsRouter.post(
  "/grids/:id/preview",
  asyncHandler(controller.previewGridV2)
);
v2CommissionsRouter.post(
  "/grids/:id/publish",
  asyncHandler(controller.publishGridV2)
);

v2CommissionsRouter.get(
  "/commissions",
  asyncHandler(controller.listCommissionsV2)
);
v2CommissionsRouter.get(
  "/policies/:id/commission",
  asyncHandler(controller.getPolicyCommissionV2)
);
v2CommissionsRouter.post(
  "/commissions/:id/retry",
  asyncHandler(controller.retryCommissionV2)
);
v2CommissionsRouter.post(
  "/policies/:id/cancel",
  asyncHandler(controller.cancelPolicyV2)
);
