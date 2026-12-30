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

export type GridState = "draft" | "published";
export type CommissionBasis = "net" | "gross";
export type AllocationState = "posted" | "held" | "reversed";

export interface GridVersionDoc {
  _id: string;
  brokerId: string;
  product: ProductLine;
  insurer: string;
  basis: CommissionBasis;
  poolBps: number;
  stepBps: number;
  from: string; // YYYY-MM-DD
  priority: number;
  state: GridState;
  version: number;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export interface AllocationDoc {
  _id: string;
  brokerId: string;
  policyId: string;
  policyNumber: string;
  policyVersion: number;
  customerName: string;
  insurer: string;
  product: ProductLine;
  sellerId: string;
  gridId?: string;
  gridVersion?: number;
  basisAmount: number; // integer INR paise
  pool: number;
  cash: number;
  seller: number;
  agent: number;
  target: number;
  state: AllocationState;
  holdReason?: string;
  reversedAt?: Date;
  reversalReason?: string;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export function computeSplit(
  basisAmount: number,
  poolBps: number,
  stepBps: number,
  levels: number
) {
  const pool = Math.round((basisAmount * poolBps) / 10000);
  const step = Math.round((basisAmount * stepBps) / 10000);

  if (levels <= 1) {
    return { pool, seller: 0, agent: 0, target: pool, cash: 0 };
  }
  if (levels === 2) {
    const target = Math.min(pool, step);
    const seller = Math.max(0, pool - target);
    return { pool, seller, agent: 0, target, cash: seller };
  }
  const target = Math.min(pool, step);
  const agent = Math.min(Math.max(0, pool - target), step);
  const seller = Math.max(0, pool - target - agent);
  return { pool, seller, agent, target, cash: seller + agent };
}

async function countGridTies(
  brokerId: string,
  grid: Pick<GridVersionDoc, "_id" | "product" | "insurer" | "priority" | "from">
): Promise<number> {
  const others = await getCollection<GridVersionDoc>(COLLECTIONS.gridVersions)
    .find(
      tenantFilter<GridVersionDoc>(brokerId, {
        _id: { $ne: grid._id },
        product: grid.product,
        state: "published",
        priority: grid.priority,
      })
    )
    .toArray();

  const normalizedInsurer = grid.insurer.trim().toLowerCase();
  return others.filter(
    (o) =>
      o.insurer.trim().toLowerCase() === normalizedInsurer &&
      o.from === grid.from
  ).length;
}

export async function createGridV2(
  brokerId: string,
  actorId: string,
  input: {
    product: ProductLine;
    insurer: string;
    basis?: CommissionBasis;
    poolBps: number;
    stepBps: number;
    from: string;
    priority?: number;
  }
) {
  const insurer = (input.insurer ?? "").trim();
  const from = (input.from ?? "").trim();
  const poolBps = Math.round(Number(input.poolBps));
  const stepBps = Math.round(Number(input.stepBps));
  const priority = Math.round(Number(input.priority ?? 10));
  const basis: CommissionBasis = input.basis === "gross" ? "gross" : "net";

  if (!insurer || !from) {
    throw new AppError(
      400,
      "MISSING_GRID_FIELDS",
      "insurer and effective from date are required."
    );
  }
  if (!Number.isFinite(poolBps) || poolBps <= 0 || poolBps > 5000) {
    throw new AppError(
      422,
      "INVALID_POOL_RATE",
      "poolBps must be between 1 and 5000 (0.01% to 50%)."
    );
  }
  if (!Number.isFinite(stepBps) || stepBps < 0 || stepBps * 2 > poolBps) {
    throw new AppError(
      422,
      "INVALID_STEP_RATE",
      "stepBps cannot be negative or exceed half the pool."
    );
  }

  const doc: GridVersionDoc = withTenantMeta(brokerId, actorId, {
    _id: `g_${crypto.randomBytes(6).toString("hex")}`,
    product: input.product ?? "motor",
    insurer,
    basis,
    poolBps,
    stepBps,
    from,
    priority,
    state: "draft" as const,
    version: 1,
  });

  await getCollection<GridVersionDoc>(COLLECTIONS.gridVersions).insertOne(doc);

  return {
    id: doc._id,
    version: doc.version,
    state: doc.state,
  };
}

export async function previewGridV2(
  brokerId: string,
  gridId: string,
  input: { version?: number; net: number; levels?: number }
) {
  const grid = await getCollection<GridVersionDoc>(
    COLLECTIONS.gridVersions
  ).findOne(tenantFilter<GridVersionDoc>(brokerId, { _id: gridId }));

  if (!grid) {
    throw new AppError(404, "GRID_NOT_FOUND", "Commission grid not found.");
  }
  if (input.version !== undefined && Number(input.version) !== grid.version) {
    throw new AppError(
      409,
      "VERSION_CONFLICT",
      `Expected grid version ${grid.version}, received ${input.version}.`
    );
  }

  const net = Math.round(Number(input.net ?? 0));
  const levels = Math.max(1, Math.min(3, Math.round(Number(input.levels ?? 3))));
  const split = computeSplit(net, grid.poolBps, grid.stepBps, levels);
  const ties = await countGridTies(brokerId, grid);

  return {
    pool: split.pool,
    seller: split.seller,
    agent: split.agent,
    target: split.target,
    ties,
  };
}

export async function publishGridV2(
  brokerId: string,
  _actorId: string,
  gridId: string,
  input: { version: number }
) {
  const grid = await getCollection<GridVersionDoc>(
    COLLECTIONS.gridVersions
  ).findOne(tenantFilter<GridVersionDoc>(brokerId, { _id: gridId }));

  if (!grid) {
    throw new AppError(404, "GRID_NOT_FOUND", "Commission grid not found.");
  }
  if (Number(input.version) !== grid.version) {
    throw new AppError(
      409,
      "VERSION_CONFLICT",
      `Expected grid version ${grid.version}, received ${input.version}.`
    );
  }
  if (grid.state === "published") {
    throw new AppError(409, "ALREADY_PUBLISHED", "Grid is already published.");
  }

  const ties = await countGridTies(brokerId, grid);
  if (ties > 0) {
    throw new AppError(
      409,
      "GRID_PRIORITY_TIE",
      "An active published grid already exists with the same product, insurer, effective date, and priority."
    );
  }

  const nextVersion = grid.version + 1;
  await getCollection<GridVersionDoc>(COLLECTIONS.gridVersions).updateOne(
    tenantFilter<GridVersionDoc>(brokerId, { _id: gridId, version: grid.version }),
    {
      $set: {
        state: "published",
        version: nextVersion,
        updatedAt: new Date(),
      },
    }
  );

  return {
    id: gridId,
    version: nextVersion,
    state: "published" as const,
  };
}

export async function listGridsV2(brokerId: string) {
  const items = await getCollection<GridVersionDoc>(COLLECTIONS.gridVersions)
    .find(tenantFilter<GridVersionDoc>(brokerId))
    .sort({ priority: -1, createdAt: -1 })
    .limit(50)
    .toArray();

  return {
    items: items.map((g) => ({
      id: g._id,
      product: g.product,
      insurer: g.insurer,
      basis: g.basis,
      poolBps: g.poolBps,
      stepBps: g.stepBps,
      from: g.from,
      priority: g.priority,
      state: g.state,
      version: g.version,
      createdAt: g.createdAt,
    })),
    next: null,
  };
}

async function findMatchingGrid(
  brokerId: string,
  policy: PolicyDoc
): Promise<GridVersionDoc | null> {
  const candidates = await getCollection<GridVersionDoc>(
    COLLECTIONS.gridVersions
  )
    .find(
      tenantFilter<GridVersionDoc>(brokerId, {
        product: policy.product,
        state: "published",
        from: { $lte: policy.startDate },
      })
    )
    .sort({ priority: -1, from: -1 })
    .toArray();

  const targetInsurer = policy.insurer.trim().toLowerCase();
  const exact = candidates.find(
    (g) => g.insurer.trim().toLowerCase() === targetInsurer
  );
  if (exact) return exact;
  return candidates.find((g) => g.insurer.trim() === "*") ?? null;
}

export async function calculateCommissionForPolicy(
  brokerId: string,
  actorId: string,
  policy: PolicyDoc
): Promise<AllocationDoc> {
  const existing = await getCollection<AllocationDoc>(
    COLLECTIONS.allocations
  ).findOne(
    tenantFilter<AllocationDoc>(brokerId, {
      policyId: policy._id,
      state: { $ne: "reversed" },
    })
  );

  // Idempotent return if already posted for this policyVersion
  if (existing && existing.state === "posted" && existing.policyVersion === policy.version) {
    return existing;
  }

  const grid = await findMatchingGrid(brokerId, policy);
  const basisAmount = grid?.basis === "gross" ? policy.gross : policy.net;

  if (!grid) {
    if (existing && existing.state === "held") {
      return existing;
    }
    const heldDoc: AllocationDoc = withTenantMeta(brokerId, actorId, {
      _id: `co_${crypto.randomBytes(6).toString("hex")}`,
      policyId: policy._id,
      policyNumber: policy.number,
      policyVersion: policy.version,
      customerName: policy.customerName,
      insurer: policy.insurer,
      product: policy.product,
      sellerId: policy.ownerId,
      basisAmount,
      pool: 0,
      cash: 0,
      seller: 0,
      agent: 0,
      target: 0,
      state: "held" as const,
      holdReason: `No published commission grid for ${policy.insurer} (${policy.product}) effective on ${policy.startDate}.`,
    });
    await getCollection<AllocationDoc>(COLLECTIONS.allocations).insertOne(
      heldDoc
    );
    return heldDoc;
  }

  // Use 3 levels by default (RM + Agent + Sub-agent) unless single-level
  const split = computeSplit(basisAmount, grid.poolBps, grid.stepBps, 3);

  if (existing) {
    await getCollection<AllocationDoc>(COLLECTIONS.allocations).updateOne(
      tenantFilter<AllocationDoc>(brokerId, { _id: existing._id }),
      {
        $set: {
          policyVersion: policy.version,
          gridId: grid._id,
          gridVersion: grid.version,
          basisAmount,
          pool: split.pool,
          cash: split.cash,
          seller: split.seller,
          agent: split.agent,
          target: split.target,
          state: "posted",
          holdReason: undefined,
          updatedAt: new Date(),
        },
      }
    );
    return {
      ...existing,
      policyVersion: policy.version,
      gridId: grid._id,
      gridVersion: grid.version,
      basisAmount,
      ...split,
      state: "posted",
      holdReason: undefined,
    };
  }

  const postedDoc: AllocationDoc = withTenantMeta(brokerId, actorId, {
    _id: `co_${crypto.randomBytes(6).toString("hex")}`,
    policyId: policy._id,
    policyNumber: policy.number,
    policyVersion: policy.version,
    customerName: policy.customerName,
    insurer: policy.insurer,
    product: policy.product,
    sellerId: policy.ownerId,
    gridId: grid._id,
    gridVersion: grid.version,
    basisAmount,
    pool: split.pool,
    cash: split.cash,
    seller: split.seller,
    agent: split.agent,
    target: split.target,
    state: "posted" as const,
  });

  await getCollection<AllocationDoc>(COLLECTIONS.allocations).insertOne(
    postedDoc
  );
  return postedDoc;
}

export async function getPolicyCommissionV2(
  brokerId: string,
  actorId: string,
  policyId: string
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
      "Commission is calculated only after a policy is issued."
    );
  }

  const alloc = await calculateCommissionForPolicy(brokerId, actorId, policy);
  return {
    id: alloc._id,
    grid: alloc.gridId ?? null,
    cash: alloc.cash,
    target: alloc.target,
    seller: alloc.seller,
    agent: alloc.agent,
    pool: alloc.pool,
    state: alloc.state,
    holdReason: alloc.holdReason,
    policyVersion: alloc.policyVersion,
  };
}

export async function retryCommissionV2(
  brokerId: string,
  actorId: string,
  commissionId: string,
  input: { policyVersion?: number; reason?: string }
) {
  const alloc = await getCollection<AllocationDoc>(
    COLLECTIONS.allocations
  ).findOne(tenantFilter<AllocationDoc>(brokerId, { _id: commissionId }));

  if (!alloc) {
    throw new AppError(
      404,
      "COMMISSION_NOT_FOUND",
      "Commission record not found."
    );
  }
  if (alloc.state !== "held") {
    throw new AppError(
      409,
      "ONLY_HELD_ELIGIBLE",
      "Only held commission calculations qualify for retry."
    );
  }

  const policy = await getCollection<PolicyDoc>(COLLECTIONS.policies).findOne(
    tenantFilter<PolicyDoc>(brokerId, { _id: alloc.policyId })
  );
  if (!policy) {
    throw new AppError(404, "POLICY_NOT_FOUND", "Linked policy not found.");
  }
  if (
    input.policyVersion !== undefined &&
    Number(input.policyVersion) !== policy.version
  ) {
    throw new AppError(
      409,
      "VERSION_CONFLICT",
      `Policy is at version ${policy.version}, received ${input.policyVersion}.`
    );
  }

  const updated = await calculateCommissionForPolicy(brokerId, actorId, policy);
  return {
    state: updated.state === "posted" ? ("queued" as const) : ("held" as const),
    jobId: `j_${crypto.randomBytes(5).toString("hex")}`,
    allocationState: updated.state,
    holdReason: updated.holdReason,
  };
}

export async function cancelPolicyV2(
  brokerId: string,
  _actorId: string,
  policyId: string,
  input: { version: number; reason: string; documentId?: string }
) {
  const policy = await getCollection<PolicyDoc>(COLLECTIONS.policies).findOne(
    tenantFilter<PolicyDoc>(brokerId, { _id: policyId })
  );
  if (!policy) {
    throw new AppError(404, "POLICY_NOT_FOUND", "Policy not found.");
  }
  if (Number(input.version) !== policy.version) {
    throw new AppError(
      409,
      "VERSION_CONFLICT",
      `Expected policy version ${policy.version}, received ${input.version}.`
    );
  }
  const reason = (input.reason ?? "").trim();
  if (!reason) {
    throw new AppError(
      400,
      "REASON_REQUIRED",
      "A cancellation reason is required."
    );
  }

  const now = new Date();
  await getCollection<AllocationDoc>(COLLECTIONS.allocations).updateMany(
    tenantFilter<AllocationDoc>(brokerId, {
      policyId: policy._id,
      state: { $ne: "reversed" },
    }),
    {
      $set: {
        state: "reversed",
        reversedAt: now,
        reversalReason: reason,
        updatedAt: now,
      },
    }
  );

  return {
    state: "cancelling" as const,
    jobId: `j_${crypto.randomBytes(5).toString("hex")}`,
  };
}

export async function listCommissionsV2(brokerId: string, actorId: string) {
  // Ensure every issued policy has an allocation evaluated
  const issuedPolicies = await getCollection<PolicyDoc>(COLLECTIONS.policies)
    .find(tenantFilter<PolicyDoc>(brokerId, { state: "issued" }))
    .toArray();

  for (const pol of issuedPolicies) {
    await calculateCommissionForPolicy(brokerId, actorId, pol);
  }

  const items = await getCollection<AllocationDoc>(COLLECTIONS.allocations)
    .find(tenantFilter<AllocationDoc>(brokerId))
    .sort({ updatedAt: -1 })
    .limit(50)
    .toArray();

  return {
    items: items.map((a) => ({
      id: a._id,
      policyId: a.policyId,
      policyNumber: a.policyNumber,
      policyVersion: a.policyVersion,
      customerName: a.customerName,
      insurer: a.insurer,
      product: a.product,
      gridId: a.gridId,
      gridVersion: a.gridVersion,
      basisAmount: a.basisAmount,
      pool: a.pool,
      cash: a.cash,
      seller: a.seller,
      agent: a.agent,
      target: a.target,
      state: a.state,
      holdReason: a.holdReason,
      reversalReason: a.reversalReason,
      updatedAt: a.updatedAt,
    })),
    next: null,
  };
}

/** Legacy placeholder kept for `/api/commissions` */
export async function list(): Promise<unknown[]> {
  return [];
}
