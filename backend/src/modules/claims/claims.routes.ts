import { Router } from "express";

import { asyncHandler } from "../../shared/http/async-handler.js";
import * as controller from "./claims.controller.js";

const router = Router();

// Placeholder route - replace with the real claims endpoints from the architecture document.
router.get("/", asyncHandler(controller.list));

export default router;