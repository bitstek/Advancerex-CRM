import type { Request, Response } from "express";

import { AppError } from "../../shared/http/http-error.js";
import * as documentsService from "./documents.service.js";

export async function listV2(req: Request, res: Response): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }
  const leadId = req.query.leadId ? String(req.query.leadId) : undefined;
  const result = await documentsService.listDocumentsV2(req.broker.id, leadId);
  res.status(200).json(result);
}

export async function createV2(req: Request, res: Response): Promise<void> {
  if (!req.broker || !req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }
  const { name, bytes, type, leadId } = req.body ?? {};
  const created = await documentsService.createDocumentUploadV2(
    req.broker.id,
    req.auth.userId,
    {
      name: String(name ?? ""),
      bytes: Number(bytes ?? 0),
      type: String(type ?? ""),
      leadId: String(leadId ?? ""),
    }
  );
  res.status(201).json(created);
}

export async function uploadBytesV2(req: Request, res: Response): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }
  const body = req.body;
  if (!Buffer.isBuffer(body) || body.length === 0) {
    throw new AppError(400, "EMPTY_FILE", "Raw PDF bytes are required.");
  }
  const result = await documentsService.uploadDocumentBytesV2(
    req.broker.id,
    String(req.params.id ?? ""),
    body
  );
  res.status(200).json(result);
}

export async function completeV2(req: Request, res: Response): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }
  const bytes =
    req.body?.bytes !== undefined ? Number(req.body.bytes) : undefined;
  const result = await documentsService.completeDocumentUploadV2(
    req.broker.id,
    String(req.params.id ?? ""),
    bytes
  );
  res.status(202).json(result);
}

export async function detailV2(req: Request, res: Response): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }
  const doc = await documentsService.getDocumentV2(
    req.broker.id,
    String(req.params.id ?? "")
  );
  res.status(200).json(doc);
}

export async function downloadGrantV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }
  const grant = await documentsService.getDownloadGrantV2(
    req.broker.id,
    String(req.params.id ?? "")
  );
  res.status(200).json(grant);
}

export async function downloadFileV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }
  const file = await documentsService.readDownloadFileV2(
    req.broker.id,
    String(req.params.id ?? "")
  );
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `inline; filename="${file.name.replace(/"/g, "")}"`
  );
  res.status(200).send(file.buffer);
}

export async function startExtractionV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.broker || !req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }
  const { documentId, maxUnits } = req.body ?? {};
  const job = await documentsService.startExtractionV2(
    req.broker.id,
    req.auth.userId,
    {
      documentId: String(documentId ?? ""),
      maxUnits: maxUnits !== undefined ? Number(maxUnits) : undefined,
    }
  );
  res.status(202).json(job);
}

export async function getExtractionV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }
  const job = await documentsService.getExtractionV2(
    req.broker.id,
    String(req.params.id ?? "")
  );
  res.status(200).json(job);
}

export async function patchExtractionV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }
  const updated = await documentsService.updateExtractionDraftV2(
    req.broker.id,
    String(req.params.id ?? ""),
    req.body?.fields ?? {}
  );
  res.status(200).json(updated);
}

/** Legacy placeholder handler kept for `/api/documents` */
export async function list(_req: Request, res: Response): Promise<void> {
  const data = await documentsService.listDocuments();
  res.json({ success: true, data });
}
