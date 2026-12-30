import crypto from "node:crypto";

import { env } from "../../config/env.js";
import { COLLECTIONS } from "../../db/collections.js";
import { getCollection, tenantFilter, withTenantMeta } from "../../db/repository.js";
import { AppError } from "../../shared/http/http-error.js";
import { sendInviteEmail } from "../../shared/mail/mailer.js";
import { generateOpaqueToken, sha256 } from "../../shared/security/crypto.js";

interface UserDoc {
  _id: string;
  email: string;
  name: string;
  state: "active" | "invited" | "suspended";
}

interface MembershipDoc {
  _id: string;
  brokerId: string;
  userId: string;
  roles: string[];
  accessScope: "Company" | "Branch" | "Team" | "Own";
  state: "active" | "invited" | "suspended";
  createdAt: Date;
}

interface AccessRequestDoc {
  _id: string;
  brokerId: string;
  email: string;
  role: string;
  state: "received" | "approved" | "rejected";
  createdAt: Date;
}

const ROLE_LABELS: Record<string, string> = {
  broker_admin: "Broker Super Admin",
  rm: "Relationship Manager",
  agent: "Agent / POSP",
  sub_agent: "Sub-agent",
  backend: "Backend / MIS",
  accounts: "Accounts",
};

function deriveNameFromEmail(email: string): string {
  const local = email.split("@")[0] ?? "Member";
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
}

export async function listMembershipsV2(brokerId: string) {
  const memberships = await getCollection<MembershipDoc>(COLLECTIONS.memberships)
    .find(tenantFilter<MembershipDoc>(brokerId))
    .sort({ createdAt: -1 })
    .toArray();

  const userIds = memberships.map((m) => m.userId);
  const users = userIds.length
    ? await getCollection<UserDoc>(COLLECTIONS.users)
      .find({ _id: { $in: userIds } })
      .toArray()
    : [];

  const userMap = new Map(users.map((u) => [u._id, u]));

  return memberships.map((m) => {
    const user = userMap.get(m.userId);
    const roleCode = m.roles[0] ?? "agent";
    return {
      id: m._id,
      userId: m.userId,
      name: user?.name ?? deriveNameFromEmail(user?.email ?? m.userId),
      email: user?.email ?? "",
      roleCode,
      role: ROLE_LABELS[roleCode] ?? roleCode,
      scope: m.accessScope,
      mfa: m.state === "active" ? ("enabled" as const) : ("pending" as const),
      state: m.state === "active" ? ("active" as const) : ("invited" as const),
      lastActive: m.state === "active" ? "Active" : "Invite sent",
    };
  });
}

export async function inviteMemberV2(
  brokerId: string,
  actorId: string,
  input: {
    email: string;
    role: string;
    scope: "Company" | "Branch" | "Team" | "Own";
    parentId?: string;
  }
) {
  const email = input.email.trim().toLowerCase();
  const role = input.role.trim().toLowerCase() || "agent";
  const scope = input.scope || "Own";

  if (!email || !email.includes("@")) {
    throw new AppError(400, "INVALID_EMAIL", "Enter a valid work email.");
  }

  const usersCol = getCollection<UserDoc & Record<string, unknown>>(
    COLLECTIONS.users
  );
  const membershipsCol = getCollection<MembershipDoc & Record<string, unknown>>(
    COLLECTIONS.memberships
  );

  let user = await usersCol.findOne({ email });
  const now = new Date();

  if (!user) {
    const newUserId = `user_${crypto.randomBytes(6).toString("hex")}`;
    const newUser = {
      _id: newUserId,
      email,
      name: deriveNameFromEmail(email),
      passwordHash: "",
      state: "invited" as const,
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      createdBy: actorId,
    };
    await usersCol.insertOne(newUser);
    user = newUser;
  }

  const existingMembership = await membershipsCol.findOne(
    tenantFilter(brokerId, { userId: user._id })
  );
  if (existingMembership) {
    throw new AppError(
      409,
      "MEMBERSHIP_EXISTS",
      `${email} already has a membership in this workspace.`
    );
  }

  const membershipId = `mem_${crypto.randomBytes(6).toString("hex")}`;
  await membershipsCol.insertOne(
    withTenantMeta(brokerId, actorId, {
      _id: membershipId,
      userId: user._id,
      roles: [role],
      accessScope: scope,
      state: "invited" as const,
    })
  );

  const inviteToken = generateOpaqueToken(24);
  const inviteId = `inv_${crypto.randomBytes(8).toString("hex")}`;
  await getCollection<{ _id: string } & Record<string, unknown>>(
    COLLECTIONS.invites
  ).insertOne(
    withTenantMeta(brokerId, actorId, {
      _id: inviteId,
      userId: user._id,
      email,
      roles: [role],
      accessScope: scope,
      parentId: input.parentId ?? null,
      tokenHash: sha256(inviteToken),
      consumedAt: null,
      expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
    })
  );

  const activateUrl = `${env.appBaseUrl}/activate?token=${inviteToken}`;
  await sendInviteEmail({
    to: email,
    brokerName: "Advancerex Workspace",
    activateUrl,
    roleLabel: ROLE_LABELS[role] ?? role,
  });

  const devInviteUrl =
    env.nodeEnv !== "production" ? activateUrl : undefined;

  return {
    id: membershipId,
    userId: user._id,
    name: user.name,
    email,
    roleCode: role,
    role: ROLE_LABELS[role] ?? role,
    scope,
    mfa: "pending" as const,
    state: "invited" as const,
    lastActive: "Invite sent",
    inviteId,
    ...(devInviteUrl ? { devInviteUrl } : {}),
  };
}

export async function listAccessRequestsV2(brokerId: string) {
  const docs = await getCollection<AccessRequestDoc>(COLLECTIONS.accessRequests)
    .find(tenantFilter<AccessRequestDoc>(brokerId, { state: "received" }))
    .sort({ createdAt: -1 })
    .toArray();

  return docs.map((d) => ({
    id: d._id,
    email: d.email,
    role: d.role,
    state: d.state,
    createdAt: d.createdAt,
  }));
}

export async function decideAccessRequestV2(
  brokerId: string,
  actorId: string,
  requestId: string,
  input: { decision: "approve" | "reject"; role?: string; parentId?: string }
) {
  const col = getCollection<AccessRequestDoc & Record<string, unknown>>(
    COLLECTIONS.accessRequests
  );
  const reqDoc = await col.findOne(
    tenantFilter(brokerId, { _id: requestId })
  );

  if (!reqDoc || reqDoc.state !== "received") {
    throw new AppError(
      404,
      "REQUEST_NOT_FOUND",
      "Pending access request not found."
    );
  }

  if (input.decision === "reject") {
    await col.updateOne(
      tenantFilter(brokerId, { _id: requestId }),
      { $set: { state: "rejected", updatedAt: new Date() } }
    );
    return { id: requestId, state: "rejected" as const };
  }

  const invited = await inviteMemberV2(brokerId, actorId, {
    email: reqDoc.email,
    role: input.role ?? reqDoc.role,
    scope: "Own",
    parentId: input.parentId,
  });

  await col.updateOne(
    tenantFilter(brokerId, { _id: requestId }),
    { $set: { state: "approved", updatedAt: new Date() } }
  );

  return {
    id: requestId,
    state: "invited" as const,
    inviteId: invited.inviteId,
    membership: invited,
  };
}

/** Legacy placeholder kept for `/api/users` */
export async function listUsers(): Promise<unknown[]> {
  return [];
}
