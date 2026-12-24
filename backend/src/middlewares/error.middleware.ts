import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";

import { AppError } from "../shared/http/http-error.js";

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (res.headersSent) {
    return;
  }

  const requestId = crypto.randomUUID().slice(0, 8);

  if (err instanceof AppError) {
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        requestId,
      },
    });
    return;
  }

  console.error("[error]", requestId, err);

  const message = err instanceof Error ? err.message : "Internal server error";
  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message,
      requestId,
    },
  });
}
