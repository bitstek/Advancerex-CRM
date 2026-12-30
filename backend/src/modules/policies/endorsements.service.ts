import crypto from "node:crypto";

import { COLLECTIONS } from "../../db/collections.js";
import {
  getCollection,
  tenantFilter,
  withTenantMeta,
} from "../../db/repository.js";
import { AppError } from "../../shared/http/http-error.js";
import type { DocumentRecordDoc } from "../documents/documents.service.js";
import type { ProductLine } from "../leads/leads.service.js";
import type { PolicyDoc, PolicyVersionDoc } from "./policies.service.js";

export type EndorsementState = "pending" | "approved" | "rejected";

export interface EndorsementDoc {
  _id: string;
  brokerId: string;
  policyId: string;
  policyNumber: string;
  customerName: string;
  insurer: string;
  product: ProductLine;
  policyVersion: number;
  approvedPolicyVersion?: number;
  effective: string;
  netDelta: number; // integer INR paise
  reason: string;
  documentId?: string;
  state: EndorsementState;
  calculation: "not_applicable" | "delta_pending";
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export async function createEndorsementV2(
  brokerId: string,
  actorId: string,
  policyId: string,
  input: {
    version: number;
    effective: string;
    netDelta: number;
    reason: string;
    documentId?: string;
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
      "Endorsements can only be created on issued policies."
    );
  }
  if (Number(input.version) !== policy.version) {
    throw new AppError(
      409,
      "VERSION_CONFLICT",
      `Expected policy version ${policy.version}, received ${input.version}.`
    );
  }

  const effective = (input.effective ?? "").trim();
  const reason = (input.reason ?? "").trim();
  const netDelta = Math.round(Number(input.netDelta ?? 0));

  if (!effective || !reason || !Number.isFinite(netDelta)) {
    throw new AppError(
      400,
      "INVALID_ENDORSEMENT",
      "effective date, reason, and numeric netDelta are required."
    );
  }

  const doc: EndorsementDoc = withTenantMeta(brokerId, actorId, {
    _id: `en_${crypto.randomBytes(6).toString("hex")}`,
    policyId: policy._id,
    policyNumber: policy.number,
    customerName: policy.customerName,
    insurer: policy.insurer,
    product: policy.product,
    policyVersion: policy.version,
    effective,
    netDelta,
    reason,
    ...(input.documentId?.trim() ? { documentId: input.documentId.trim() } : {}),
    state: "pending" as const,
    calculation: "not_applicable" as const,
  });

  await getCollection<EndorsementDoc>(COLLECTIONS.endorsements).insertOne(doc);

  return {
    id: doc._id,
    state: doc.state,
  };
}

export async function approveEndorsementV2(
  brokerId: string,
  actorId: string,
  endorsementId: string,
  input: {
    policyVersion: number;
    documentId?: string;
  }
) {
  const endorsement = await getCollection<EndorsementDoc>(
    COLLECTIONS.endorsements
  ).findOne(tenantFilter<EndorsementDoc>(brokerId, { _id: endorsementId }));
  if (!endorsement) {
    throw new AppError(404, "ENDORSEMENT_NOT_FOUND", "Endorsement not found.");
  }
  if (endorsement.state !== "pending") {
    throw new AppError(
      409,
      "ENDORSEMENT_ALREADY_PROCESSED",
      `Endorsement is already ${endorsement.state}.`
    );
  }

  const policy = await getCollection<PolicyDoc>(COLLECTIONS.policies).findOne(
    tenantFilter<PolicyDoc>(brokerId, { _id: endorsement.policyId })
  );
  if (!policy) {
    throw new AppError(404, "POLICY_NOT_FOUND", "Linked policy not found.");
  }
  if (Number(input.policyVersion) !== policy.version) {
    throw new AppError(
      409,
      "VERSION_CONFLICT",
      `Policy is at version ${policy.version}, received ${input.policyVersion}.`
    );
  }

  const documentId = (
    input.documentId ??
    endorsement.documentId ??
    policy.documentId
  ).trim();
  if (documentId) {
    const doc = await getCollection<DocumentRecordDoc>(
      COLLECTIONS.documents
    ).findOne(
      tenantFilter<DocumentRecordDoc>(brokerId, {
        _id: documentId,
        state: "clean",
      })
    );
    if (!doc) {
      throw new AppError(
        422,
        "DOCUMENT_NOT_CLEAN",
        "Supporting endorsement document must be a clean PDF."
      );
    }
  }

  const nextPolicyVersion = policy.version + 1;
  const nextNet = Math.max(0, policy.net + endorsement.netDelta);
  const nextGross = Math.max(0, policy.gross + endorsement.netDelta);

  await getCollection<PolicyDoc>(COLLECTIONS.policies).updateOne(
    tenantFilter<PolicyDoc>(brokerId, {
      _id: policy._id,
      version: policy.version,
    }),
    {
      $set: {
        net: nextNet,
        gross: nextGross,
        version: nextPolicyVersion,
        updatedAt: new Date(),
      },
    }
  );

  const verDoc: PolicyVersionDoc = withTenantMeta(brokerId, actorId, {
    _id: `pv_${crypto.randomBytes(6).toString("hex")}`,
    policyId: policy._id,
    version: nextPolicyVersion,
    state: policy.state,
    number: policy.number,
    startDate: policy.startDate,
    expiryDate: policy.expiryDate,
    net: nextNet,
    gross: nextGross,
    motor: policy.motor,
    health: policy.health,
    life: policy.life,
    sme: policy.sme,
    discrepancies: policy.discrepancies,
  });
  await getCollection<PolicyVersionDoc>(COLLECTIONS.policyVersions).insertOne(
    verDoc
  );

  await getCollection<EndorsementDoc>(COLLECTIONS.endorsements).updateOne(
    tenantFilter<EndorsementDoc>(brokerId, { _id: endorsementId }),
    {
      $set: {
        state: "approved",
        approvedPolicyVersion: nextPolicyVersion,
        documentId: documentId || undefined,
        calculation: "delta_pending",
        updatedAt: new Date(),
      },
    }
  );

  return {
    policyVersion: nextPolicyVersion,
    calculation: "delta_pending" as const,
  };
}

export async function listEndorsementsV2(brokerId: string, state?: string) {
  const query: Record<string, unknown> = {};
  if (state && state !== "all") {
    query.state = state;
  }

  const items = await getCollection<EndorsementDoc>(COLLECTIONS.endorsements)
    .find(tenantFilter<EndorsementDoc>(brokerId, query))
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();

  return {
    items: items.map((e) => ({
      id: e._id,
      policyId: e.policyId,
      policyNumber: e.policyNumber,
      customerName: e.customerName,
      insurer: e.insurer,
      product: e.product,
      policyVersion: e.policyVersion,
      approvedPolicyVersion: e.approvedPolicyVersion,
      effective: e.effective,
      netDelta: e.netDelta,
      reason: e.reason,
      documentId: e.documentId,
      state: e.state,
      calculation: e.calculation,
      createdAt: e.createdAt,
    })),
    next: null,
  };
}
