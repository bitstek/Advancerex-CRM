import type { Collection, Document, Filter } from "mongodb";

import { getDb } from "./client.js";
import type { CollectionName } from "./collections.js";

export interface BrokerOwnedDoc extends Document {
  brokerId: string;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

/**
 * Returns a broker-scoped MongoDB filter. Prevents accidental cross-tenant reads.
 */
export function tenantFilter<T extends Document>(
  brokerId: string,
  extra: Filter<T> = {}
): Filter<T> {
  return {
    ...extra,
    brokerId,
  } as Filter<T>;
}

/**
 * Stamps standard V2 audit metadata onto a broker-owned document before insert.
 */
export function withTenantMeta<T extends object>(
  brokerId: string,
  actorId: string,
  doc: T,
  schemaVersion = 1
): T & BrokerOwnedDoc {
  const now = new Date();
  return {
    ...doc,
    brokerId,
    schemaVersion,
    createdAt: now,
    updatedAt: now,
    createdBy: actorId,
  };
}

export function getCollection<T extends Document>(name: CollectionName): Collection<T> {
  return getDb().collection<T>(name);
}
