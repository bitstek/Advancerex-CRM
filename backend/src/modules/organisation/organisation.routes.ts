import { Router } from "express";

import {
  requireAuth,
  requireCsrf,
  requireRole,
} from "../../middlewares/auth.middleware.js";
import { resolveBrokerMiddleware } from "../../middlewares/tenant.middleware.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import * as organisationController from "./organisation.controller.js";

const router = Router();
router.get("/", asyncHandler(organisationController.list));
export default router;

export const v2OrganisationRouter = Router();
v2OrganisationRouter.use(resolveBrokerMiddleware, requireAuth, requireCsrf);

v2OrganisationRouter.get("/org/tree", asyncHandler(organisationController.getTreeV2));
v2OrganisationRouter.post(
  "/org/transfers",
  requireRole("broker_admin"),
  asyncHandler(organisationController.createTransferV2)
);
v2OrganisationRouter.post(
  "/org/transfers/:id/approve",
  requireRole("broker_admin"),
  asyncHandler(organisationController.approveTransferV2)
);

v2OrganisationRouter.get("/masters", asyncHandler(organisationController.listMastersV2));
v2OrganisationRouter.post(
  "/targets",
  requireRole("broker_admin", "rm"),
  asyncHandler(organisationController.createTargetV2)
);
