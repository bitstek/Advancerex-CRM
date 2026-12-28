import type { Request, Response } from "express";

import { AppError } from "../../shared/http/http-error.js";
import * as quotationsService from "./quotations.service.js";

export async function createForLeadV2(req: Request, res: Response): Promise<void> {
  if (!req.broker || !req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  const leadId = String(req.params.id ?? "");
  const { insurer, type, net, payable, validUntil, coverageNotes } =
    req.body ?? {};

  const created = await quotationsService.createQuoteV2(
    req.broker.id,
    req.auth.userId,
    leadId,
    {
      insurer: String(insurer ?? ""),
      type: String(type ?? "comprehensive"),
      net: Number(net ?? 0),
      payable: Number(payable ?? 0),
      validUntil: String(validUntil ?? ""),
      coverageNotes: coverageNotes ? String(coverageNotes) : undefined,
    }
  );

  res.status(201).json(created);
}

export async function listForLeadV2(req: Request, res: Response): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }

  const result = await quotationsService.listQuotesForLeadV2(
    req.broker.id,
    String(req.params.id ?? "")
  );
  res.status(200).json(result);
}

export async function listAllV2(req: Request, res: Response): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }

  const limit = req.query.limit ? Number(req.query.limit) : 50;
  const result = await quotationsService.listAllQuotesV2(req.broker.id, limit);
  res.status(200).json(result);
}

export async function selectV2(req: Request, res: Response): Promise<void> {
  if (!req.broker || !req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  const quoteId = String(req.params.id ?? "");
  const { version, payable } = req.body ?? {};
  const result = await quotationsService.selectQuoteV2(req.broker.id, quoteId, {
    version: Number(version),
    payable: payable !== undefined ? Number(payable) : undefined,
  });

  res.status(200).json(result);
}

/** Legacy placeholder handler kept for `/api/quotations` */
export async function list(_req: Request, res: Response): Promise<void> {
  const data = await quotationsService.listQuotations();
  res.json({ success: true, data });
}
