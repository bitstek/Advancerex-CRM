import crypto from "node:crypto";

import { COLLECTIONS } from "../../db/collections.js";
import {
  getCollection,
  tenantFilter,
  withTenantMeta,
} from "../../db/repository.js";
import { AppError } from "../../shared/http/http-error.js";
import type { LeadDoc } from "../leads/leads.service.js";

export type QuoteState = "offered" | "selected" | "superseded";

export interface QuotationDoc {
  _id: string;
  brokerId: string;
  leadId: string;
  revision: number;
  insurer: string;
  type: string;
  net: number; // integer INR paise
  payable: number; // integer INR paise
  validUntil: string; // YYYY-MM-DD
  coverageNotes?: string;
  state: QuoteState;
  version: number;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export async function createQuoteV2(
  brokerId: string,
  actorId: string,
  leadId: string,
  input: {
    insurer: string;
    type: string;
    net: number;
    payable: number;
    validUntil: string;
    coverageNotes?: string;
  }
) {
  const leadsCol = getCollection<LeadDoc>(COLLECTIONS.leads);
  const lead = await leadsCol.findOne(
    tenantFilter<LeadDoc>(brokerId, { _id: leadId })
  );
  if (!lead) {
    throw new AppError(404, "LEAD_NOT_FOUND", "Lead not found.");
  }

  const insurer = input.insurer.trim();
  const type = input.type.trim() || "comprehensive";
  const net = Math.max(0, Math.round(Number(input.net)));
  const payable = Math.max(0, Math.round(Number(input.payable)));
  const validUntil = input.validUntil.trim();

  if (!insurer || payable <= 0 || !validUntil) {
    throw new AppError(
      400,
      "INVALID_QUOTE",
      "Insurer, positive payable amount, and validUntil date are required."
    );
  }

  const quotesCol = getCollection<QuotationDoc>(COLLECTIONS.quotations);
  const latest = await quotesCol
    .find(tenantFilter<QuotationDoc>(brokerId, { leadId }))
    .sort({ revision: -1 })
    .limit(1)
    .toArray();

  const nextRevision = (latest[0]?.revision ?? 0) + 1;
  const quoteId = `q_${crypto.randomBytes(6).toString("hex")}`;

  const doc: QuotationDoc = withTenantMeta(brokerId, actorId, {
    _id: quoteId,
    leadId,
    revision: nextRevision,
    insurer,
    type,
    net,
    payable,
    validUntil,
    ...(input.coverageNotes?.trim()
      ? { coverageNotes: input.coverageNotes.trim() }
      : {}),
    state: "offered",
    version: 1,
  });

  await quotesCol.insertOne(doc);

  if (lead.stage === "new" || lead.stage === "follow_up") {
    await leadsCol.updateOne(
      tenantFilter<LeadDoc>(brokerId, { _id: leadId }),
      {
        $set: { stage: "quoting", updatedAt: new Date() },
        $inc: { version: 1 },
      }
    );
  }

  return {
    id: quoteId,
    leadId,
    revision: nextRevision,
    insurer,
    type,
    net,
    payable,
    validUntil,
    coverageNotes: doc.coverageNotes,
    version: 1,
    state: "offered" as const,
  };
}

export async function listQuotesForLeadV2(brokerId: string, leadId: string) {
  const docs = await getCollection<QuotationDoc>(COLLECTIONS.quotations)
    .find(tenantFilter<QuotationDoc>(brokerId, { leadId }))
    .sort({ revision: -1 })
    .toArray();

  return {
    items: docs.map((q) => ({
      id: q._id,
      leadId: q.leadId,
      revision: q.revision,
      insurer: q.insurer,
      type: q.type,
      net: q.net,
      payable: q.payable,
      validUntil: q.validUntil,
      coverageNotes: q.coverageNotes,
      version: q.version,
      state: q.state,
    })),
    next: null,
  };
}

export async function listAllQuotesV2(brokerId: string, limitRaw = 50) {
  const limit = Math.min(100, Math.max(1, Number(limitRaw) || 50));
  const docs = await getCollection<QuotationDoc>(COLLECTIONS.quotations)
    .find(tenantFilter<QuotationDoc>(brokerId))
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();

  const leadIds = [...new Set(docs.map((d) => d.leadId))];
  const leads = leadIds.length
    ? await getCollection<LeadDoc>(COLLECTIONS.leads)
        .find(tenantFilter<LeadDoc>(brokerId, { _id: { $in: leadIds } }))
        .toArray()
    : [];
  const leadMap = new Map(leads.map((l) => [l._id, l]));

  return {
    items: docs.map((q) => ({
      id: q._id,
      leadId: q.leadId,
      product: leadMap.get(q.leadId)?.product ?? "motor",
      revision: q.revision,
      insurer: q.insurer,
      type: q.type,
      net: q.net,
      payable: q.payable,
      validUntil: q.validUntil,
      version: q.version,
      state: q.state,
    })),
    next: null,
  };
}

export async function selectQuoteV2(
  brokerId: string,
  quoteId: string,
  input: { version: number; payable?: number }
) {
  const quotesCol = getCollection<QuotationDoc>(COLLECTIONS.quotations);
  const quote = await quotesCol.findOne(
    tenantFilter<QuotationDoc>(brokerId, { _id: quoteId })
  );

  if (!quote) {
    throw new AppError(404, "QUOTE_NOT_FOUND", "Quotation not found.");
  }
  if (quote.version !== input.version) {
    throw new AppError(
      409,
      "STALE_VERSION",
      `Reload quote ${quoteId} (current version ${quote.version}).`
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  if (quote.validUntil < today) {
    throw new AppError(
      422,
      "QUOTE_EXPIRED",
      `Offer expired on ${quote.validUntil}. Create a new quote revision.`
    );
  }

  if (input.payable !== undefined && input.payable !== quote.payable) {
    throw new AppError(
      409,
      "AMOUNT_MISMATCH",
      "Payable amount changed. Reload the offer before selecting."
    );
  }

  // Mark any previously selected quote on this lead as superseded
  await quotesCol.updateMany(
    tenantFilter<QuotationDoc>(brokerId, {
      leadId: quote.leadId,
      state: "selected",
      _id: { $ne: quoteId },
    }),
    { $set: { state: "superseded", updatedAt: new Date() }, $inc: { version: 1 } }
  );

  const updatedQuote = await quotesCol.findOneAndUpdate(
    tenantFilter<QuotationDoc>(brokerId, {
      _id: quoteId,
      version: input.version,
    }),
    {
      $set: { state: "selected", updatedAt: new Date() },
      $inc: { version: 1 },
    },
    { returnDocument: "after" }
  );

  if (!updatedQuote) {
    throw new AppError(409, "STALE_VERSION", "Quote was modified concurrently.");
  }

  await getCollection<LeadDoc>(COLLECTIONS.leads).updateOne(
    tenantFilter<LeadDoc>(brokerId, { _id: quote.leadId }),
    {
      $set: {
        stage: "selected",
        selectedQuoteId: quoteId,
        updatedAt: new Date(),
      },
      $inc: { version: 1 },
    }
  );

  return {
    taskId: `tk_${crypto.randomBytes(5).toString("hex")}`,
    quoteVersion: updatedQuote.version,
    state: "selected" as const,
  };
}

/** Legacy placeholder kept for `/api/quotations` */
export async function listQuotations(): Promise<unknown[]> {
  return [];
}
