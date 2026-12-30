import type { Request, Response } from "express";

import { AppError } from "../../shared/http/http-error.js";
import * as service from "./policies.service.js";
import * as endorsementService from "./endorsements.service.js";

export async function list(_req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await service.list() });
}

export async function createV2(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.createPolicyV2(
    req.auth.brokerId,
    req.auth.userId,
    req.body ?? {}
  );
  res.status(201).json(result);
}

export async function patchV2(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.patchPolicyV2(
    req.auth.brokerId,
    req.auth.userId,
    String(req.params.id),
    req.body ?? {}
  );
  res.json(result);
}

export async function reviewV2(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.createPolicyReviewV2(
    req.auth.brokerId,
    req.auth.userId,
    String(req.params.id),
    req.body ?? {}
  );
  res.status(201).json(result);
}

export async function approveV2(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.approvePolicyV2(
    req.auth.brokerId,
    req.auth.userId,
    String(req.params.id),
    req.body ?? {}
  );
  res.json(result);
}

export async function listV2(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.listPoliciesV2(req.auth.brokerId, {
    product: typeof req.query.product === "string" ? req.query.product : undefined,
    state: typeof req.query.state === "string" ? req.query.state : undefined,
    leadId: typeof req.query.leadId === "string" ? req.query.leadId : undefined,
  });
  res.json(result);
}

export async function detailV2(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.getPolicyV2(
    req.auth.brokerId,
    String(req.params.id)
  );
  res.json(result);
}

export async function eligibleV2(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.listPolicyEligibleCasesV2(req.auth.brokerId);
  res.json(result);
}

export async function listEndorsementsV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await endorsementService.listEndorsementsV2(
    req.auth.brokerId,
    typeof req.query.state === "string" ? req.query.state : undefined
  );
  res.json(result);
}

export async function createEndorsementV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await endorsementService.createEndorsementV2(
    req.auth.brokerId,
    req.auth.userId,
    String(req.params.id),
    req.body ?? {}
  );
  res.status(201).json(result);
}

export async function approveEndorsementV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await endorsementService.approveEndorsementV2(
    req.auth.brokerId,
    req.auth.userId,
    String(req.params.id),
    req.body ?? {}
  );
  res.json(result);
}
