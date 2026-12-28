import type { Request, Response } from "express";

import { AppError } from "../../shared/http/http-error.js";
import * as leadsService from "./leads.service.js";

export async function createV2(req: Request, res: Response): Promise<void> {
  if (!req.broker || !req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  const { customerId, product, source, nextAt } = req.body ?? {};
  const created = await leadsService.createLeadV2(req.broker.id, req.auth, {
    customerId: String(customerId ?? ""),
    product: String(product ?? "motor"),
    source: String(source ?? "direct"),
    nextAt: nextAt ? String(nextAt) : undefined,
  });

  res.status(201).json(created);
}

export async function listV2(req: Request, res: Response): Promise<void> {
  if (!req.broker || !req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  const result = await leadsService.listLeadsV2(req.broker.id, req.auth, {
    stage: req.query.stage ? String(req.query.stage) : undefined,
    product: req.query.product ? String(req.query.product) : undefined,
    limit: req.query.limit ? Number(req.query.limit) : undefined,
  });

  res.status(200).json(result);
}

export async function detailV2(req: Request, res: Response): Promise<void> {
  if (!req.broker || !req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  const detail = await leadsService.getLeadDetailV2(
    req.broker.id,
    req.auth,
    String(req.params.id ?? "")
  );
  res.status(200).json(detail);
}

export async function addActivityV2(req: Request, res: Response): Promise<void> {
  if (!req.broker || !req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  const { channel, outcome, notes, nextAt, version } = req.body ?? {};
  const result = await leadsService.addLeadActivityV2(
    req.broker.id,
    req.auth,
    String(req.params.id ?? ""),
    {
      channel: String(channel ?? "call"),
      outcome: String(outcome ?? ""),
      notes: notes ? String(notes) : undefined,
      nextAt: String(nextAt ?? ""),
      version: Number(version),
    }
  );

  res.status(201).json(result);
}

export async function patchV2(req: Request, res: Response): Promise<void> {
  if (!req.broker || !req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  const { assigneeId, stage, version } = req.body ?? {};
  const result = await leadsService.patchLeadV2(
    req.broker.id,
    String(req.params.id ?? ""),
    {
      assigneeId: assigneeId !== undefined ? String(assigneeId) : undefined,
      stage: stage ? String(stage) : undefined,
      version: Number(version),
    }
  );

  res.status(200).json(result);
}

/** Legacy placeholder handler kept for `/api/leads` */
export async function list(_req: Request, res: Response): Promise<void> {
  const data = await leadsService.listLeads();
  res.json({ success: true, data });
}
