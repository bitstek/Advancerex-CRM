import crypto from "node:crypto";

import { COLLECTIONS } from "../../db/collections.js";
import {
  getCollection,
  tenantFilter,
  withTenantMeta,
} from "../../db/repository.js";
import { AppError } from "../../shared/http/http-error.js";
import type { CustomerDoc } from "../customers/customers.service.js";
import type { DocumentRecordDoc } from "../documents/documents.service.js";
import type { LeadDoc } from "../leads/leads.service.js";
import type { QuotationDoc } from "../quotations/quotations.service.js";
import { createProviderPaymentLink } from "./payment.adapter.js";

export type PaymentLinkState = "active" | "expired" | "paid";
export type PaymentState = "pending" | "confirmed" | "mismatch" | "failed";

export interface PaymentLinkDoc {
  _id: string;
  brokerId: string;
  leadId: string;
  quoteId: string;
  quoteVersion: number;
  expectedAmount: number; // integer INR paise
  currency: string;
  provider: "sandbox" | "gateway";
  providerRef: string;
  url: string;
  state: PaymentLinkState;
  expiresAt: Date;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export interface PaymentDoc {
  _id: string;
  brokerId: string;
  linkId: string;
  quoteId: string;
  leadId: string;
  providerEventId: string;
  amount: number; // integer INR paise
  currency: string;
  state: PaymentState;
  mismatchReason?: string;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

interface InboxDoc {
  _id: string;
  consumer: string;
  eventId: string;
  brokerId: string;
  paymentId: string;
  state: PaymentState;
  createdAt: Date;
}

export async function createPaymentLinkV2(
  brokerId: string,
  actorId: string,
  input: { quoteId: string; version: number }
) {
  const quote = await getCollection<QuotationDoc>(
    COLLECTIONS.quotations
  ).findOne(tenantFilter<QuotationDoc>(brokerId, { _id: input.quoteId }));

  if (!quote) {
    throw new AppError(404, "QUOTE_NOT_FOUND", "Quotation not found.");
  }
  if (quote.state !== "selected") {
    throw new AppError(
      422,
      "QUOTE_NOT_SELECTED",
      "Only a selected quotation can generate a payment link."
    );
  }
  if (quote.version !== input.version) {
    throw new AppError(
      409,
      "STALE_VERSION",
      `Reload quote ${quote._id} (current version ${quote.version}).`
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  if (quote.validUntil < today) {
    throw new AppError(
      422,
      "QUOTE_EXPIRED",
      `Quote expired on ${quote.validUntil}.`
    );
  }

  const linksCol = getCollection<PaymentLinkDoc>(COLLECTIONS.paymentLinks);

  // Expire any older active links for this lead so superseded offers cannot be paid
  await linksCol.updateMany(
    tenantFilter<PaymentLinkDoc>(brokerId, {
      leadId: quote.leadId,
      state: "active",
    }),
    { $set: { state: "expired", updatedAt: new Date() } }
  );

  const linkId = `pl_${crypto.randomBytes(6).toString("hex")}`;
  const providerLink = createProviderPaymentLink({
    linkId,
    amountPaise: quote.payable,
    currency: "INR",
  });

  const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
  const linkDoc: PaymentLinkDoc = withTenantMeta(brokerId, actorId, {
    _id: linkId,
    leadId: quote.leadId,
    quoteId: quote._id,
    quoteVersion: quote.version,
    expectedAmount: quote.payable,
    currency: "INR",
    provider: providerLink.provider,
    providerRef: providerLink.providerRef,
    url: providerLink.url,
    state: "active",
    expiresAt,
  });

  await linksCol.insertOne(linkDoc);

  return {
    id: linkId,
    url: linkDoc.url,
    amount: linkDoc.expectedAmount,
    currency: linkDoc.currency,
    state: linkDoc.state,
    expiresAt: linkDoc.expiresAt,
  };
}

export async function processPaymentWebhookV2(input: {
  eventId: string;
  linkId: string;
  amount: number;
  currency: string;
  result: string;
}) {
  const eventId = input.eventId.trim();
  const linkId = input.linkId.trim();
  const amount = Math.round(Number(input.amount));
  const currency = (input.currency || "INR").trim().toUpperCase();
  const result = (input.result || "").trim().toLowerCase();

  if (!eventId || !linkId) {
    throw new AppError(
      400,
      "INVALID_EVENT",
      "eventId and linkId are required."
    );
  }

  // Idempotent deduplication by consumer + eventId
  const inboxCol = getCollection<InboxDoc>(COLLECTIONS.inbox);
  const existingEvent = await inboxCol.findOne({
    consumer: "payments_webhook",
    eventId,
  });
  if (existingEvent) {
    return {
      paymentId: existingEvent.paymentId,
      state: existingEvent.state,
      deduplicated: true,
    };
  }

  // Resolve broker strictly from stored payment link (never trust client brokerId)
  const linksCol = getCollection<PaymentLinkDoc>(COLLECTIONS.paymentLinks);
  const link = await linksCol.findOne({ _id: linkId });
  if (!link) {
    throw new AppError(
      404,
      "UNKNOWN_PAYMENT_LINK",
      "Payment link reference not found."
    );
  }

  let state: PaymentState = "confirmed";
  let mismatchReason: string | undefined;

  if (result !== "paid") {
    state = "failed";
    mismatchReason = `Provider reported result "${result}".`;
  } else if (link.state === "expired" || link.expiresAt.getTime() < Date.now()) {
    state = "mismatch";
    mismatchReason = "Late receipt on an expired or superseded payment link.";
  } else if (currency !== link.currency || amount !== link.expectedAmount) {
    state = "mismatch";
    mismatchReason = `Expected ${link.currency} ${(link.expectedAmount / 100).toFixed(0)}, received ${currency} ${(amount / 100).toFixed(0)}.`;
  }

  const paymentId = `pm_${crypto.randomBytes(6).toString("hex")}`;
  const paymentDoc: PaymentDoc = withTenantMeta(link.brokerId, "webhook", {
    _id: paymentId,
    linkId: link._id,
    quoteId: link.quoteId,
    leadId: link.leadId,
    providerEventId: eventId,
    amount,
    currency,
    state,
    ...(mismatchReason ? { mismatchReason } : {}),
  });

  await getCollection<PaymentDoc>(COLLECTIONS.payments).insertOne(paymentDoc);

  if (state === "confirmed") {
    await linksCol.updateOne(
      tenantFilter<PaymentLinkDoc>(link.brokerId, { _id: link._id }),
      { $set: { state: "paid", updatedAt: new Date() } }
    );
  }

  await inboxCol.insertOne({
    _id: `inb_${crypto.randomBytes(6).toString("hex")}`,
    consumer: "payments_webhook",
    eventId,
    brokerId: link.brokerId,
    paymentId,
    state,
    createdAt: new Date(),
  });

  return {
    paymentId,
    state,
    ...(mismatchReason ? { mismatchReason } : {}),
  };
}

export async function getPaymentStatusV2(brokerId: string, paymentId: string) {
  const payment = await getCollection<PaymentDoc>(COLLECTIONS.payments).findOne(
    tenantFilter<PaymentDoc>(brokerId, { _id: paymentId })
  );

  if (!payment) {
    throw new AppError(404, "PAYMENT_NOT_FOUND", "Payment record not found.");
  }

  return {
    id: payment._id,
    linkId: payment.linkId,
    quoteId: payment.quoteId,
    leadId: payment.leadId,
    state: payment.state,
    amount: payment.amount,
    currency: payment.currency,
    mismatchReason: payment.mismatchReason,
    createdAt: payment.createdAt,
  };
}

export async function listIssuanceQueueV2(brokerId: string) {
  const leads = await getCollection<LeadDoc>(COLLECTIONS.leads)
    .find(
      tenantFilter<LeadDoc>(brokerId, {
        stage: { $in: ["selected", "won"] },
      })
    )
    .sort({ updatedAt: -1 })
    .limit(50)
    .toArray();

  if (leads.length === 0) {
    return { items: [], next: null };
  }

  const customerIds = [...new Set(leads.map((l) => l.customerId))];
  const quoteIds = leads
    .map((l) => l.selectedQuoteId)
    .filter((id): id is string => Boolean(id));
  const leadIds = leads.map((l) => l._id);

  const [customers, quotes, links, payments, cleanDocs] = await Promise.all([
    getCollection<CustomerDoc>(COLLECTIONS.customers)
      .find(tenantFilter(brokerId, { _id: { $in: customerIds } }))
      .toArray(),
    quoteIds.length
      ? getCollection<QuotationDoc>(COLLECTIONS.quotations)
          .find(tenantFilter(brokerId, { _id: { $in: quoteIds } }))
          .toArray()
      : [],
    getCollection<PaymentLinkDoc>(COLLECTIONS.paymentLinks)
      .find(tenantFilter(brokerId, { leadId: { $in: leadIds } }))
      .sort({ createdAt: -1 })
      .toArray(),
    getCollection<PaymentDoc>(COLLECTIONS.payments)
      .find(tenantFilter(brokerId, { leadId: { $in: leadIds } }))
      .sort({ createdAt: -1 })
      .toArray(),
    getCollection<DocumentRecordDoc>(COLLECTIONS.documents)
      .find(
        tenantFilter<DocumentRecordDoc>(brokerId, {
          leadId: { $in: leadIds },
          state: "clean",
        })
      )
      .toArray(),
  ]);

  const customerMap = new Map(customers.map((c) => [c._id, c.name]));
  const quoteMap = new Map(quotes.map((q) => [q._id, q]));
  const cleanDocLeadIds = new Set(cleanDocs.map((d) => d.leadId));

  const latestLinkByLead = new Map<string, PaymentLinkDoc>();
  for (const link of links) {
    if (!latestLinkByLead.has(link.leadId)) {
      latestLinkByLead.set(link.leadId, link);
    }
  }

  const latestPaymentByLead = new Map<string, PaymentDoc>();
  for (const p of payments) {
    if (!latestPaymentByLead.has(p.leadId)) {
      latestPaymentByLead.set(p.leadId, p);
    }
  }

  const items = leads.map((lead) => {
    const quote = lead.selectedQuoteId
      ? quoteMap.get(lead.selectedQuoteId)
      : undefined;
    const link = latestLinkByLead.get(lead._id);
    const payment = latestPaymentByLead.get(lead._id);

    let queueStatus: "needs_link" | "pending" | "confirmed" | "mismatch" | "failed" =
      "needs_link";
    if (payment) {
      queueStatus = payment.state;
    } else if (link && link.state === "active") {
      queueStatus = "pending";
    }

    return {
      leadId: lead._id,
      customerName: customerMap.get(lead.customerId) ?? "Customer",
      product: lead.product,
      quoteId: quote?._id,
      quoteVersion: quote?.version,
      insurer: quote?.insurer ?? "—",
      expectedAmount: quote?.payable ?? 0,
      linkId: link?._id,
      linkUrl: link?.url,
      linkState: link?.state,
      paymentId: payment?._id,
      paidAmount: payment?.amount,
      providerEventId: payment?.providerEventId,
      mismatchReason: payment?.mismatchReason,
      queueStatus,
      hasDocument: cleanDocLeadIds.has(lead._id),
    };
  });

  return { items, next: null };
}

/** Legacy placeholder kept for `/api/payments` */
export async function listPayments(): Promise<unknown[]> {
  return [];
}
