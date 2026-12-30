import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middlewares/auth.middleware.js";
import { resolveBrokerMiddleware } from "../../middlewares/tenant.middleware.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import * as controller from "./renewals.controller.js";

const router = Router();
router.get("/", asyncHandler(controller.list));
export default router;

export const v2RenewalsRouter = Router();
v2RenewalsRouter.use(resolveBrokerMiddleware, requireAuth, requireCsrf);

v2RenewalsRouter.get("/renewals", asyncHandler(controller.listV2));
v2RenewalsRouter.post("/renewals/:id/convert", asyncHandler(controller.convertV2));
