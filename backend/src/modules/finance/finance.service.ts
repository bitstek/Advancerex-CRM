import crypto from "node:crypto";

import { COLLECTIONS } from "../../db/collections.js";
import {
  getCollection,
  tenantFilter,
  withTenantMeta,
} from "../../db/repository.js";
import { AppError } from "../../shared/http/http-error.js";
import type { AllocationDoc } from "../commissions/commissions.service.js";

export type ObligationState = "open" | "partial" | "settled";
export type SettlementState =
  | "pending"
  | "processing"
  | "settled"
  | "rejected"
  | "held";

export interface ObligationDoc {
  _id: string;
  brokerId: string;
  allocationId: string;
  policyId: string;
  policyNumber: string;
  customerName: string;
  insurer: string;
  partyId: string;
  total: number; // integer INR paise
  paid: number;
  reserved: number;
  open: number;
  state: ObligationState;
  version: number;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export interface SettlementItemLine {
  obligationId: string;
  policyNumber: string;
  amount: number;
  obligationVersion: number;
}

export interface SettlementDoc {
  _id: string;
  brokerId: string;
  items: SettlementItemLine[];
  totalAmount: number;
  account: string;
  reference: string;
  state: SettlementState;
  preparerId: string;
  approverId?: string;
  decisionNote?: string;
  journalId?: string;
  transferEventId?: string;
  holdReason?: string;
  version: number;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export interface JournalLine {
  account: string;
  amount: number;
}

export interface JournalDoc {
  _id: string;
  brokerId: string;
  sourceType: "accrual" | "settlement";
  sourceId: string;
  reference: string;
  debits: JournalLine[];
  credits: JournalLine[];
  totalDebits: number;
  totalCredits: number;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

async function postBalancedJournal(
  brokerId: string,
  actorId: string,
  input: {
    sourceType: "accrual" | "settlement";
    sourceId: string;
    reference: string;
    debits: JournalLine[];
    credits: JournalLine[];
  }
): Promise<JournalDoc> {
  const totalDebits = input.debits.reduce((s, l) => s + l.amount, 0);
  const totalCredits = input.credits.reduce((s, l) => s + l.amount, 0);
  if (totalDebits <= 0 || totalDebits !== totalCredits) {
    throw new AppError(
      422,
      "UNBALANCED_JOURNAL",
      `Journal debits (${totalDebits}) must equal credits (${totalCredits}).`
    );
  }

  const journal: JournalDoc = withTenantMeta(brokerId, actorId, {
    _id: `jr_${crypto.randomBytes(6).toString("hex")}`,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    reference: input.reference,
    debits: input.debits,
    credits: input.credits,
    totalDebits,
    totalCredits,
  });

  await getCollection<JournalDoc>(COLLECTIONS.journals).insertOne(journal);
  return journal;
}

async function syncObligationsFromCommissions(
  brokerId: string,
  actorId: string
) {
  const posted = await getCollection<AllocationDoc>(COLLECTIONS.allocations)
    .find(
      tenantFilter<AllocationDoc>(brokerId, {
        state: "posted",
        cash: { $gt: 0 },
      })
    )
    .toArray();

  if (posted.length === 0) return;

  const existing = await getCollection<ObligationDoc>(COLLECTIONS.obligations)
    .find(tenantFilter<ObligationDoc>(brokerId))
    .toArray();
  const existingAllocIds = new Set(existing.map((o) => o.allocationId));

  for (const alloc of posted) {
    if (existingAllocIds.has(alloc._id)) continue;

    const ob: ObligationDoc = withTenantMeta(brokerId, actorId, {
      _id: `o_${crypto.randomBytes(6).toString("hex")}`,
      allocationId: alloc._id,
      policyId: alloc.policyId,
      policyNumber: alloc.policyNumber,
      customerName: alloc.customerName,
      insurer: alloc.insurer,
      partyId: alloc.sellerId,
      total: alloc.cash,
      paid: 0,
      reserved: 0,
      open: alloc.cash,
      state: "open" as const,
      version: 1,
    });

    await getCollection<ObligationDoc>(COLLECTIONS.obligations).insertOne(ob);
    await postBalancedJournal(brokerId, actorId, {
      sourceType: "accrual",
      sourceId: ob._id,
      reference: `Accrual · ${alloc.policyNumber}`,
      debits: [{ account: "Distribution Expense", amount: alloc.cash }],
      credits: [{ account: "Commission Payable", amount: alloc.cash }],
    });
  }
}

export async function listObligationsV2(
  brokerId: string,
  actorId: string,
  party?: string
) {
  await syncObligationsFromCommissions(brokerId, actorId);

  const query: Record<string, unknown> = {};
  if (party) query.partyId = party;

  const items = await getCollection<ObligationDoc>(COLLECTIONS.obligations)
    .find(tenantFilter<ObligationDoc>(brokerId, query))
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();

  return {
    items: items.map((o) => ({
      id: o._id,
      policyId: o.policyId,
      policyNumber: o.policyNumber,
      customerName: o.customerName,
      insurer: o.insurer,
      partyId: o.partyId,
      total: o.total,
      paid: o.paid,
      reserved: o.reserved,
      open: o.open,
      state: o.state,
      version: o.version,
    })),
    next: null,
  };
}

export async function createSettlementV2(
  brokerId: string,
  actorId: string,
  input: {
    items: Array<{ id: string; amount: number; version: number }>;
    account: string;
    reference: string;
  }
) {
  const account = (input.account ?? "").trim();
  const reference = (input.reference ?? "").trim();
  const items = Array.isArray(input.items) ? input.items : [];

  if (!account || !reference || items.length === 0) {
    throw new AppError(
      400,
      "INVALID_SETTLEMENT",
      "account, reference, and at least one obligation item are required."
    );
  }

  const lines: SettlementItemLine[] = [];
  let totalAmount = 0;

  for (const line of items) {
    const ob = await getCollection<ObligationDoc>(
      COLLECTIONS.obligations
    ).findOne(tenantFilter<ObligationDoc>(brokerId, { _id: line.id }));
    if (!ob) {
      throw new AppError(
        404,
        "OBLIGATION_NOT_FOUND",
        `Obligation ${line.id} not found.`
      );
    }
    if (Number(line.version) !== ob.version) {
      throw new AppError(
        409,
        "VERSION_CONFLICT",
        `Obligation ${ob.policyNumber} changed to v${ob.version}; refresh before preparing.`
      );
    }
    const amt = Math.round(Number(line.amount));
    if (!Number.isFinite(amt) || amt <= 0 || amt > ob.open) {
      throw new AppError(
        422,
        "INVALID_PAYOUT_AMOUNT",
        `Payout amount (${amt}) exceeds open balance (${ob.open}) for ${ob.policyNumber}.`
      );
    }

    lines.push({
      obligationId: ob._id,
      policyNumber: ob.policyNumber,
      amount: amt,
      obligationVersion: ob.version,
    });
    totalAmount += amt;
  }

  // Reserve funds on each obligation
  const now = new Date();
  for (const line of lines) {
    await getCollection<ObligationDoc>(COLLECTIONS.obligations).updateOne(
      tenantFilter<ObligationDoc>(brokerId, {
        _id: line.obligationId,
        version: line.obligationVersion,
      }),
      {
        $inc: {
          reserved: line.amount,
          open: -line.amount,
          version: 1,
        },
        $set: { updatedAt: now },
      }
    );
  }

  const settlement: SettlementDoc = withTenantMeta(brokerId, actorId, {
    _id: `st_${crypto.randomBytes(6).toString("hex")}`,
    items: lines,
    totalAmount,
    account,
    reference,
    state: "pending" as const,
    preparerId: actorId,
    version: 1,
  });

  await getCollection<SettlementDoc>(COLLECTIONS.settlements).insertOne(
    settlement
  );

  return {
    id: settlement._id,
    state: settlement.state,
    version: settlement.version,
  };
}

export async function decideSettlementV2(
  brokerId: string,
  actorId: string,
  settlementId: string,
  input: { decision: "approve" | "reject"; version: number; note?: string }
) {
  const settlement = await getCollection<SettlementDoc>(
    COLLECTIONS.settlements
  ).findOne(tenantFilter<SettlementDoc>(brokerId, { _id: settlementId }));

  if (!settlement) {
    throw new AppError(404, "SETTLEMENT_NOT_FOUND", "Settlement not found.");
  }
  if (Number(input.version) !== settlement.version) {
    throw new AppError(
      409,
      "VERSION_CONFLICT",
      `Expected settlement version ${settlement.version}, received ${input.version}.`
    );
  }
  if (settlement.state !== "pending") {
    throw new AppError(
      409,
      "INVALID_STATE",
      `Settlement is already ${settlement.state}.`
    );
  }

  // Separation of duties (Section 24 & Roadmap Phase 11)
  if (settlement.preparerId === actorId) {
    throw new AppError(
      403,
      "SEPARATION_OF_DUTIES",
      "A different user must approve or reject this settlement (preparer cannot self-approve)."
    );
  }

  const now = new Date();
  const nextVersion = settlement.version + 1;

  if (input.decision === "reject") {
    for (const line of settlement.items) {
      await getCollection<ObligationDoc>(COLLECTIONS.obligations).updateOne(
        tenantFilter<ObligationDoc>(brokerId, { _id: line.obligationId }),
        {
          $inc: {
            reserved: -line.amount,
            open: line.amount,
            version: 1,
          },
          $set: { updatedAt: now },
        }
      );
    }

    await getCollection<SettlementDoc>(COLLECTIONS.settlements).updateOne(
      tenantFilter<SettlementDoc>(brokerId, { _id: settlementId }),
      {
        $set: {
          state: "rejected",
          approverId: actorId,
          decisionNote: (input.note ?? "").trim() || "Rejected by approver.",
          version: nextVersion,
          updatedAt: now,
        },
      }
    );

    return { state: "rejected" as const, version: nextVersion };
  }

  if (input.decision !== "approve") {
    throw new AppError(
      400,
      "INVALID_DECISION",
      "Decision must be 'approve' or 'reject'."
    );
  }

  await getCollection<SettlementDoc>(COLLECTIONS.settlements).updateOne(
    tenantFilter<SettlementDoc>(brokerId, { _id: settlementId }),
    {
      $set: {
        state: "processing",
        approverId: actorId,
        decisionNote: (input.note ?? "").trim() || "Approved for bank transfer.",
        version: nextVersion,
        updatedAt: now,
      },
    }
  );

  return { state: "processing" as const, version: nextVersion };
}

export async function processTransferEventV2(
  brokerId: string,
  actorId: string,
  input: {
    eventId: string;
    transfer: string;
    reference: string;
    amount: number;
    result: "success" | "failed";
  }
) {
  const eventId = (input.eventId ?? "").trim();
  const transferId = (input.transfer ?? "").trim();
  const reference = (input.reference ?? "").trim();
  const amount = Math.round(Number(input.amount));

  if (!eventId || !transferId) {
    throw new AppError(
      400,
      "INVALID_TRANSFER_EVENT",
      "eventId and transfer are required."
    );
  }

  const settlement = await getCollection<SettlementDoc>(
    COLLECTIONS.settlements
  ).findOne(tenantFilter<SettlementDoc>(brokerId, { _id: transferId }));

  if (!settlement) {
    throw new AppError(404, "SETTLEMENT_NOT_FOUND", "Settlement not found.");
  }

  // Idempotent replay
  if (settlement.transferEventId === eventId) {
    return {
      state: settlement.state,
      remaining: 0,
      journalId: settlement.journalId,
    };
  }

  if (settlement.state !== "processing") {
    throw new AppError(
      409,
      "SETTLEMENT_NOT_PROCESSING",
      `Settlement must be approved (processing) before confirming transfer.`
    );
  }

  const now = new Date();
  const nextVersion = settlement.version + 1;

  // Mismatch or failed transfer -> hold/release
  if (
    input.result !== "success" ||
    amount !== settlement.totalAmount ||
    reference !== settlement.reference
  ) {
    const holdReason =
      input.result !== "success"
        ? "Bank transfer failed."
        : `Transfer mismatch: expected ${settlement.reference} / ${settlement.totalAmount} paise, got ${reference} / ${amount} paise.`;

    await getCollection<SettlementDoc>(COLLECTIONS.settlements).updateOne(
      tenantFilter<SettlementDoc>(brokerId, { _id: transferId }),
      {
        $set: {
          state: "held",
          holdReason,
          transferEventId: eventId,
          version: nextVersion,
          updatedAt: now,
        },
      }
    );
    return { state: "held" as const, remaining: 0, holdReason };
  }

  // Success: move reserved -> paid, post balanced journal
  let remainingTotal = 0;
  for (const line of settlement.items) {
    const ob = await getCollection<ObligationDoc>(
      COLLECTIONS.obligations
    ).findOne(tenantFilter<ObligationDoc>(brokerId, { _id: line.obligationId }));
    if (!ob) continue;

    const nextPaid = ob.paid + line.amount;
    const nextReserved = Math.max(0, ob.reserved - line.amount);
    const nextOpen = Math.max(0, ob.total - nextPaid - nextReserved);
    const nextState: ObligationState =
      nextOpen === 0 && nextReserved === 0 ? "settled" : "partial";

    remainingTotal += nextOpen;

    await getCollection<ObligationDoc>(COLLECTIONS.obligations).updateOne(
      tenantFilter<ObligationDoc>(brokerId, { _id: ob._id }),
      {
        $set: {
          paid: nextPaid,
          reserved: nextReserved,
          open: nextOpen,
          state: nextState,
          version: ob.version + 1,
          updatedAt: now,
        },
      }
    );
  }

  const journal = await postBalancedJournal(brokerId, actorId, {
    sourceType: "settlement",
    sourceId: settlement._id,
    reference: settlement.reference,
    debits: [{ account: "Commission Payable", amount: settlement.totalAmount }],
    credits: [{ account: settlement.account, amount: settlement.totalAmount }],
  });

  await getCollection<SettlementDoc>(COLLECTIONS.settlements).updateOne(
    tenantFilter<SettlementDoc>(brokerId, { _id: transferId }),
    {
      $set: {
        state: "settled",
        journalId: journal._id,
        transferEventId: eventId,
        version: nextVersion,
        updatedAt: now,
      },
    }
  );

  return {
    state: "settled" as const,
    remaining: remainingTotal,
    journalId: journal._id,
  };
}

export async function listSettlementsV2(brokerId: string) {
  const items = await getCollection<SettlementDoc>(COLLECTIONS.settlements)
    .find(tenantFilter<SettlementDoc>(brokerId))
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();

  return {
    items: items.map((s) => ({
      id: s._id,
      items: s.items,
      totalAmount: s.totalAmount,
      account: s.account,
      reference: s.reference,
      state: s.state,
      preparerId: s.preparerId,
      approverId: s.approverId,
      journalId: s.journalId,
      holdReason: s.holdReason,
      version: s.version,
      createdAt: s.createdAt,
    })),
    next: null,
  };
}

export async function getSettlementV2(brokerId: string, settlementId: string) {
  const s = await getCollection<SettlementDoc>(
    COLLECTIONS.settlements
  ).findOne(tenantFilter<SettlementDoc>(brokerId, { _id: settlementId }));
  if (!s) {
    throw new AppError(404, "SETTLEMENT_NOT_FOUND", "Settlement not found.");
  }

  return {
    id: s._id,
    state: s.state,
    journal: s.journalId ?? null,
    reference: s.reference,
    totalAmount: s.totalAmount,
    account: s.account,
    version: s.version,
  };
}

export async function listJournalsV2(brokerId: string) {
  const items = await getCollection<JournalDoc>(COLLECTIONS.journals)
    .find(tenantFilter<JournalDoc>(brokerId))
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();

  return {
    items: items.map((j) => ({
      id: j._id,
      sourceType: j.sourceType,
      sourceId: j.sourceId,
      reference: j.reference,
      debits: j.debits,
      credits: j.credits,
      totalDebits: j.totalDebits,
      totalCredits: j.totalCredits,
      createdAt: j.createdAt,
    })),
    next: null,
  };
}

export async function getJournalV2(brokerId: string, journalId: string) {
  const j = await getCollection<JournalDoc>(COLLECTIONS.journals).findOne(
    tenantFilter<JournalDoc>(brokerId, { _id: journalId })
  );
  if (!j) {
    throw new AppError(404, "JOURNAL_NOT_FOUND", "Journal entry not found.");
  }

  return {
    id: j._id,
    sourceType: j.sourceType,
    sourceId: j.sourceId,
    reference: j.reference,
    debits: j.debits,
    credits: j.credits,
    totalDebits: j.totalDebits,
    totalCredits: j.totalCredits,
    createdAt: j.createdAt,
  };
}

/** Legacy placeholder kept for `/api/finance` */
export async function list(): Promise<unknown[]> {
  return [];
}
