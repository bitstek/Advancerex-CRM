import {
  AlertTriangle,
  CheckCircle2,
  LifeBuoy,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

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
import { fetchPoliciesV2, type PolicyListItem } from "../services/policies.service";
import {
  createClaimForPolicyV2,
  fetchClaimsV2,
  updateClaimV2,
  type ClaimItem,
  type ClaimState,
} from "../services/servicing.service";
import { formatCurrency } from "../utils/format";

const STATE_TONE: Record<ClaimState, BadgeTone> = {
  open: "info",
  survey: "warning",
  assessed: "warning",
  settled: "success",
  rejected: "danger",
};

export default function ClaimsPage() {
  const { user } = useApp();
  const [claims, setClaims] = useState<ClaimItem[]>([]);
  const [issuedPolicies, setIssuedPolicies] = useState<PolicyListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [stateFilter, setStateFilter] = useState<"all" | ClaimState>("all");

  // Register claim modal
  const [openCreate, setOpenCreate] = useState(false);
  const [policyId, setPolicyId] = useState("");
  const [lossDate, setLossDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [description, setDescription] = useState("");
  const [estimatedInr, setEstimatedInr] = useState("");

  // Update claim modal
  const [editing, setEditing] = useState<ClaimItem | null>(null);
  const [nextState, setNextState] = useState<ClaimState>("survey");
  const [surveyor, setSurveyor] = useState("");
  const [settledInr, setSettledInr] = useState("");
  const [settlementRef, setSettlementRef] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");

  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  function showToast(text: string, type: "success" | "error" = "success") {
    setToast({ text, type });
    setTimeout(() => setToast(null), 5000);
  }

  async function loadAll() {
    setLoading(true);
    try {
      const [clRes, polRes] = await Promise.all([
        fetchClaimsV2(stateFilter),
        fetchPoliciesV2({ state: "issued" }),
      ]);
      setClaims(clRes.items);
      setIssuedPolicies(polRes.items);
      if (!policyId && polRes.items.length > 0) {
        setPolicyId(polRes.items[0].id);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not load claims.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateFilter]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!policyId) return;
    setBusy(true);
    try {
      const created = await createClaimForPolicyV2(
        user?.csrf ?? "",
        policyId,
        {
          lossDate,
          description: description.trim(),
          estimatedAmount: estimatedInr
            ? Math.round(Number(estimatedInr) * 100)
            : undefined,
        }
      );
      showToast(`Claim ${created.id} registered (${created.state}).`);
      setOpenCreate(false);
      setDescription("");
      setEstimatedInr("");
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to register claim.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  function openEditModal(c: ClaimItem) {
    setEditing(c);
    setNextState(c.state === "open" ? "survey" : c.state === "survey" ? "assessed" : "settled");
    setSurveyor(c.surveyor ?? "");
    setSettledInr(
      c.settledAmount !== undefined
        ? String(Math.round(c.settledAmount / 100))
        : ""
    );
    setSettlementRef(c.settlementRef ?? "");
    setRejectionReason(c.rejectionReason ?? "");
  }

  async function handleUpdate(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    try {
      const res = await updateClaimV2(user?.csrf ?? "", editing.id, {
        version: editing.version,
        state: nextState,
        surveyor: surveyor.trim() || undefined,
        settledAmount: settledInr
          ? Math.round(Number(settledInr) * 100)
          : undefined,
        settlementRef: settlementRef.trim() || undefined,
        rejectionReason: rejectionReason.trim() || undefined,
      });
      showToast(`Claim updated to ${res.state} (v${res.version}).`);
      setEditing(null);
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to update claim.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Servicing · Phase 9"
        title="Claims Management"
        description="Register claims against active issued policies, verify coverage on the loss date, and track survey to settlement."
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
            <Button
              size="sm"
              disabled={issuedPolicies.length === 0}
              onClick={() => setOpenCreate(true)}
            >
              <Plus size={14} />
              Register claim
            </Button>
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

      <Card>
        <CardHeader className="flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div>
            <CardTitle>Claims register</CardTitle>
            <CardDescription>
              Settlement requires a payment reference; rejection requires a reason.
            </CardDescription>
          </div>
          <select
            aria-label="Filter by state"
            value={stateFilter}
            onChange={(e) =>
              setStateFilter(e.target.value as "all" | ClaimState)
            }
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-[#1E4D8C] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">All states</option>
            <option value="open">Open</option>
            <option value="survey">Survey</option>
            <option value="assessed">Assessed</option>
            <option value="settled">Settled</option>
            <option value="rejected">Rejected</option>
          </select>
        </CardHeader>

        {loading ? (
          <CardContent className="py-10 text-center text-xs text-slate-500">
            Loading claims...
          </CardContent>
        ) : claims.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={LifeBuoy}
              title="No claims registered"
              description="Register a claim for an issued policy to track assessment, surveyor assignment, and settlement."
              action={
                issuedPolicies.length > 0 ? (
                  <Button size="sm" onClick={() => setOpenCreate(true)}>
                    <Plus size={14} />
                    Register claim
                  </Button>
                ) : undefined
              }
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <th className="px-6 py-3">Claim &amp; Policy</th>
                  <th className="px-4 py-3">Loss Date &amp; Incident</th>
                  <th className="px-4 py-3">Surveyor / Ref</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {claims.map((c) => (
                  <tr
                    key={c.id}
                    className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                  >
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {c.policyNumber}{" "}
                        <span className="font-mono text-[11px] font-normal text-slate-400">
                          v{c.version}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">
                        {c.customerName} · {c.insurer}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-mono text-xs text-slate-700 dark:text-slate-300">
                        {c.lossDate}
                      </p>
                      <p className="text-xs text-slate-500">{c.description}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                      {c.surveyor && <p>Surveyor: {c.surveyor}</p>}
                      {c.settlementRef && (
                        <p className="text-emerald-600">
                          Ref: {c.settlementRef}{" "}
                          {c.settledAmount
                            ? `(${formatCurrency(Math.round(c.settledAmount / 100))})`
                            : ""}
                        </p>
                      )}
                      {c.rejectionReason && (
                        <p className="text-rose-600">{c.rejectionReason}</p>
                      )}
                      {!c.surveyor && !c.settlementRef && !c.rejectionReason && "—"}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={STATE_TONE[c.state]}>{c.state}</Badge>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      {c.state !== "settled" && c.state !== "rejected" ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => openEditModal(c)}
                        >
                          Update status
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-400">Closed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={openCreate}
        onClose={() => setOpenCreate(false)}
        eyebrow="POST /v2/policies/:id/claims"
        title="Register new claim"
        description="Checks that the loss date falls within the active policy coverage period."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Issued policy
            </label>
            <select
              value={policyId}
              onChange={(e) => setPolicyId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-[#1E4D8C] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {issuedPolicies.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.number} · {p.customerName} ({p.startDate} → {p.expiryDate})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Loss date"
              type="date"
              required
              value={lossDate}
              onChange={(e) => setLossDate(e.target.value)}
            />
            <TextField
              label="Estimated amount (INR)"
              type="number"
              placeholder="e.g. 25000"
              value={estimatedInr}
              onChange={(e) => setEstimatedInr(e.target.value)}
            />
          </div>
          <TextField
            label="Incident description"
            required
            placeholder="e.g. Front bumper and headlight damage"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setOpenCreate(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Registering..." : "Register claim"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        eyebrow={`PATCH /v2/claims/${editing?.id ?? ""} · v${editing?.version ?? 1}`}
        title={`Update claim · ${editing?.policyNumber ?? ""}`}
        description="Advance claim workflow state with required assessment or settlement details."
      >
        <form onSubmit={handleUpdate} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Next state
            </label>
            <select
              value={nextState}
              onChange={(e) => setNextState(e.target.value as ClaimState)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-[#1E4D8C] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="survey">Survey</option>
              <option value="assessed">Assessed</option>
              <option value="settled">Settled</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          <TextField
            label="Surveyor ID / Name"
            placeholder="e.g. Suresh Verma"
            value={surveyor}
            onChange={(e) => setSurveyor(e.target.value)}
          />
          {nextState === "settled" && (
            <div className="grid grid-cols-2 gap-3">
              <TextField
                label="Settlement reference"
                required
                placeholder="e.g. UTR-992817"
                value={settlementRef}
                onChange={(e) => setSettlementRef(e.target.value)}
              />
              <TextField
                label="Settled amount (INR)"
                type="number"
                value={settledInr}
                onChange={(e) => setSettledInr(e.target.value)}
              />
            </div>
          )}
          {nextState === "rejected" && (
            <TextField
              label="Rejection reason"
              required
              placeholder="e.g. Policy exclusion / pre-existing damage"
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
            />
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setEditing(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Updating..." : "Save claim status"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
