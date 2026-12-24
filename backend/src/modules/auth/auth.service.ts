import crypto from "node:crypto";

import { env } from "../../config/env.js";
import { COLLECTIONS } from "../../db/collections.js";
import { getCollection, withTenantMeta } from "../../db/repository.js";
import { AppError } from "../../shared/http/http-error.js";
import {
  generateOpaqueToken,
  generateOtpCode,
  safeEqualHex,
  sha256,
  verifyPassword,
} from "../../shared/security/crypto.js";
import type { BrokerContext } from "../../types/express.d.js";

interface UserDoc {
  _id: string;
  email: string;
  name: string;
  passwordHash: string;
  state: "active" | "suspended";
}

interface MembershipDoc {
  _id: string;
  brokerId: string;
  userId: string;
  roles: string[];
  accessScope: "Company" | "Branch" | "Team" | "Own";
  state: "active" | "invited" | "suspended";
}

interface ChallengeDoc {
  _id: string;
  brokerId: string;
  userId: string;
  email: string;
  codeHash: string;
  attempts: number;
  consumedAt?: Date | null;
  expiresAt: Date;
  createdAt: Date;
}

interface SessionDoc {
  _id: string;
  tokenHash: string;
  userId: string;
  brokerId: string;
  csrfToken: string;
  expiresAt: Date;
  revokedAt?: Date | null;
  createdAt: Date;
}

interface AccessRequestDoc {
  _id: string;
  brokerId: string;
  email: string;
  role: string;
  state: "received";
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export async function loginWithPassword(
  broker: BrokerContext,
  emailRaw: string,
  password: string
): Promise<{ challengeId: string; expiresIn: number }> {
  const email = emailRaw.trim().toLowerCase();
  if (!email || !password) {
    throw new AppError(400, "INVALID_REQUEST", "Email and password are required.");
  }

  const user = await getCollection<UserDoc>(COLLECTIONS.users).findOne({ email });
  if (!user || user.state !== "active" || !verifyPassword(password, user.passwordHash)) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }

  const membership = await getCollection<MembershipDoc>(
    COLLECTIONS.memberships
  ).findOne({
    brokerId: broker.id,
    userId: user._id,
    state: "active",
  });

  if (!membership) {
    // Return generic error to avoid leaking cross-broker membership existence
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }

  const challengeId = `ch_${crypto.randomBytes(12).toString("hex")}`;
  const otpCode = generateOtpCode();
  const expiresIn = env.mfaChallengeTtlSeconds;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + expiresIn * 1000);

  await getCollection<ChallengeDoc>(COLLECTIONS.authChallenges).insertOne({
    _id: challengeId,
    brokerId: broker.id,
    userId: user._id,
    email: user.email,
    codeHash: sha256(otpCode),
    attempts: 0,
    consumedAt: null,
    expiresAt,
    createdAt: now,
  });

  if (env.nodeEnv !== "production") {
    console.log(
      `[advancerex-auth] DEV MFA code for ${user.email} (${challengeId}): ${otpCode}`
    );
  }

  return { challengeId, expiresIn };
}

export async function verifyMfaChallenge(
  broker: BrokerContext,
  challengeId: string,
  codeRaw: string
): Promise<{
  sessionToken: string;
  cookieMaxAgeMs: number;
  response: {
    userId: string;
    name: string;
    email: string;
    roles: string[];
    accessScope: string;
    home: string;
    csrf: string;
  };
}> {
  const code = codeRaw.trim();
  if (!challengeId || !/^\d{6}$/.test(code)) {
    throw new AppError(
      400,
      "INVALID_REQUEST",
      "A valid challengeId and 6-digit code are required."
    );
  }

  const challenges = getCollection<ChallengeDoc>(COLLECTIONS.authChallenges);
  const challenge = await challenges.findOne({
    _id: challengeId,
    brokerId: broker.id,
  });

  if (
    !challenge ||
    challenge.consumedAt ||
    challenge.expiresAt.getTime() <= Date.now()
  ) {
    throw new AppError(
      401,
      "CHALLENGE_EXPIRED",
      "Verification challenge is invalid or expired."
    );
  }

  if (challenge.attempts >= 5) {
    throw new AppError(
      429,
      "TOO_MANY_ATTEMPTS",
      "Too many invalid codes. Sign in again to get a new challenge."
    );
  }

  const valid = safeEqualHex(sha256(code), challenge.codeHash);
  if (!valid) {
    await challenges.updateOne(
      { _id: challengeId },
      { $inc: { attempts: 1 } }
    );
    throw new AppError(401, "INVALID_MFA_CODE", "Incorrect verification code.");
  }

  // Consume challenge atomically (single use)
  const consumeResult = await challenges.updateOne(
    { _id: challengeId, consumedAt: null },
    { $set: { consumedAt: new Date() } }
  );
  if (consumeResult.modifiedCount !== 1) {
    throw new AppError(
      401,
      "CHALLENGE_CONSUMED",
      "This verification code has already been used."
    );
  }

  const [user, membership] = await Promise.all([
    getCollection<UserDoc>(COLLECTIONS.users).findOne({ _id: challenge.userId }),
    getCollection<MembershipDoc>(COLLECTIONS.memberships).findOne({
      brokerId: broker.id,
      userId: challenge.userId,
      state: "active",
    }),
  ]);

  if (!user || user.state !== "active" || !membership) {
    throw new AppError(403, "MEMBERSHIP_INACTIVE", "Access is no longer active.");
  }

  const sessionToken = generateOpaqueToken(32);
  const csrfToken = generateOpaqueToken(24);
  const sessionId = `ses_${crypto.randomBytes(12).toString("hex")}`;
  const cookieMaxAgeMs = env.sessionTtlHours * 60 * 60 * 1000;
  const now = new Date();

  await getCollection<SessionDoc>(COLLECTIONS.sessions).insertOne({
    _id: sessionId,
    tokenHash: sha256(sessionToken),
    userId: user._id,
    brokerId: broker.id,
    csrfToken,
    expiresAt: new Date(now.getTime() + cookieMaxAgeMs),
    revokedAt: null,
    createdAt: now,
  });

  return {
    sessionToken,
    cookieMaxAgeMs,
    response: {
      userId: user._id,
      name: user.name,
      email: user.email,
      roles: membership.roles,
      accessScope: membership.accessScope,
      home: "/dashboard",
      csrf: csrfToken,
    },
  };
}

export async function revokeSession(sessionId: string): Promise<void> {
  await getCollection<SessionDoc>(COLLECTIONS.sessions).updateOne(
    { _id: sessionId },
    { $set: { revokedAt: new Date() } }
  );
}

export async function recordAccessRequest(
  broker: BrokerContext,
  emailRaw: string,
  roleRaw: string
): Promise<{ state: "received" }> {
  const email = emailRaw.trim().toLowerCase();
  const role = roleRaw.trim().toLowerCase();

  if (!email || !email.includes("@")) {
    throw new AppError(400, "INVALID_EMAIL", "Provide a valid work email.");
  }

  const doc = withTenantMeta(broker.id, "anonymous", {
    _id: `ar_${crypto.randomBytes(10).toString("hex")}`,
    email,
    role: role || "agent",
    state: "received" as const,
  });

  await getCollection<AccessRequestDoc>(COLLECTIONS.accessRequests).insertOne(doc);
  return { state: "received" };
}

/** Legacy placeholder kept for `/api/auth` compatibility */
export async function listAuth(): Promise<unknown[]> {
  return [];
}
