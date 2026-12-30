import crypto from "node:crypto";

import { COLLECTIONS } from "../../db/collections.js";
import {
  getCollection,
  tenantFilter,
  withTenantMeta,
} from "../../db/repository.js";
import { AppError } from "../../shared/http/http-error.js";
import type { LeadDoc, ProductLine } from "../leads/leads.service.js";
import type { PolicyDoc } from "../policies/policies.service.js";

export type RenewalState = "open" | "converted" | "renewed" | "lost";

export interface RenewalDoc {
  _id: string;
  brokerId: string;
  policyId: string;
  policyNumber: string;
  customerId: string;
  customerName: string;
  insurer: string;
  product: ProductLine;
  ownerId: string;
  expiryDate: string;
  cycle: string;
  state: RenewalState;
  version: number;
  successorLeadId?: string;
  successorPolicyId?: string;
  nextAt?: string;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export async function ensureRenewalForIssuedPolicy(
  brokerId: string,
  actorId: string,
  policy: PolicyDoc
): Promise<RenewalDoc> {
  const cycle = policy.expiryDate.slice(0, 4) || "1";
  const existing = await getCollection<RenewalDoc>(
    COLLECTIONS.renewals
  ).findOne(
    tenantFilter<RenewalDoc>(brokerId, {
      policyId: policy._id,
      cycle,
    })
  );
  if (existing) {
    return existing;
  }

  const doc: RenewalDoc = withTenantMeta(brokerId, actorId, {
    _id: `r_${crypto.randomBytes(6).toString("hex")}`,
    policyId: policy._id,
    policyNumber: policy.number,
    customerId: policy.customerId,
    customerName: policy.customerName,
    insurer: policy.insurer,
    product: policy.product,
    ownerId: policy.ownerId,
    expiryDate: policy.expiryDate,
    cycle,
    state: "open" as const,
    version: 1,
  });

  await getCollection<RenewalDoc>(COLLECTIONS.renewals).insertOne(doc);
  return doc;
}

export async function listRenewalsV2(
  brokerId: string,
  actorId: string,
  filters: { dueBefore?: string; state?: string }
) {
  // Backfill any issued policies that don't yet have a renewal record
  const issuedPolicies = await getCollection<PolicyDoc>(COLLECTIONS.policies)
    .find(tenantFilter<PolicyDoc>(brokerId, { state: "issued" }))
    .toArray();

  for (const pol of issuedPolicies) {
    await ensureRenewalForIssuedPolicy(brokerId, actorId, pol);
  }

  const query: Record<string, unknown> = {};
  if (filters.dueBefore) {
    query.expiryDate = { $lte: filters.dueBefore };
  }
  if (filters.state && filters.state !== "all") {
    query.state = filters.state;
  }

  const items = await getCollection<RenewalDoc>(COLLECTIONS.renewals)
    .find(tenantFilter<RenewalDoc>(brokerId, query))
    .sort({ expiryDate: 1 })
    .limit(50)
    .toArray();

  return {
    items: items.map((r) => ({
      id: r._id,
      policyId: r.policyId,
      policyNumber: r.policyNumber,
      customerName: r.customerName,
      insurer: r.insurer,
      product: r.product,
      ownerId: r.ownerId,
      expiryDate: r.expiryDate,
      cycle: r.cycle,
      state: r.state,
      version: r.version,
      successorLeadId: r.successorLeadId,
      successorPolicyId: r.successorPolicyId,
      nextAt: r.nextAt,
    })),
    next: null,
  };
}

export async function convertRenewalV2(
  brokerId: string,
  actorId: string,
  renewalId: string,
  input: { version: number; nextAt?: string }
) {
  const renewal = await getCollection<RenewalDoc>(COLLECTIONS.renewals).findOne(
    tenantFilter<RenewalDoc>(brokerId, { _id: renewalId })
  );
  if (!renewal) {
    throw new AppError(404, "RENEWAL_NOT_FOUND", "Renewal case not found.");
  }
  if (Number(input.version) !== renewal.version) {
    throw new AppError(
      409,
      "VERSION_CONFLICT",
      `Expected renewal version ${renewal.version}, received ${input.version}.`
    );
  }
  if (renewal.state === "converted" && renewal.successorLeadId) {
    throw new AppError(
      409,
      "ALREADY_CONVERTED",
      `Renewal already converted to lead ${renewal.successorLeadId}.`
    );
  }
  if (renewal.state === "renewed") {
    throw new AppError(
      409,
      "ALREADY_RENEWED",
      "Renewal cycle is already completed."
    );
  }

  const nextActionAt =
    (input.nextAt ?? "").trim() ||
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const leadDoc: LeadDoc & { priorPolicyId?: string } = withTenantMeta(
    brokerId,
    actorId,
    {
      _id: `l_${crypto.randomBytes(6).toString("hex")}`,
      customerId: renewal.customerId,
      product: renewal.product,
      source: "renewal",
      ownerId: renewal.ownerId,
      stage: "new" as const,
      nextActionAt,
      version: 1,
      priorPolicyId: renewal.policyId,
    }
  );

  await getCollection<LeadDoc>(COLLECTIONS.leads).insertOne(leadDoc);

  await getCollection<RenewalDoc>(COLLECTIONS.renewals).updateOne(
    tenantFilter<RenewalDoc>(brokerId, {
      _id: renewalId,
      version: renewal.version,
    }),
    {
      $set: {
        state: "converted",
        successorLeadId: leadDoc._id,
        nextAt: nextActionAt,
        version: renewal.version + 1,
        updatedAt: new Date(),
      },
    }
  );

  return {
    leadId: leadDoc._id,
    priorPolicy: renewal.policyId,
  };
}

/** Legacy placeholder kept for `/api/renewals` */
export async function list(): Promise<unknown[]> {
  return [];
}
