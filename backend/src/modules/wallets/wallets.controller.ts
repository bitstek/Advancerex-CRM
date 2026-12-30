import type { Request, Response } from "express";

import { AppError } from "../../shared/http/http-error.js";
import * as service from "./wallets.service.js";

export async function list(_req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await service.list() });
}

export async function overviewV2(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.getWalletOverviewV2(
    req.auth.brokerId,
    req.auth.userId
  );
  res.json(result);
}

export async function purchaseV2(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.purchaseCreditsV2(
    req.auth.brokerId,
    req.auth.userId,
    req.body ?? {}
  );
  res.status(201).json(result);
}

export async function updateLimitsV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.updateUsageLimitV2(
    req.auth.brokerId,
    req.auth.userId,
    req.body ?? {}
  );
  res.json(result);
}

export async function vehicleLookupV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.lookupVehicleV2(
    req.auth.brokerId,
    req.auth.userId,
    req.body ?? {}
  );
  res.json(result);
}
