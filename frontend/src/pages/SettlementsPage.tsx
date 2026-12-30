import {
  AlertTriangle,
  Banknote,
  BookOpen,
  CheckCircle2,
  CreditCard,
  RefreshCw,
  ShieldCheck,
  XCircle,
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
import {
  confirmTransferEventV2,
  createSettlementV2,
  decideSettlementV2,
  fetchJournalsV2,
  fetchObligationsV2,
  fetchSettlementsV2,
  type JournalItem,
  type ObligationItem,
  type ObligationState,
  type SettlementItem,
  type SettlementState,
} from "../services/finance.service";
import { formatCurrency } from "../utils/format";

const OB_TONE: Record<ObligationState, BadgeTone> = {
  open: "warning",
  partial: "info",
  settled: "success",
};

const ST_TONE: Record<SettlementState, BadgeTone> = {
  pending: "warning",
  processing: "info",
  settled: "success",
  rejected: "danger",
  held: "danger",
};

export default function SettlementsPage() {
  const { user } = useApp();
  const [tab, setTab] = useState<"obligations" | "settlements" | "journals">(
    "obligations"
  );
  const [obligations, setObligations] = useState<ObligationItem[]>([]);
  const [settlements, setSettlements] = useState<SettlementItem[]>([]);
  const [journals, setJournals] = useState<JournalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Prepare settlement modal
  const [prepOb, setPrepOb] = useState<ObligationItem | null>(null);
  const [payoutInr, setPayoutInr] = useState("");
  const [bankAccount, setBankAccount] = useState("HDFC Operating Bank");
  const [batchRef, setBatchRef] = useState(
    `BATCH-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}`
  );

  const [toast, setToast] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  function showToast(text: string, type: "success" | "error" = "success") {
    setToast({ text, type });
    setTimeout(() => setToast(null), 5500);
  }

  async function loadAll() {
    setLoading(true);
    try {
      const [obRes, stRes, jrRes] = await Promise.all([
        fetchObligationsV2(),
        fetchSettlementsV2(),
        fetchJournalsV2(),
      ]);
      setObligations(obRes.items);
      setSettlements(stRes.items);
      setJournals(jrRes.items);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not load finance data.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openPrepareModal(ob: ObligationItem) {
    setPrepOb(ob);
    setPayoutInr(String(Math.round(ob.open / 100)));
  }

  async function handlePrepare(e: FormEvent) {
    e.preventDefault();
    if (!prepOb) return;
    setBusy(true);
    try {
      const res = await createSettlementV2(user?.csrf ?? "", {
        items: [
          {
            id: prepOb.id,
            amount: Math.round(Number(payoutInr || 0) * 100),
            version: prepOb.version,
          },
        ],
        account: bankAccount.trim(),
        reference: batchRef.trim(),
      });
      showToast(
        `Settlement ${res.id} prepared (pending approval by a different user).`
      );
      setPrepOb(null);
      await loadAll();
      setTab("settlements");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to prepare settlement.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDecision(
    s: SettlementItem,
    decision: "approve" | "reject"
  ) {
    setBusy(true);
    try {
      const res = await decideSettlementV2(user?.csrf ?? "", s.id, {
        decision,
        version: s.version,
      });
      showToast(`Settlement ${s.id} is now ${res.state}.`);
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Decision failed.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSimulateTransfer(s: SettlementItem) {
    setBusy(true);
    try {
      const res = await confirmTransferEventV2(user?.csrf ?? "", {
        eventId: `ev_${Date.now()}`,
        transfer: s.id,
        reference: s.reference,
        amount: s.totalAmount,
        result: "success",
      });
      showToast(
        `Transfer confirmed (${res.state}). Balanced journal ${res.journalId ?? ""} posted.`
      );
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Transfer confirmation failed.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  const totalOpen = obligations.reduce((s, o) => s + o.open, 0);
  const totalPaid = obligations.reduce((s, o) => s + o.paid, 0);
  const totalDebits = journals.reduce((s, j) => s + j.totalDebits, 0);
  const totalCredits = journals.reduce((s, j) => s + j.totalCredits, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Accounts & Finance · Phase 11"
        title="Settlements & Double-Entry Ledger"
        description="Prepare payouts from open commission obligations, enforce separation-of-duties approval, and post balanced journals."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadAll()}
            disabled={loading}
          >
            <RefreshCw size={14} />
            Refresh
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

      {/* KPI Strip */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          {
            label: "Open payables",
            value: formatCurrency(Math.round(totalOpen / 100)),
            note: "Available to settle",
            icon: CreditCard,
          },
          {
            label: "Total settled",
            value: formatCurrency(Math.round(totalPaid / 100)),
            note: "Confirmed bank payouts",
            icon: Banknote,
          },
          {
            label: "Trial balance",
            value:
              totalDebits === totalCredits
                ? `Balanced (${formatCurrency(Math.round(totalDebits / 100))})`
                : "Mismatch",
            note: `${journals.length} immutable journal(s)`,
            icon: BookOpen,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="flex items-start justify-between gap-3 p-5">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {kpi.label}
                  </p>
                  <p className="mt-1.5 text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {kpi.value}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">{kpi.note}</p>
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF5FF] text-[#1E4D8C] dark:bg-sky-500/15 dark:text-[#93C5FD]">
                  <Icon size={18} />
                </span>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Tabs */}
      <div className="mb-4 flex gap-2 border-b border-slate-200 dark:border-slate-800">
        {(
          [
            ["obligations", `Open payables (${obligations.length})`],
            ["settlements", `Settlements (${settlements.length})`],
            ["journals", `Journals (${journals.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
              tab === key
                ? "border-[#1E4D8C] text-[#1E4D8C] dark:text-[#93C5FD]"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "obligations" && (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-4 dark:border-slate-800">
            <CardTitle>Commission payable obligations</CardTitle>
            <CardDescription>
              Auto-created from posted commissions. Prepare partial or full
              payouts.
            </CardDescription>
          </CardHeader>
          {obligations.length === 0 ? (
            <CardContent>
              <EmptyState
                icon={CreditCard}
                title="No payable obligations yet"
                description="Post a commission in Phase 10 (Commissions) to generate a payable obligation."
              />
            </CardContent>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                    <th className="px-6 py-3">Policy &amp; Customer</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Reserved / Paid</th>
                    <th className="px-4 py-3 text-right">Open Balance</th>
                    <th className="px-4 py-3">State</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {obligations.map((o) => (
                    <tr
                      key={o.id}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                    >
                      <td className="px-6 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {o.policyNumber}{" "}
                          <span className="font-mono text-[11px] font-normal text-slate-400">
                            v{o.version}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">
                          {o.customerName} · {o.insurer}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {formatCurrency(Math.round(o.total / 100))}
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs tabular-nums text-slate-500">
                        {formatCurrency(Math.round(o.reserved / 100))} /{" "}
                        {formatCurrency(Math.round(o.paid / 100))}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(Math.round(o.open / 100))}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge tone={OB_TONE[o.state]}>{o.state}</Badge>
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        {o.open > 0 ? (
                          <Button
                            size="sm"
                            onClick={() => openPrepareModal(o)}
                          >
                            Prepare payout
                          </Button>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Allocated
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
      )}

      {tab === "settlements" && (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-4 dark:border-slate-800">
            <CardTitle>Payout settlements &amp; approval</CardTitle>
            <CardDescription>
              Separation of duties enforced: a different user must approve or
              reject a prepared settlement.
            </CardDescription>
          </CardHeader>
          {settlements.length === 0 ? (
            <CardContent>
              <EmptyState
                icon={ShieldCheck}
                title="No settlements prepared"
                description="Prepare a payout from Open Payables to submit it for approval."
              />
            </CardContent>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                    <th className="px-6 py-3">Reference &amp; Bank</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">State</th>
                    <th className="px-4 py-3">Journal</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {settlements.map((s) => (
                    <tr
                      key={s.id}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                    >
                      <td className="px-6 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {s.reference}{" "}
                          <span className="font-mono text-[11px] font-normal text-slate-400">
                            v{s.version}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">{s.account}</p>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(Math.round(s.totalAmount / 100))}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge tone={ST_TONE[s.state]}>{s.state}</Badge>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-500">
                        {s.journalId ?? "—"}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {s.state === "pending" && (
                            <>
                              <Button
                                size="sm"
                                disabled={busy}
                                onClick={() => void handleDecision(s, "approve")}
                              >
                                <ShieldCheck size={13} />
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={busy}
                                onClick={() => void handleDecision(s, "reject")}
                              >
                                <XCircle size={13} />
                                Reject
                              </Button>
                            </>
                          )}
                          {s.state === "processing" && (
                            <Button
                              size="sm"
                              disabled={busy}
                              onClick={() => void handleSimulateTransfer(s)}
                            >
                              Confirm bank transfer
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === "journals" && (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-4 dark:border-slate-800">
            <CardTitle>Double-entry journal ledger</CardTitle>
            <CardDescription>
              Immutable balanced entries (Total Debits = Total Credits).
            </CardDescription>
          </CardHeader>
          {journals.length === 0 ? (
            <CardContent>
              <EmptyState
                icon={BookOpen}
                title="No journal entries yet"
                description="Journals are posted automatically when commission obligations accrue or settlements complete."
              />
            </CardContent>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                    <th className="px-6 py-3">Journal &amp; Reference</th>
                    <th className="px-4 py-3">Debit Account(s)</th>
                    <th className="px-4 py-3">Credit Account(s)</th>
                    <th className="px-6 py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {journals.map((j) => (
                    <tr
                      key={j.id}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                    >
                      <td className="px-6 py-3.5">
                        <p className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {j.id}
                        </p>
                        <p className="text-xs text-slate-500">{j.reference}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700 dark:text-slate-300">
                        {j.debits.map((d) => d.account).join(", ")}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700 dark:text-slate-300">
                        {j.credits.map((c) => c.account).join(", ")}
                      </td>
                      <td className="px-6 py-3.5 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(Math.round(j.totalDebits / 100))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Prepare Payout Modal */}
      <Modal
        open={Boolean(prepOb)}
        onClose={() => setPrepOb(null)}
        eyebrow="POST /v2/settlements"
        title={`Prepare payout · ${prepOb?.policyNumber ?? ""}`}
        description="Reserves funds from the open obligation for approval."
      >
        <form onSubmit={handlePrepare} className="space-y-4">
          <TextField
            label="Payout amount (INR)"
            type="number"
            required
            value={payoutInr}
            onChange={(e) => setPayoutInr(e.target.value)}
          />
          <TextField
            label="Bank / payment account"
            required
            value={bankAccount}
            onChange={(e) => setBankAccount(e.target.value)}
          />
          <TextField
            label="Batch reference"
            required
            value={batchRef}
            onChange={(e) => setBatchRef(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setPrepOb(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Preparing..." : "Reserve & Submit"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
