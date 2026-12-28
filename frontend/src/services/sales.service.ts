export type ProductLine = "motor" | "health" | "life" | "sme";
export type LeadStage =
  | "new"
  | "follow_up"
  | "quoting"
  | "selected"
  | "won"
  | "lost";

export interface CustomerRecord {
  id: string;
  name: string;
  maskedEmail: string;
  maskedPhone: string;
  city?: string;
  version: number;
  duplicateWarning?: string;
}

export interface LeadRecord {
  id: string;
  customerId: string;
  customerName: string;
  product: ProductLine;
  source: string;
  ownerId: string;
  ownerName: string;
  assigneeId?: string;
  assigneeName?: string;
  stage: LeadStage;
  nextAt: string;
  selectedQuoteId?: string;
  version: number;
}

export interface LeadActivity {
  id: string;
  channel: "call" | "whatsapp" | "email" | "meeting";
  outcome: string;
  notes?: string;
  nextAt: string;
  actorName: string;
  createdAt: string;
}

export interface LeadDetail extends LeadRecord {
  activities: LeadActivity[];
}

export interface QuoteRecord {
  id: string;
  leadId: string;
  product?: ProductLine;
  revision: number;
  insurer: string;
  type: string;
  net: number; // integer paise
  payable: number; // integer paise
  validUntil: string;
  coverageNotes?: string;
  version: number;
  state: "offered" | "selected" | "superseded";
}

interface ApiErrorBody {
  error?: { message?: string };
}

async function v2SalesFetch<T>(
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

// Customers
export function fetchCustomersV2(
  search = ""
): Promise<{ items: CustomerRecord[] }> {
  const qs = search.trim()
    ? `?search=${encodeURIComponent(search.trim())}`
    : "";
  return v2SalesFetch(`/customers${qs}`);
}

export function createCustomerV2(
  csrf: string,
  payload: { name: string; email?: string; phone?: string; city?: string }
): Promise<CustomerRecord> {
  return v2SalesFetch("/customers", { method: "POST", body: payload, csrf });
}

// Leads
export function fetchLeadsV2(params: {
  stage?: string;
  product?: string;
} = {}): Promise<{ items: LeadRecord[] }> {
  const qs = new URLSearchParams();
  if (params.stage && params.stage !== "all") qs.set("stage", params.stage);
  if (params.product && params.product !== "all") {
    qs.set("product", params.product);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return v2SalesFetch(`/leads${suffix}`);
}

export function createLeadV2(
  csrf: string,
  payload: {
    customerId: string;
    product: ProductLine;
    source: string;
    nextAt?: string;
  }
): Promise<LeadRecord> {
  return v2SalesFetch("/leads", { method: "POST", body: payload, csrf });
}

export function fetchLeadDetailV2(leadId: string): Promise<LeadDetail> {
  return v2SalesFetch(`/leads/${leadId}`);
}

export function addLeadActivityV2(
  csrf: string,
  leadId: string,
  payload: {
    channel: "call" | "whatsapp" | "email" | "meeting";
    outcome: string;
    notes?: string;
    nextAt: string;
    version: number;
  }
): Promise<{ id: string; leadVersion: number; stage: LeadStage; nextAt: string }> {
  return v2SalesFetch(`/leads/${leadId}/activities`, {
    method: "POST",
    body: payload,
    csrf,
  });
}

export function patchLeadV2(
  csrf: string,
  leadId: string,
  payload: { assigneeId?: string; stage?: LeadStage; version: number }
): Promise<{ id: string; version: number; stage: LeadStage }> {
  return v2SalesFetch(`/leads/${leadId}`, {
    method: "PATCH",
    body: payload,
    csrf,
  });
}

// Quotations
export function fetchQuotesForLeadV2(
  leadId: string
): Promise<{ items: QuoteRecord[] }> {
  return v2SalesFetch(`/leads/${leadId}/quotes`);
}

export function fetchAllQuotesV2(): Promise<{ items: QuoteRecord[] }> {
  return v2SalesFetch("/quotes");
}

export function createQuoteV2(
  csrf: string,
  leadId: string,
  payload: {
    insurer: string;
    type: string;
    net: number;
    payable: number;
    validUntil: string;
    coverageNotes?: string;
  }
): Promise<QuoteRecord> {
  return v2SalesFetch(`/leads/${leadId}/quotes`, {
    method: "POST",
    body: payload,
    csrf,
  });
}

export function selectQuoteV2(
  csrf: string,
  quoteId: string,
  payload: { version: number; payable: number }
): Promise<{ taskId: string; quoteVersion: number; state: "selected" }> {
  return v2SalesFetch(`/quotes/${quoteId}/select`, {
    method: "POST",
    body: payload,
    csrf,
  });
}
