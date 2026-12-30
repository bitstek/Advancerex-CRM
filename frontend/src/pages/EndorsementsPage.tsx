import {
  AlertTriangle,
  CheckCircle2,
  FilePenLine,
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
  approveEndorsementV2,
  createEndorsementV2,
  fetchEndorsementsV2,
  type EndorsementItem,
  type EndorsementState,
} from "../services/servicing.service";
import { formatCurrency } from "../utils/format";

const STATE_TONE: Record<EndorsementState, BadgeTone> = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
};

export default function EndorsementsPage() {
  const { user } = useApp();
  const [items, setItems] = useState<EndorsementItem[]>([]);
  const [issuedPolicies, setIssuedPolicies] = useState<PolicyListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [stateFilter, setStateFilter] = useState<"all" | EndorsementState>(
    "all"
  );

  const [openCreate, setOpenCreate] = useState(false);
  const [policyId, setPolicyId] = useState("");
  const [effective, setEffective] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [netDeltaInr, setNetDeltaInr] = useState("500");
  const [reason, setReason] = useState("");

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
      const [enRes, polRes] = await Promise.all([
        fetchEndorsementsV2(stateFilter),
        fetchPoliciesV2({ state: "issued" }),
      ]);
      setItems(enRes.items);
      setIssuedPolicies(polRes.items);
      if (!policyId && polRes.items.length > 0) {
        setPolicyId(polRes.items[0].id);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not load endorsements.",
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
    const policy = issuedPolicies.find((p) => p.id === policyId);
    if (!policy) return;
    setBusy(true);
    try {
      const created = await createEndorsementV2(user?.csrf ?? "", policy.id, {
        version: policy.version,
        effective,
        netDelta: Math.round(Number(netDeltaInr || 0) * 100),
        reason: reason.trim(),
      });
      showToast(`Endorsement ${created.id} created (pending approval).`);
      setOpenCreate(false);
      setReason("");
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to create endorsement.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove(item: EndorsementItem) {
    const policy = issuedPolicies.find((p) => p.id === item.policyId);
    const currentVersion = policy?.version ?? item.policyVersion;
    setBusy(true);
    try {
      const res = await approveEndorsementV2(user?.csrf ?? "", item.id, {
        policyVersion: currentVersion,
      });
      showToast(
        `Endorsement approved! Policy updated to v${res.policyVersion} (commission: ${res.calculation}).`
      );
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not approve endorsement.",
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
        title="Policy Endorsements"
        description="Record mid-year policy changes, adjust net premium deltas, and increment policy versions on approval."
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
              New endorsement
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
            <CardTitle>Endorsement requests</CardTitle>
            <CardDescription>
              Approving an endorsement creates a new policy version and queues a
              commission delta.
            </CardDescription>
          </div>
          <select
            aria-label="Filter by state"
            value={stateFilter}
            onChange={(e) =>
              setStateFilter(e.target.value as "all" | EndorsementState)
            }
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-[#1E4D8C] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">All states</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
          </select>
        </CardHeader>

        {loading ? (
          <CardContent className="py-10 text-center text-xs text-slate-500">
            Loading endorsements...
          </CardContent>
        ) : items.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={FilePenLine}
              title="No endorsements yet"
              description="Create an endorsement on any issued policy to record cover changes or premium adjustments."
              action={
                issuedPolicies.length > 0 ? (
                  <Button size="sm" onClick={() => setOpenCreate(true)}>
                    <Plus size={14} />
                    New endorsement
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
                  <th className="px-6 py-3">Policy &amp; Customer</th>
                  <th className="px-4 py-3">Effective &amp; Reason</th>
                  <th className="px-4 py-3 text-right">Net Delta</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                  >
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {item.policyNumber}{" "}
                        <span className="font-mono text-[11px] font-normal text-slate-400">
                          v{item.approvedPolicyVersion ?? item.policyVersion}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.customerName} · {item.insurer}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-mono text-xs text-slate-700 dark:text-slate-300">
                        {item.effective}
                      </p>
                      <p className="text-xs text-slate-500">{item.reason}</p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {item.netDelta >= 0 ? "+" : ""}
                      {formatCurrency(Math.round(item.netDelta / 100))}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={STATE_TONE[item.state]}>{item.state}</Badge>
                      {item.calculation === "delta_pending" && (
                        <p className="mt-1 font-mono text-[11px] text-slate-400">
                          delta_pending
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      {item.state === "pending" ? (
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleApprove(item)}
                        >
                          Approve endorsement
                        </Button>
                      ) : (
                        <span className="text-xs text-emerald-600">
                          Applied (v{item.approvedPolicyVersion})
                        </span>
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
        eyebrow="POST /v2/policies/:id/endorsements"
        title="Request policy endorsement"
        description="Creates a pending endorsement against the current issued policy version."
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
                  {p.number} (v{p.version}) · {p.customerName}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Effective date"
              type="date"
              required
              value={effective}
              onChange={(e) => setEffective(e.target.value)}
            />
            <TextField
              label="Net premium delta (INR)"
              type="number"
              required
              value={netDeltaInr}
              onChange={(e) => setNetDeltaInr(e.target.value)}
            />
          </div>
          <TextField
            label="Endorsement reason"
            required
            placeholder="e.g. Cover increase / add accessories"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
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
              {busy ? "Creating..." : "Create endorsement"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
