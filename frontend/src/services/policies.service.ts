export type PolicyProduct = "motor" | "health" | "life" | "sme";
export type PolicyState = "draft" | "issued";
export type ReviewDecision = "verified" | "rejected";

export interface MotorFields {
  registration?: string;
  od?: number;
  tp?: number;
}

export interface HealthFields {
  planType?: string;
  sumInsured?: number;
  membersCount?: number;
}

export interface LifeFields {
  sumAssured?: number;
  termYears?: number;
  nominee?: string;
}

export interface SmeFields {
  businessType?: string;
  sumInsured?: number;
  location?: string;
}

export interface PolicyReview {
  id: string;
  policyVersion: number;
  decision: ReviewDecision;
  note: string;
  reviewerId: string;
  createdAt: string;
}

export interface PolicyListItem {
  id: string;
  leadId: string;
  customerName: string;
  insurer: string;
  number: string;
  product: PolicyProduct;
  state: PolicyState;
  version: number;
  net: number;
  gross: number;
  startDate: string;
  expiryDate: string;
  discrepancies: string[];
  reviews: PolicyReview[];
  commissionStatus: "not_ready" | "pending";
  renewalStatus: "not_ready" | "scheduled";
  issuedAt?: string;
  createdAt: string;
}

export interface PolicyDetail extends PolicyListItem {
  customerId: string;
  quoteId: string;
  paymentId: string;
  documentId: string;
  seller: string;
  motor?: MotorFields;
  health?: HealthFields;
  life?: LifeFields;
  sme?: SmeFields;
  versions: Array<{
    version: number;
    state: PolicyState;
    number: string;
    startDate: string;
    expiryDate: string;
    net: number;
    gross: number;
    discrepancies: string[];
    createdAt: string;
    createdBy: string;
  }>;
}

export interface PolicyEligibleCase {
  leadId: string;
  customerName: string;
  product: PolicyProduct;
  insurer: string;
  quoteId: string;
  paymentId: string;
  documentId: string;
  documentName: string;
  netPremium: number;
  payable: number;
}

interface ApiErrorBody {
  error?: { message?: string };
}

async function v2PolicyFetch<T>(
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

export function fetchPoliciesV2(filters?: {
  product?: string;
  state?: string;
}): Promise<{ items: PolicyListItem[] }> {
  const params = new URLSearchParams();
  if (filters?.product && filters.product !== "all") {
    params.set("product", filters.product);
  }
  if (filters?.state && filters.state !== "all") {
    params.set("state", filters.state);
  }
  const qs = params.toString() ? `?${params.toString()}` : "";
  return v2PolicyFetch(`/policies${qs}`);
}

export function fetchPolicyEligibleCasesV2(): Promise<{
  items: PolicyEligibleCase[];
}> {
  return v2PolicyFetch("/policies/eligible");
}

export function fetchPolicyDetailV2(id: string): Promise<PolicyDetail> {
  return v2PolicyFetch(`/policies/${encodeURIComponent(id)}`);
}

export function createPolicyDraftV2(
  csrf: string,
  payload: {
    quoteId: string;
    paymentId: string;
    documentId: string;
    number?: string;
    product?: PolicyProduct;
    startDate?: string;
    expiryDate?: string;
    net?: number;
    gross?: number;
    motor?: MotorFields;
    health?: HealthFields;
    life?: LifeFields;
    sme?: SmeFields;
  }
): Promise<{
  id: string;
  state: PolicyState;
  version: number;
  discrepancies: string[];
}> {
  return v2PolicyFetch("/policies", {
    method: "POST",
    body: payload,
    csrf,
  });
}

export function updatePolicyDraftV2(
  csrf: string,
  policyId: string,
  payload: {
    version: number;
    number?: string;
    startDate?: string;
    expiryDate?: string;
    net?: number;
    gross?: number;
    motor?: MotorFields;
    health?: HealthFields;
    life?: LifeFields;
    sme?: SmeFields;
  }
): Promise<{ id: string; version: number; discrepancies: string[] }> {
  return v2PolicyFetch(`/policies/${encodeURIComponent(policyId)}`, {
    method: "PATCH",
    body: payload,
    csrf,
  });
}

export function reviewPolicyV2(
  csrf: string,
  policyId: string,
  payload: {
    version: number;
    decision: ReviewDecision;
    note: string;
  }
): Promise<{ id: string; policyVersion: number; decision: ReviewDecision }> {
  return v2PolicyFetch(`/policies/${encodeURIComponent(policyId)}/reviews`, {
    method: "POST",
    body: payload,
    csrf,
  });
}

export function approvePolicyV2(
  csrf: string,
  policyId: string,
  payload: { version: number; reviewId: string }
): Promise<{
  id: string;
  state: "issued";
  commission: "pending";
  version: number;
}> {
  return v2PolicyFetch(`/policies/${encodeURIComponent(policyId)}/approve`, {
    method: "POST",
    body: payload,
    csrf,
  });
}
