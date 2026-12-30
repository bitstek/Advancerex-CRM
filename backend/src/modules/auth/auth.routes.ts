import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middlewares/auth.middleware.js";
import { resolveBrokerMiddleware } from "../../middlewares/tenant.middleware.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import * as authController from "./auth.controller.js";

/** Legacy `/api/auth` placeholder router */
const router = Router();
router.get("/", asyncHandler(authController.list));
export default router;

/** V2 multi-tenant auth router mounted at `/v2` */
export const v2AuthRouter = Router();

// Activation works before the workspace is active (single-use invite token)
v2AuthRouter.post("/auth/activate", asyncHandler(authController.activate));

v2AuthRouter.use(resolveBrokerMiddleware);

// Public tenant-scoped endpoints
v2AuthRouter.get("/workspace", asyncHandler(authController.workspaceInfo));
v2AuthRouter.post("/auth/login", asyncHandler(authController.login));
v2AuthRouter.post("/auth/verify", asyncHandler(authController.verify));
v2AuthRouter.post("/auth/recovery", asyncHandler(authController.recovery));
v2AuthRouter.post(
  "/access-requests",
  asyncHandler(authController.accessRequest)
);

// Authenticated session endpoints
v2AuthRouter.get("/me", requireAuth, asyncHandler(authController.me));
v2AuthRouter.post(
  "/auth/logout",
  requireAuth,
  requireCsrf,
  asyncHandler(authController.logout)
);
