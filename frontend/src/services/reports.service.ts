export type ReportKind =
  | "policies"
  | "commissions"
  | "settlements"
  | "renewals"
  | "usage";

export interface DashboardSummary {
  kpis: {
    totalCustomers: number;
    totalLeads: number;
    activeLeads: number;
    issuedPolicies: number;
    draftPolicies: number;
    netPremiumInr: number;
    grossPremiumInr: number;
    openRenewals: number;
    openClaims: number;
    postedCommissionCashInr: number;
    openPayablesInr: number;
  };
  productBreakdown: Array<{
    id: "motor" | "health" | "life" | "sme";
    name: string;
    actualInr: number;
    targetInr: number;
    policies: number;
  }>;
  followUps: Array<{
    id: string;
    customer: string;
    product: string;
    stage: string;
    due: string;
  }>;
}

export interface ReportTableData {
  kind: ReportKind;
  columns: string[];
  rows: string[][];
}

interface ApiErrorBody {
  error?: { message?: string };
}

async function v2ReportFetch<T>(path: string): Promise<T> {
  const res = await fetch(`/v2${path}`, {
    method: "GET",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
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

export function fetchDashboardSummaryV2(): Promise<DashboardSummary> {
  return v2ReportFetch("/dashboard");
}

export function fetchReportV2(
  kind: ReportKind,
  product?: string
): Promise<ReportTableData> {
  const params = new URLSearchParams({ kind });
  if (product && product !== "all") params.set("product", product);
  return v2ReportFetch(`/reports?${params.toString()}`);
}

export function getReportExportUrl(kind: ReportKind, product?: string): string {
  const params = new URLSearchParams({ kind });
  if (product && product !== "all") params.set("product", product);
  return `/v2/reports/export?${params.toString()}`;
}
