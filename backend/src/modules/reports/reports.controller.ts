import type { Request, Response } from "express";

import { AppError } from "../../shared/http/http-error.js";
import * as service from "./reports.service.js";

export async function list(_req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await service.list() });
}

export async function dashboardV2(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const result = await service.getDashboardSummaryV2(req.auth.brokerId);
  res.json(result);
}

function parseReportKind(raw: unknown): service.ReportKind {
  if (
    raw === "policies" ||
    raw === "commissions" ||
    raw === "settlements" ||
    raw === "renewals" ||
    raw === "usage"
  ) {
    return raw;
  }
  return "policies";
}

export async function reportV2(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const kind = parseReportKind(req.query.kind);
  const product =
    typeof req.query.product === "string" ? req.query.product : undefined;
  const result = await service.getReportDataV2(
    req.auth.brokerId,
    kind,
    product
  );
  res.json(result);
}

export async function exportReportCsvV2(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  const kind = parseReportKind(req.query.kind);
  const product =
    typeof req.query.product === "string" ? req.query.product : undefined;
  const report = await service.getReportDataV2(
    req.auth.brokerId,
    kind,
    product
  );
  const csv = service.toCsv(report.columns, report.rows);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="advancerex_${kind}_report.csv"`
  );
  res.send(csv);
}
