import type { Request, Response } from "express";

import { AppError } from "../../shared/http/http-error.js";
import * as brokersService from "./brokers.service.js";

export async function listV2(_req: Request, res: Response): Promise<void> {
  const items = await brokersService.listBrokersV2();
  res.status(200).json({ items, next: null });
}

export async function createV2(req: Request, res: Response): Promise<void> {
  const actorId = req.auth?.userId ?? "system";
  const { name, slug, plan, aiUnits, vehicleUnits, adminEmail } =
    req.body ?? {};

  const created = await brokersService.createBrokerV2(actorId, {
    name: String(name ?? ""),
    slug: String(slug ?? ""),
    plan: plan ? String(plan) : undefined,
    aiUnits: aiUnits !== undefined ? Number(aiUnits) : undefined,
    vehicleUnits: vehicleUnits !== undefined ? Number(vehicleUnits) : undefined,
    adminEmail: String(adminEmail ?? ""),
  });

  res.status(201).json(created);
}

export async function patchStateV2(req: Request, res: Response): Promise<void> {
  const id = String(req.params.id ?? "");
  const { state, reason } = req.body ?? {};
  if (state !== "active" && state !== "suspended") {
    throw new AppError(400, "INVALID_STATE", "State must be active or suspended.");
  }

  const updated = await brokersService.updateBrokerStateV2(id, {
    state,
    reason: reason ? String(reason) : undefined,
  });

  res.status(200).json(updated);
}

/** Legacy placeholder handler kept for `/api/brokers` */
export async function list(_req: Request, res: Response): Promise<void> {
  const data = await brokersService.listBrokers();
  res.json({ success: true, data });
}
