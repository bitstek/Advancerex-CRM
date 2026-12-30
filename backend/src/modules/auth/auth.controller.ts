import type { Request, Response } from "express";

import { env } from "../../config/env.js";
import { AppError } from "../../shared/http/http-error.js";
import * as authService from "./auth.service.js";

function cookieOptions(maxAge?: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: env.cookieSecure,
    path: "/",
    ...(typeof maxAge === "number" ? { maxAge } : {}),
  };
}

export async function workspaceInfo(req: Request, res: Response): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }
  res.status(200).json({
    id: req.broker.id,
    slug: req.broker.slug,
    name: req.broker.name,
  });
}

export async function activate(req: Request, res: Response): Promise<void> {
  const { inviteToken, password } = req.body ?? {};
  const result = await authService.activateInviteV2(
    String(inviteToken ?? ""),
    String(password ?? "")
  );
  res.status(200).json(result);
}

export async function login(req: Request, res: Response): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }

  const { email, password } = req.body ?? {};
  const result = await authService.loginWithPassword(
    req.broker,
    String(email ?? ""),
    String(password ?? "")
  );

  res.status(200).json(result);
}

export async function verify(req: Request, res: Response): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }

  const { challengeId, code } = req.body ?? {};
  const result = await authService.verifyMfaChallenge(
    req.broker,
    String(challengeId ?? ""),
    String(code ?? "")
  );

  res.cookie(
    env.sessionCookieName,
    result.sessionToken,
    cookieOptions(result.cookieMaxAgeMs)
  );
  res.status(200).json(result.response);
}

export async function me(req: Request, res: Response): Promise<void> {
  if (!req.auth || !req.broker) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  res.status(200).json({
    id: req.auth.userId,
    name: req.auth.name,
    email: req.auth.email,
    roles: req.auth.roles,
    accessScope: req.auth.accessScope,
    brokerId: req.broker.id,
    brokerSlug: req.broker.slug,
    brokerName: req.broker.name,
    treeVersion: req.auth.treeVersion,
    csrf: req.auth.csrfToken,
  });
}

export async function logout(req: Request, res: Response): Promise<void> {
  if (req.auth) {
    await authService.revokeSession(req.auth.sessionId);
  }
  res.clearCookie(env.sessionCookieName, cookieOptions());
  res.status(200).json({ signedOut: true });
}

export async function recovery(_req: Request, res: Response): Promise<void> {
  // Always return 202 to prevent account enumeration
  res.status(202).json({ state: "received" });
}

export async function accessRequest(req: Request, res: Response): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }

  const { email, role } = req.body ?? {};
  const result = await authService.recordAccessRequest(
    req.broker,
    String(email ?? ""),
    String(role ?? "agent")
  );
  res.status(202).json(result);
}

/** Legacy placeholder handler kept for `/api/auth` */
export async function list(_req: Request, res: Response): Promise<void> {
  const data = await authService.listAuth();
  res.json({ success: true, data });
}
