import type { Request, Response } from "express";

import { AppError } from "../../shared/http/http-error.js";
import * as organisationService from "./organisation.service.js";

export async function getTreeV2(req: Request, res: Response): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }
  const tree = await organisationService.getOrgTreeV2(
    req.broker.id,
    req.broker.treeVersion
  );
  res.status(200).json(tree);
}

export async function createTransferV2(req: Request, res: Response): Promise<void> {
  if (!req.broker || !req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  const { nodeId, parentId, effectiveDate, openCasesAction } = req.body ?? {};
  const created = await organisationService.requestOrgTransferV2(
    req.broker.id,
    req.auth.userId,
    {
      nodeId: String(nodeId ?? ""),
      parentId: String(parentId ?? ""),
      effectiveDate: String(effectiveDate ?? ""),
      openCasesAction: openCasesAction === "reassign" ? "reassign" : "retain",
    }
  );

  res.status(201).json(created);
}

export async function approveTransferV2(req: Request, res: Response): Promise<void> {
  if (!req.broker || !req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  const id = String(req.params.id ?? "");
  const decision = req.body?.decision === "reject" ? "reject" : "approve";
  const result = await organisationService.decideOrgTransferV2(
    req.broker.id,
    req.auth.userId,
    id,
    decision
  );

  res.status(200).json(result);
}

export async function listMastersV2(req: Request, res: Response): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }
  const type = String(req.query.type ?? "insurer");
  const items = await organisationService.listMastersV2(req.broker.id, type);
  res.status(200).json({ items, next: null });
}

export async function createTargetV2(req: Request, res: Response): Promise<void> {
  if (!req.broker || !req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  const { member, month, product, amount } = req.body ?? {};
  const result = await organisationService.upsertTargetV2(
    req.broker.id,
    req.auth.userId,
    {
      memberId: String(member ?? ""),
      month: String(month ?? ""),
      product: String(product ?? ""),
      amount: Number(amount ?? 0),
    }
  );

  res.status(201).json(result);
}

/** Legacy placeholder handler kept for `/api/organisation` */
export async function list(_req: Request, res: Response): Promise<void> {
  const data = await organisationService.listOrganisation();
  res.json({ success: true, data });
}
