import crypto from "node:crypto";

import { COLLECTIONS } from "../../db/collections.js";
import {
  getCollection,
  tenantFilter,
  withTenantMeta,
} from "../../db/repository.js";
import { AppError } from "../../shared/http/http-error.js";

export interface CustomerDoc {
  _id: string;
  brokerId: string;
  name: string;
  email: string;
  phone: string;
  city?: string;
  version: number;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, 2);
  return `${prefix}${"*".repeat(Math.max(2, local.length - 2))}@${domain}`;
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 4) return "****";
  return `${"*".repeat(digits.length - 4)}${digits.slice(-4)}`;
}

export async function createCustomerV2(
  brokerId: string,
  actorId: string,
  input: { name: string; email?: string; phone?: string; city?: string }
) {
  const name = input.name.trim();
  const email = (input.email ?? "").trim().toLowerCase();
  const phone = (input.phone ?? "").trim();
  const city = (input.city ?? "").trim();

  if (!name) {
    throw new AppError(400, "INVALID_NAME", "Customer name is required.");
  }
  if (!email && !phone) {
    throw new AppError(
      400,
      "CONTACT_REQUIRED",
      "Provide at least an email or phone number."
    );
  }

  const col = getCollection<CustomerDoc>(COLLECTIONS.customers);
  const orFilters: Record<string, unknown>[] = [];
  if (email) orFilters.push({ email });
  if (phone) orFilters.push({ phone });

  const possibleDuplicate =
    orFilters.length > 0
      ? await col.findOne(tenantFilter(brokerId, { $or: orFilters }))
      : null;

  const id = `c_${crypto.randomBytes(6).toString("hex")}`;
  const doc: CustomerDoc = withTenantMeta(brokerId, actorId, {
    _id: id,
    name,
    email,
    phone,
    ...(city ? { city } : {}),
    version: 1,
  });

  await col.insertOne(doc);

  return {
    id,
    name,
    maskedEmail: email ? maskEmail(email) : "",
    maskedPhone: phone ? maskPhone(phone) : "",
    city: city || undefined,
    version: 1,
    duplicateWarning: possibleDuplicate
      ? `Matches existing customer "${possibleDuplicate.name}" (${possibleDuplicate._id}).`
      : undefined,
  };
}

export async function listCustomersV2(
  brokerId: string,
  searchRaw: string,
  limitRaw: number
) {
  const limit = Math.min(100, Math.max(1, Number(limitRaw) || 20));
  const search = searchRaw.trim();

  const filter: Record<string, unknown> = { brokerId };
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { name: { $regex: escaped, $options: "i" } },
      { email: { $regex: escaped, $options: "i" } },
      { phone: { $regex: escaped, $options: "i" } },
    ];
  }

  const docs = await getCollection<CustomerDoc>(COLLECTIONS.customers)
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();

  return {
    items: docs.map((c) => ({
      id: c._id,
      name: c.name,
      maskedEmail: c.email ? maskEmail(c.email) : "",
      maskedPhone: c.phone ? maskPhone(c.phone) : "",
      city: c.city,
      version: c.version,
      createdAt: c.createdAt,
    })),
    next: null,
  };
}

/** Legacy placeholder kept for `/api/customers` */
export async function listCustomers(): Promise<unknown[]> {
  return [];
}
