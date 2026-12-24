import type { Request, Response } from "express";

import { AppError } from "../../shared/http/http-error.js";
import * as usersService from "./users.service.js";

export async function listMembershipsV2(req: Request, res: Response): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }
  const items = await usersService.listMembershipsV2(req.broker.id);
  res.status(200).json({ items, next: null });
}

export async function createMembershipV2(req: Request, res: Response): Promise<void> {
  if (!req.broker || !req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  const { email, role, scope, parentId } = req.body ?? {};
  const validScope =
    scope === "Company" || scope === "Branch" || scope === "Team" || scope === "Own"
      ? scope
      : "Own";

  const created = await usersService.inviteMemberV2(req.broker.id, req.auth.userId, {
    email: String(email ?? ""),
    role: String(role ?? "agent"),
    scope: validScope,
    parentId: parentId ? String(parentId) : undefined,
  });

  res.status(201).json(created);
}

export async function listAccessRequestsV2(req: Request, res: Response): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }
  const items = await usersService.listAccessRequestsV2(req.broker.id);
  res.status(200).json({ items, next: null });
}

export async function decideAccessRequestV2(req: Request, res: Response): Promise<void> {
  if (!req.broker || !req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  const id = String(req.params.id ?? "");
  const { decision, role, parentId } = req.body ?? {};
  if (decision !== "approve" && decision !== "reject") {
    throw new AppError(400, "INVALID_DECISION", "Decision must be approve or reject.");
  }

  const result = await usersService.decideAccessRequestV2(
    req.broker.id,
    req.auth.userId,
    id,
    {
      decision,
      role: role ? String(role) : undefined,
      parentId: parentId ? String(parentId) : undefined,
    }
  );

  res.status(200).json(result);
}

/** Legacy placeholder handler kept for `/api/users` */
export async function list(_req: Request, res: Response): Promise<void> {
  const data = await usersService.listUsers();
  res.json({ success: true, data });
}
