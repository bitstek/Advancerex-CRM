import type { Request, Response } from "express";

import * as service from "./finance.service.js";

export async function list(_req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await service.list() });
}