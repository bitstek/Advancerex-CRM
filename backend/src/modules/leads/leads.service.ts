import crypto from "node:crypto";

import { COLLECTIONS } from "../../db/collections.js";
import {
  getCollection,
  tenantFilter,
  withTenantMeta,
} from "../../db/repository.js";
import { AppError } from "../../shared/http/http-error.js";
import type { AuthContext } from "../../types/express.d.js";
import type { CustomerDoc } from "../customers/customers.service.js";

export type ProductLine = "motor" | "health" | "life" | "sme";
export type LeadStage =
  | "new"
  | "follow_up"
  | "quoting"
  | "selected"
  | "won"
  | "lost";

export interface LeadDoc {
  _id: string;
  brokerId: string;
  customerId: string;
  product: ProductLine;
  source: string;
  ownerId: string;
  assigneeId?: string;
  stage: LeadStage;
  nextActionAt: string;
  selectedQuoteId?: string;
  version: number;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export interface ActivityDoc {
  _id: string;
  brokerId: string;
  leadId: string;
  channel: "call" | "whatsapp" | "email" | "meeting";
  outcome: string;
  notes?: string;
  nextAt: string;
  actorId: string;
  actorName: string;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

const VALID_PRODUCTS = new Set<ProductLine>(["motor", "health", "life", "sme"]);
const VALID_STAGES = new Set<LeadStage>([
  "new",
  "follow_up",
  "quoting",
  "selected",
  "won",
  "lost",
]);

export async function createLeadV2(
  brokerId: string,
  auth: AuthContext,
  input: {
    customerId: string;
    product: string;
    source: string;
    nextAt?: string;
  }
) {
  const product = input.product.trim().toLowerCase() as ProductLine;
  if (!VALID_PRODUCTS.has(product)) {
    throw new AppError(
      400,
      "INVALID_PRODUCT",
      "Product must be motor, health, life, or sme."
    );
  }

  const customer = await getCollection<CustomerDoc>(
    COLLECTIONS.customers
  ).findOne(tenantFilter(brokerId, { _id: input.customerId }));

  if (!customer) {
    throw new AppError(
      404,
      "CUSTOMER_NOT_FOUND",
      "Customer does not exist in this broker workspace."
    );
  }

  const id = `l_${crypto.randomBytes(6).toString("hex")}`;
  const nextActionAt =
    input.nextAt?.trim() ||
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const leadDoc: LeadDoc = withTenantMeta(brokerId, auth.userId, {
    _id: id,
    customerId: customer._id,
    product,
    source: input.source.trim() || "direct",
    ownerId: auth.userId,
    stage: "new",
    nextActionAt,
    version: 1,
  });

  await getCollection<LeadDoc>(COLLECTIONS.leads).insertOne(leadDoc);

  return {
    id,
    customerId: customer._id,
    customerName: customer.name,
    product,
    source: leadDoc.source,
    ownerId: leadDoc.ownerId,
    ownerName: auth.name,
    stage: leadDoc.stage,
    nextAt: leadDoc.nextActionAt,
    version: 1,
  };
}

export async function listLeadsV2(
  brokerId: string,
  auth: AuthContext,
  filters: { stage?: string; product?: string; limit?: number }
) {
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const query: Record<string, unknown> = { brokerId };

  // Scope enforcement
  if (auth.accessScope === "Own") {
    query.$or = [{ ownerId: auth.userId }, { assigneeId: auth.userId }];
  }

  if (filters.stage && VALID_STAGES.has(filters.stage as LeadStage)) {
    query.stage = filters.stage;
  }
  if (filters.product && VALID_PRODUCTS.has(filters.product as ProductLine)) {
    query.product = filters.product;
  }

  const leads = await getCollection<LeadDoc>(COLLECTIONS.leads)
    .find(query)
    .sort({ nextActionAt: 1, _id: 1 })
    .limit(limit)
    .toArray();

  const customerIds = [...new Set(leads.map((l) => l.customerId))];
  const userIds = [
    ...new Set(
      leads.flatMap((l) =>
        [l.ownerId, l.assigneeId].filter((id): id is string => Boolean(id))
      )
    ),
  ];

  const [customers, users] = await Promise.all([
    customerIds.length
      ? getCollection<CustomerDoc>(COLLECTIONS.customers)
          .find(tenantFilter(brokerId, { _id: { $in: customerIds } }))
          .toArray()
      : [],
    userIds.length
      ? getCollection<{ _id: string; name: string }>(COLLECTIONS.users)
          .find({ _id: { $in: userIds } })
          .toArray()
      : [],
  ]);

  const customerMap = new Map(customers.map((c) => [c._id, c.name]));
  const userMap = new Map(users.map((u) => [u._id, u.name]));

  return {
    items: leads.map((l) => ({
      id: l._id,
      customerId: l.customerId,
      customerName: customerMap.get(l.customerId) ?? "Unknown",
      product: l.product,
      source: l.source,
      ownerId: l.ownerId,
      ownerName: userMap.get(l.ownerId) ?? "Seller",
      assigneeId: l.assigneeId,
      assigneeName: l.assigneeId ? userMap.get(l.assigneeId) : undefined,
      stage: l.stage,
      nextAt: l.nextActionAt,
      selectedQuoteId: l.selectedQuoteId,
      version: l.version,
    })),
    next: null,
  };
}

export async function getLeadDetailV2(
  brokerId: string,
  auth: AuthContext,
  leadId: string
) {
  const lead = await getCollection<LeadDoc>(COLLECTIONS.leads).findOne(
    tenantFilter<LeadDoc>(brokerId, { _id: leadId })
  );

  if (!lead) {
    throw new AppError(404, "LEAD_NOT_FOUND", "Lead not found.");
  }

  if (
    auth.accessScope === "Own" &&
    lead.ownerId !== auth.userId &&
    lead.assigneeId !== auth.userId
  ) {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this lead.");
  }

  const [customer, owner, activities] = await Promise.all([
    getCollection<CustomerDoc>(COLLECTIONS.customers).findOne(
      tenantFilter(brokerId, { _id: lead.customerId })
    ),
    getCollection<{ _id: string; name: string }>(COLLECTIONS.users).findOne({
      _id: lead.ownerId,
    }),
    getCollection<ActivityDoc>(COLLECTIONS.activities)
      .find(tenantFilter<ActivityDoc>(brokerId, { leadId: lead._id }))
      .sort({ createdAt: -1 })
      .toArray(),
  ]);

  return {
    id: lead._id,
    customerId: lead.customerId,
    customerName: customer?.name ?? "Unknown",
    product: lead.product,
    source: lead.source,
    ownerId: lead.ownerId,
    ownerName: owner?.name ?? "Seller",
    assigneeId: lead.assigneeId,
    stage: lead.stage,
    nextAt: lead.nextActionAt,
    selectedQuoteId: lead.selectedQuoteId,
    version: lead.version,
    activities: activities.map((a) => ({
      id: a._id,
      channel: a.channel,
      outcome: a.outcome,
      notes: a.notes,
      nextAt: a.nextAt,
      actorName: a.actorName,
      createdAt: a.createdAt,
    })),
  };
}

export async function addLeadActivityV2(
  brokerId: string,
  auth: AuthContext,
  leadId: string,
  input: {
    channel: string;
    outcome: string;
    notes?: string;
    nextAt: string;
    version: number;
  }
) {
  const leadsCol = getCollection<LeadDoc>(COLLECTIONS.leads);
  const existing = await leadsCol.findOne(
    tenantFilter<LeadDoc>(brokerId, { _id: leadId })
  );

  if (!existing) {
    throw new AppError(404, "LEAD_NOT_FOUND", "Lead not found.");
  }
  if (existing.version !== input.version) {
    throw new AppError(
      409,
      "STALE_VERSION",
      `Reload lead ${leadId} (current version ${existing.version}).`
    );
  }

  const channel =
    input.channel === "whatsapp" ||
    input.channel === "email" ||
    input.channel === "meeting"
      ? input.channel
      : "call";

  const nextAt = input.nextAt?.trim() || existing.nextActionAt;
  const activityId = `act_${crypto.randomBytes(6).toString("hex")}`;

  const activityDoc: ActivityDoc = withTenantMeta(brokerId, auth.userId, {
    _id: activityId,
    leadId,
    channel,
    outcome: input.outcome.trim() || "contacted",
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    nextAt,
    actorId: auth.userId,
    actorName: auth.name,
  });

  await getCollection<ActivityDoc>(COLLECTIONS.activities).insertOne(activityDoc);

  const nextStage: LeadStage =
    existing.stage === "new" ? "follow_up" : existing.stage;

  const updated = await leadsCol.findOneAndUpdate(
    tenantFilter<LeadDoc>(brokerId, { _id: leadId, version: input.version }),
    {
      $set: {
        nextActionAt: nextAt,
        stage: nextStage,
        updatedAt: new Date(),
      },
      $inc: { version: 1 },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(409, "STALE_VERSION", "Lead was modified concurrently.");
  }

  return {
    id: activityId,
    leadVersion: updated.version,
    stage: updated.stage,
    nextAt: updated.nextActionAt,
  };
}

export async function patchLeadV2(
  brokerId: string,
  leadId: string,
  input: { assigneeId?: string; stage?: string; version: number }
) {
  const leadsCol = getCollection<LeadDoc>(COLLECTIONS.leads);
  const existing = await leadsCol.findOne(
    tenantFilter<LeadDoc>(brokerId, { _id: leadId })
  );

  if (!existing) {
    throw new AppError(404, "LEAD_NOT_FOUND", "Lead not found.");
  }
  if (existing.version !== input.version) {
    throw new AppError(
      409,
      "STALE_VERSION",
      `Reload lead ${leadId} (current version ${existing.version}).`
    );
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (input.assigneeId !== undefined) {
    updates.assigneeId = input.assigneeId || undefined;
  }
  if (input.stage && VALID_STAGES.has(input.stage as LeadStage)) {
    updates.stage = input.stage;
  }

  // Note: ownerId (seller attribution) is never overwritten
  const updated = await leadsCol.findOneAndUpdate(
    tenantFilter<LeadDoc>(brokerId, { _id: leadId, version: input.version }),
    { $set: updates, $inc: { version: 1 } },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(409, "STALE_VERSION", "Lead was modified concurrently.");
  }

  return {
    id: updated._id,
    version: updated.version,
    ownerId: updated.ownerId,
    assigneeId: updated.assigneeId,
    stage: updated.stage,
  };
}

/** Legacy placeholder kept for `/api/leads` */
export async function listLeads(): Promise<unknown[]> {
  return [];
}
