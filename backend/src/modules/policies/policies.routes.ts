import { Router } from "express";

import { asyncHandler } from "../../shared/http/async-handler.js";
import * as controller from "./policies.controller.js";

const router = Router();

// Placeholder route - replace with the real policies endpoints from the architecture document.
router.get("/", asyncHandler(controller.list));

export default router;