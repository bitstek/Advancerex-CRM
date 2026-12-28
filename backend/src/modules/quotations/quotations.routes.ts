import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middlewares/auth.middleware.js";
import { resolveBrokerMiddleware } from "../../middlewares/tenant.middleware.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import * as quotationsController from "./quotations.controller.js";

const router = Router();
router.get("/", asyncHandler(quotationsController.list));
export default router;

export const v2QuotationsRouter = Router();
v2QuotationsRouter.use(resolveBrokerMiddleware, requireAuth, requireCsrf);

v2QuotationsRouter.get(
  "/quotes",
  asyncHandler(quotationsController.listAllV2)
);
v2QuotationsRouter.get(
  "/leads/:id/quotes",
  asyncHandler(quotationsController.listForLeadV2)
);
v2QuotationsRouter.post(
  "/leads/:id/quotes",
  asyncHandler(quotationsController.createForLeadV2)
);
v2QuotationsRouter.post(
  "/quotes/:id/select",
  asyncHandler(quotationsController.selectV2)
);
