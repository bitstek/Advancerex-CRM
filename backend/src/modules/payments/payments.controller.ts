import type { Request, Response } from "express";

import { AppError } from "../../shared/http/http-error.js";
import { verifyProviderWebhookSignature } from "./payment.adapter.js";
import * as paymentsService from "./payments.service.js";

export async function createLinkV2(req: Request, res: Response): Promise<void> {
  if (!req.broker || !req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  const { quoteId, version } = req.body ?? {};
  const result = await paymentsService.createPaymentLinkV2(
    req.broker.id,
    req.auth.userId,
    {
      quoteId: String(quoteId ?? ""),
      version: Number(version),
    }
  );

  res.status(201).json(result);
}

export async function handleWebhookV2(
  req: Request,
  res: Response
): Promise<void> {
  const signature = req.header("x-payment-signature");
  const rawBody = JSON.stringify(req.body ?? {});

  if (!verifyProviderWebhookSignature(rawBody, signature)) {
    throw new AppError(
      401,
      "INVALID_SIGNATURE",
      "Payment webhook signature verification failed."
    );
  }

  const { eventId, linkId, amount, currency, result } = req.body ?? {};
  const outcome = await paymentsService.processPaymentWebhookV2({
    eventId: String(eventId ?? ""),
    linkId: String(linkId ?? ""),
    amount: Number(amount ?? 0),
    currency: String(currency ?? "INR"),
    result: String(result ?? "paid"),
  });

  res.status(200).json(outcome);
}

export async function getPaymentV2(req: Request, res: Response): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }

  const payment = await paymentsService.getPaymentStatusV2(
    req.broker.id,
    String(req.params.id ?? "")
  );
  res.status(200).json(payment);
}

export async function listQueueV2(req: Request, res: Response): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }

  const result = await paymentsService.listIssuanceQueueV2(req.broker.id);
  res.status(200).json(result);
}

/** Legacy placeholder handler kept for `/api/payments` */
export async function list(_req: Request, res: Response): Promise<void> {
  const data = await paymentsService.listPayments();
  res.json({ success: true, data });
}
