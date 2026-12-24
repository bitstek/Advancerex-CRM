import { connectDatabase, disconnectDatabase } from "../db/client.js";
import { COLLECTIONS } from "../db/collections.js";
import { ensureIndexes } from "../db/indexes.js";
import { hashPassword } from "../shared/security/crypto.js";

/**
 * Idempotent Phase 3 seed script.
 * Seeds the pilot broker ("rex"), an admin user, and a sample RM user.
 *
 * Run with: npm.cmd run seed:phase3
 */
async function seed(): Promise<void> {
  const db = await connectDatabase();
  if (!db) {
    throw new Error("MONGODB_URI must be set in backend/.env before seeding.");
  }

  await ensureIndexes(db);

  const now = new Date();
  const brokerId = "broker_rex";

  await db.collection<Record<string, unknown>>(COLLECTIONS.brokers).updateOne(
    { _id: brokerId } as Record<string, unknown>,
    {
      $setOnInsert: {
        _id: brokerId,
        slug: "rex",
        name: "Rex Insurance Brokers",
        plan: "pilot",
        state: "active",
        treeVersion: 4,
        schemaVersion: 1,
        createdAt: now,
        updatedAt: now,
        createdBy: "seed",
      },
    },
    { upsert: true }
  );

  const defaultPassword = process.env.SEED_PASSWORD?.trim();
  if (!defaultPassword) {
    throw new Error(
      "SEED_PASSWORD environment variable is required to run seed:phase3."
    );
  }
  const passwordHash = hashPassword(defaultPassword);

  const customEmail = process.env.SEED_EMAIL?.trim().toLowerCase();
  const customName = process.env.SEED_NAME?.trim() || "Workspace Admin";

  const users = [
    {
      _id: "user_admin_rex",
      email: "admin@rexinsurance.in",
      name: "Vikram Mehta",
      roles: ["broker_admin"],
      accessScope: "Company",
    },
    {
      _id: "user_rm_rahul",
      email: "rahul@rexinsurance.in",
      name: "Rahul Sharma",
      roles: ["rm"],
      accessScope: "Team",
    },
    ...(customEmail
      ? [
          {
            _id: "user_custom_admin",
            email: customEmail,
            name: customName,
            roles: ["broker_admin"],
            accessScope: "Company",
          },
        ]
      : []),
  ];

  for (const u of users) {
    await db.collection<Record<string, unknown>>(COLLECTIONS.users).updateOne(
      { email: u.email },
      {
        $setOnInsert: {
          _id: u._id,
          email: u.email,
          name: u.name,
          passwordHash,
          state: "active",
          schemaVersion: 1,
          createdAt: now,
          updatedAt: now,
          createdBy: "seed",
        },
      },
      { upsert: true }
    );

    await db
      .collection<Record<string, unknown>>(COLLECTIONS.memberships)
      .updateOne(
        { brokerId, userId: u._id },
        {
          $setOnInsert: {
            _id: `mem_${u._id}`,
            brokerId,
            userId: u._id,
            roles: u.roles,
            accessScope: u.accessScope,
            state: "active",
            schemaVersion: 1,
            createdAt: now,
            updatedAt: now,
            createdBy: "seed",
          },
        },
        { upsert: true }
      );
  }

  console.log("[seed-phase3] Pilot broker 'rex' and users seeded:");
  console.log("  - admin@rexinsurance.in (broker_admin)");
  console.log("  - rahul@rexinsurance.in (rm)");
  if (customEmail) {
    console.log(`  - ${customEmail} (broker_admin)`);
  }
  console.log("  - Password: set from SEED_PASSWORD");

  await disconnectDatabase();
}

seed().catch(async (err) => {
  console.error("[seed-phase3] Failed:", err);
  await disconnectDatabase();
  process.exit(1);
});
