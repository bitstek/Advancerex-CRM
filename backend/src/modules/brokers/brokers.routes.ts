import { Router } from "express";

import {
  requireAuth,
  requireCsrf,
  requireRole,
} from "../../middlewares/auth.middleware.js";
import { resolveBrokerMiddleware } from "../../middlewares/tenant.middleware.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import * as brokersController from "./brokers.controller.js";

const router = Router();
router.get("/", asyncHandler(brokersController.list));
export default router;

export const v2BrokersRouter = Router();
v2BrokersRouter.use(resolveBrokerMiddleware, requireAuth, requireCsrf);

v2BrokersRouter.get(
  "/platform/brokers",
  requireRole("broker_admin", "platform_owner"),
  asyncHandler(brokersController.listV2)
);
v2BrokersRouter.post(
  "/platform/brokers",
  requireRole("broker_admin", "platform_owner"),
  asyncHandler(brokersController.createV2)
);
v2BrokersRouter.patch(
  "/platform/brokers/:id",
  requireRole("broker_admin", "platform_owner"),
  asyncHandler(brokersController.patchStateV2)
);
