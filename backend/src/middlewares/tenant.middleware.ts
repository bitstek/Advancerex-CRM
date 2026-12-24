import type { NextFunction, Request, Response } from "express";

import { env } from "../config/env.js";
import { COLLECTIONS } from "../db/collections.js";
import { getCollection } from "../db/repository.js";
import { AppError } from "../shared/http/http-error.js";
import type { BrokerContext } from "../types/express.d.js";

interface BrokerDoc {
  _id: string;
  slug: string;
  name: string;
  state: "active" | "invited" | "assigned" | "suspended";
  treeVersion?: number;
}

const RESERVED_SUBDOMAINS = new Set(["www", "api", "admin", "localhost", "127"]);

function extractBrokerSlug(req: Request): string {
  // Explicit dev header override (ignored in production unless from trusted proxy)
  if (env.nodeEnv !== "production") {
    const headerSlug = req.header("x-broker-slug")?.trim().toLowerCase();
    if (headerSlug) return headerSlug;
  }

  const hostHeader = (req.header("x-forwarded-host") ?? req.hostname ?? "")
    .split(",")[0]
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, "");

  const parts = hostHeader.split(".");
  if (parts.length >= 3 && !RESERVED_SUBDOMAINS.has(parts[0])) {
    return parts[0];
  }

  return env.defaultBrokerSlug;
}

/**
 * Resolves the active broker workspace from host (or dev fallback) before
 * auth or business handlers execute. Ignores client-supplied `brokerId`.
 */
export async function resolveBrokerMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const slug = extractBrokerSlug(req);
    const broker = await getCollection<BrokerDoc>(COLLECTIONS.brokers).findOne({
      slug,
    });

    if (!broker) {
      throw new AppError(
        404,
        "BROKER_NOT_FOUND",
        `Workspace "${slug}" does not exist.`
      );
    }

    if (broker.state === "suspended") {
      throw new AppError(
        403,
        "BROKER_SUSPENDED",
        "This broker workspace is currently suspended."
      );
    }

    if (broker.state !== "active") {
      throw new AppError(
        403,
        "BROKER_INACTIVE",
        "This broker workspace has not completed activation yet."
      );
    }

    const context: BrokerContext = {
      id: broker._id,
      slug: broker.slug,
      name: broker.name,
      state: broker.state,
      treeVersion: broker.treeVersion ?? 1,
    };

    req.broker = context;
    next();
  } catch (err) {
    next(err);
  }
}
