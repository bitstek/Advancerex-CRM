import type { Request, Response } from "express";

import { AppError } from "../../shared/http/http-error.js";
import * as service from "./claims.service.js";

export async function list(_req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await service.list() });
}

export async function listV2(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.listClaimsV2(
    req.auth.brokerId,
    typeof req.query.state === "string" ? req.query.state : undefined
  );
  res.json(result);
}

export async function createForPolicyV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.createClaimV2(
    req.auth.brokerId,
    req.auth.userId,
    String(req.params.id),
    req.body ?? {}
  );
  res.status(201).json(result);
}

export async function patchV2(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.patchClaimV2(
    req.auth.brokerId,
    req.auth.userId,
    String(req.params.id),
    req.body ?? {}
  );
  res.json(result);
}
