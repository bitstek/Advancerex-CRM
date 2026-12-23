import type { Db } from "mongodb";

import { COLLECTIONS } from "./collections.js";

/**
 * Creates foundational tenant-scoped indexes for Phase 2 (Section 04).
 * Safe to run repeatedly on startup.
 */
export async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    // Platform
    db
      .collection(COLLECTIONS.brokers)
      .createIndex({ slug: 1 }, { unique: true, name: "ux_brokers_slug" }),
    db
      .collection(COLLECTIONS.servicePrices)
      .createIndex(
        { brokerId: 1, service: 1, startDate: -1 },
        { name: "ix_service_prices_broker_service_start" }
      ),

    // Identity & Organisation
    db
      .collection(COLLECTIONS.users)
      .createIndex({ email: 1 }, { unique: true, name: "ux_users_email" }),
    db
      .collection(COLLECTIONS.memberships)
      .createIndex(
        { brokerId: 1, userId: 1 },
        { unique: true, name: "ux_memberships_broker_user" }
      ),
    db
      .collection(COLLECTIONS.orgNodes)
      .createIndex(
        { brokerId: 1, treeVersion: 1, ancestorIds: 1 },
        { name: "ix_org_nodes_broker_tree_ancestors" }
      ),

    // Sales
    db
      .collection(COLLECTIONS.leads)
      .createIndex(
        { brokerId: 1, ownerId: 1, stage: 1, nextActionAt: 1 },
        { name: "ix_leads_broker_owner_stage_next" }
      ),
    db
      .collection(COLLECTIONS.quotations)
      .createIndex(
        { brokerId: 1, leadId: 1, revision: 1 },
        { unique: true, name: "ux_quotations_broker_lead_rev" }
      ),

    // Issuance
    db
      .collection(COLLECTIONS.policies)
      .createIndex(
        { brokerId: 1, issuerId: 1, normalizedNumber: 1 },
        {
          unique: true,
          partialFilterExpression: {
            state: "issued",
            normalizedNumber: { $type: "string" },
          },
          name: "ux_policies_broker_issuer_number_issued",
        }
      ),
    db
      .collection(COLLECTIONS.policies)
      .createIndex(
        { brokerId: 1, expiryDate: 1, ownerId: 1 },
        { name: "ix_policies_broker_expiry_owner" }
      ),

    // Servicing
    db
      .collection(COLLECTIONS.renewals)
      .createIndex(
        { brokerId: 1, policyId: 1, cycle: 1 },
        { unique: true, name: "ux_renewals_broker_policy_cycle" }
      ),

    // Reliability
    db
      .collection(COLLECTIONS.outbox)
      .createIndex(
        { state: 1, nextAttemptAt: 1 },
        { name: "ix_outbox_state_next_attempt" }
      ),
    db
      .collection(COLLECTIONS.inbox)
      .createIndex(
        { consumer: 1, eventId: 1 },
        { unique: true, name: "ux_inbox_consumer_event" }
      ),
  ]);
}
