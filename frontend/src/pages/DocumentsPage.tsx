import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  FolderOpen,
  Sparkles,
  Upload,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";

import PageHeader from "../components/PageHeader";
import Badge, { type BadgeTone } from "../components/ui/Badge";
import Button from "../components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import Modal from "../components/ui/Modal";
import SelectField from "../components/ui/SelectField";
import TextField from "../components/ui/TextField";
import { useApp } from "../context/AppContext";
import {
  fetchDocumentsV2,
  fetchExtractionV2,
  requestDownloadGrantV2,
  startExtractionV2,
  updateExtractionDraftV2,
  uploadPolicyPdfV2,
  type DocumentItem,
  type DocumentState,
  type ExtractionFields,
  type ExtractionJob,
} from "../services/documents.service";
import { fetchLeadsV2, type LeadRecord } from "../services/sales.service";

const STATE_TONE: Record<DocumentState, BadgeTone> = {
  uploading: "neutral",
  scanning: "warning",
  clean: "success",
  rejected: "danger",
};

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export default function DocumentsPage() {
  const { user } = useApp();
  const [searchParams] = useSearchParams();
  const preselectedLeadId = searchParams.get("leadId") ?? "";

  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Upload modal
  const [uploadOpen, setUploadOpen] = useState(Boolean(preselectedLeadId));
  const [selectedLeadId, setSelectedLeadId] = useState(preselectedLeadId);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Extraction review modal
  const [activeJob, setActiveJob] = useState<ExtractionJob | null>(null);
  const [draft, setDraft] = useState<ExtractionFields>({
    policyNumber: "",
    insurer: "",
    customerName: "",
    netPremiumInr: "",
    startDate: "",
    expiryDate: "",
  });
  const [savingDraft, setSavingDraft] = useState(false);

  function showToast(text: string, type: "success" | "error" = "success") {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }

  async function loadAll() {
    setLoading(true);
    try {
      const [docsRes, leadsRes] = await Promise.all([
        fetchDocumentsV2(),
        fetchLeadsV2(),
      ]);
      setDocs(docsRes.items);
      setLeads(leadsRes.items);
      if (!selectedLeadId && leadsRes.items[0]) {
        setSelectedLeadId(leadsRes.items[0].id);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not load documents.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    setUploadError(null);

    if (!selectedLeadId) {
      setUploadError("Select a lead before uploading.");
      return;
    }
    if (!selectedFile) {
      setUploadError("Choose a PDF file to upload.");
      return;
    }

    setUploading(true);
    try {
      const res = await uploadPolicyPdfV2(
        user?.csrf ?? "",
        selectedLeadId,
        selectedFile
      );
      setUploadOpen(false);
      setSelectedFile(null);
      await loadAll();
      if (res.state === "rejected") {
        showToast(
          res.rejectionReason || "PDF rejected during scan.",
          "error"
        );
      } else if (res.duplicateOfDocumentId) {
        showToast(
          `Uploaded & verified clean (note: duplicate content of ${res.duplicateOfDocumentId}).`
        );
      } else {
        showToast("PDF uploaded, hashed, and verified clean.");
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Upload failed."
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(doc: DocumentItem) {
    try {
      const grant = await requestDownloadGrantV2(user?.csrf ?? "", doc.id);
      window.open(grant.url, "_blank", "noreferrer");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Download failed.",
        "error"
      );
    }
  }

  async function handleExtract(doc: DocumentItem) {
    try {
      let jobId = doc.extractionId;
      if (!jobId) {
        const started = await startExtractionV2(user?.csrf ?? "", doc.id);
        jobId = started.id;
      }
      const job = await fetchExtractionV2(jobId);
      setActiveJob(job);
      setDraft(job.fields);
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Extraction failed.",
        "error"
      );
    }
  }

  async function handleSaveDraft(e: FormEvent) {
    e.preventDefault();
    if (!activeJob) return;
    setSavingDraft(true);
    try {
      const updated = await updateExtractionDraftV2(
        user?.csrf ?? "",
        activeJob.id,
        draft
      );
      setActiveJob(updated);
      setDraft(updated.fields);
      showToast("Extracted draft fields saved for policy verification.");
      setActiveJob(null);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not save draft.",
        "error"
      );
    } finally {
      setSavingDraft(false);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Operations · Phase 7"
        title="Documents & PDF Extraction"
        description="Upload policy PDFs to private quarantine, verify file integrity with SHA-256 hashing, and extract draft fields for human review."
        actions={
          <Button
            onClick={() => {
              setUploadError(null);
              setUploadOpen(true);
            }}
          >
            <Upload size={15} />
            Upload policy PDF
          </Button>
        }
      />

      {toast && (
        <div
          role={toast.type === "error" ? "alert" : "status"}
          className={`mb-5 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium ${
            toast.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
              : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
          }`}
        >
          {toast.type === "error" ? (
            <AlertTriangle size={16} className="shrink-0" />
          ) : (
            <CheckCircle2 size={16} className="shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      <Card>
        <CardHeader className="border-b border-slate-100 pb-5 dark:border-slate-800">
          <div>
            <CardTitle>Broker document vault</CardTitle>
            <CardDescription>
              Only clean, validated PDFs can enter extraction or policy review.
            </CardDescription>
          </div>
        </CardHeader>

        {loading ? (
          <CardContent className="py-10 text-center text-xs text-slate-500">
            Loading documents...
          </CardContent>
        ) : docs.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={FolderOpen}
              title="No documents uploaded yet"
              description="Upload an insurer policy PDF for a confirmed case to scan, hash, and extract policy fields."
              action={
                <Button size="sm" onClick={() => setUploadOpen(true)}>
                  <Upload size={14} />
                  Upload policy PDF
                </Button>
              }
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <th className="px-6 py-3">Document</th>
                  <th className="px-4 py-3">Lead</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">SHA-256</th>
                  <th className="px-4 py-3">Scan state</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(() => {
                  const latestCleanByLead = new Map<string, string>();
                  const cleanCountByLead = new Map<string, number>();
                  for (const d of docs) {
                    if (d.state === "clean") {
                      if (!latestCleanByLead.has(d.leadId)) {
                        latestCleanByLead.set(d.leadId, d.id);
                      }
                      cleanCountByLead.set(
                        d.leadId,
                        (cleanCountByLead.get(d.leadId) ?? 0) + 1
                      );
                    }
                  }

                  return docs.map((doc) => {
                    const isClean = doc.state === "clean";
                    const hasMultipleClean =
                      (cleanCountByLead.get(doc.leadId) ?? 0) > 1;
                    const isLatest =
                      isClean && latestCleanByLead.get(doc.leadId) === doc.id;
                    const isSuperseded = isClean && !isLatest;

                    return (
                  <tr
                    key={doc.id}
                    className={`transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45 ${
                      isSuperseded ? "opacity-70" : ""
                    }`}
                  >
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <FileText size={16} className="shrink-0 text-[#1E4D8C]" />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {doc.name}
                            </p>
                            {isLatest && hasMultipleClean && (
                              <Badge tone="success">Latest</Badge>
                            )}
                            {isSuperseded && (
                              <Badge tone="neutral">Superseded</Badge>
                            )}
                          </div>
                          {doc.duplicateOfDocumentId && (
                            <p className="text-[11px] text-amber-600">
                              Duplicate of {doc.duplicateOfDocumentId}
                            </p>
                          )}
                          {doc.rejectionReason && (
                            <p className="text-[11px] text-rose-600">
                              {doc.rejectionReason}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      {doc.customerName ? (
                        <div>
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {doc.customerName}
                          </p>
                          <p className="font-mono text-[11px] text-slate-400">
                            {doc.leadId}
                          </p>
                        </div>
                      ) : (
                        <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                          {doc.leadId}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {formatBytes(doc.bytes)}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-slate-500">
                      {doc.sha256 ? `${doc.sha256.slice(0, 12)}…` : "—"}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={STATE_TONE[doc.state]}>{doc.state}</Badge>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {doc.state === "clean" && (
                          <>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => void handleDownload(doc)}
                            >
                              <Download size={13} />
                              PDF
                            </Button>
                            <Button
                              variant={isSuperseded ? "secondary" : "primary"}
                              size="sm"
                              onClick={() => void handleExtract(doc)}
                            >
                              <Sparkles size={13} />
                              {doc.extractionId ? "Review draft" : "Extract"}
                            </Button>
                            {isLatest && (
                              <Link to={`/policies?createForLead=${doc.leadId}`}>
                                <Button variant="secondary" size="sm">
                                  Create policy
                                </Button>
                              </Link>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                    );
                  });
                })()}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Upload PDF Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        eyebrow="POST /v2/documents"
        title="Upload policy PDF"
        description="PDFs are stored in private quarantine, byte-verified, and SHA-256 hashed server-side."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="upload-pdf-form"
              disabled={uploading}
            >
              {uploading ? "Uploading & scanning..." : "Upload & scan"}
            </Button>
          </>
        }
      >
        <form
          id="upload-pdf-form"
          onSubmit={handleUpload}
          className="space-y-4"
          noValidate
        >
          <SelectField
            label="Link to lead"
            value={selectedLeadId}
            onChange={(e) => setSelectedLeadId(e.target.value)}
            options={
              leads.length > 0
                ? leads.map((l) => ({
                    label: `${l.customerName} (${l.product.toUpperCase()})`,
                    value: l.id,
                  }))
                : [{ label: "No leads available", value: "" }]
            }
          />
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-slate-700 dark:text-slate-300">
              Policy PDF (max 15 MB)
            </label>
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              className="block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-[#EFF5FF] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#1E4D8C] dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-200"
            />
          </div>
          {uploadError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              {uploadError}
            </div>
          )}
        </form>
      </Modal>

      {/* Extraction & Draft Review Modal */}
      <Modal
        open={Boolean(activeJob)}
        onClose={() => setActiveJob(null)}
        eyebrow={`Extraction ${activeJob?.id ?? ""} · ${activeJob?.charged ?? 1} unit`}
        title="Review extracted draft"
        description="Fields flagged by the extractor require human verification before policy issuance."
        footer={
          <>
            <Button variant="secondary" onClick={() => setActiveJob(null)}>
              Close
            </Button>
            <Button
              type="submit"
              form="review-draft-form"
              disabled={savingDraft}
            >
              {savingDraft ? "Saving..." : "Save verified draft"}
            </Button>
          </>
        }
      >
        {activeJob && (
          <form
            id="review-draft-form"
            onSubmit={handleSaveDraft}
            className="space-y-4"
          >
            {activeJob.review.length > 0 && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                <span>
                  Needs review:{" "}
                  <span className="font-semibold">
                    {activeJob.review.join(", ")}
                  </span>
                </span>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Policy number"
                placeholder="e.g. D-01"
                value={draft.policyNumber}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, policyNumber: e.target.value }))
                }
              />
              <TextField
                label="Insurer"
                value={draft.insurer}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, insurer: e.target.value }))
                }
              />
              <TextField
                label="Customer name"
                value={draft.customerName}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, customerName: e.target.value }))
                }
              />
              <TextField
                label="Net premium (₹)"
                type="number"
                value={draft.netPremiumInr}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, netPremiumInr: e.target.value }))
                }
              />
              <TextField
                label="Start date"
                type="date"
                value={draft.startDate}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, startDate: e.target.value }))
                }
              />
              <TextField
                label="Expiry date"
                type="date"
                value={draft.expiryDate}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, expiryDate: e.target.value }))
                }
              />
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
