import type { NextFunction, Request, Response } from "express";

import { env } from "../config/env.js";
import { COLLECTIONS } from "../db/collections.js";
import { getCollection } from "../db/repository.js";
import { AppError } from "../shared/http/http-error.js";
import { parseCookies, safeEqualHex, sha256 } from "../shared/security/crypto.js";

interface SessionDoc {
  _id: string;
  tokenHash: string;
  userId: string;
  brokerId: string;
  csrfToken: string;
  expiresAt: Date;
  revokedAt?: Date | null;
}

interface UserDoc {
  _id: string;
  email: string;
  name: string;
  state: "active" | "suspended";
}

interface MembershipDoc {
  brokerId: string;
  userId: string;
  roles: string[];
  accessScope: "Company" | "Branch" | "Team" | "Own";
  state: "active" | "invited" | "suspended";
}

/**
 * Verifies the HttpOnly session cookie, enforces active membership within the
 * resolved broker tenant, and attaches `req.auth`.
 */
export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const broker = req.broker;
    if (!broker) {
      throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
    }

    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[env.sessionCookieName];
    if (!rawToken) {
      throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
    }

    const tokenHash = sha256(rawToken);
    const session = await getCollection<SessionDoc>(
      COLLECTIONS.sessions
    ).findOne({ tokenHash });

    if (
      !session ||
      session.revokedAt ||
      session.expiresAt.getTime() <= Date.now()
    ) {
      throw new AppError(401, "SESSION_EXPIRED", "Your session has expired.");
    }

    // Strict tenant isolation: reject session-host mismatch
    if (session.brokerId !== broker.id) {
      throw new AppError(
        403,
        "TENANT_MISMATCH",
        "Session does not belong to this broker workspace."
      );
    }

    const [user, membership] = await Promise.all([
      getCollection<UserDoc>(COLLECTIONS.users).findOne({
        _id: session.userId,
      }),
      getCollection<MembershipDoc>(COLLECTIONS.memberships).findOne({
        brokerId: broker.id,
        userId: session.userId,
      }),
    ]);

    if (!user || user.state !== "active") {
      throw new AppError(401, "USER_INACTIVE", "Account is inactive.");
    }

    if (!membership || membership.state !== "active") {
      throw new AppError(
        403,
        "MEMBERSHIP_INACTIVE",
        "You do not have active access to this workspace."
      );
    }

    req.auth = {
      sessionId: session._id,
      userId: user._id,
      brokerId: broker.id,
      email: user.email,
      name: user.name,
      roles: membership.roles,
      accessScope: membership.accessScope,
      csrfToken: session.csrfToken,
      treeVersion: broker.treeVersion,
    };

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Verifies `X-CSRF-Token` on authenticated state-changing requests.
 */
export function requireCsrf(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    next();
    return;
  }

  const expected = req.auth?.csrfToken;
  const provided = req.header("x-csrf-token")?.trim();

  if (!expected || !provided) {
    next(new AppError(403, "CSRF_INVALID", "Missing or invalid CSRF token."));
    return;
  }

  if (!safeEqualHex(sha256(provided), sha256(expected))) {
    next(new AppError(403, "CSRF_INVALID", "Missing or invalid CSRF token."));
    return;
  }

  next();
}

/**
 * Role-based permission guard for protected endpoints.
 */
export function requireRole(...allowedRoles: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const userRoles = req.auth?.roles ?? [];
    const allowed = allowedRoles.some((role) => userRoles.includes(role));
    if (!allowed) {
      next(
        new AppError(
          403,
          "FORBIDDEN",
          "You do not have permission to perform this action."
        )
      );
      return;
    }
    next();
  };
}
