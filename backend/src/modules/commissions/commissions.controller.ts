import type { Request, Response } from "express";

import { AppError } from "../../shared/http/http-error.js";
import * as service from "./commissions.service.js";

export async function list(_req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await service.list() });
}

export async function listGridsV2(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.listGridsV2(req.auth.brokerId);
  res.json(result);
}

export async function createGridV2(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.createGridV2(
    req.auth.brokerId,
    req.auth.userId,
    req.body ?? {}
  );
  res.status(201).json(result);
}

export async function previewGridV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.previewGridV2(
    req.auth.brokerId,
    String(req.params.id),
    req.body ?? {}
  );
  res.json(result);
}

export async function publishGridV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.publishGridV2(
    req.auth.brokerId,
    req.auth.userId,
    String(req.params.id),
    req.body ?? {}
  );
  res.json(result);
}

export async function listCommissionsV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.listCommissionsV2(
    req.auth.brokerId,
    req.auth.userId
  );
  res.json(result);
}

export async function getPolicyCommissionV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.getPolicyCommissionV2(
    req.auth.brokerId,
    req.auth.userId,
    String(req.params.id)
  );
  res.json(result);
}

export async function retryCommissionV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.retryCommissionV2(
    req.auth.brokerId,
    req.auth.userId,
    String(req.params.id),
    req.body ?? {}
  );
  res.status(202).json(result);
}

export async function cancelPolicyV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.cancelPolicyV2(
    req.auth.brokerId,
    req.auth.userId,
    String(req.params.id),
    req.body ?? {}
  );
  res.status(202).json(result);
}
