import crypto from "node:crypto";

import { env } from "../../config/env.js";
import { COLLECTIONS } from "../../db/collections.js";
import { getCollection } from "../../db/repository.js";
import { AppError } from "../../shared/http/http-error.js";
import { sendInviteEmail } from "../../shared/mail/mailer.js";
import { generateOpaqueToken, sha256 } from "../../shared/security/crypto.js";

export type BrokerState = "active" | "invited" | "assigned" | "suspended";

export interface BrokerRecordDoc {
  _id: string;
  name: string;
  slug: string;
  plan: "Pilot" | "Starter" | "Growth";
  aiUnits: number;
  vehicleUnits: number;
  adminEmail: string;
  state: BrokerState;
  treeVersion: number;
  inviteExpires?: string;
  suspendedReason?: string;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

const RESERVED_SLUGS = new Set([
  "admin",
  "api",
  "www",
  "app",
  "portal",
  "mail",
  "localhost",
]);

function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function listBrokersV2() {
  const docs = await getCollection<BrokerRecordDoc>(COLLECTIONS.brokers)
    .find({})
    .sort({ createdAt: -1 })
    .toArray();

  return docs.map((b) => ({
    id: b._id,
    name: b.name,
    slug: b.slug,
    plan: b.plan ?? "Pilot",
    aiUnits: b.aiUnits ?? 0,
    vehicleUnits: b.vehicleUnits ?? 0,
    adminEmail: b.adminEmail ?? "",
    status: b.state,
    inviteExpires: b.inviteExpires,
    suspendedReason: b.suspendedReason,
  }));
}

export async function createBrokerV2(
  actorId: string,
  input: {
    name: string;
    slug: string;
    plan?: string;
    aiUnits?: number;
    vehicleUnits?: number;
    adminEmail: string;
  }
) {
  const name = input.name.trim();
  const slug = normalizeSlug(input.slug || input.name);
  const adminEmail = input.adminEmail.trim().toLowerCase();

  if (!name) {
    throw new AppError(400, "INVALID_NAME", "Broker name is required.");
  }
  if (!slug || slug.length < 3) {
    throw new AppError(
      400,
      "INVALID_SLUG",
      "Subdomain slug must be at least 3 characters."
    );
  }
  if (RESERVED_SLUGS.has(slug)) {
    throw new AppError(
      409,
      "RESERVED_SLUG",
      `"${slug}" is a reserved platform subdomain.`
    );
  }
  if (!adminEmail || !adminEmail.includes("@")) {
    throw new AppError(400, "INVALID_EMAIL", "Valid admin email is required.");
  }

  const brokers = getCollection<BrokerRecordDoc>(COLLECTIONS.brokers);
  const existing = await brokers.findOne({ slug });
  if (existing) {
    throw new AppError(
      409,
      "DUPLICATE_SLUG",
      `Subdomain "${slug}.advancerex.com" is already assigned.`
    );
  }

  const now = new Date();
  const brokerId = `broker_${slug}_${crypto.randomBytes(4).toString("hex")}`;
  const plan =
    input.plan === "Starter" || input.plan === "Growth" ? input.plan : "Pilot";
  const aiUnits = Math.max(0, Number(input.aiUnits ?? 100));
  const vehicleUnits = Math.max(0, Number(input.vehicleUnits ?? 25));
  const inviteExpiresDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const inviteExpires = inviteExpiresDate.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  await brokers.insertOne({
    _id: brokerId,
    name,
    slug,
    plan,
    aiUnits,
    vehicleUnits,
    adminEmail,
    state: "invited",
    treeVersion: 1,
    inviteExpires,
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    createdBy: actorId,
  });

  const inviteToken = generateOpaqueToken(24);
  const inviteId = `inv_${crypto.randomBytes(8).toString("hex")}`;
  await getCollection<{ _id: string } & Record<string, unknown>>(
    COLLECTIONS.invites
  ).insertOne({
    _id: inviteId,
    brokerId,
    email: adminEmail,
    roles: ["broker_admin"],
    accessScope: "Company",
    tokenHash: sha256(inviteToken),
    consumedAt: null,
    expiresAt: inviteExpiresDate,
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    createdBy: actorId,
  });

  const activateUrl = `${env.appBaseUrl}/activate?token=${inviteToken}`;
  await sendInviteEmail({
    to: adminEmail,
    brokerName: name,
    activateUrl,
    roleLabel: "Broker Super Admin",
  });

  const devInviteUrl =
    env.nodeEnv !== "production" ? activateUrl : undefined;

  return {
    id: brokerId,
    name,
    slug,
    plan,
    aiUnits,
    vehicleUnits,
    adminEmail,
    status: "invited" as const,
    inviteExpires,
    inviteId,
    ...(devInviteUrl ? { devInviteUrl } : {}),
  };
}

export async function updateBrokerStateV2(
  brokerId: string,
  input: { state: "active" | "suspended"; reason?: string }
) {
  const brokers = getCollection<BrokerRecordDoc>(COLLECTIONS.brokers);
  const existing = await brokers.findOne({ _id: brokerId });
  if (!existing) {
    throw new AppError(404, "BROKER_NOT_FOUND", "Broker workspace not found.");
  }

  if (input.state === "suspended") {
    const reason = input.reason?.trim();
    if (!reason) {
      throw new AppError(
        400,
        "REASON_REQUIRED",
        "Suspension requires an audit reason."
      );
    }

    await brokers.updateOne(
      { _id: brokerId },
      {
        $set: {
          state: "suspended",
          suspendedReason: reason,
          updatedAt: new Date(),
        },
      }
    );

    // Revoke all active sessions for the suspended broker
    await getCollection<Record<string, unknown>>(COLLECTIONS.sessions).updateMany(
      { brokerId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    return { id: brokerId, status: "suspended" as const, suspendedReason: reason };
  }

  await brokers.updateOne(
    { _id: brokerId },
    {
      $set: { state: "active", updatedAt: new Date() },
      $unset: { suspendedReason: "" },
    }
  );

  return { id: brokerId, status: "active" as const };
}

/** Legacy placeholder kept for `/api/brokers` */
export async function listBrokers(): Promise<unknown[]> {
  return [];
}
