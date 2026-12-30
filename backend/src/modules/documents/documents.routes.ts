import express, { Router } from "express";

import { requireAuth, requireCsrf } from "../../middlewares/auth.middleware.js";
import { resolveBrokerMiddleware } from "../../middlewares/tenant.middleware.js";
import { asyncHandler } from "../../shared/http/async-handler.js";
import * as documentsController from "./documents.controller.js";

const router = Router();
router.get("/", asyncHandler(documentsController.list));
export default router;

export const v2DocumentsRouter = Router();
v2DocumentsRouter.use(resolveBrokerMiddleware, requireAuth, requireCsrf);

v2DocumentsRouter.get("/documents", asyncHandler(documentsController.listV2));
v2DocumentsRouter.post("/documents", asyncHandler(documentsController.createV2));
v2DocumentsRouter.put(
  "/documents/:id/upload",
  express.raw({ type: "application/pdf", limit: "15mb" }),
  asyncHandler(documentsController.uploadBytesV2)
);
v2DocumentsRouter.post(
  "/documents/:id/complete",
  asyncHandler(documentsController.completeV2)
);
v2DocumentsRouter.get("/documents/:id", asyncHandler(documentsController.detailV2));
v2DocumentsRouter.post(
  "/documents/:id/download",
  asyncHandler(documentsController.downloadGrantV2)
);
v2DocumentsRouter.get(
  "/documents/:id/file",
  asyncHandler(documentsController.downloadFileV2)
);

v2DocumentsRouter.post(
  "/extractions",
  asyncHandler(documentsController.startExtractionV2)
);
v2DocumentsRouter.get(
  "/extractions/:id",
  asyncHandler(documentsController.getExtractionV2)
);
v2DocumentsRouter.patch(
  "/extractions/:id",
  asyncHandler(documentsController.patchExtractionV2)
);
