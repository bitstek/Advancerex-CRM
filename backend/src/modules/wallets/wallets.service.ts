import crypto from "node:crypto";

import { COLLECTIONS } from "../../db/collections.js";
import {
  getCollection,
  tenantFilter,
  withTenantMeta,
} from "../../db/repository.js";
import { AppError } from "../../shared/http/http-error.js";

export type CreditKind = "vehicle" | "ai";

export interface WalletDoc {
  _id: string;
  brokerId: string;
  vehicleBalance: number;
  vehicleReserved: number;
  aiBalance: number;
  aiReserved: number;
  perUserDailyCap: number;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export interface PurchaseDoc {
  _id: string;
  brokerId: string;
  kind: CreditKind;
  units: number;
  amountInr: number;
  reference: string;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export interface UsageEventDoc {
  _id: string;
  brokerId: string;
  kind: CreditKind;
  action: string;
  units: number;
  status: "reserved" | "consumed" | "released" | "cached";
  reference: string;
  actorId: string;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export interface CachedVehicleDoc {
  _id: string;
  brokerId: string;
  registration: string;
  rto: string;
  make: string;
  model: string;
  fuel: string;
  year: number;
  vehicleClass: string;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

async function ensureWallet(
  brokerId: string,
  actorId: string
): Promise<WalletDoc> {
  const existing = await getCollection<WalletDoc>(COLLECTIONS.wallets).findOne(
    tenantFilter<WalletDoc>(brokerId)
  );
  if (existing) return existing;

  const broker = await getCollection<{
    _id: string;
    vehicleUnits?: number;
    aiUnits?: number;
  }>(COLLECTIONS.brokers).findOne({ _id: brokerId });

  const doc: WalletDoc = withTenantMeta(brokerId, actorId, {
    _id: `w_${crypto.randomBytes(6).toString("hex")}`,
    vehicleBalance: broker?.vehicleUnits ?? 25,
    vehicleReserved: 0,
    aiBalance: broker?.aiUnits ?? 25,
    aiReserved: 0,
    perUserDailyCap: 50,
  });

  await getCollection<WalletDoc>(COLLECTIONS.wallets).insertOne(doc);
  return doc;
}

async function checkDailyCap(
  brokerId: string,
  actorId: string,
  cap: number,
  units: number
) {
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const todayEvents = await getCollection<UsageEventDoc>(
    COLLECTIONS.usageEvents
  )
    .find(
      tenantFilter<UsageEventDoc>(brokerId, {
        actorId,
        status: "consumed",
        createdAt: { $gte: startOfDay },
      })
    )
    .toArray();

  const usedToday = todayEvents.reduce((sum, e) => sum + e.units, 0);
  if (usedToday + units > cap) {
    throw new AppError(
      429,
      "DAILY_USAGE_CAP_REACHED",
      `Daily per-user usage limit (${cap} units) reached (${usedToday} used today).`
    );
  }
}

export async function reserveCreditsAtomically(
  brokerId: string,
  actorId: string,
  kind: CreditKind,
  units: number
) {
  const wallet = await ensureWallet(brokerId, actorId);
  await checkDailyCap(brokerId, actorId, wallet.perUserDailyCap, units);

  const balField = kind === "vehicle" ? "vehicleBalance" : "aiBalance";
  const resField = kind === "vehicle" ? "vehicleReserved" : "aiReserved";

  const updated = await getCollection<WalletDoc>(
    COLLECTIONS.wallets
  ).findOneAndUpdate(
    tenantFilter<WalletDoc>(brokerId, {
      [balField]: { $gte: units },
    }),
    {
      $inc: {
        [balField]: -units,
        [resField]: units,
      },
      $set: { updatedAt: new Date() },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(
      402,
      "INSUFFICIENT_CREDITS",
      `Insufficient ${kind.toUpperCase()} credits. Top up your wallet to continue.`
    );
  }

  return updated;
}

export async function settleReservedCredits(
  brokerId: string,
  actorId: string,
  kind: CreditKind,
  units: number,
  outcome: "consumed" | "released",
  action: string,
  reference: string
) {
  const balField = kind === "vehicle" ? "vehicleBalance" : "aiBalance";
  const resField = kind === "vehicle" ? "vehicleReserved" : "aiReserved";

  const inc: Record<string, number> = {
    [resField]: -units,
  };
  if (outcome === "released") {
    inc[balField] = units;
  }

  await getCollection<WalletDoc>(COLLECTIONS.wallets).updateOne(
    tenantFilter<WalletDoc>(brokerId),
    {
      $inc: inc,
      $set: { updatedAt: new Date() },
    }
  );

  const ev: UsageEventDoc = withTenantMeta(brokerId, actorId, {
    _id: `ue_${crypto.randomBytes(6).toString("hex")}`,
    kind,
    action,
    units,
    status: outcome,
    reference,
    actorId,
  });
  await getCollection<UsageEventDoc>(COLLECTIONS.usageEvents).insertOne(ev);
}

export async function getWalletOverviewV2(brokerId: string, actorId: string) {
  const wallet = await ensureWallet(brokerId, actorId);
  const [purchases, usageEvents, vehicles] = await Promise.all([
    getCollection<PurchaseDoc>(COLLECTIONS.purchases)
      .find(tenantFilter<PurchaseDoc>(brokerId))
      .sort({ createdAt: -1 })
      .limit(25)
      .toArray(),
    getCollection<UsageEventDoc>(COLLECTIONS.usageEvents)
      .find(tenantFilter<UsageEventDoc>(brokerId))
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray(),
    getCollection<CachedVehicleDoc>(COLLECTIONS.vehicles)
      .find(tenantFilter<CachedVehicleDoc>(brokerId))
      .sort({ createdAt: -1 })
      .limit(25)
      .toArray(),
  ]);

  return {
    wallet: {
      id: wallet._id,
      vehicleBalance: wallet.vehicleBalance,
      vehicleReserved: wallet.vehicleReserved,
      aiBalance: wallet.aiBalance,
      aiReserved: wallet.aiReserved,
      perUserDailyCap: wallet.perUserDailyCap,
    },
    purchases: purchases.map((p) => ({
      id: p._id,
      kind: p.kind,
      units: p.units,
      amountInr: p.amountInr,
      reference: p.reference,
      createdAt: p.createdAt,
    })),
    usageEvents: usageEvents.map((u) => ({
      id: u._id,
      kind: u.kind,
      action: u.action,
      units: u.units,
      status: u.status,
      reference: u.reference,
      actorId: u.actorId,
      createdAt: u.createdAt,
    })),
    vehicles: vehicles.map((v) => ({
      id: v._id,
      registration: v.registration,
      rto: v.rto,
      make: v.make,
      model: v.model,
      fuel: v.fuel,
      year: v.year,
      vehicleClass: v.vehicleClass,
      createdAt: v.createdAt,
    })),
  };
}

export async function purchaseCreditsV2(
  brokerId: string,
  actorId: string,
  input: { kind: CreditKind; units: number; reference?: string }
) {
  const kind: CreditKind = input.kind === "ai" ? "ai" : "vehicle";
  const units = Math.round(Number(input.units));
  if (!Number.isFinite(units) || units <= 0 || units > 10000) {
    throw new AppError(
      400,
      "INVALID_UNITS",
      "Purchase units must be between 1 and 10,000."
    );
  }

  await ensureWallet(brokerId, actorId);
  const unitPriceInr = kind === "vehicle" ? 15 : 25;
  const amountInr = units * unitPriceInr;
  const reference =
    (input.reference ?? "").trim() || `TOPUP-${Date.now().toString().slice(-6)}`;

  const balField = kind === "vehicle" ? "vehicleBalance" : "aiBalance";
  const updated = await getCollection<WalletDoc>(
    COLLECTIONS.wallets
  ).findOneAndUpdate(
    tenantFilter<WalletDoc>(brokerId),
    {
      $inc: { [balField]: units },
      $set: { updatedAt: new Date() },
    },
    { returnDocument: "after" }
  );

  const purchase: PurchaseDoc = withTenantMeta(brokerId, actorId, {
    _id: `pur_${crypto.randomBytes(6).toString("hex")}`,
    kind,
    units,
    amountInr,
    reference,
  });
  await getCollection<PurchaseDoc>(COLLECTIONS.purchases).insertOne(purchase);

  return {
    purchaseId: purchase._id,
    kind,
    units,
    amountInr,
    vehicleBalance: updated?.vehicleBalance ?? 0,
    aiBalance: updated?.aiBalance ?? 0,
  };
}

export async function updateUsageLimitV2(
  brokerId: string,
  actorId: string,
  input: { perUserDailyCap: number }
) {
  const cap = Math.round(Number(input.perUserDailyCap));
  if (!Number.isFinite(cap) || cap < 1 || cap > 5000) {
    throw new AppError(
      400,
      "INVALID_CAP",
      "Daily cap must be between 1 and 5000."
    );
  }
  await ensureWallet(brokerId, actorId);
  await getCollection<WalletDoc>(COLLECTIONS.wallets).updateOne(
    tenantFilter<WalletDoc>(brokerId),
    { $set: { perUserDailyCap: cap, updatedAt: new Date() } }
  );
  return { perUserDailyCap: cap };
}

function buildVehicleProfile(reg: string) {
  const rto = reg.slice(0, 4);
  const catalog = [
    { make: "Maruti Suzuki", model: "Swift VXi", fuel: "Petrol", year: 2023, vehicleClass: "LMV" },
    { make: "Hyundai", model: "Creta SX", fuel: "Diesel", year: 2024, vehicleClass: "LMV" },
    { make: "Tata", model: "Nexon EV Max", fuel: "Electric", year: 2024, vehicleClass: "LMV" },
    { make: "Mahindra", model: "XUV700 AX7", fuel: "Petrol", year: 2023, vehicleClass: "LMV" },
  ];
  const idx =
    reg.split("").reduce((s, ch) => s + ch.charCodeAt(0), 0) % catalog.length;
  return { rto, ...catalog[idx] };
}

export async function lookupVehicleV2(
  brokerId: string,
  actorId: string,
  input: { registration: string }
) {
  const reg = (input.registration ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

  if (reg.length < 6 || reg.length > 12) {
    throw new AppError(
      400,
      "INVALID_REGISTRATION",
      "Enter a valid vehicle registration number (e.g. KA01AB1234)."
    );
  }

  // 1. Check workspace cache first (0 credits)
  const cached = await getCollection<CachedVehicleDoc>(
    COLLECTIONS.vehicles
  ).findOne(tenantFilter<CachedVehicleDoc>(brokerId, { registration: reg }));

  if (cached) {
    const ev: UsageEventDoc = withTenantMeta(brokerId, actorId, {
      _id: `ue_${crypto.randomBytes(6).toString("hex")}`,
      kind: "vehicle",
      action: "vehicle_lookup_cache",
      units: 0,
      status: "cached",
      reference: reg,
      actorId,
    });
    await getCollection<UsageEventDoc>(COLLECTIONS.usageEvents).insertOne(ev);

    return {
      cached: true,
      unitsCharged: 0,
      vehicle: {
        id: cached._id,
        registration: cached.registration,
        rto: cached.rto,
        make: cached.make,
        model: cached.model,
        fuel: cached.fuel,
        year: cached.year,
        vehicleClass: cached.vehicleClass,
      },
    };
  }

  // 2. Reserve 1 vehicle credit atomically
  await reserveCreditsAtomically(brokerId, actorId, "vehicle", 1);

  try {
    const profile = buildVehicleProfile(reg);
    const vehicleDoc: CachedVehicleDoc = withTenantMeta(brokerId, actorId, {
      _id: `veh_${crypto.randomBytes(6).toString("hex")}`,
      registration: reg,
      ...profile,
    });

    await getCollection<CachedVehicleDoc>(COLLECTIONS.vehicles).insertOne(
      vehicleDoc
    );
    await settleReservedCredits(
      brokerId,
      actorId,
      "vehicle",
      1,
      "consumed",
      "vehicle_lookup",
      reg
    );

    return {
      cached: false,
      unitsCharged: 1,
      vehicle: {
        id: vehicleDoc._id,
        registration: vehicleDoc.registration,
        rto: vehicleDoc.rto,
        make: vehicleDoc.make,
        model: vehicleDoc.model,
        fuel: vehicleDoc.fuel,
        year: vehicleDoc.year,
        vehicleClass: vehicleDoc.vehicleClass,
      },
    };
  } catch (err) {
    await settleReservedCredits(
      brokerId,
      actorId,
      "vehicle",
      1,
      "released",
      "vehicle_lookup_failed",
      reg
    );
    throw err;
  }
}

/** Legacy placeholder kept for `/api/wallets` */
export async function list(): Promise<unknown[]> {
  return [];
}
