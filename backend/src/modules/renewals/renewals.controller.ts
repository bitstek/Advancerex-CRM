import type { Request, Response } from "express";

import { AppError } from "../../shared/http/http-error.js";
import * as service from "./renewals.service.js";

export async function list(_req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await service.list() });
}

export async function listV2(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.listRenewalsV2(
    req.auth.brokerId,
    req.auth.userId,
    {
      dueBefore:
        typeof req.query.dueBefore === "string"
          ? req.query.dueBefore
          : undefined,
      state: typeof req.query.state === "string" ? req.query.state : undefined,
    }
  );
  res.json(result);
}

export async function convertV2(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.convertRenewalV2(
    req.auth.brokerId,
    req.auth.userId,
    String(req.params.id),
    req.body ?? {}
  );
  res.status(201).json(result);
}
