export type ObligationState = "open" | "partial" | "settled";
export type SettlementState =
  | "pending"
  | "processing"
  | "settled"
  | "rejected"
  | "held";

export interface ObligationItem {
  id: string;
  policyId: string;
  policyNumber: string;
  customerName: string;
  insurer: string;
  partyId: string;
  total: number;
  paid: number;
  reserved: number;
  open: number;
  state: ObligationState;
  version: number;
}

export interface SettlementItem {
  id: string;
  items: Array<{
    obligationId: string;
    policyNumber: string;
    amount: number;
    obligationVersion: number;
  }>;
  totalAmount: number;
  account: string;
  reference: string;
  state: SettlementState;
  preparerId: string;
  approverId?: string;
  journalId?: string;
  holdReason?: string;
  version: number;
  createdAt: string;
}

export interface JournalItem {
  id: string;
  sourceType: "accrual" | "settlement";
  sourceId: string;
  reference: string;
  debits: Array<{ account: string; amount: number }>;
  credits: Array<{ account: string; amount: number }>;
  totalDebits: number;
  totalCredits: number;
  createdAt: string;
}

interface ApiErrorBody {
  error?: { message?: string };
}

async function v2FinanceFetch<T>(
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

export function fetchObligationsV2(): Promise<{ items: ObligationItem[] }> {
  return v2FinanceFetch("/obligations");
}

export function fetchSettlementsV2(): Promise<{ items: SettlementItem[] }> {
  return v2FinanceFetch("/settlements");
}

export function createSettlementV2(
  csrf: string,
  payload: {
    items: Array<{ id: string; amount: number; version: number }>;
    account: string;
    reference: string;
  }
): Promise<{ id: string; state: SettlementState; version: number }> {
  return v2FinanceFetch("/settlements", {
    method: "POST",
    body: payload,
    csrf,
  });
}

export function decideSettlementV2(
  csrf: string,
  settlementId: string,
  payload: { decision: "approve" | "reject"; version: number; note?: string }
): Promise<{ state: SettlementState; version: number }> {
  return v2FinanceFetch(
    `/settlements/${encodeURIComponent(settlementId)}/decision`,
    {
      method: "POST",
      body: payload,
      csrf,
    }
  );
}

export function confirmTransferEventV2(
  csrf: string,
  payload: {
    eventId: string;
    transfer: string;
    reference: string;
    amount: number;
    result: "success" | "failed";
  }
): Promise<{
  state: SettlementState;
  remaining: number;
  journalId?: string;
  holdReason?: string;
}> {
  return v2FinanceFetch("/events/transfers", {
    method: "POST",
    body: payload,
    csrf,
  });
}

export function fetchJournalsV2(): Promise<{ items: JournalItem[] }> {
  return v2FinanceFetch("/journals");
}
