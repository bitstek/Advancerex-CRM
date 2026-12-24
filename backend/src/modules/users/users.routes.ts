import { Router } from "express";

import {
  requireAuth,
  requireCsrf,
  requireRole,
} from "../../middlewares/auth.middleware.js";
import { resolveBrokerMiddleware } from "../../middlewares/tenant.middleware.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import * as usersController from "./users.controller.js";

const router = Router();
router.get("/", asyncHandler(usersController.list));
export default router;

export const v2UsersRouter = Router();
v2UsersRouter.use(resolveBrokerMiddleware, requireAuth, requireCsrf);

v2UsersRouter.get("/memberships", asyncHandler(usersController.listMembershipsV2));
v2UsersRouter.post(
  "/memberships",
  requireRole("broker_admin"),
  asyncHandler(usersController.createMembershipV2)
);

v2UsersRouter.get(
  "/access-requests",
  requireRole("broker_admin"),
  asyncHandler(usersController.listAccessRequestsV2)
);
v2UsersRouter.post(
  "/access-requests/:id/decision",
  requireRole("broker_admin"),
  asyncHandler(usersController.decideAccessRequestV2)
);
