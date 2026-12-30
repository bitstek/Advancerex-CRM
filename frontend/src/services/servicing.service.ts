import type { PolicyProduct } from "./policies.service";

export type RenewalState = "open" | "converted" | "renewed" | "lost";
export type ClaimState = "open" | "survey" | "assessed" | "settled" | "rejected";
export type EndorsementState = "pending" | "approved" | "rejected";

export interface RenewalItem {
  id: string;
  policyId: string;
  policyNumber: string;
  customerName: string;
  insurer: string;
  product: PolicyProduct;
  ownerId: string;
  expiryDate: string;
  cycle: string;
  state: RenewalState;
  version: number;
  successorLeadId?: string;
  successorPolicyId?: string;
  nextAt?: string;
}

export interface ClaimItem {
  id: string;
  policyId: string;
  policyNumber: string;
  customerName: string;
  insurer: string;
  product: PolicyProduct;
  lossDate: string;
  description: string;
  handler: string;
  surveyor?: string;
  estimatedAmount?: number;
  settledAmount?: number;
  settlementRef?: string;
  rejectionReason?: string;
  state: ClaimState;
  version: number;
  createdAt: string;
}

export interface EndorsementItem {
  id: string;
  policyId: string;
  policyNumber: string;
  customerName: string;
  insurer: string;
  product: PolicyProduct;
  policyVersion: number;
  approvedPolicyVersion?: number;
  effective: string;
  netDelta: number;
  reason: string;
  documentId?: string;
  state: EndorsementState;
  calculation: "not_applicable" | "delta_pending";
  createdAt: string;
}

interface ApiErrorBody {
  error?: { message?: string };
}

async function v2ServicingFetch<T>(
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

export function fetchRenewalsV2(filters?: {
  dueBefore?: string;
  state?: string;
}): Promise<{ items: RenewalItem[] }> {
  const params = new URLSearchParams();
  if (filters?.dueBefore) params.set("dueBefore", filters.dueBefore);
  if (filters?.state && filters.state !== "all") {
    params.set("state", filters.state);
  }
  const qs = params.toString() ? `?${params.toString()}` : "";
  return v2ServicingFetch(`/renewals${qs}`);
}

export function convertRenewalV2(
  csrf: string,
  renewalId: string,
  payload: { version: number; nextAt?: string }
): Promise<{ leadId: string; priorPolicy: string }> {
  return v2ServicingFetch(`/renewals/${encodeURIComponent(renewalId)}/convert`, {
    method: "POST",
    body: payload,
    csrf,
  });
}

export function fetchClaimsV2(state?: string): Promise<{ items: ClaimItem[] }> {
  const qs = state && state !== "all" ? `?state=${encodeURIComponent(state)}` : "";
  return v2ServicingFetch(`/claims${qs}`);
}

export function createClaimForPolicyV2(
  csrf: string,
  policyId: string,
  payload: {
    lossDate: string;
    description: string;
    handler?: string;
    estimatedAmount?: number;
  }
): Promise<{ id: string; state: ClaimState; version: number }> {
  return v2ServicingFetch(
    `/policies/${encodeURIComponent(policyId)}/claims`,
    {
      method: "POST",
      body: payload,
      csrf,
    }
  );
}

export function updateClaimV2(
  csrf: string,
  claimId: string,
  payload: {
    version: number;
    state: ClaimState;
    surveyor?: string;
    settledAmount?: number;
    settlementRef?: string;
    rejectionReason?: string;
  }
): Promise<{ id: string; version: number; state: ClaimState }> {
  return v2ServicingFetch(`/claims/${encodeURIComponent(claimId)}`, {
    method: "PATCH",
    body: payload,
    csrf,
  });
}

export function fetchEndorsementsV2(
  state?: string
): Promise<{ items: EndorsementItem[] }> {
  const qs = state && state !== "all" ? `?state=${encodeURIComponent(state)}` : "";
  return v2ServicingFetch(`/endorsements${qs}`);
}

export function createEndorsementV2(
  csrf: string,
  policyId: string,
  payload: {
    version: number;
    effective: string;
    netDelta: number;
    reason: string;
    documentId?: string;
  }
): Promise<{ id: string; state: EndorsementState }> {
  return v2ServicingFetch(
    `/policies/${encodeURIComponent(policyId)}/endorsements`,
    {
      method: "POST",
      body: payload,
      csrf,
    }
  );
}

export function approveEndorsementV2(
  csrf: string,
  endorsementId: string,
  payload: { policyVersion: number; documentId?: string }
): Promise<{ policyVersion: number; calculation: "delta_pending" }> {
  return v2ServicingFetch(
    `/endorsements/${encodeURIComponent(endorsementId)}/approve`,
    {
      method: "POST",
      body: payload,
      csrf,
    }
  );
}
