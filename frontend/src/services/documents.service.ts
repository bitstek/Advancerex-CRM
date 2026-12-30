export type DocumentState = "uploading" | "scanning" | "clean" | "rejected";

export interface DocumentItem {
  id: string;
  leadId: string;
  customerName?: string;
  product?: string;
  name: string;
  bytes: number;
  sha256?: string;
  state: DocumentState;
  duplicateOfDocumentId?: string;
  rejectionReason?: string;
  extractionId?: string;
  extractionState?: string;
  createdAt: string;
}

export interface ExtractionFields {
  policyNumber: string;
  insurer: string;
  customerName: string;
  netPremiumInr: string;
  startDate: string;
  expiryDate: string;
}

export interface ExtractionJob {
  id: string;
  documentId: string;
  leadId: string;
  state: "queued" | "ready" | "failed" | "held";
  charged: number;
  fields: ExtractionFields;
  review: string[];
}

interface ApiErrorBody {
  error?: { message?: string };
}

async function v2DocFetch<T>(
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

export function fetchDocumentsV2(
  leadId?: string
): Promise<{ items: DocumentItem[] }> {
  const qs = leadId ? `?leadId=${encodeURIComponent(leadId)}` : "";
  return v2DocFetch(`/documents${qs}`);
}

export async function uploadPolicyPdfV2(
  csrf: string,
  leadId: string,
  file: File
): Promise<{
  id: string;
  state: DocumentState;
  duplicateOfDocumentId?: string;
  rejectionReason?: string;
}> {
  const init = await v2DocFetch<{ id: string; putUrl: string }>("/documents", {
    method: "POST",
    body: {
      name: file.name,
      bytes: file.size,
      type: file.type || "application/pdf",
      leadId,
    },
    csrf,
  });

  const putRes = await fetch(init.putUrl, {
    method: "PUT",
    credentials: "include",
    headers: {
      "Content-Type": "application/pdf",
      "X-CSRF-Token": csrf,
    },
    body: file,
  });

  if (!putRes.ok) {
    throw new Error(`Upload failed (${putRes.status})`);
  }

  return v2DocFetch(`/documents/${init.id}/complete`, {
    method: "POST",
    body: { bytes: file.size },
    csrf,
  });
}

export function requestDownloadGrantV2(
  csrf: string,
  docId: string
): Promise<{ url: string; ttl: number }> {
  return v2DocFetch(`/documents/${docId}/download`, {
    method: "POST",
    csrf,
  });
}

export function startExtractionV2(
  csrf: string,
  documentId: string
): Promise<{ id: string; reserved: number; statusUrl: string }> {
  return v2DocFetch("/extractions", {
    method: "POST",
    body: { documentId, maxUnits: 2 },
    csrf,
  });
}

export function fetchExtractionV2(extractionId: string): Promise<ExtractionJob> {
  return v2DocFetch(`/extractions/${extractionId}`);
}

export function updateExtractionDraftV2(
  csrf: string,
  extractionId: string,
  fields: ExtractionFields
): Promise<ExtractionJob> {
  return v2DocFetch(`/extractions/${extractionId}`, {
    method: "PATCH",
    body: { fields },
    csrf,
  });
}
