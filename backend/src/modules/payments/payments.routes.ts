import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middlewares/auth.middleware.js";
import { resolveBrokerMiddleware } from "../../middlewares/tenant.middleware.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import * as paymentsController from "./payments.controller.js";

const router = Router();
router.get("/", asyncHandler(paymentsController.list));
export default router;

/** Public provider webhook router (authenticated via provider signature) */
export const v2PaymentEventsRouter = Router();
v2PaymentEventsRouter.post(
  "/events/payments",
  asyncHandler(paymentsController.handleWebhookV2)
);

/** Authenticated broker payment & issuance queue router */
export const v2PaymentsRouter = Router();
v2PaymentsRouter.use(resolveBrokerMiddleware, requireAuth, requireCsrf);

v2PaymentsRouter.post(
  "/payment-links",
  asyncHandler(paymentsController.createLinkV2)
);
v2PaymentsRouter.get(
  "/payments/:id",
  asyncHandler(paymentsController.getPaymentV2)
);
v2PaymentsRouter.get(
  "/issuance-queue",
  asyncHandler(paymentsController.listQueueV2)
);
