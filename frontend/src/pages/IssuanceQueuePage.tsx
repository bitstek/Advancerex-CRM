import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Copy,
  CreditCard,
  Link2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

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
import { useApp } from "../context/AppContext";
import {
  createPaymentLinkV2,
  fetchIssuanceQueueV2,
  fetchPaymentStatusV2,
  simulateWebhookEventV2,
  type IssuanceQueueItem,
  type QueueStatus,
} from "../services/payments.service";
import { formatCurrency } from "../utils/format";

const STATUS_META: Record<
  QueueStatus,
  { label: string; tone: BadgeTone; nextAction: string }
> = {
  needs_link: {
    label: "Needs link",
    tone: "neutral",
    nextAction: "Create payment link",
  },
  pending: {
    label: "Pending",
    tone: "warning",
    nextAction: "Check status",
  },
  confirmed: {
    label: "Confirmed",
    tone: "success",
    nextAction: "Ready for PDF upload (Phase 7/8)",
  },
  mismatch: {
    label: "Mismatch",
    tone: "danger",
    nextAction: "Investigate",
  },
  failed: {
    label: "Failed",
    tone: "danger",
    nextAction: "Retry link",
  },
};

export default function IssuanceQueuePage() {
  const { user } = useApp();
  const [items, setItems] = useState<IssuanceQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [activeCase, setActiveCase] = useState<IssuanceQueueItem | null>(null);
  const [customAmountInr, setCustomAmountInr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (activeCase) {
      setCustomAmountInr(String(Math.round(activeCase.expectedAmount / 100)));
    }
  }, [activeCase?.leadId]);

  function showToast(text: string, type: "success" | "error" = "success") {
    const next = { type, text };
    setToast(next);
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }

  async function loadQueue() {
    setLoading(true);
    try {
      const res = await fetchIssuanceQueueV2();
      setItems(res.items);
      if (activeCase) {
        const refreshed = res.items.find(
          (i) => i.leadId === activeCase.leadId
        );
        if (refreshed) setActiveCase(refreshed);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not load issuance queue.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadQueue();
  }, []);

  const filtered = useMemo(() => {
    if (filter === "all") return items;
    return items.filter((i) => i.queueStatus === filter);
  }, [items, filter]);

  const counts = useMemo(
    () => ({
      total: items.length,
      confirmed: items.filter((i) => i.queueStatus === "confirmed").length,
      pending: items.filter((i) => i.queueStatus === "pending").length,
      mismatch: items.filter(
        (i) => i.queueStatus === "mismatch" || i.queueStatus === "failed"
      ).length,
    }),
    [items]
  );

  async function handleCreateLink(item: IssuanceQueueItem) {
    if (!item.quoteId || !item.quoteVersion) return;
    setBusy(true);
    try {
      const link = await createPaymentLinkV2(user?.csrf ?? "", {
        quoteId: item.quoteId,
        version: item.quoteVersion,
      });
      await loadQueue();
      showToast(
        `Payment link ${link.id} created for ${formatCurrency(Math.round(link.amount / 100))}. Any older links were expired.`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not create payment link.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckStatus(item: IssuanceQueueItem) {
    if (!item.paymentId) {
      setActiveCase(item);
      return;
    }
    setBusy(true);
    try {
      const status = await fetchPaymentStatusV2(item.paymentId);
      setActiveCase({
        ...item,
        queueStatus: status.state,
        paidAmount: status.amount,
        mismatchReason: status.mismatchReason,
      });
      showToast(`Verified payment ${status.id}: ${status.state}.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not check payment status.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSimulateWebhook(
    item: IssuanceQueueItem,
    mode: "custom" | "duplicate"
  ) {
    if (!item.linkId) return;
    const parsedInr = Number(customAmountInr);
    if (mode === "custom" && (!Number.isFinite(parsedInr) || parsedInr <= 0)) {
      showToast("Enter a valid positive INR amount to simulate.", "error");
      return;
    }

    setBusy(true);
    try {
      const eventId =
        mode === "duplicate" && item.providerEventId
          ? item.providerEventId
          : `ev_${Date.now()}`;
      const amount =
        mode === "duplicate"
          ? (item.paidAmount ?? item.expectedAmount)
          : Math.round(parsedInr * 100);

      const res = await simulateWebhookEventV2({
        eventId,
        linkId: item.linkId,
        amount,
        currency: "INR",
        result: "paid",
      });

      await loadQueue();
      if (res.deduplicated) {
        showToast(
          `Duplicate webhook (${eventId}) ignored safely — payment ${res.paymentId} unchanged.`
        );
      } else if (res.state === "mismatch") {
        showToast(`Mismatch flagged: ${res.mismatchReason}`, "error");
      } else {
        showToast(`Payment ${res.paymentId} confirmed!`);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Webhook simulation failed.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Operations · Phase 6"
        title="Payment & Issuance Queue"
        description="Bind payment links to selected quotes, verify provider webhooks idempotently, and block issuance on amount mismatches."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadQueue()}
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
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Cases awaiting action",
            value: counts.total,
            note: "Selected quotes",
            icon: ClipboardCheck,
          },
          {
            label: "Payment confirmed",
            value: counts.confirmed,
            note: "Ready for PDF upload",
            icon: ShieldCheck,
          },
          {
            label: "Pending confirmation",
            value: counts.pending,
            note: "Link active, awaiting funds",
            icon: Clock3,
          },
          {
            label: "Mismatch / blocked",
            value: counts.mismatch,
            note: "Issuance blocked until resolved",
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

      <Card>
        <CardHeader className="flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div>
            <CardTitle>Cases awaiting payment &amp; issuance</CardTitle>
            <CardDescription>
              A browser redirect alone never confirms funds; only verified
              webhook events confirm payment.
            </CardDescription>
          </div>
          <div className="flex flex-wrap rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-950/60">
            {(
              [
                ["all", "All"],
                ["needs_link", "Needs link"],
                ["pending", "Pending"],
                ["confirmed", "Confirmed"],
                ["mismatch", "Mismatch"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                  filter === key
                    ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </CardHeader>

        {loading ? (
          <CardContent className="py-10 text-center text-xs text-slate-500">
            Loading issuance queue...
          </CardContent>
        ) : filtered.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={CreditCard}
              title="No cases in this queue"
              description="Select an insurer quote on any lead in the Leads Desk to bring it into the Payment & Issuance Queue."
              action={
                <Link to="/leads">
                  <Button size="sm">Open Leads Desk</Button>
                </Link>
              }
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <th className="px-6 py-3">Case</th>
                  <th className="px-4 py-3">Insurer</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Next action</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((item) => {
                  const meta = STATUS_META[item.queueStatus];
                  return (
                    <tr
                      key={item.leadId}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                    >
                      <td className="px-6 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.customerName}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {item.leadId} · {item.product.toUpperCase()}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                        {item.insurer}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(Math.round(item.expectedAmount / 100))}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        {item.mismatchReason && (
                          <p
                            className="mt-1 max-w-[200px] truncate text-[11px] text-rose-600"
                            title={item.mismatchReason}
                          >
                            {item.mismatchReason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                        {item.queueStatus === "confirmed" && item.hasDocument
                          ? "Review draft / re-upload PDF"
                          : meta.nextAction}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {item.queueStatus === "needs_link" && (
                            <Button
                              size="sm"
                              disabled={busy}
                              onClick={() => void handleCreateLink(item)}
                            >
                              <Link2 size={13} />
                              Create link
                            </Button>
                          )}
                          {(item.queueStatus === "pending" ||
                            item.queueStatus === "mismatch" ||
                            item.queueStatus === "failed") && (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={busy}
                              onClick={() => void handleCheckStatus(item)}
                            >
                              {item.queueStatus === "mismatch"
                                ? "Investigate"
                                : "Check / Simulate"}
                            </Button>
                          )}
                          {item.queueStatus === "confirmed" && (
                            <>
                              <Link to={`/documents?leadId=${item.leadId}`}>
                                <Button
                                  size="sm"
                                  variant={item.hasDocument ? "secondary" : "primary"}
                                >
                                  {item.hasDocument ? "Review / Re-upload PDF" : "Upload PDF"}
                                </Button>
                              </Link>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => setActiveCase(item)}
                              >
                                Inspect
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Payment Inspection & Sandbox Simulator Modal */}
      <Modal
        open={Boolean(activeCase)}
        onClose={() => setActiveCase(null)}
        eyebrow={`Lead ${activeCase?.leadId ?? ""} · Quote ${activeCase?.quoteId ?? ""} (v${activeCase?.quoteVersion ?? 1})`}
        title={activeCase?.customerName ?? "Payment Case"}
        description="Compare quote payable amount, active payment link, and provider event confirmation."
      >
        {activeCase && (
          <div className="space-y-4 text-xs">
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-950/50">
              <div>
                <p className="text-slate-400">Expected payable</p>
                <p className="mt-0.5 text-base font-semibold text-slate-900 dark:text-slate-100">
                  {formatCurrency(Math.round(activeCase.expectedAmount / 100))}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Payment status</p>
                <div className="mt-1">
                  <Badge tone={STATUS_META[activeCase.queueStatus].tone}>
                    {STATUS_META[activeCase.queueStatus].label}
                  </Badge>
                </div>
              </div>
              <div>
                <p className="text-slate-400">Payment Link ID</p>
                <p className="mt-0.5 font-mono text-slate-800 dark:text-slate-200">
                  {activeCase.linkId ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Payment / Event ID</p>
                <p className="mt-0.5 font-mono text-slate-800 dark:text-slate-200">
                  {activeCase.paymentId ?? "Awaiting webhook"}
                </p>
              </div>
            </div>

            {activeCase.linkUrl && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
                <span className="truncate font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  {activeCase.linkUrl}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(activeCase.linkUrl!);
                    showToast("Payment link copied.");
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Copy size={12} />
                  Copy
                </button>
              </div>
            )}

            {activeCase.mismatchReason && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold">Normal issuance blocked</p>
                  <p className="mt-0.5">{activeCase.mismatchReason}</p>
                </div>
              </div>
            )}

            {/* Sandbox Simulator for testing without live gateway keys */}
            {activeCase.linkId && activeCase.queueStatus !== "confirmed" && (
              <div className="rounded-xl border border-[#BAE6FD] bg-[#EFF5FF] p-4 dark:border-sky-500/30 dark:bg-sky-500/10">
                <p className="font-semibold text-[#1E4D8C] dark:text-[#93C5FD]">
                  Sandbox Gateway Simulator (Dev)
                </p>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  Enter any paid amount in INR to simulate a gateway callback
                  (exact amount confirms; any other amount triggers Mismatch):
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    aria-label="Simulated paid amount in INR"
                    value={customAmountInr}
                    onChange={(e) => setCustomAmountInr(e.target.value)}
                    placeholder="Amount in ₹"
                    className="h-9 w-36 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void handleSimulateWebhook(activeCase, "custom")
                    }
                  >
                    Simulate Payment
                  </Button>
                </div>
              </div>
            )}

            {activeCase.linkId && activeCase.providerEventId && (
              <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-300">
                  Test idempotency with event{" "}
                  <code className="font-mono">{activeCase.providerEventId}</code>
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    void handleSimulateWebhook(activeCase, "duplicate")
                  }
                >
                  Replay webhook
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
