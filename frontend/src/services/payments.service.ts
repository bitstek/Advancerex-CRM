export type QueueStatus =
  | "needs_link"
  | "pending"
  | "confirmed"
  | "mismatch"
  | "failed";

export interface IssuanceQueueItem {
  leadId: string;
  customerName: string;
  product: string;
  quoteId?: string;
  quoteVersion?: number;
  insurer: string;
  expectedAmount: number; // integer paise
  linkId?: string;
  linkUrl?: string;
  linkState?: "active" | "expired" | "paid";
  paymentId?: string;
  paidAmount?: number;
  providerEventId?: string;
  mismatchReason?: string;
  queueStatus: QueueStatus;
  hasDocument?: boolean;
}

export interface PaymentStatusDetail {
  id: string;
  linkId: string;
  quoteId: string;
  leadId: string;
  state: "pending" | "confirmed" | "mismatch" | "failed";
  amount: number;
  currency: string;
  mismatchReason?: string;
  createdAt: string;
}

interface ApiErrorBody {
  error?: { message?: string };
}

async function v2PaymentFetch<T>(
  path: string,
  options: { method?: string; body?: unknown; csrf?: string } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options.csrf) {
    headers["X-CSRF-Token"] = options.csrf;
  }

  const res = await fetch(`/v2${path}`, {
    method: options.method ?? "GET",
    credentials: "include",
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as ApiErrorBody;
      if (data.error?.message) message = data.error.message;
    } catch {
      // Keep default
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export function fetchIssuanceQueueV2(): Promise<{ items: IssuanceQueueItem[] }> {
  return v2PaymentFetch("/issuance-queue");
}

export function createPaymentLinkV2(
  csrf: string,
  payload: { quoteId: string; version: number }
): Promise<{ id: string; url: string; amount: number; state: string }> {
  return v2PaymentFetch("/payment-links", {
    method: "POST",
    body: payload,
    csrf,
  });
}

export function fetchPaymentStatusV2(
  paymentId: string
): Promise<PaymentStatusDetail> {
  return v2PaymentFetch(`/payments/${paymentId}`);
}

export function simulateWebhookEventV2(payload: {
  eventId: string;
  linkId: string;
  amount: number;
  currency: string;
  result: string;
}): Promise<{
  paymentId: string;
  state: string;
  deduplicated?: boolean;
  mismatchReason?: string;
}> {
  return v2PaymentFetch("/events/payments", {
    method: "POST",
    body: payload,
  });
}
