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
    db
      .collection(COLLECTIONS.sessions)
      .createIndex(
        { tokenHash: 1 },
        { unique: true, name: "ux_sessions_token_hash" }
      ),
    db
      .collection(COLLECTIONS.sessions)
      .createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: "ttl_sessions_expires" }
      ),
    db
      .collection(COLLECTIONS.authChallenges)
      .createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: "ttl_auth_challenges_expires" }
      ),
    db
      .collection(COLLECTIONS.accessRequests)
      .createIndex(
        { brokerId: 1, email: 1, state: 1 },
        { name: "ix_access_requests_broker_email_state" }
      ),
    db
      .collection(COLLECTIONS.invites)
      .createIndex(
        { tokenHash: 1 },
        { unique: true, name: "ux_invites_token_hash" }
      ),
    db
      .collection(COLLECTIONS.orgTransfers)
      .createIndex(
        { brokerId: 1, state: 1, createdAt: -1 },
        { name: "ix_org_transfers_broker_state" }
      ),
    db
      .collection(COLLECTIONS.masters)
      .createIndex(
        { brokerId: 1, type: 1, active: 1 },
        { name: "ix_masters_broker_type_active" }
      ),
    db
      .collection(COLLECTIONS.targets)
      .createIndex(
        { brokerId: 1, memberId: 1, month: 1, product: 1 },
        { unique: true, name: "ux_targets_broker_member_month_product" }
      ),
    db
      .collection(COLLECTIONS.paymentLinks)
      .createIndex(
        { brokerId: 1, leadId: 1, state: 1 },
        { name: "ix_payment_links_broker_lead_state" }
      ),
    db
      .collection(COLLECTIONS.payments)
      .createIndex(
        { brokerId: 1, linkId: 1, createdAt: -1 },
        { name: "ix_payments_broker_link" }
      ),
    db
      .collection(COLLECTIONS.documents)
      .createIndex(
        { brokerId: 1, leadId: 1, createdAt: -1 },
        { name: "ix_documents_broker_lead" }
      ),
    db
      .collection(COLLECTIONS.documents)
      .createIndex(
        { brokerId: 1, sha256: 1 },
        { name: "ix_documents_broker_sha256" }
      ),
    db
      .collection(COLLECTIONS.extractionJobs)
      .createIndex(
        { brokerId: 1, documentId: 1, createdAt: -1 },
        { name: "ix_extraction_jobs_broker_doc" }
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
