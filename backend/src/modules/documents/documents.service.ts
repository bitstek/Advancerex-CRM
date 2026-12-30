import crypto from "node:crypto";

import { COLLECTIONS } from "../../db/collections.js";
import {
  getCollection,
  tenantFilter,
  withTenantMeta,
} from "../../db/repository.js";
import { AppError } from "../../shared/http/http-error.js";
import type { CustomerDoc } from "../customers/customers.service.js";
import type { LeadDoc } from "../leads/leads.service.js";
import type { QuotationDoc } from "../quotations/quotations.service.js";
import {
  inspectPdfBuffer,
  readQuarantineFile,
  saveQuarantineFile,
} from "./document.storage.js";

export type DocumentState = "uploading" | "scanning" | "clean" | "rejected";
export type ExtractionState = "queued" | "ready" | "failed" | "held";

export interface DocumentRecordDoc {
  _id: string;
  brokerId: string;
  leadId: string;
  name: string;
  mimeType: string;
  declaredBytes: number;
  storedBytes?: number;
  sha256?: string;
  storageKey?: string;
  duplicateOfDocumentId?: string;
  rejectionReason?: string;
  state: DocumentState;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export interface ExtractionJobDoc {
  _id: string;
  brokerId: string;
  documentId: string;
  leadId: string;
  state: ExtractionState;
  reservedUnits: number;
  chargedUnits: number;
  fields: {
    policyNumber: string;
    insurer: string;
    customerName: string;
    netPremiumInr: string;
    startDate: string;
    expiryDate: string;
  };
  reviewFlags: string[];
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB

export async function createDocumentUploadV2(
  brokerId: string,
  actorId: string,
  input: { name: string; bytes: number; type: string; leadId: string }
) {
  const name = input.name.trim();
  const bytes = Math.round(Number(input.bytes));
  const type = input.type.trim().toLowerCase();
  const leadId = input.leadId.trim();

  if (!name) {
    throw new AppError(400, "INVALID_NAME", "Document filename is required.");
  }
  if (type !== "application/pdf") {
    throw new AppError(
      422,
      "UNSUPPORTED_FILE_TYPE",
      "Only PDF files (application/pdf) are accepted."
    );
  }
  if (!Number.isFinite(bytes) || bytes <= 0 || bytes > MAX_PDF_BYTES) {
    throw new AppError(
      422,
      "INVALID_FILE_SIZE",
      "PDF file size must be between 1 byte and 15 MB."
    );
  }

  const lead = await getCollection<LeadDoc>(COLLECTIONS.leads).findOne(
    tenantFilter<LeadDoc>(brokerId, { _id: leadId })
  );
  if (!lead) {
    throw new AppError(404, "LEAD_NOT_FOUND", "Lead not found in workspace.");
  }

  const docId = `d_${crypto.randomBytes(6).toString("hex")}`;
  const doc: DocumentRecordDoc = withTenantMeta(brokerId, actorId, {
    _id: docId,
    leadId,
    name,
    mimeType: type,
    declaredBytes: bytes,
    state: "uploading",
  });

  await getCollection<DocumentRecordDoc>(COLLECTIONS.documents).insertOne(doc);

  return {
    id: docId,
    putUrl: `/v2/documents/${docId}/upload`,
    ttl: 300,
  };
}

export async function uploadDocumentBytesV2(
  brokerId: string,
  docId: string,
  bytes: Buffer
) {
  const col = getCollection<DocumentRecordDoc>(COLLECTIONS.documents);
  const existing = await col.findOne(
    tenantFilter<DocumentRecordDoc>(brokerId, { _id: docId })
  );

  if (!existing) {
    throw new AppError(404, "DOCUMENT_NOT_FOUND", "Document not found.");
  }
  if (existing.state !== "uploading") {
    throw new AppError(
      409,
      "UPLOAD_ALREADY_COMPLETED",
      "Document upload was already finalized."
    );
  }

  const stored = await saveQuarantineFile(brokerId, docId, bytes);
  await col.updateOne(
    tenantFilter<DocumentRecordDoc>(brokerId, { _id: docId }),
    {
      $set: {
        storageKey: stored.storageKey,
        storedBytes: stored.size,
        updatedAt: new Date(),
      },
    }
  );

  return { id: docId, bytes: stored.size };
}

export async function completeDocumentUploadV2(
  brokerId: string,
  docId: string,
  declaredBytes?: number
) {
  const col = getCollection<DocumentRecordDoc>(COLLECTIONS.documents);
  const doc = await col.findOne(
    tenantFilter<DocumentRecordDoc>(brokerId, { _id: docId })
  );

  if (!doc) {
    throw new AppError(404, "DOCUMENT_NOT_FOUND", "Document not found.");
  }

  const buf = await readQuarantineFile(brokerId, docId);
  if (!buf) {
    throw new AppError(
      422,
      "FILE_NOT_UPLOADED",
      "Uploaded file bytes were not found in quarantine."
    );
  }

  if (declaredBytes !== undefined && buf.length !== declaredBytes) {
    await col.updateOne(
      tenantFilter<DocumentRecordDoc>(brokerId, { _id: docId }),
      {
        $set: {
          state: "rejected",
          rejectionReason: "Uploaded byte count does not match declared size.",
          updatedAt: new Date(),
        },
      }
    );
    return { id: docId, state: "rejected" as const };
  }

  const inspection = inspectPdfBuffer(buf);
  if (!inspection.validPdf) {
    await col.updateOne(
      tenantFilter<DocumentRecordDoc>(brokerId, { _id: docId }),
      {
        $set: {
          state: "rejected",
          sha256: inspection.sha256,
          storedBytes: inspection.size,
          rejectionReason: "File header is not a valid PDF (%PDF-).",
          updatedAt: new Date(),
        },
      }
    );
    return {
      id: docId,
      state: "rejected" as const,
      rejectionReason: "File header is not a valid PDF (%PDF-).",
    };
  }

  const duplicate = await col.findOne(
    tenantFilter<DocumentRecordDoc>(brokerId, {
      sha256: inspection.sha256,
      state: "clean",
      _id: { $ne: docId },
    })
  );

  await col.updateOne(
    tenantFilter<DocumentRecordDoc>(brokerId, { _id: docId }),
    {
      $set: {
        state: "clean",
        sha256: inspection.sha256,
        storedBytes: inspection.size,
        ...(duplicate ? { duplicateOfDocumentId: duplicate._id } : {}),
        updatedAt: new Date(),
      },
    }
  );

  return {
    id: docId,
    state: "clean" as const,
    sha256: inspection.sha256,
    duplicateOfDocumentId: duplicate?._id,
  };
}

export async function getDocumentV2(brokerId: string, docId: string) {
  const doc = await getCollection<DocumentRecordDoc>(
    COLLECTIONS.documents
  ).findOne(tenantFilter<DocumentRecordDoc>(brokerId, { _id: docId }));

  if (!doc) {
    throw new AppError(404, "DOCUMENT_NOT_FOUND", "Document not found.");
  }

  return {
    id: doc._id,
    leadId: doc.leadId,
    name: doc.name,
    bytes: doc.storedBytes ?? doc.declaredBytes,
    sha256: doc.sha256,
    state: doc.state,
    duplicateOfDocumentId: doc.duplicateOfDocumentId,
    rejectionReason: doc.rejectionReason,
    createdAt: doc.createdAt,
  };
}

export async function listDocumentsV2(brokerId: string, leadId?: string) {
  const filter = leadId
    ? tenantFilter<DocumentRecordDoc>(brokerId, { leadId })
    : tenantFilter<DocumentRecordDoc>(brokerId);

  const docs = await getCollection<DocumentRecordDoc>(COLLECTIONS.documents)
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();

  const docIds = docs.map((d) => d._id);
  const leadIds = Array.from(new Set(docs.map((d) => d.leadId)));

  const [jobs, leads] = await Promise.all([
    docIds.length
      ? getCollection<ExtractionJobDoc>(COLLECTIONS.extractionJobs)
          .find(tenantFilter<ExtractionJobDoc>(brokerId, { documentId: { $in: docIds } }))
          .sort({ createdAt: -1 })
          .toArray()
      : Promise.resolve([]),
    leadIds.length
      ? getCollection<LeadDoc>(COLLECTIONS.leads)
          .find(tenantFilter<LeadDoc>(brokerId, { _id: { $in: leadIds } }))
          .toArray()
      : Promise.resolve([]),
  ]);

  const customerIds = Array.from(new Set(leads.map((l) => l.customerId)));
  const customers = customerIds.length
    ? await getCollection<CustomerDoc>(COLLECTIONS.customers)
        .find(tenantFilter<CustomerDoc>(brokerId, { _id: { $in: customerIds } }))
        .toArray()
    : [];

  const leadById = new Map(leads.map((l) => [l._id, l]));
  const customerById = new Map(customers.map((c) => [c._id, c]));

  const latestJobByDoc = new Map<string, ExtractionJobDoc>();
  for (const job of jobs) {
    if (!latestJobByDoc.has(job.documentId)) {
      latestJobByDoc.set(job.documentId, job);
    }
  }

  return {
    items: docs.map((d) => {
      const job = latestJobByDoc.get(d._id);
      const lead = leadById.get(d.leadId);
      const customer = lead ? customerById.get(lead.customerId) : undefined;
      return {
        id: d._id,
        leadId: d.leadId,
        customerName: customer?.name,
        product: lead?.product,
        name: d.name,
        bytes: d.storedBytes ?? d.declaredBytes,
        sha256: d.sha256,
        state: d.state,
        duplicateOfDocumentId: d.duplicateOfDocumentId,
        rejectionReason: d.rejectionReason,
        extractionId: job?._id,
        extractionState: job?.state,
        createdAt: d.createdAt,
      };
    }),
    next: null,
  };
}

export async function getDownloadGrantV2(brokerId: string, docId: string) {
  const doc = await getCollection<DocumentRecordDoc>(
    COLLECTIONS.documents
  ).findOne(tenantFilter<DocumentRecordDoc>(brokerId, { _id: docId }));

  if (!doc || doc.state !== "clean") {
    throw new AppError(
      404,
      "DOCUMENT_UNAVAILABLE",
      "Clean document not found for download."
    );
  }

  return {
    url: `/v2/documents/${docId}/file`,
    ttl: 60,
  };
}

export async function readDownloadFileV2(brokerId: string, docId: string) {
  const doc = await getCollection<DocumentRecordDoc>(
    COLLECTIONS.documents
  ).findOne(tenantFilter<DocumentRecordDoc>(brokerId, { _id: docId }));

  if (!doc || doc.state !== "clean") {
    throw new AppError(404, "DOCUMENT_UNAVAILABLE", "Document not available.");
  }

  const buf = await readQuarantineFile(brokerId, docId);
  if (!buf) {
    throw new AppError(404, "FILE_MISSING", "Stored file bytes not found.");
  }

  return { name: doc.name, buffer: buf };
}

export async function startExtractionV2(
  brokerId: string,
  actorId: string,
  input: { documentId: string; maxUnits?: number }
) {
  const doc = await getCollection<DocumentRecordDoc>(
    COLLECTIONS.documents
  ).findOne(tenantFilter<DocumentRecordDoc>(brokerId, { _id: input.documentId }));

  if (!doc) {
    throw new AppError(404, "DOCUMENT_NOT_FOUND", "Document not found.");
  }
  if (doc.state !== "clean") {
    throw new AppError(
      422,
      "DOCUMENT_NOT_CLEAN",
      "Only clean scanned PDFs can enter extraction."
    );
  }

  const maxUnits = Math.max(1, Number(input.maxUnits ?? 2));
  const lead = await getCollection<LeadDoc>(COLLECTIONS.leads).findOne(
    tenantFilter<LeadDoc>(brokerId, { _id: doc.leadId })
  );

  const [customer, quote] = await Promise.all([
    lead
      ? getCollection<CustomerDoc>(COLLECTIONS.customers).findOne(
          tenantFilter(brokerId, { _id: lead.customerId })
        )
      : null,
    lead?.selectedQuoteId
      ? getCollection<QuotationDoc>(COLLECTIONS.quotations).findOne(
          tenantFilter(brokerId, { _id: lead.selectedQuoteId })
        )
      : null,
  ]);

  const today = new Date().toISOString().slice(0, 10);
  const nextYear = new Date(Date.now() + 364 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const extractionId = `x_${crypto.randomBytes(6).toString("hex")}`;
  const job: ExtractionJobDoc = withTenantMeta(brokerId, actorId, {
    _id: extractionId,
    documentId: doc._id,
    leadId: doc.leadId,
    state: "ready",
    reservedUnits: maxUnits,
    chargedUnits: 1,
    fields: {
      policyNumber: "",
      insurer: quote?.insurer ?? "",
      customerName: customer?.name ?? "",
      netPremiumInr: quote ? String(Math.round(quote.net / 100)) : "",
      startDate: today,
      expiryDate: nextYear,
    },
    reviewFlags: ["policyNumber", "expiryDate"],
  });

  await getCollection<ExtractionJobDoc>(COLLECTIONS.extractionJobs).insertOne(
    job
  );

  return {
    id: extractionId,
    reserved: maxUnits,
    statusUrl: `/v2/extractions/${extractionId}`,
  };
}

export async function getExtractionV2(brokerId: string, extractionId: string) {
  const job = await getCollection<ExtractionJobDoc>(
    COLLECTIONS.extractionJobs
  ).findOne(tenantFilter<ExtractionJobDoc>(brokerId, { _id: extractionId }));

  if (!job) {
    throw new AppError(404, "EXTRACTION_NOT_FOUND", "Extraction job not found.");
  }

  return {
    id: job._id,
    documentId: job.documentId,
    leadId: job.leadId,
    state: job.state,
    charged: job.chargedUnits,
    fields: job.fields,
    review: job.reviewFlags,
  };
}

export async function updateExtractionDraftV2(
  brokerId: string,
  extractionId: string,
  fields: Partial<ExtractionJobDoc["fields"]>
) {
  const col = getCollection<ExtractionJobDoc>(COLLECTIONS.extractionJobs);
  const existing = await col.findOne(
    tenantFilter<ExtractionJobDoc>(brokerId, { _id: extractionId })
  );

  if (!existing) {
    throw new AppError(404, "EXTRACTION_NOT_FOUND", "Extraction job not found.");
  }

  const mergedFields = {
    ...existing.fields,
    ...(fields.policyNumber !== undefined
      ? { policyNumber: String(fields.policyNumber).trim() }
      : {}),
    ...(fields.insurer !== undefined
      ? { insurer: String(fields.insurer).trim() }
      : {}),
    ...(fields.customerName !== undefined
      ? { customerName: String(fields.customerName).trim() }
      : {}),
    ...(fields.netPremiumInr !== undefined
      ? { netPremiumInr: String(fields.netPremiumInr).trim() }
      : {}),
    ...(fields.startDate !== undefined
      ? { startDate: String(fields.startDate).trim() }
      : {}),
    ...(fields.expiryDate !== undefined
      ? { expiryDate: String(fields.expiryDate).trim() }
      : {}),
  };

  const remainingFlags: string[] = [];
  if (!mergedFields.policyNumber) remainingFlags.push("policyNumber");
  if (!mergedFields.expiryDate) remainingFlags.push("expiryDate");

  await col.updateOne(
    tenantFilter<ExtractionJobDoc>(brokerId, { _id: extractionId }),
    {
      $set: {
        fields: mergedFields,
        reviewFlags: remainingFlags,
        updatedAt: new Date(),
      },
    }
  );

  return {
    id: existing._id,
    state: existing.state,
    fields: mergedFields,
    review: remainingFlags,
  };
}

/** Legacy placeholder kept for `/api/documents` */
export async function listDocuments(): Promise<unknown[]> {
  return [];
}
