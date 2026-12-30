import crypto from "node:crypto";

import { env } from "../../config/env.js";
import { safeEqualHex } from "../../shared/security/crypto.js";

export interface CheckoutLinkResult {
  provider: "sandbox" | "gateway";
  providerRef: string;
  url: string;
}

/**
 * Payment provider adapter boundary (V2 Section 02 & 18).
 * Keeps gateway credentials and SDK details isolated from business services.
 */
export function createProviderPaymentLink(params: {
  linkId: string;
  amountPaise: number;
  currency: string;
}): CheckoutLinkResult {
  const providerRef = `pg_${crypto.randomBytes(6).toString("hex")}`;
  return {
    provider: env.paymentWebhookSecret ? "gateway" : "sandbox",
    providerRef,
    url: `${env.appBaseUrl}/issuance?payLink=${params.linkId}`,
  };
}

/**
 * Verifies provider webhook HMAC-SHA256 signature (`X-Payment-Signature`)
 * when `PAYMENT_WEBHOOK_SECRET` is configured. In local dev without a secret,
 * allows sandbox simulation events.
 */
export function verifyProviderWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined
): boolean {
  if (!env.paymentWebhookSecret) {
    return env.nodeEnv !== "production";
  }

  if (!signatureHeader?.trim()) {
    return false;
  }

  const expectedHex = crypto
    .createHmac("sha256", env.paymentWebhookSecret)
    .update(rawBody)
    .digest("hex");

  return safeEqualHex(signatureHeader.trim(), expectedHex);
}
