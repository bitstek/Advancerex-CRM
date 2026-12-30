export type CreditKind = "vehicle" | "ai";

export interface WalletSummary {
  id: string;
  vehicleBalance: number;
  vehicleReserved: number;
  aiBalance: number;
  aiReserved: number;
  perUserDailyCap: number;
}

export interface PurchaseItem {
  id: string;
  kind: CreditKind;
  units: number;
  amountInr: number;
  reference: string;
  createdAt: string;
}

export interface UsageEventItem {
  id: string;
  kind: CreditKind;
  action: string;
  units: number;
  status: "reserved" | "consumed" | "released" | "cached";
  reference: string;
  actorId: string;
  createdAt: string;
}

export interface CachedVehicleItem {
  id: string;
  registration: string;
  rto: string;
  make: string;
  model: string;
  fuel: string;
  year: number;
  vehicleClass: string;
  createdAt: string;
}

interface ApiErrorBody {
  error?: { message?: string };
}

async function v2WalletFetch<T>(
  path: string,
  options: { method?: string; body?: unknown; csrf?: string } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options.csrf) {
    headers["X-CSRF-Token"] = options.csrf;
  }

  const res = await fetch(`/v2${path}`, {
    method: options.method ?? "GET",
    credentials: "include",
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as ApiErrorBody;
      if (data.error?.message) message = data.error.message;
    } catch {
      // Keep default
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export function fetchWalletOverviewV2(): Promise<{
  wallet: WalletSummary;
  purchases: PurchaseItem[];
  usageEvents: UsageEventItem[];
  vehicles: CachedVehicleItem[];
}> {
  return v2WalletFetch("/wallets");
}

export function purchaseCreditsV2(
  csrf: string,
  payload: { kind: CreditKind; units: number; reference?: string }
): Promise<{
  purchaseId: string;
  kind: CreditKind;
  units: number;
  amountInr: number;
  vehicleBalance: number;
  aiBalance: number;
}> {
  return v2WalletFetch("/wallets/purchases", {
    method: "POST",
    body: payload,
    csrf,
  });
}

export function updateUsageLimitV2(
  csrf: string,
  perUserDailyCap: number
): Promise<{ perUserDailyCap: number }> {
  return v2WalletFetch("/wallets/limits", {
    method: "PATCH",
    body: { perUserDailyCap },
    csrf,
  });
}

export function lookupVehicleV2(
  csrf: string,
  registration: string
): Promise<{
  cached: boolean;
  unitsCharged: number;
  vehicle: Omit<CachedVehicleItem, "createdAt">;
}> {
  return v2WalletFetch("/integrations/vehicle-lookup", {
    method: "POST",
    body: { registration },
    csrf,
  });
}
