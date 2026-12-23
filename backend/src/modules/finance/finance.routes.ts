import { Router } from "express";

import { asyncHandler } from "../../shared/http/async-handler.js";
import * as controller from "./finance.controller.js";

const router = Router();

// Placeholder route - replace with the real finance endpoints from the architecture document.
router.get("/", asyncHandler(controller.list));

export default router;