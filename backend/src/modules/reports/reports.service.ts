import { COLLECTIONS } from "../../db/collections.js";
import { getCollection, tenantFilter } from "../../db/repository.js";
import type { ClaimDoc } from "../claims/claims.service.js";
import type { AllocationDoc } from "../commissions/commissions.service.js";
import type { CustomerDoc } from "../customers/customers.service.js";
import type { ObligationDoc } from "../finance/finance.service.js";
import type { LeadDoc, ProductLine } from "../leads/leads.service.js";
import type { PolicyDoc } from "../policies/policies.service.js";
import type { RenewalDoc } from "../renewals/renewals.service.js";
import type { UsageEventDoc } from "../wallets/wallets.service.js";

export type ReportKind =
  | "policies"
  | "commissions"
  | "settlements"
  | "renewals"
  | "usage";

const PRODUCT_TARGET_INR: Record<ProductLine, number> = {
  motor: 170000,
  health: 300000,
  life: 300000,
  sme: 230000,
};

export async function getDashboardSummaryV2(brokerId: string) {
  const [leads, customers, policies, renewals, claims, allocations, obligations] =
    await Promise.all([
      getCollection<LeadDoc>(COLLECTIONS.leads)
        .find(tenantFilter<LeadDoc>(brokerId))
        .sort({ nextActionAt: 1 })
        .toArray(),
      getCollection<CustomerDoc>(COLLECTIONS.customers)
        .find(tenantFilter<CustomerDoc>(brokerId))
        .toArray(),
      getCollection<PolicyDoc>(COLLECTIONS.policies)
        .find(tenantFilter<PolicyDoc>(brokerId))
        .toArray(),
      getCollection<RenewalDoc>(COLLECTIONS.renewals)
        .find(tenantFilter<RenewalDoc>(brokerId))
        .toArray(),
      getCollection<ClaimDoc>(COLLECTIONS.claims)
        .find(tenantFilter<ClaimDoc>(brokerId))
        .toArray(),
      getCollection<AllocationDoc>(COLLECTIONS.allocations)
        .find(tenantFilter<AllocationDoc>(brokerId))
        .toArray(),
      getCollection<ObligationDoc>(COLLECTIONS.obligations)
        .find(tenantFilter<ObligationDoc>(brokerId))
        .toArray(),
    ]);

  const customerMap = new Map(customers.map((c) => [c._id, c.name]));
  const issuedPolicies = policies.filter((p) => p.state === "issued");

  const netPremiumPaise = issuedPolicies.reduce((s, p) => s + p.net, 0);
  const grossPremiumPaise = issuedPolicies.reduce((s, p) => s + p.gross, 0);
  const postedCommissionPaise = allocations
    .filter((a) => a.state === "posted")
    .reduce((s, a) => s + a.cash, 0);
  const openPayablesPaise = obligations.reduce((s, o) => s + o.open, 0);

  const products: ProductLine[] = ["motor", "health", "life", "sme"];
  const productBreakdown = products.map((prod) => {
    const prodPolicies = issuedPolicies.filter((p) => p.product === prod);
    const actualInr = Math.round(
      prodPolicies.reduce((s, p) => s + p.net, 0) / 100
    );
    return {
      id: prod,
      name: prod.toUpperCase(),
      actualInr,
      targetInr: PRODUCT_TARGET_INR[prod],
      policies: prodPolicies.length,
    };
  });

  const activeLeads = leads.filter(
    (l) => l.stage !== "won" && l.stage !== "lost"
  );
  const followUps = activeLeads.slice(0, 5).map((l) => ({
    id: l._id,
    customer: customerMap.get(l.customerId) ?? "Customer",
    product: l.product,
    stage: l.stage,
    due: l.nextActionAt,
  }));

  return {
    kpis: {
      totalCustomers: customers.length,
      totalLeads: leads.length,
      activeLeads: activeLeads.length,
      issuedPolicies: issuedPolicies.length,
      draftPolicies: policies.length - issuedPolicies.length,
      netPremiumInr: Math.round(netPremiumPaise / 100),
      grossPremiumInr: Math.round(grossPremiumPaise / 100),
      openRenewals: renewals.filter((r) => r.state === "open").length,
      openClaims: claims.filter(
        (c) => c.state !== "settled" && c.state !== "rejected"
      ).length,
      postedCommissionCashInr: Math.round(postedCommissionPaise / 100),
      openPayablesInr: Math.round(openPayablesPaise / 100),
    },
    productBreakdown,
    followUps,
  };
}

export async function getReportDataV2(
  brokerId: string,
  kind: ReportKind,
  product?: string
) {
  const prodFilter =
    product && product !== "all" ? { product: product as ProductLine } : {};

  if (kind === "policies") {
    const items = await getCollection<PolicyDoc>(COLLECTIONS.policies)
      .find(tenantFilter<PolicyDoc>(brokerId, prodFilter))
      .sort({ updatedAt: -1 })
      .limit(100)
      .toArray();
    return {
      kind,
      columns: ["Policy #", "Customer", "Insurer", "Product", "State", "Net (INR)", "Gross (INR)", "Expiry"],
      rows: items.map((p) => [
        p.number,
        p.customerName,
        p.insurer,
        p.product.toUpperCase(),
        p.state,
        String(Math.round(p.net / 100)),
        String(Math.round(p.gross / 100)),
        p.expiryDate,
      ]),
    };
  }

  if (kind === "commissions") {
    const items = await getCollection<AllocationDoc>(COLLECTIONS.allocations)
      .find(tenantFilter<AllocationDoc>(brokerId, prodFilter))
      .sort({ updatedAt: -1 })
      .limit(100)
      .toArray();
    return {
      kind,
      columns: ["Policy #", "Customer", "Insurer", "Product", "Pool (INR)", "Cash (INR)", "Target (INR)", "State"],
      rows: items.map((a) => [
        a.policyNumber,
        a.customerName,
        a.insurer,
        a.product.toUpperCase(),
        String(Math.round(a.pool / 100)),
        String(Math.round(a.cash / 100)),
        String(Math.round(a.target / 100)),
        a.state,
      ]),
    };
  }

  if (kind === "settlements") {
    const items = await getCollection<ObligationDoc>(COLLECTIONS.obligations)
      .find(tenantFilter<ObligationDoc>(brokerId))
      .sort({ updatedAt: -1 })
      .limit(100)
      .toArray();
    return {
      kind,
      columns: ["Policy #", "Customer", "Insurer", "Total (INR)", "Paid (INR)", "Open (INR)", "State"],
      rows: items.map((o) => [
        o.policyNumber,
        o.customerName,
        o.insurer,
        String(Math.round(o.total / 100)),
        String(Math.round(o.paid / 100)),
        String(Math.round(o.open / 100)),
        o.state,
      ]),
    };
  }

  if (kind === "renewals") {
    const items = await getCollection<RenewalDoc>(COLLECTIONS.renewals)
      .find(tenantFilter<RenewalDoc>(brokerId, prodFilter))
      .sort({ expiryDate: 1 })
      .limit(100)
      .toArray();
    return {
      kind,
      columns: ["Policy #", "Customer", "Insurer", "Product", "Expiry Date", "State", "Successor Lead"],
      rows: items.map((r) => [
        r.policyNumber,
        r.customerName,
        r.insurer,
        r.product.toUpperCase(),
        r.expiryDate,
        r.state,
        r.successorLeadId ?? "—",
      ]),
    };
  }

  // usage
  const items = await getCollection<UsageEventDoc>(COLLECTIONS.usageEvents)
    .find(tenantFilter<UsageEventDoc>(brokerId))
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();
  return {
    kind: "usage" as const,
    columns: ["Action", "Kind", "Reference", "Units", "Status", "Timestamp"],
    rows: items.map((u) => [
      u.action,
      u.kind.toUpperCase(),
      u.reference,
      String(u.units),
      u.status,
      new Date(u.createdAt).toISOString(),
    ]),
  };
}

export function toCsv(columns: string[], rows: string[][]): string {
  const escape = (val: string) =>
    `"${String(val ?? "").replace(/"/g, '""')}"`;
  return [
    columns.map(escape).join(","),
    ...rows.map((r) => r.map(escape).join(",")),
  ].join("\n");
}

/** Legacy placeholder kept for `/api/reports` */
export async function list(): Promise<unknown[]> {
  return [];
}
