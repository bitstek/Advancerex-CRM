import type { PolicyProduct } from "./policies.service";

export type GridState = "draft" | "published";
export type CommissionBasis = "net" | "gross";
export type AllocationState = "posted" | "held" | "reversed";

export interface GridItem {
  id: string;
  product: PolicyProduct;
  insurer: string;
  basis: CommissionBasis;
  poolBps: number;
  stepBps: number;
  from: string;
  priority: number;
  state: GridState;
  version: number;
  createdAt: string;
}

export interface GridPreviewResult {
  pool: number;
  seller: number;
  agent: number;
  target: number;
  ties: number;
}

export interface CommissionAllocationItem {
  id: string;
  policyId: string;
  policyNumber: string;
  policyVersion: number;
  customerName: string;
  insurer: string;
  product: PolicyProduct;
  gridId?: string;
  gridVersion?: number;
  basisAmount: number;
  pool: number;
  cash: number;
  seller: number;
  agent: number;
  target: number;
  state: AllocationState;
  holdReason?: string;
  reversalReason?: string;
  updatedAt: string;
}

interface ApiErrorBody {
  error?: { message?: string };
}

async function v2CommissionFetch<T>(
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

export function fetchGridsV2(): Promise<{ items: GridItem[] }> {
  return v2CommissionFetch("/grids");
}

export function createGridV2(
  csrf: string,
  payload: {
    product: PolicyProduct;
    insurer: string;
    basis: CommissionBasis;
    poolBps: number;
    stepBps: number;
    from: string;
    priority: number;
  }
): Promise<{ id: string; version: number; state: GridState }> {
  return v2CommissionFetch("/grids", {
    method: "POST",
    body: payload,
    csrf,
  });
}

export function previewGridV2(
  csrf: string,
  gridId: string,
  payload: { version: number; net: number; levels: number }
): Promise<GridPreviewResult> {
  return v2CommissionFetch(`/grids/${encodeURIComponent(gridId)}/preview`, {
    method: "POST",
    body: payload,
    csrf,
  });
}

export function publishGridV2(
  csrf: string,
  gridId: string,
  payload: { version: number }
): Promise<{ id: string; version: number; state: "published" }> {
  return v2CommissionFetch(`/grids/${encodeURIComponent(gridId)}/publish`, {
    method: "POST",
    body: payload,
    csrf,
  });
}

export function fetchCommissionsV2(): Promise<{
  items: CommissionAllocationItem[];
}> {
  return v2CommissionFetch("/commissions");
}

export function retryCommissionV2(
  csrf: string,
  commissionId: string,
  payload: { policyVersion: number; reason: string }
): Promise<{
  state: string;
  jobId: string;
  allocationState: AllocationState;
  holdReason?: string;
}> {
  return v2CommissionFetch(
    `/commissions/${encodeURIComponent(commissionId)}/retry`,
    {
      method: "POST",
      body: payload,
      csrf,
    }
  );
}

export function cancelPolicyCommissionV2(
  csrf: string,
  policyId: string,
  payload: { version: number; reason: string }
): Promise<{ state: string; jobId: string }> {
  return v2CommissionFetch(`/policies/${encodeURIComponent(policyId)}/cancel`, {
    method: "POST",
    body: payload,
    csrf,
  });
}
