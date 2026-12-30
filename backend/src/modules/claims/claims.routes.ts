import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middlewares/auth.middleware.js";
import { resolveBrokerMiddleware } from "../../middlewares/tenant.middleware.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import * as controller from "./claims.controller.js";

const router = Router();
router.get("/", asyncHandler(controller.list));
export default router;

export const v2ClaimsRouter = Router();
v2ClaimsRouter.use(resolveBrokerMiddleware, requireAuth, requireCsrf);

v2ClaimsRouter.get("/claims", asyncHandler(controller.listV2));
v2ClaimsRouter.post(
  "/policies/:id/claims",
  asyncHandler(controller.createForPolicyV2)
);
v2ClaimsRouter.patch("/claims/:id", asyncHandler(controller.patchV2));
