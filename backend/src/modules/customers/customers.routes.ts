import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middlewares/auth.middleware.js";
import { resolveBrokerMiddleware } from "../../middlewares/tenant.middleware.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import * as customersController from "./customers.controller.js";

const router = Router();
router.get("/", asyncHandler(customersController.list));
export default router;

export const v2CustomersRouter = Router();
v2CustomersRouter.use(resolveBrokerMiddleware, requireAuth, requireCsrf);

v2CustomersRouter.get("/customers", asyncHandler(customersController.listV2));
v2CustomersRouter.post("/customers", asyncHandler(customersController.createV2));
