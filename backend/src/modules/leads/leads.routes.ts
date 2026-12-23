import { Router } from "express";

import { asyncHandler } from "../../shared/http/async-handler.js";
import * as controller from "./leads.controller.js";

const router = Router();

// Placeholder route - replace with the real leads endpoints from the architecture document.
router.get("/", asyncHandler(controller.list));

export default router;