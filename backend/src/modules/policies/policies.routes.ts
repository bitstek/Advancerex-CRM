import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middlewares/auth.middleware.js";
import { resolveBrokerMiddleware } from "../../middlewares/tenant.middleware.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import * as controller from "./policies.controller.js";

const router = Router();
router.get("/", asyncHandler(controller.list));
export default router;

export const v2PoliciesRouter = Router();
v2PoliciesRouter.use(resolveBrokerMiddleware, requireAuth, requireCsrf);

v2PoliciesRouter.get("/policies", asyncHandler(controller.listV2));
v2PoliciesRouter.get("/policies/eligible", asyncHandler(controller.eligibleV2));
v2PoliciesRouter.post("/policies", asyncHandler(controller.createV2));
v2PoliciesRouter.get("/policies/:id", asyncHandler(controller.detailV2));
v2PoliciesRouter.patch("/policies/:id", asyncHandler(controller.patchV2));
v2PoliciesRouter.post(
  "/policies/:id/reviews",
  asyncHandler(controller.reviewV2)
);
v2PoliciesRouter.post(
  "/policies/:id/approve",
  asyncHandler(controller.approveV2)
);

v2PoliciesRouter.get(
  "/endorsements",
  asyncHandler(controller.listEndorsementsV2)
);
v2PoliciesRouter.post(
  "/policies/:id/endorsements",
  asyncHandler(controller.createEndorsementV2)
);
v2PoliciesRouter.post(
  "/endorsements/:id/approve",
  asyncHandler(controller.approveEndorsementV2)
);
