import crypto from "node:crypto";

import { COLLECTIONS } from "../../db/collections.js";
import {
  getCollection,
  tenantFilter,
  withTenantMeta,
} from "../../db/repository.js";
import { AppError } from "../../shared/http/http-error.js";
import type { CustomerDoc } from "../customers/customers.service.js";
import type {
  DocumentRecordDoc,
  ExtractionJobDoc,
} from "../documents/documents.service.js";
import type { LeadDoc, ProductLine } from "../leads/leads.service.js";
import type { PaymentDoc } from "../payments/payments.service.js";
import type { QuotationDoc } from "../quotations/quotations.service.js";
import {
  ensureRenewalForIssuedPolicy,
  type RenewalDoc,
} from "../renewals/renewals.service.js";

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
  createdAt: Date;
}

export interface PolicyDoc {
  _id: string;
  brokerId: string;
  leadId: string;
  customerId: string;
  customerName: string;
  quoteId: string;
  paymentId: string;
  documentId: string;
  ownerId: string;
  insurer: string;
  issuerId: string;
  number: string;
  normalizedNumber: string;
  product: ProductLine;
  state: PolicyState;
  version: number;
  net: number;
  gross: number;
  startDate: string;
  expiryDate: string;
  motor?: MotorFields;
  health?: HealthFields;
  life?: LifeFields;
  sme?: SmeFields;
  discrepancies: string[];
  reviews: PolicyReview[];
  commissionStatus: "not_ready" | "pending";
  renewalStatus: "not_ready" | "scheduled";
  issuedAt?: Date;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export interface PolicyVersionDoc {
  _id: string;
  brokerId: string;
  policyId: string;
  version: number;
  state: PolicyState;
  number: string;
  startDate: string;
  expiryDate: string;
  net: number;
  gross: number;
  motor?: MotorFields;
  health?: HealthFields;
  life?: LifeFields;
  sme?: SmeFields;
  discrepancies: string[];
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

function normalizeNumber(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

function parseInrToPaise(raw?: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^0-9.]/g, "");
  if (!cleaned) return null;
  const val = Number(cleaned);
  return Number.isFinite(val) ? Math.round(val * 100) : null;
}

function computeDiscrepancies(params: {
  number: string;
  product: ProductLine;
  startDate: string;
  expiryDate: string;
  net: number;
  gross: number;
  paymentAmount: number;
  paymentState: string;
  motor?: MotorFields;
  health?: HealthFields;
  life?: LifeFields;
  sme?: SmeFields;
  extraction?: ExtractionJobDoc | null;
}): string[] {
  const issues: string[] = [];

  if (!params.number.trim()) {
    issues.push("Policy number is required.");
  }
  if (!params.startDate.trim() || !params.expiryDate.trim()) {
    issues.push("Start date and expiry date are required.");
  } else if (params.expiryDate <= params.startDate) {
    issues.push("Expiry date must be after start date.");
  }

  if (params.paymentState !== "confirmed") {
    issues.push("Linked payment is not confirmed.");
  } else if (params.gross > 0 && params.gross !== params.paymentAmount) {
    issues.push(
      `Gross premium (${Math.round(params.gross / 100)} INR) differs from confirmed payment (${Math.round(params.paymentAmount / 100)} INR).`
    );
  }

  if (params.product === "motor" && !params.motor?.registration?.trim()) {
    issues.push("Motor vehicle registration number is required.");
  }
  if (params.product === "health" && !params.health?.planType?.trim()) {
    issues.push("Health plan type is required.");
  }
  if (params.product === "life" && !params.life?.nominee?.trim()) {
    issues.push("Life policy nominee is required.");
  }
  if (params.product === "sme" && !params.sme?.businessType?.trim()) {
    issues.push("SME business/asset type is required.");
  }

  if (params.extraction) {
    const ext = params.extraction.fields;
    if (
      ext.policyNumber &&
      params.number.trim() &&
      normalizeNumber(ext.policyNumber) !== normalizeNumber(params.number)
    ) {
      issues.push(
        `Policy number (${params.number}) differs from extracted PDF (${ext.policyNumber}).`
      );
    }
    if (ext.startDate && params.startDate && ext.startDate !== params.startDate) {
      issues.push(
        `Start date (${params.startDate}) differs from extracted PDF (${ext.startDate}).`
      );
    }
    if (
      ext.expiryDate &&
      params.expiryDate &&
      ext.expiryDate !== params.expiryDate
    ) {
      issues.push(
        `Expiry date (${params.expiryDate}) differs from extracted PDF (${ext.expiryDate}).`
      );
    }
    const extNetPaise = parseInrToPaise(ext.netPremiumInr);
    if (extNetPaise !== null && params.net > 0 && extNetPaise !== params.net) {
      issues.push(
        `Net premium (${Math.round(params.net / 100)} INR) differs from extracted PDF (${Math.round(extNetPaise / 100)} INR).`
      );
    }
  }

  return issues;
}

async function savePolicyVersionSnapshot(
  brokerId: string,
  actorId: string,
  policy: PolicyDoc
) {
  const verDoc = withTenantMeta(brokerId, actorId, {
    _id: `pv_${crypto.randomBytes(6).toString("hex")}`,
    policyId: policy._id,
    version: policy.version,
    state: policy.state,
    number: policy.number,
    startDate: policy.startDate,
    expiryDate: policy.expiryDate,
    net: policy.net,
    gross: policy.gross,
    motor: policy.motor,
    health: policy.health,
    life: policy.life,
    sme: policy.sme,
    discrepancies: policy.discrepancies,
  });
  await getCollection<PolicyVersionDoc>(COLLECTIONS.policyVersions).insertOne(
    verDoc
  );
}

export async function createPolicyV2(
  brokerId: string,
  actorId: string,
  input: {
    quoteId: string;
    paymentId: string;
    documentId: string;
    number?: string;
    product?: ProductLine;
    startDate?: string;
    expiryDate?: string;
    net?: number;
    gross?: number;
    motor?: MotorFields;
    health?: HealthFields;
    life?: LifeFields;
    sme?: SmeFields;
  }
) {
  const quoteId = (input.quoteId ?? "").trim();
  const paymentId = (input.paymentId ?? "").trim();
  const documentId = (input.documentId ?? "").trim();

  if (!quoteId || !paymentId || !documentId) {
    throw new AppError(
      400,
      "MISSING_REFERENCES",
      "quoteId, paymentId, and documentId are required to create a policy draft."
    );
  }

  const [quote, payment, document] = await Promise.all([
    getCollection<QuotationDoc>(COLLECTIONS.quotations).findOne(
      tenantFilter<QuotationDoc>(brokerId, { _id: quoteId })
    ),
    getCollection<PaymentDoc>(COLLECTIONS.payments).findOne(
      tenantFilter<PaymentDoc>(brokerId, { _id: paymentId })
    ),
    getCollection<DocumentRecordDoc>(COLLECTIONS.documents).findOne(
      tenantFilter<DocumentRecordDoc>(brokerId, { _id: documentId })
    ),
  ]);

  if (!quote) {
    throw new AppError(404, "QUOTE_NOT_FOUND", "Quotation not found.");
  }
  if (!payment || payment.state !== "confirmed") {
    throw new AppError(
      422,
      "PAYMENT_NOT_CONFIRMED",
      "A confirmed payment is required before creating a policy."
    );
  }
  if (!document || document.state !== "clean") {
    throw new AppError(
      422,
      "DOCUMENT_NOT_CLEAN",
      "A clean scanned policy PDF is required before creating a policy."
    );
  }

  const existingForLead = await getCollection<PolicyDoc>(
    COLLECTIONS.policies
  ).findOne(
    tenantFilter<PolicyDoc>(brokerId, {
      leadId: quote.leadId,
      quoteId: quote._id,
    })
  );
  if (existingForLead) {
    throw new AppError(
      409,
      "POLICY_ALREADY_EXISTS",
      `Policy draft ${existingForLead._id} already exists for this quotation.`
    );
  }

  const [lead, extraction] = await Promise.all([
    getCollection<LeadDoc>(COLLECTIONS.leads).findOne(
      tenantFilter<LeadDoc>(brokerId, { _id: quote.leadId })
    ),
    getCollection<ExtractionJobDoc>(COLLECTIONS.extractionJobs)
      .find(tenantFilter<ExtractionJobDoc>(brokerId, { documentId: document._id }))
      .sort({ createdAt: -1 })
      .limit(1)
      .next(),
  ]);

  if (!lead) {
    throw new AppError(404, "LEAD_NOT_FOUND", "Linked lead not found.");
  }

  const customer = await getCollection<CustomerDoc>(
    COLLECTIONS.customers
  ).findOne(tenantFilter<CustomerDoc>(brokerId, { _id: lead.customerId }));

  const product: ProductLine = input.product ?? lead.product ?? "motor";
  const number = (
    input.number ??
    extraction?.fields.policyNumber ??
    ""
  ).trim();
  const startDate = (
    input.startDate ??
    extraction?.fields.startDate ??
    new Date().toISOString().slice(0, 10)
  ).trim();
  const defaultExpiry = new Date();
  defaultExpiry.setFullYear(defaultExpiry.getFullYear() + 1);
  defaultExpiry.setDate(defaultExpiry.getDate() - 1);
  const expiryDate = (
    input.expiryDate ??
    extraction?.fields.expiryDate ??
    defaultExpiry.toISOString().slice(0, 10)
  ).trim();

  const net =
    typeof input.net === "number" && Number.isFinite(input.net)
      ? Math.round(input.net)
      : quote.net;
  const gross =
    typeof input.gross === "number" && Number.isFinite(input.gross)
      ? Math.round(input.gross)
      : quote.payable;

  const discrepancies = computeDiscrepancies({
    number,
    product,
    startDate,
    expiryDate,
    net,
    gross,
    paymentAmount: payment.amount,
    paymentState: payment.state,
    motor: input.motor,
    health: input.health,
    life: input.life,
    sme: input.sme,
    extraction,
  });

  const policyDoc: PolicyDoc = withTenantMeta(brokerId, actorId, {
    _id: `p_${crypto.randomBytes(6).toString("hex")}`,
    leadId: lead._id,
    customerId: lead.customerId,
    customerName: customer?.name ?? "Customer",
    quoteId: quote._id,
    paymentId: payment._id,
    documentId: document._id,
    ownerId: lead.ownerId,
    insurer: quote.insurer,
    issuerId: quote.insurer.trim().toLowerCase(),
    number,
    normalizedNumber: normalizeNumber(number),
    product,
    state: "draft" as const,
    version: 1,
    net,
    gross,
    startDate,
    expiryDate,
    ...(input.motor ? { motor: input.motor } : {}),
    ...(input.health ? { health: input.health } : {}),
    ...(input.life ? { life: input.life } : {}),
    ...(input.sme ? { sme: input.sme } : {}),
    discrepancies,
    reviews: [],
    commissionStatus: "not_ready" as const,
    renewalStatus: "not_ready" as const,
  });

  await getCollection<PolicyDoc>(COLLECTIONS.policies).insertOne(policyDoc);
  await savePolicyVersionSnapshot(brokerId, actorId, policyDoc);

  return {
    id: policyDoc._id,
    state: policyDoc.state,
    version: policyDoc.version,
    discrepancies: policyDoc.discrepancies,
  };
}

export async function patchPolicyV2(
  brokerId: string,
  actorId: string,
  policyId: string,
  input: {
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
) {
  const policy = await getCollection<PolicyDoc>(COLLECTIONS.policies).findOne(
    tenantFilter<PolicyDoc>(brokerId, { _id: policyId })
  );
  if (!policy) {
    throw new AppError(404, "POLICY_NOT_FOUND", "Policy not found.");
  }
  if (policy.state === "issued") {
    throw new AppError(
      409,
      "POLICY_ALREADY_ISSUED",
      "Issued policies cannot be edited directly; use an endorsement."
    );
  }
  if (Number(input.version) !== policy.version) {
    throw new AppError(
      409,
      "VERSION_CONFLICT",
      `Expected policy version ${policy.version}, received ${input.version}.`
    );
  }

  const number = (input.number ?? policy.number).trim();
  const startDate = (input.startDate ?? policy.startDate).trim();
  const expiryDate = (input.expiryDate ?? policy.expiryDate).trim();
  const net =
    typeof input.net === "number" && Number.isFinite(input.net)
      ? Math.round(input.net)
      : policy.net;
  const gross =
    typeof input.gross === "number" && Number.isFinite(input.gross)
      ? Math.round(input.gross)
      : policy.gross;

  const motor = input.motor ?? policy.motor;
  const health = input.health ?? policy.health;
  const life = input.life ?? policy.life;
  const sme = input.sme ?? policy.sme;

  const [payment, extraction] = await Promise.all([
    getCollection<PaymentDoc>(COLLECTIONS.payments).findOne(
      tenantFilter<PaymentDoc>(brokerId, { _id: policy.paymentId })
    ),
    getCollection<ExtractionJobDoc>(COLLECTIONS.extractionJobs)
      .find(
        tenantFilter<ExtractionJobDoc>(brokerId, {
          documentId: policy.documentId,
        })
      )
      .sort({ createdAt: -1 })
      .limit(1)
      .next(),
  ]);

  const discrepancies = computeDiscrepancies({
    number,
    product: policy.product,
    startDate,
    expiryDate,
    net,
    gross,
    paymentAmount: payment?.amount ?? gross,
    paymentState: payment?.state ?? "confirmed",
    motor,
    health,
    life,
    sme,
    extraction,
  });

  const nextVersion = policy.version + 1;
  await getCollection<PolicyDoc>(COLLECTIONS.policies).updateOne(
    tenantFilter<PolicyDoc>(brokerId, { _id: policyId, version: policy.version }),
    {
      $set: {
        number,
        normalizedNumber: normalizeNumber(number),
        startDate,
        expiryDate,
        net,
        gross,
        ...(motor ? { motor } : {}),
        ...(health ? { health } : {}),
        ...(life ? { life } : {}),
        ...(sme ? { sme } : {}),
        discrepancies,
        version: nextVersion,
        updatedAt: new Date(),
      },
    }
  );

  const updated: PolicyDoc = {
    ...policy,
    number,
    normalizedNumber: normalizeNumber(number),
    startDate,
    expiryDate,
    net,
    gross,
    motor,
    health,
    life,
    sme,
    discrepancies,
    version: nextVersion,
  };
  await savePolicyVersionSnapshot(brokerId, actorId, updated);

  return {
    id: policyId,
    version: nextVersion,
    discrepancies,
  };
}

export async function createPolicyReviewV2(
  brokerId: string,
  actorId: string,
  policyId: string,
  input: {
    version: number;
    decision: ReviewDecision;
    note: string;
  }
) {
  const policy = await getCollection<PolicyDoc>(COLLECTIONS.policies).findOne(
    tenantFilter<PolicyDoc>(brokerId, { _id: policyId })
  );
  if (!policy) {
    throw new AppError(404, "POLICY_NOT_FOUND", "Policy not found.");
  }
  if (policy.state === "issued") {
    throw new AppError(
      409,
      "POLICY_ALREADY_ISSUED",
      "Policy is already issued."
    );
  }
  if (Number(input.version) !== policy.version) {
    throw new AppError(
      409,
      "VERSION_CONFLICT",
      `Review must target current policy version ${policy.version}.`
    );
  }

  const decision = input.decision;
  if (decision !== "verified" && decision !== "rejected") {
    throw new AppError(
      400,
      "INVALID_DECISION",
      "Decision must be 'verified' or 'rejected'."
    );
  }

  if (decision === "verified" && policy.discrepancies.length > 0) {
    throw new AppError(
      422,
      "UNRESOLVED_DISCREPANCIES",
      `Resolve discrepancies before verifying: ${policy.discrepancies[0]}`
    );
  }

  const review: PolicyReview = {
    id: `rv_${crypto.randomBytes(5).toString("hex")}`,
    policyVersion: policy.version,
    decision,
    note: (input.note ?? "").trim() || "Verified against uploaded PDF.",
    reviewerId: actorId,
    createdAt: new Date(),
  };

  await getCollection<PolicyDoc>(COLLECTIONS.policies).updateOne(
    tenantFilter<PolicyDoc>(brokerId, { _id: policyId }),
    {
      $push: { reviews: review },
      $set: { updatedAt: new Date() },
    }
  );

  return {
    id: review.id,
    policyVersion: review.policyVersion,
    decision: review.decision,
  };
}

export async function approvePolicyV2(
  brokerId: string,
  actorId: string,
  policyId: string,
  input: {
    version: number;
    reviewId: string;
  }
) {
  const policy = await getCollection<PolicyDoc>(COLLECTIONS.policies).findOne(
    tenantFilter<PolicyDoc>(brokerId, { _id: policyId })
  );
  if (!policy) {
    throw new AppError(404, "POLICY_NOT_FOUND", "Policy not found.");
  }
  if (policy.state === "issued") {
    throw new AppError(
      409,
      "POLICY_ALREADY_ISSUED",
      "Policy has already been issued."
    );
  }
  if (Number(input.version) !== policy.version) {
    throw new AppError(
      409,
      "VERSION_CONFLICT",
      `Policy changed to version ${policy.version}; re-verify before approving.`
    );
  }
  if (policy.discrepancies.length > 0) {
    throw new AppError(
      422,
      "UNRESOLVED_DISCREPANCIES",
      "Cannot issue policy with unresolved discrepancies."
    );
  }

  const matchingReview = policy.reviews.find(
    (r) =>
      r.id === input.reviewId &&
      r.policyVersion === policy.version &&
      r.decision === "verified"
  );
  if (!matchingReview) {
    throw new AppError(
      422,
      "VERIFICATION_REQUIRED",
      "A verified review on the current policy version is required before issuance."
    );
  }

  if (!policy.normalizedNumber) {
    throw new AppError(
      422,
      "POLICY_NUMBER_REQUIRED",
      "Policy number is required before issuance."
    );
  }

  const duplicate = await getCollection<PolicyDoc>(
    COLLECTIONS.policies
  ).findOne(
    tenantFilter<PolicyDoc>(brokerId, {
      _id: { $ne: policyId },
      issuerId: policy.issuerId,
      normalizedNumber: policy.normalizedNumber,
      state: "issued",
    })
  );
  if (duplicate) {
    throw new AppError(
      409,
      "DUPLICATE_POLICY_NUMBER",
      `Policy number ${policy.number} is already issued for ${policy.insurer}.`
    );
  }

  const nextVersion = policy.version + 1;
  const now = new Date();

  await getCollection<PolicyDoc>(COLLECTIONS.policies).updateOne(
    tenantFilter<PolicyDoc>(brokerId, { _id: policyId, version: policy.version }),
    {
      $set: {
        state: "issued",
        version: nextVersion,
        commissionStatus: "pending",
        renewalStatus: "scheduled",
        issuedAt: now,
        updatedAt: now,
      },
    }
  );

  // Mark linked lead as won
  await getCollection<LeadDoc>(COLLECTIONS.leads).updateOne(
    tenantFilter<LeadDoc>(brokerId, { _id: policy.leadId }),
    { $set: { stage: "won", updatedAt: now } }
  );

  await savePolicyVersionSnapshot(brokerId, actorId, {
    ...policy,
    state: "issued",
    version: nextVersion,
  });

  // Auto-create renewal case for this issued policy & close any prior renewal cycle
  await ensureRenewalForIssuedPolicy(brokerId, actorId, {
    ...policy,
    state: "issued",
    version: nextVersion,
  });
  await getCollection<RenewalDoc>(COLLECTIONS.renewals).updateMany(
    tenantFilter<RenewalDoc>(brokerId, {
      successorLeadId: policy.leadId,
      state: "converted",
    }),
    {
      $set: {
        state: "renewed",
        successorPolicyId: policyId,
        updatedAt: now,
      },
    }
  );

  return {
    id: policyId,
    state: "issued" as const,
    commission: "pending" as const,
    version: nextVersion,
  };
}

export async function listPoliciesV2(
  brokerId: string,
  filters: { product?: string; state?: string; leadId?: string }
) {
  const query: Record<string, unknown> = {};
  if (filters.product) query.product = filters.product;
  if (filters.state) query.state = filters.state;
  if (filters.leadId) query.leadId = filters.leadId;

  const items = await getCollection<PolicyDoc>(COLLECTIONS.policies)
    .find(tenantFilter<PolicyDoc>(brokerId, query))
    .sort({ updatedAt: -1 })
    .limit(50)
    .toArray();

  return {
    items: items.map((p) => ({
      id: p._id,
      leadId: p.leadId,
      customerName: p.customerName,
      insurer: p.insurer,
      number: p.number,
      product: p.product,
      state: p.state,
      version: p.version,
      net: p.net,
      gross: p.gross,
      startDate: p.startDate,
      expiryDate: p.expiryDate,
      discrepancies: p.discrepancies,
      reviews: p.reviews,
      commissionStatus: p.commissionStatus,
      renewalStatus: p.renewalStatus,
      issuedAt: p.issuedAt,
      createdAt: p.createdAt,
    })),
    next: null,
  };
}

export async function getPolicyV2(brokerId: string, policyId: string) {
  const policy = await getCollection<PolicyDoc>(COLLECTIONS.policies).findOne(
    tenantFilter<PolicyDoc>(brokerId, { _id: policyId })
  );
  if (!policy) {
    throw new AppError(404, "POLICY_NOT_FOUND", "Policy not found.");
  }

  const versions = await getCollection<PolicyVersionDoc>(
    COLLECTIONS.policyVersions
  )
    .find(tenantFilter<PolicyVersionDoc>(brokerId, { policyId }))
    .sort({ version: -1 })
    .toArray();

  return {
    id: policy._id,
    leadId: policy.leadId,
    customerId: policy.customerId,
    customerName: policy.customerName,
    quoteId: policy.quoteId,
    paymentId: policy.paymentId,
    documentId: policy.documentId,
    seller: policy.ownerId,
    insurer: policy.insurer,
    number: policy.number,
    product: policy.product,
    state: policy.state,
    version: policy.version,
    net: policy.net,
    gross: policy.gross,
    startDate: policy.startDate,
    expiryDate: policy.expiryDate,
    motor: policy.motor,
    health: policy.health,
    life: policy.life,
    sme: policy.sme,
    discrepancies: policy.discrepancies,
    reviews: policy.reviews,
    commissionStatus: policy.commissionStatus,
    renewalStatus: policy.renewalStatus,
    issuedAt: policy.issuedAt,
    versions: versions.map((v) => ({
      version: v.version,
      state: v.state,
      number: v.number,
      startDate: v.startDate,
      expiryDate: v.expiryDate,
      net: v.net,
      gross: v.gross,
      discrepancies: v.discrepancies,
      createdAt: v.createdAt,
      createdBy: v.createdBy,
    })),
  };
}

/**
 * Returns confirmed-payment + clean-document cases that do not yet have a policy draft,
 * so Operations can create a policy draft in 1 click from `/policies`.
 */
export async function listPolicyEligibleCasesV2(brokerId: string) {
  const [payments, existingPolicies] = await Promise.all([
    getCollection<PaymentDoc>(COLLECTIONS.payments)
      .find(tenantFilter<PaymentDoc>(brokerId, { state: "confirmed" }))
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray(),
    getCollection<PolicyDoc>(COLLECTIONS.policies)
      .find(tenantFilter<PolicyDoc>(brokerId))
      .toArray(),
  ]);

  const policyLeadIds = new Set(existingPolicies.map((p) => p.leadId));
  const candidatePayments = payments.filter(
    (p) => !policyLeadIds.has(p.leadId)
  );
  if (candidatePayments.length === 0) {
    return { items: [] };
  }

  const leadIds = Array.from(new Set(candidatePayments.map((p) => p.leadId)));
  const [leads, docs, quotes] = await Promise.all([
    getCollection<LeadDoc>(COLLECTIONS.leads)
      .find(tenantFilter<LeadDoc>(brokerId, { _id: { $in: leadIds } }))
      .toArray(),
    getCollection<DocumentRecordDoc>(COLLECTIONS.documents)
      .find(
        tenantFilter<DocumentRecordDoc>(brokerId, {
          leadId: { $in: leadIds },
          state: "clean",
        })
      )
      .sort({ createdAt: -1 })
      .toArray(),
    getCollection<QuotationDoc>(COLLECTIONS.quotations)
      .find(
        tenantFilter<QuotationDoc>(brokerId, {
          _id: { $in: candidatePayments.map((p) => p.quoteId) },
        })
      )
      .toArray(),
  ]);

  const customerIds = Array.from(new Set(leads.map((l) => l.customerId)));
  const customers = customerIds.length
    ? await getCollection<CustomerDoc>(COLLECTIONS.customers)
        .find(tenantFilter<CustomerDoc>(brokerId, { _id: { $in: customerIds } }))
        .toArray()
    : [];

  const leadMap = new Map(leads.map((l) => [l._id, l]));
  const customerMap = new Map(customers.map((c) => [c._id, c.name]));
  const quoteMap = new Map(quotes.map((q) => [q._id, q]));
  const docMap = new Map<string, DocumentRecordDoc>();
  for (const d of docs) {
    if (!docMap.has(d.leadId)) docMap.set(d.leadId, d);
  }

  const items = candidatePayments
    .map((payment) => {
      const lead = leadMap.get(payment.leadId);
      const doc = docMap.get(payment.leadId);
      const quote = quoteMap.get(payment.quoteId);
      if (!lead || !doc || !quote) return null;
      return {
        leadId: lead._id,
        customerName: customerMap.get(lead.customerId) ?? "Customer",
        product: lead.product,
        insurer: quote.insurer,
        quoteId: quote._id,
        paymentId: payment._id,
        documentId: doc._id,
        documentName: doc.name,
        netPremium: quote.net,
        payable: quote.payable,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return { items };
}

/** Legacy placeholder kept for `/api/policies` */
export async function list(): Promise<unknown[]> {
  return [];
}
