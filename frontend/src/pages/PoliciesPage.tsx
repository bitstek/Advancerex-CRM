import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";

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
import TextField from "../components/ui/TextField";
import { useApp } from "../context/AppContext";
import {
  approvePolicyV2,
  createPolicyDraftV2,
  fetchPoliciesV2,
  fetchPolicyDetailV2,
  fetchPolicyEligibleCasesV2,
  reviewPolicyV2,
  updatePolicyDraftV2,
  type PolicyDetail,
  type PolicyEligibleCase,
  type PolicyListItem,
  type PolicyProduct,
  type PolicyState,
} from "../services/policies.service";
import { formatCurrency } from "../utils/format";

const STATE_TONE: Record<PolicyState, BadgeTone> = {
  draft: "warning",
  issued: "success",
};

export default function PoliciesPage() {
  const { user } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const createLeadParam = searchParams.get("createForLead") ?? "";

  const [policies, setPolicies] = useState<PolicyListItem[]>([]);
  const [eligible, setEligible] = useState<PolicyEligibleCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [productFilter, setProductFilter] = useState<"all" | PolicyProduct>(
    "all"
  );
  const [stateFilter, setStateFilter] = useState<"all" | PolicyState>("all");

  const [toast, setToast] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  // Create draft modal
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedCase, setSelectedCase] = useState<PolicyEligibleCase | null>(
    null
  );
  const [createNumber, setCreateNumber] = useState("");
  const [createStart, setCreateStart] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [createExpiry, setCreateExpiry] = useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  });
  const [createReg, setCreateReg] = useState("");
  const [createPlan, setCreatePlan] = useState("");
  const [createNominee, setCreateNominee] = useState("");
  const [createBiz, setCreateBiz] = useState("");
  const [creating, setCreating] = useState(false);

  // Detail / Verify / Issue modal
  const [detail, setDetail] = useState<PolicyDetail | null>(null);
  const [editNumber, setEditNumber] = useState("");
  const [editStart, setEditStart] = useState("");
  const [editExpiry, setEditExpiry] = useState("");
  const [editNetInr, setEditNetInr] = useState("");
  const [editReg, setEditReg] = useState("");
  const [editOdInr, setEditOdInr] = useState("");
  const [editTpInr, setEditTpInr] = useState("");
  const [editPlan, setEditPlan] = useState("");
  const [editNominee, setEditNominee] = useState("");
  const [editBiz, setEditBiz] = useState("");
  const [reviewNote, setReviewNote] = useState("Details and dates match PDF.");
  const [busy, setBusy] = useState(false);

  function showToast(text: string, type: "success" | "error" = "success") {
    setToast({ text, type });
    setTimeout(() => setToast(null), 5000);
  }

  async function loadAll() {
    setLoading(true);
    try {
      const [polRes, eligRes] = await Promise.all([
        fetchPoliciesV2({ product: productFilter, state: stateFilter }),
        fetchPolicyEligibleCasesV2(),
      ]);
      setPolicies(polRes.items);
      setEligible(eligRes.items);

      if (createLeadParam) {
        const match = eligRes.items.find((c) => c.leadId === createLeadParam);
        if (match) {
          openCreateModal(match);
          setSearchParams({}, { replace: true });
        }
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not load policies.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productFilter, stateFilter]);

  function openCreateModal(c: PolicyEligibleCase) {
    setSelectedCase(c);
    setCreateNumber("");
    setCreateReg("");
    setCreatePlan("");
    setCreateNominee("");
    setCreateBiz("");
    setCreateOpen(true);
  }

  async function handleCreateDraft(e: FormEvent) {
    e.preventDefault();
    if (!selectedCase) return;
    setCreating(true);
    try {
      const created = await createPolicyDraftV2(user?.csrf ?? "", {
        quoteId: selectedCase.quoteId,
        paymentId: selectedCase.paymentId,
        documentId: selectedCase.documentId,
        number: createNumber.trim(),
        product: selectedCase.product,
        startDate: createStart,
        expiryDate: createExpiry,
        net: selectedCase.netPremium,
        gross: selectedCase.payable,
        ...(selectedCase.product === "motor"
          ? { motor: { registration: createReg.trim().toUpperCase() } }
          : {}),
        ...(selectedCase.product === "health"
          ? { health: { planType: createPlan.trim() } }
          : {}),
        ...(selectedCase.product === "life"
          ? { life: { nominee: createNominee.trim() } }
          : {}),
        ...(selectedCase.product === "sme"
          ? { sme: { businessType: createBiz.trim() } }
          : {}),
      });
      setCreateOpen(false);
      showToast(
        `Policy draft ${created.id} created (v${created.version}). Review and verify to issue.`
      );
      await loadAll();
      await openPolicyDetail(created.id);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to create policy draft.",
        "error"
      );
    } finally {
      setCreating(false);
    }
  }

  async function openPolicyDetail(policyId: string) {
    try {
      const d = await fetchPolicyDetailV2(policyId);
      setDetail(d);
      setEditNumber(d.number);
      setEditStart(d.startDate);
      setEditExpiry(d.expiryDate);
      setEditNetInr(String(Math.round(d.net / 100)));
      setEditReg(d.motor?.registration ?? "");
      setEditOdInr(
        d.motor?.od !== undefined ? String(Math.round(d.motor.od / 100)) : ""
      );
      setEditTpInr(
        d.motor?.tp !== undefined ? String(Math.round(d.motor.tp / 100)) : ""
      );
      setEditPlan(d.health?.planType ?? "");
      setEditNominee(d.life?.nominee ?? "");
      setEditBiz(d.sme?.businessType ?? "");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not load policy details.",
        "error"
      );
    }
  }

  async function handleSaveEdits(e: FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setBusy(true);
    try {
      const netPaise = Math.round(Number(editNetInr || 0) * 100);
      await updatePolicyDraftV2(user?.csrf ?? "", detail.id, {
        version: detail.version,
        number: editNumber.trim(),
        startDate: editStart,
        expiryDate: editExpiry,
        net: netPaise,
        ...(detail.product === "motor"
          ? {
              motor: {
                registration: editReg.trim().toUpperCase(),
                od: editOdInr ? Math.round(Number(editOdInr) * 100) : undefined,
                tp: editTpInr ? Math.round(Number(editTpInr) * 100) : undefined,
              },
            }
          : {}),
        ...(detail.product === "health"
          ? { health: { planType: editPlan.trim() } }
          : {}),
        ...(detail.product === "life"
          ? { life: { nominee: editNominee.trim() } }
          : {}),
        ...(detail.product === "sme"
          ? { sme: { businessType: editBiz.trim() } }
          : {}),
      });
      showToast("Policy draft updated. Discrepancies recalculated.");
      await openPolicyDetail(detail.id);
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not update policy draft.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify() {
    if (!detail) return;
    setBusy(true);
    try {
      await reviewPolicyV2(user?.csrf ?? "", detail.id, {
        version: detail.version,
        decision: "verified",
        note: reviewNote.trim() || "Verified against PDF.",
      });
      showToast(`Version v${detail.version} verified. Ready to approve & issue.`);
      await openPolicyDetail(detail.id);
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Verification failed.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove() {
    if (!detail) return;
    const currentReview = detail.reviews.find(
      (r) => r.policyVersion === detail.version && r.decision === "verified"
    );
    if (!currentReview) return;

    setBusy(true);
    try {
      const issued = await approvePolicyV2(user?.csrf ?? "", detail.id, {
        version: detail.version,
        reviewId: currentReview.id,
      });
      showToast(
        `Policy ${detail.number} issued (v${issued.version}). Commission & renewal queued.`
      );
      await openPolicyDetail(detail.id);
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Policy approval failed.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  const issuedCount = policies.filter((p) => p.state === "issued").length;
  const draftCount = policies.filter((p) => p.state === "draft").length;
  const discrepancyCount = policies.filter(
    (p) => p.discrepancies.length > 0
  ).length;

  const currentVerifiedReview = detail
    ? detail.reviews.find(
        (r) => r.policyVersion === detail.version && r.decision === "verified"
      )
    : undefined;

  return (
    <div>
      <PageHeader
        eyebrow="Operations · Phase 8"
        title="Policy Register & Verification"
        description="Create policy drafts from confirmed payments and clean PDFs, resolve discrepancies, verify exact versions, and issue policies."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadAll()}
              disabled={loading}
            >
              <RefreshCw size={14} />
              Refresh
            </Button>
            {eligible.length > 0 && (
              <Button size="sm" onClick={() => openCreateModal(eligible[0])}>
                <Plus size={14} />
                Create policy draft
              </Button>
            )}
          </div>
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

      {/* KPI Strip */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Total policies",
            value: policies.length,
            note: "In current filter",
            icon: FileCheck2,
          },
          {
            label: "Issued policies",
            value: issuedCount,
            note: "Commission & renewal active",
            icon: ShieldCheck,
          },
          {
            label: "Drafts in review",
            value: draftCount,
            note: "Awaiting verification",
            icon: RefreshCw,
          },
          {
            label: "Open discrepancies",
            value: discrepancyCount,
            note: "Blocked until resolved",
            icon: ShieldAlert,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="flex items-start justify-between gap-3 p-5 sm:p-5">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {kpi.label}
                  </p>
                  <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
                    {kpi.value}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                    {kpi.note}
                  </p>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF5FF] text-[#1E4D8C] dark:bg-sky-500/15 dark:text-[#93C5FD]">
                  <Icon size={18} />
                </span>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Ready for policy draft */}
      {eligible.length > 0 && (
        <Card className="mb-6 border-[#BAE6FD] bg-[#F0F9FF]/70 dark:border-sky-500/30 dark:bg-sky-950/20">
          <CardHeader className="pb-3">
            <div>
              <CardTitle className="text-sm">
                Ready for policy draft ({eligible.length})
              </CardTitle>
              <CardDescription>
                Cases with confirmed payment and a clean uploaded PDF.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2.5 pt-0">
            {eligible.map((c) => (
              <button
                key={c.leadId}
                type="button"
                onClick={() => openCreateModal(c)}
                className="flex items-center gap-2 rounded-xl border border-[#BAE6FD] bg-white px-3.5 py-2 text-left text-xs shadow-xs transition hover:border-[#1E4D8C] dark:border-slate-700 dark:bg-slate-900"
              >
                <Plus size={14} className="text-[#1E4D8C]" />
                <span>
                  <strong className="text-slate-900 dark:text-slate-100">
                    {c.customerName}
                  </strong>{" "}
                  <span className="text-slate-500">
                    · {c.insurer} · {formatCurrency(Math.round(c.payable / 100))}
                  </span>
                </span>
              </button>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Policy Register Table */}
      <Card>
        <CardHeader className="flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div>
            <CardTitle>Broker policy register</CardTitle>
            <CardDescription>
              Every edit increments the policy version and invalidates prior
              reviews.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by product"
              value={productFilter}
              onChange={(e) =>
                setProductFilter(e.target.value as "all" | PolicyProduct)
              }
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-[#1E4D8C] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="all">All products</option>
              <option value="motor">Motor</option>
              <option value="health">Health</option>
              <option value="life">Life</option>
              <option value="sme">SME</option>
            </select>
            <select
              aria-label="Filter by state"
              value={stateFilter}
              onChange={(e) =>
                setStateFilter(e.target.value as "all" | PolicyState)
              }
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-[#1E4D8C] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="all">All states</option>
              <option value="draft">Draft</option>
              <option value="issued">Issued</option>
            </select>
          </div>
        </CardHeader>

        {loading ? (
          <CardContent className="py-10 text-center text-xs text-slate-500">
            Loading policy register...
          </CardContent>
        ) : policies.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={FileCheck2}
              title="No policies created yet"
              description="Once a case has a confirmed payment and a clean uploaded PDF, create a policy draft here to verify and issue it."
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <th className="px-6 py-3">Policy &amp; Customer</th>
                  <th className="px-4 py-3">Insurer / Product</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3 text-right">Net / Gross</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {policies.map((p) => (
                  <tr
                    key={p.id}
                    className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                  >
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {p.number || "Pending number"}{" "}
                        <span className="ml-1 font-mono text-[11px] font-normal text-slate-400">
                          v{p.version}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">{p.customerName}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        {p.insurer}
                      </p>
                      <p className="text-[11px] uppercase text-slate-400">
                        {p.product}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {p.startDate} → {p.expiryDate}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {formatCurrency(Math.round(p.gross / 100))}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Net {formatCurrency(Math.round(p.net / 100))}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-col items-start gap-1">
                        <Badge tone={STATE_TONE[p.state]}>{p.state}</Badge>
                        {p.discrepancies.length > 0 && (
                          <span className="text-[11px] font-medium text-rose-600">
                            {p.discrepancies.length} discrepancy
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <Button
                        size="sm"
                        variant={p.state === "draft" ? "primary" : "secondary"}
                        onClick={() => void openPolicyDetail(p.id)}
                      >
                        {p.state === "draft" ? "Verify & Issue" : "View Policy"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create Policy Draft Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        eyebrow="Phase 8 · Policy Draft"
        title={`Create draft · ${selectedCase?.customerName ?? ""}`}
        description="Creates Policy v1 linked to the confirmed payment and clean PDF."
      >
        <form onSubmit={handleCreateDraft} className="space-y-4">
          <TextField
            label="Policy number"
            required
            placeholder="e.g. POL-2026-0001"
            value={createNumber}
            onChange={(e) => setCreateNumber(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Start date"
              type="date"
              required
              value={createStart}
              onChange={(e) => setCreateStart(e.target.value)}
            />
            <TextField
              label="Expiry date"
              type="date"
              required
              value={createExpiry}
              onChange={(e) => setCreateExpiry(e.target.value)}
            />
          </div>

          {selectedCase?.product === "motor" && (
            <TextField
              label="Vehicle registration"
              required
              placeholder="e.g. KA01AB1234"
              value={createReg}
              onChange={(e) => setCreateReg(e.target.value)}
            />
          )}
          {selectedCase?.product === "health" && (
            <TextField
              label="Health plan type"
              required
              placeholder="e.g. Family Floater"
              value={createPlan}
              onChange={(e) => setCreatePlan(e.target.value)}
            />
          )}
          {selectedCase?.product === "life" && (
            <TextField
              label="Nominee name"
              required
              placeholder="e.g. Spouse / Parent"
              value={createNominee}
              onChange={(e) => setCreateNominee(e.target.value)}
            />
          )}
          {selectedCase?.product === "sme" && (
            <TextField
              label="Business / asset type"
              required
              placeholder="e.g. Warehouse Fire Cover"
              value={createBiz}
              onChange={(e) => setCreateBiz(e.target.value)}
            />
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? "Creating..." : "Create draft v1"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Verify & Issue Policy Modal */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        eyebrow={`Policy ${detail?.id ?? ""} · v${detail?.version ?? 1} · ${detail?.state?.toUpperCase() ?? ""}`}
        title={`${detail?.customerName ?? ""} (${detail?.insurer ?? ""})`}
        description="Edit details if needed (increments version), verify against PDF, then approve & issue."
      >
        {detail && (
          <div className="space-y-4">
            {detail.discrepancies.length > 0 && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                <p className="font-semibold">Discrepancies to resolve:</p>
                <ul className="mt-1 list-disc pl-4">
                  {detail.discrepancies.map((msg) => (
                    <li key={msg}>{msg}</li>
                  ))}
                </ul>
              </div>
            )}

            <form onSubmit={handleSaveEdits} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <TextField
                  label="Policy number"
                  disabled={detail.state === "issued"}
                  value={editNumber}
                  onChange={(e) => setEditNumber(e.target.value)}
                />
                <TextField
                  label="Net premium (INR)"
                  type="number"
                  disabled={detail.state === "issued"}
                  value={editNetInr}
                  onChange={(e) => setEditNetInr(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <TextField
                  label="Start date"
                  type="date"
                  disabled={detail.state === "issued"}
                  value={editStart}
                  onChange={(e) => setEditStart(e.target.value)}
                />
                <TextField
                  label="Expiry date"
                  type="date"
                  disabled={detail.state === "issued"}
                  value={editExpiry}
                  onChange={(e) => setEditExpiry(e.target.value)}
                />
              </div>

              {detail.product === "motor" && (
                <div className="grid grid-cols-3 gap-2">
                  <TextField
                    label="Registration"
                    disabled={detail.state === "issued"}
                    value={editReg}
                    onChange={(e) => setEditReg(e.target.value)}
                  />
                  <TextField
                    label="OD (INR)"
                    type="number"
                    disabled={detail.state === "issued"}
                    value={editOdInr}
                    onChange={(e) => setEditOdInr(e.target.value)}
                  />
                  <TextField
                    label="TP (INR)"
                    type="number"
                    disabled={detail.state === "issued"}
                    value={editTpInr}
                    onChange={(e) => setEditTpInr(e.target.value)}
                  />
                </div>
              )}
              {detail.product === "health" && (
                <TextField
                  label="Health plan type"
                  disabled={detail.state === "issued"}
                  value={editPlan}
                  onChange={(e) => setEditPlan(e.target.value)}
                />
              )}
              {detail.product === "life" && (
                <TextField
                  label="Nominee"
                  disabled={detail.state === "issued"}
                  value={editNominee}
                  onChange={(e) => setEditNominee(e.target.value)}
                />
              )}
              {detail.product === "sme" && (
                <TextField
                  label="Business / asset type"
                  disabled={detail.state === "issued"}
                  value={editBiz}
                  onChange={(e) => setEditBiz(e.target.value)}
                />
              )}

              {detail.state === "draft" && (
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                  >
                    Save edits (creates v{detail.version + 1})
                  </Button>
                </div>
              )}
            </form>

            {detail.state === "draft" && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Verification &amp; Issuance (v{detail.version})
                </p>
                {!currentVerifiedReview ? (
                  <div className="mt-2 space-y-2.5">
                    <TextField
                      label="Reviewer note"
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                    />
                    <Button
                      size="sm"
                      disabled={busy || detail.discrepancies.length > 0}
                      onClick={() => void handleVerify()}
                    >
                      <ShieldCheck size={14} />
                      Mark v{detail.version} as Verified
                    </Button>
                  </div>
                ) : (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-emerald-700 dark:text-emerald-300">
                      Verified on v{detail.version}: "{currentVerifiedReview.note}"
                    </p>
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleApprove()}
                    >
                      <CheckCircle2 size={14} />
                      Approve &amp; Issue Policy
                    </Button>
                  </div>
                )}
              </div>
            )}

            {detail.state === "issued" && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                <strong>Policy Issued</strong> · Commission:{" "}
                <span className="uppercase">{detail.commissionStatus}</span> ·
                Renewal:{" "}
                <span className="uppercase">{detail.renewalStatus}</span>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
