import { connectDatabase, disconnectDatabase } from "../db/client.js";
import { COLLECTIONS } from "../db/collections.js";
import { ensureIndexes } from "../db/indexes.js";
import { hashPassword } from "../shared/security/crypto.js";

/**
 * Wipes all Phase 3–5 test data in MongoDB and seeds a completely clean
 * Day-0 workspace with ONLY the pilot broker ("rex") and ONE admin user.
 *
 * Run with:
 *   $env:SEED_EMAIL="akhileshyeri@gmail.com"
 *   $env:SEED_NAME="Akhilesh"
 *   $env:SEED_PASSWORD="YourPassword"
 *   npm.cmd run reset:clean
 */
async function resetClean(): Promise<void> {
  const email = process.env.SEED_EMAIL?.trim().toLowerCase();
  const name = process.env.SEED_NAME?.trim() || "Akhilesh";
  const password = process.env.SEED_PASSWORD?.trim();

  if (!email || !password) {
    throw new Error(
      "SEED_EMAIL and SEED_PASSWORD environment variables are required."
    );
  }

  const db = await connectDatabase();
  if (!db) {
    throw new Error("MONGODB_URI must be set in backend/.env.");
  }

  const collectionsToClear = [
    COLLECTIONS.brokers,
    COLLECTIONS.users,
    COLLECTIONS.memberships,
    COLLECTIONS.orgNodes,
    COLLECTIONS.orgTransfers,
    COLLECTIONS.invites,
    COLLECTIONS.accessRequests,
    COLLECTIONS.sessions,
    COLLECTIONS.authChallenges,
    COLLECTIONS.customers,
    COLLECTIONS.leads,
    COLLECTIONS.activities,
    COLLECTIONS.quotations,
  ];

  for (const name of collectionsToClear) {
    await db.collection(name).deleteMany({});
  }

  await ensureIndexes(db);

  const now = new Date();
  const brokerId = "broker_rex";
  const userId = "user_admin_primary";

  await db.collection<{ _id: string } & Record<string, unknown>>(
    COLLECTIONS.brokers
  ).insertOne({
    _id: brokerId,
    slug: "rex",
    name: "Rex Insurance Brokers",
    plan: "Pilot",
    aiUnits: 100,
    vehicleUnits: 25,
    adminEmail: email,
    state: "active",
    treeVersion: 1,
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    createdBy: "reset_clean",
  });

  await db.collection<{ _id: string } & Record<string, unknown>>(
    COLLECTIONS.users
  ).insertOne({
    _id: userId,
    email,
    name,
    passwordHash: hashPassword(password),
    state: "active",
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    createdBy: "reset_clean",
  });

  await db.collection<{ _id: string } & Record<string, unknown>>(
    COLLECTIONS.memberships
  ).insertOne({
    _id: `mem_${userId}`,
    brokerId,
    userId,
    roles: ["broker_admin"],
    accessScope: "Company",
    state: "active",
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    createdBy: "reset_clean",
  });

  console.log("[reset-clean] All old test data deleted.");
  console.log(`[reset-clean] Seeded clean broker 'rex' with ONLY admin: ${email}`);

  await disconnectDatabase();
}

resetClean().catch(async (err) => {
  console.error("[reset-clean] Failed:", err);
  await disconnectDatabase();
  process.exit(1);
});
