import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middlewares/auth.middleware.js";
import { resolveBrokerMiddleware } from "../../middlewares/tenant.middleware.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import * as controller from "./wallets.controller.js";

const router = Router();
router.get("/", asyncHandler(controller.list));
export default router;

export const v2WalletsRouter = Router();
v2WalletsRouter.use(resolveBrokerMiddleware, requireAuth, requireCsrf);

v2WalletsRouter.get("/wallets", asyncHandler(controller.overviewV2));
v2WalletsRouter.post("/wallets/purchases", asyncHandler(controller.purchaseV2));
v2WalletsRouter.patch("/wallets/limits", asyncHandler(controller.updateLimitsV2));
v2WalletsRouter.post(
  "/integrations/vehicle-lookup",
  asyncHandler(controller.vehicleLookupV2)
);
