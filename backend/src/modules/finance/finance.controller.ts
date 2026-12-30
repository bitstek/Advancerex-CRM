import type { Request, Response } from "express";

import { AppError } from "../../shared/http/http-error.js";
import * as service from "./finance.service.js";

export async function list(_req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await service.list() });
}

export async function listObligationsV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.listObligationsV2(
    req.auth.brokerId,
    req.auth.userId,
    typeof req.query.party === "string" ? req.query.party : undefined
  );
  res.json(result);
}

export async function listSettlementsV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.listSettlementsV2(req.auth.brokerId);
  res.json(result);
}

export async function createSettlementV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.createSettlementV2(
    req.auth.brokerId,
    req.auth.userId,
    req.body ?? {}
  );
  res.status(201).json(result);
}

export async function decideSettlementV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.decideSettlementV2(
    req.auth.brokerId,
    req.auth.userId,
    String(req.params.id),
    req.body ?? {}
  );
  res.status(202).json(result);
}

export async function getSettlementV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.getSettlementV2(
    req.auth.brokerId,
    String(req.params.id)
  );
  res.json(result);
}

export async function transferEventV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.processTransferEventV2(
    req.auth.brokerId,
    req.auth.userId,
    req.body ?? {}
  );
  res.json(result);
}

export async function listJournalsV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.listJournalsV2(req.auth.brokerId);
  res.json(result);
}

export async function getJournalV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.getJournalV2(
    req.auth.brokerId,
    String(req.params.id)
  );
  res.json(result);
}
