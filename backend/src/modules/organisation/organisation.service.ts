import crypto from "node:crypto";

import { COLLECTIONS } from "../../db/collections.js";
import { getCollection, tenantFilter, withTenantMeta } from "../../db/repository.js";
import { AppError } from "../../shared/http/http-error.js";

export type AccessScope = "Company" | "Branch" | "Team" | "Own";

export interface OrgNodeDoc {
  _id: string;
  brokerId: string;
  userId?: string;
  name: string;
  email: string;
  roleTitle: string;
  accessScope: AccessScope;
  parentId: string | null;
  ancestorIds: string[];
  treeVersion: number;
  openCases: number;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export interface OrgTransferDoc {
  _id: string;
  brokerId: string;
  nodeId: string;
  memberName: string;
  fromParent: string;
  toParentId: string;
  toParentName: string;
  effectiveDate: string;
  affectedCount: number;
  openCasesAction: "retain" | "reassign";
  state: "pending" | "approved" | "rejected";
  requestedBy: string;
  decidedBy?: string;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

function getDescendantIds(nodes: OrgNodeDoc[], rootId: string): Set<string> {
  const result = new Set<string>();
  const stack = [rootId];
  while (stack.length) {
    const current = stack.pop()!;
    for (const node of nodes) {
      if (node.parentId === current && !result.has(node._id)) {
        result.add(node._id);
        stack.push(node._id);
      }
    }
  }
  return result;
}

/**
 * Bootstraps a clean initial reporting tree from existing broker memberships
 * if the broker has no `orgNodes` yet.
 */
async function ensureInitialOrgNodes(
  brokerId: string,
  treeVersion: number
): Promise<OrgNodeDoc[]> {
  const orgCol = getCollection<OrgNodeDoc>(COLLECTIONS.orgNodes);
  const existing = await orgCol
    .find(tenantFilter<OrgNodeDoc>(brokerId))
    .sort({ createdAt: 1 })
    .toArray();

  const existingUserIds = new Set(
    existing.map((n) => n.userId).filter((id): id is string => Boolean(id))
  );

  const memberships = await getCollection<Record<string, unknown>>(
    COLLECTIONS.memberships
  )
    .find(tenantFilter(brokerId))
    .sort({ createdAt: 1 })
    .toArray();

  const missingMemberships = memberships.filter(
    (m) => !existingUserIds.has(String(m.userId))
  );

  if (missingMemberships.length === 0) {
    return existing;
  }

  const userIds = missingMemberships.map((m) => String(m.userId));
  const users = await getCollection<Record<string, unknown>>(COLLECTIONS.users)
    .find({ _id: { $in: userIds } } as Record<string, unknown>)
    .toArray();
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  const nodesToInsert: OrgNodeDoc[] = [];
  let rootNodeId: string | null =
    existing.find((n) => n.parentId === null)?._id ?? existing[0]?._id ?? null;

  for (const mem of missingMemberships) {
    const userId = String(mem.userId);
    const user = userMap.get(userId);
    const roles = (mem.roles as string[]) ?? [];
    const scope = (mem.accessScope as AccessScope) ?? "Own";
    const nodeId = `node_${userId}`;
    const isRoot = rootNodeId === null;
    if (isRoot) rootNodeId = nodeId;

    const roleTitleMap: Record<string, string> = {
      broker_admin: "Workspace Admin",
      rm: "RM",
      agent: "Agent",
      sub_agent: "Sub-agent",
      backend: "Backend / MIS",
      accounts: "Accounts",
    };

    nodesToInsert.push(
      withTenantMeta(brokerId, "system", {
        _id: nodeId,
        userId,
        name: String(user?.name ?? "Member"),
        email: String(user?.email ?? ""),
        roleTitle: roleTitleMap[roles[0] ?? "agent"] ?? "Member",
        accessScope: scope,
        parentId: isRoot ? null : rootNodeId,
        ancestorIds: isRoot || !rootNodeId ? [] : [rootNodeId],
        treeVersion,
        openCases: 0,
      })
    );
  }

  if (nodesToInsert.length > 0) {
    await orgCol.insertMany(nodesToInsert);
  }

  return [...existing, ...nodesToInsert];
}

export async function getOrgTreeV2(brokerId: string, treeVersion: number) {
  const nodes = await ensureInitialOrgNodes(brokerId, treeVersion);
  const transfers = await getCollection<OrgTransferDoc>(COLLECTIONS.orgTransfers)
    .find(tenantFilter<OrgTransferDoc>(brokerId))
    .sort({ createdAt: -1 })
    .limit(20)
    .toArray();

  return {
    version: treeVersion,
    nodes: nodes.map((n) => ({
      id: n._id,
      name: n.name,
      email: n.email,
      roleTitle: n.roleTitle,
      accessScope: n.accessScope,
      parentId: n.parentId,
      openCases: n.openCases,
    })),
    pendingTransfers: transfers.map((t) => ({
      id: t._id,
      nodeId: t.nodeId,
      memberName: t.memberName,
      fromParent: t.fromParent,
      toParentId: t.toParentId,
      toParentName: t.toParentName,
      effectiveDate: t.effectiveDate,
      affectedCount: t.affectedCount,
      openCasesAction: t.openCasesAction,
      state: t.state,
    })),
  };
}

export async function requestOrgTransferV2(
  brokerId: string,
  actorId: string,
  input: {
    nodeId: string;
    parentId: string;
    effectiveDate: string;
    openCasesAction?: "retain" | "reassign";
  }
) {
  const nodes = await getCollection<OrgNodeDoc>(COLLECTIONS.orgNodes)
    .find(tenantFilter<OrgNodeDoc>(brokerId))
    .toArray();

  const node = nodes.find((n) => n._id === input.nodeId);
  const newParent = nodes.find((n) => n._id === input.parentId);

  if (!node || !newParent) {
    throw new AppError(404, "NODE_NOT_FOUND", "Reporting node not found.");
  }
  if (node._id === newParent._id) {
    throw new AppError(409, "CYCLE_DETECTED", "A member cannot report to themselves.");
  }

  const descendants = getDescendantIds(nodes, node._id);
  if (descendants.has(newParent._id)) {
    throw new AppError(
      409,
      "CYCLE_DETECTED",
      "Cannot move a member under one of their own descendants."
    );
  }

  const currentParent = node.parentId
    ? nodes.find((n) => n._id === node.parentId)
    : undefined;

  const transferId = `tr_${crypto.randomBytes(6).toString("hex")}`;
  const transferDoc: OrgTransferDoc = withTenantMeta(brokerId, actorId, {
    _id: transferId,
    nodeId: node._id,
    memberName: node.name,
    fromParent: currentParent
      ? `${currentParent.name} (${currentParent.roleTitle})`
      : "Root",
    toParentId: newParent._id,
    toParentName: `${newParent.name} (${newParent.roleTitle})`,
    effectiveDate: input.effectiveDate || new Date().toISOString().slice(0, 10),
    affectedCount: descendants.size + 1,
    openCasesAction: input.openCasesAction === "reassign" ? "reassign" : "retain",
    state: "pending" as const,
    requestedBy: actorId,
  });

  await getCollection<OrgTransferDoc>(COLLECTIONS.orgTransfers).insertOne(
    transferDoc
  );

  return {
    id: transferId,
    nodeId: transferDoc.nodeId,
    memberName: transferDoc.memberName,
    fromParent: transferDoc.fromParent,
    toParentId: transferDoc.toParentId,
    toParentName: transferDoc.toParentName,
    effectiveDate: transferDoc.effectiveDate,
    affectedCount: transferDoc.affectedCount,
    openCasesAction: transferDoc.openCasesAction,
    state: transferDoc.state,
  };
}

export async function decideOrgTransferV2(
  brokerId: string,
  actorId: string,
  transferId: string,
  decision: "approve" | "reject"
) {
  const transfersCol = getCollection<OrgTransferDoc>(COLLECTIONS.orgTransfers);
  const transfer = await transfersCol.findOne(
    tenantFilter<OrgTransferDoc>(brokerId, { _id: transferId })
  );

  if (!transfer || transfer.state !== "pending") {
    throw new AppError(404, "TRANSFER_NOT_FOUND", "Pending transfer not found.");
  }

  if (decision === "reject") {
    await transfersCol.updateOne(
      tenantFilter<OrgTransferDoc>(brokerId, { _id: transferId }),
      {
        $set: {
          state: "rejected",
          decidedBy: actorId,
          updatedAt: new Date(),
        },
      }
    );
    return { id: transferId, state: "rejected" as const };
  }

  const orgCol = getCollection<OrgNodeDoc>(COLLECTIONS.orgNodes);
  const nodes = await orgCol
    .find(tenantFilter<OrgNodeDoc>(brokerId))
    .toArray();

  const targetNode = nodes.find((n) => n._id === transfer.nodeId);
  const nextParent = nodes.find((n) => n._id === transfer.toParentId);
  if (!targetNode || !nextParent) {
    throw new AppError(404, "NODE_NOT_FOUND", "Target or parent node no longer exists.");
  }

  const descendants = getDescendantIds(nodes, targetNode._id);
  if (targetNode._id === nextParent._id || descendants.has(nextParent._id)) {
    throw new AppError(409, "CYCLE_DETECTED", "Transfer would create a reporting cycle.");
  }

  const brokersCol = getCollection<{
    _id: string;
    treeVersion: number;
    updatedAt: Date;
  }>(COLLECTIONS.brokers);
  const updatedBroker = await brokersCol.findOneAndUpdate(
    { _id: brokerId },
    { $inc: { treeVersion: 1 }, $set: { updatedAt: new Date() } },
    { returnDocument: "after" }
  );

  const nextVersion = Number(updatedBroker?.treeVersion ?? 2);
  const newAncestors = [...(nextParent.ancestorIds ?? []), nextParent._id];

  await orgCol.updateOne(
    tenantFilter<OrgNodeDoc>(brokerId, { _id: targetNode._id }),
    {
      $set: {
        parentId: nextParent._id,
        ancestorIds: newAncestors,
        treeVersion: nextVersion,
        updatedAt: new Date(),
      },
    }
  );

  await transfersCol.updateOne(
    tenantFilter<OrgTransferDoc>(brokerId, { _id: transferId }),
    {
      $set: {
        state: "approved",
        decidedBy: actorId,
        updatedAt: new Date(),
      },
    }
  );

  return {
    id: transferId,
    treeVersion: nextVersion,
    state: "approved" as const,
  };
}

export async function listMastersV2(brokerId: string, type: string) {
  const docs = await getCollection<Record<string, unknown>>(COLLECTIONS.masters)
    .find(tenantFilter(brokerId, { type, active: true }))
    .toArray();

  return docs.map((d) => ({
    id: String(d._id),
    name: String(d.name),
    type: String(d.type),
  }));
}

export async function upsertTargetV2(
  brokerId: string,
  actorId: string,
  input: { memberId: string; month: string; product: string; amount: number }
) {
  if (!input.memberId || !input.month || !input.product) {
    throw new AppError(400, "INVALID_REQUEST", "memberId, month, and product are required.");
  }

  const amount = Math.max(0, Math.round(Number(input.amount)));
  const targetsCol = getCollection<{
    _id: string;
    brokerId: string;
    memberId: string;
    month: string;
    product: string;
    amount: number;
    version: number;
    schemaVersion: number;
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
  }>(COLLECTIONS.targets);
  const targetId = `tg_${crypto.randomBytes(6).toString("hex")}`;
  const now = new Date();

  const result = await targetsCol.findOneAndUpdate(
    tenantFilter(brokerId, {
      memberId: input.memberId,
      month: input.month,
      product: input.product,
    }),
    {
      $set: { amount, updatedAt: now },
      $inc: { version: 1 },
      $setOnInsert: {
        _id: targetId,
        brokerId,
        memberId: input.memberId,
        month: input.month,
        product: input.product,
        schemaVersion: 1,
        createdAt: now,
        createdBy: actorId,
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  return {
    id: String(result?._id ?? targetId),
    version: Number(result?.version ?? 1),
  };
}

/** Legacy placeholder kept for `/api/organisation` */
export async function listOrganisation(): Promise<unknown[]> {
  return [];
}
