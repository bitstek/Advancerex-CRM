import crypto from "node:crypto";

import { COLLECTIONS } from "../../db/collections.js";
import {
  getCollection,
  tenantFilter,
  withTenantMeta,
} from "../../db/repository.js";
import { AppError } from "../../shared/http/http-error.js";
import type { ProductLine } from "../leads/leads.service.js";
import type { PolicyDoc } from "../policies/policies.service.js";

export type ClaimState =
  | "open"
  | "survey"
  | "assessed"
  | "settled"
  | "rejected";

export interface ClaimDoc {
  _id: string;
  brokerId: string;
  policyId: string;
  policyNumber: string;
  customerName: string;
  insurer: string;
  product: ProductLine;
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
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export async function createClaimV2(
  brokerId: string,
  actorId: string,
  policyId: string,
  input: {
    lossDate: string;
    description: string;
    handler?: string;
    estimatedAmount?: number;
  }
) {
  const policy = await getCollection<PolicyDoc>(COLLECTIONS.policies).findOne(
    tenantFilter<PolicyDoc>(brokerId, { _id: policyId })
  );
  if (!policy) {
    throw new AppError(404, "POLICY_NOT_FOUND", "Policy not found.");
  }
  if (policy.state !== "issued") {
    throw new AppError(
      422,
      "POLICY_NOT_ISSUED",
      "Claims can only be registered against issued policies."
    );
  }

  const lossDate = (input.lossDate ?? "").trim();
  const description = (input.description ?? "").trim();
  const handler = (input.handler ?? "").trim() || actorId;

  if (!lossDate || !description) {
    throw new AppError(
      400,
      "MISSING_CLAIM_FIELDS",
      "lossDate and description are required."
    );
  }

  // Coverage check on lossDate (Section 22)
  if (lossDate < policy.startDate || lossDate > policy.expiryDate) {
    throw new AppError(
      422,
      "OUTSIDE_COVERAGE_PERIOD",
      `Loss date (${lossDate}) is outside policy coverage (${policy.startDate} to ${policy.expiryDate}).`
    );
  }

  const claimDoc: ClaimDoc = withTenantMeta(brokerId, actorId, {
    _id: `cl_${crypto.randomBytes(6).toString("hex")}`,
    policyId: policy._id,
    policyNumber: policy.number,
    customerName: policy.customerName,
    insurer: policy.insurer,
    product: policy.product,
    lossDate,
    description,
    handler,
    ...(typeof input.estimatedAmount === "number" &&
    Number.isFinite(input.estimatedAmount)
      ? { estimatedAmount: Math.round(input.estimatedAmount) }
      : {}),
    state: "open" as const,
    version: 1,
  });

  await getCollection<ClaimDoc>(COLLECTIONS.claims).insertOne(claimDoc);

  return {
    id: claimDoc._id,
    state: claimDoc.state,
    version: claimDoc.version,
  };
}

export async function patchClaimV2(
  brokerId: string,
  _actorId: string,
  claimId: string,
  input: {
    version: number;
    state: ClaimState;
    surveyor?: string;
    settledAmount?: number;
    settlementRef?: string;
    rejectionReason?: string;
  }
) {
  const claim = await getCollection<ClaimDoc>(COLLECTIONS.claims).findOne(
    tenantFilter<ClaimDoc>(brokerId, { _id: claimId })
  );
  if (!claim) {
    throw new AppError(404, "CLAIM_NOT_FOUND", "Claim not found.");
  }
  if (Number(input.version) !== claim.version) {
    throw new AppError(
      409,
      "VERSION_CONFLICT",
      `Expected claim version ${claim.version}, received ${input.version}.`
    );
  }
  if (claim.state === "settled" || claim.state === "rejected") {
    throw new AppError(
      409,
      "CLAIM_CLOSED",
      `Claim is already ${claim.state} and cannot be modified.`
    );
  }

  const validStates: ClaimState[] = [
    "open",
    "survey",
    "assessed",
    "settled",
    "rejected",
  ];
  if (!validStates.includes(input.state)) {
    throw new AppError(400, "INVALID_STATE", "Invalid claim state.");
  }

  const settlementRef = (input.settlementRef ?? claim.settlementRef ?? "").trim();
  const rejectionReason = (
    input.rejectionReason ??
    claim.rejectionReason ??
    ""
  ).trim();

  if (input.state === "rejected" && !rejectionReason) {
    throw new AppError(
      422,
      "REJECTION_REASON_REQUIRED",
      "A rejection reason is required when rejecting a claim."
    );
  }
  if (input.state === "settled" && !settlementRef) {
    throw new AppError(
      422,
      "SETTLEMENT_REF_REQUIRED",
      "A settlement reference is required when settling a claim."
    );
  }

  const nextVersion = claim.version + 1;
  const updates: Record<string, unknown> = {
    state: input.state,
    version: nextVersion,
    updatedAt: new Date(),
  };
  if (input.surveyor !== undefined) updates.surveyor = input.surveyor.trim();
  if (
    typeof input.settledAmount === "number" &&
    Number.isFinite(input.settledAmount)
  ) {
    updates.settledAmount = Math.round(input.settledAmount);
  }
  if (settlementRef) updates.settlementRef = settlementRef;
  if (rejectionReason) updates.rejectionReason = rejectionReason;

  await getCollection<ClaimDoc>(COLLECTIONS.claims).updateOne(
    tenantFilter<ClaimDoc>(brokerId, { _id: claimId, version: claim.version }),
    { $set: updates }
  );

  return {
    id: claimId,
    version: nextVersion,
    state: input.state,
  };
}

export async function listClaimsV2(brokerId: string, state?: string) {
  const query: Record<string, unknown> = {};
  if (state && state !== "all") {
    query.state = state;
  }

  const items = await getCollection<ClaimDoc>(COLLECTIONS.claims)
    .find(tenantFilter<ClaimDoc>(brokerId, query))
    .sort({ updatedAt: -1 })
    .limit(50)
    .toArray();

  return {
    items: items.map((c) => ({
      id: c._id,
      policyId: c.policyId,
      policyNumber: c.policyNumber,
      customerName: c.customerName,
      insurer: c.insurer,
      product: c.product,
      lossDate: c.lossDate,
      description: c.description,
      handler: c.handler,
      surveyor: c.surveyor,
      estimatedAmount: c.estimatedAmount,
      settledAmount: c.settledAmount,
      settlementRef: c.settlementRef,
      rejectionReason: c.rejectionReason,
      state: c.state,
      version: c.version,
      createdAt: c.createdAt,
    })),
    next: null,
  };
}

/** Legacy placeholder kept for `/api/claims` */
export async function list(): Promise<unknown[]> {
  return [];
}
