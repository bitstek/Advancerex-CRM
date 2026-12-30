import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middlewares/auth.middleware.js";
import { resolveBrokerMiddleware } from "../../middlewares/tenant.middleware.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import * as controller from "./finance.controller.js";

const router = Router();
router.get("/", asyncHandler(controller.list));
export default router;

export const v2FinanceRouter = Router();
v2FinanceRouter.use(resolveBrokerMiddleware, requireAuth, requireCsrf);

v2FinanceRouter.get(
  "/obligations",
  asyncHandler(controller.listObligationsV2)
);
v2FinanceRouter.get(
  "/settlements",
  asyncHandler(controller.listSettlementsV2)
);
v2FinanceRouter.post(
  "/settlements",
  asyncHandler(controller.createSettlementV2)
);
v2FinanceRouter.post(
  "/settlements/:id/decision",
  asyncHandler(controller.decideSettlementV2)
);
v2FinanceRouter.get(
  "/settlements/:id",
  asyncHandler(controller.getSettlementV2)
);
v2FinanceRouter.post(
  "/events/transfers",
  asyncHandler(controller.transferEventV2)
);
v2FinanceRouter.get("/journals", asyncHandler(controller.listJournalsV2));
v2FinanceRouter.get("/journals/:id", asyncHandler(controller.getJournalV2));
