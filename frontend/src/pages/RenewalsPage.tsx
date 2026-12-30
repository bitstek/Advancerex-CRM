import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import { useEffect, useState } from "react";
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
import TextField from "../components/ui/TextField";
import { useApp } from "../context/AppContext";
import {
  convertRenewalV2,
  fetchRenewalsV2,
  type RenewalItem,
  type RenewalState,
} from "../services/servicing.service";

const STATE_TONE: Record<RenewalState, BadgeTone> = {
  open: "warning",
  converted: "info",
  renewed: "success",
  lost: "neutral",
};

export default function RenewalsPage() {
  const { user } = useApp();
  const [renewals, setRenewals] = useState<RenewalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [stateFilter, setStateFilter] = useState<"all" | RenewalState>("all");
  const [dueBefore, setDueBefore] = useState("");
  const [converting, setConverting] = useState<RenewalItem | null>(null);
  const [nextAt, setNextAt] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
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
      const res = await fetchRenewalsV2({
        dueBefore: dueBefore || undefined,
        state: stateFilter,
      });
      setRenewals(res.items);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not load renewals.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateFilter, dueBefore]);

  async function handleConvert() {
    if (!converting) return;
    setBusy(true);
    try {
      const res = await convertRenewalV2(user?.csrf ?? "", converting.id, {
        version: converting.version,
        nextAt: nextAt ? new Date(nextAt).toISOString() : undefined,
      });
      showToast(
        `Renewal converted to Lead ${res.leadId}. Case stays open until successor policy is issued.`
      );
      setConverting(null);
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to convert renewal.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  const openCount = renewals.filter((r) => r.state === "open").length;
  const convertedCount = renewals.filter((r) => r.state === "converted").length;
  const renewedCount = renewals.filter((r) => r.state === "renewed").length;

  return (
    <div>
      <PageHeader
        eyebrow="Servicing · Phase 9"
        title="Policy Renewals"
        description="Track issued policy expiries, prevent duplicate renewal cycles, and convert upcoming renewals into sales leads."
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

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          { label: "Open renewals", value: openCount, note: "Ready to convert" },
          {
            label: "Converted to lead",
            value: convertedCount,
            note: "Awaiting successor policy",
          },
          {
            label: "Renewed",
            value: renewedCount,
            note: "Successor policy issued",
          },
        ].map((kpi) => (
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
                <CalendarClock size={18} />
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div>
            <CardTitle>Renewal calendar</CardTitle>
            <CardDescription>
              One unique renewal case per policy expiry cycle.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Due before"
              value={dueBefore}
              onChange={(e) => setDueBefore(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 outline-none focus:border-[#1E4D8C] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            />
            <select
              aria-label="Filter by state"
              value={stateFilter}
              onChange={(e) =>
                setStateFilter(e.target.value as "all" | RenewalState)
              }
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-[#1E4D8C] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="all">All states</option>
              <option value="open">Open</option>
              <option value="converted">Converted</option>
              <option value="renewed">Renewed</option>
            </select>
          </div>
        </CardHeader>

        {loading ? (
          <CardContent className="py-10 text-center text-xs text-slate-500">
            Loading renewals...
          </CardContent>
        ) : renewals.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={RefreshCw}
              title="No renewal cases yet"
              description="Issue a policy in Phase 8 to automatically schedule its renewal cycle here."
              action={
                <Link to="/policies">
                  <Button size="sm">Open Policies</Button>
                </Link>
              }
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <th className="px-6 py-3">Policy &amp; Customer</th>
                  <th className="px-4 py-3">Insurer / Product</th>
                  <th className="px-4 py-3">Expiry Date</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {renewals.map((r) => (
                  <tr
                    key={r.id}
                    className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                  >
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {r.policyNumber}
                      </p>
                      <p className="text-xs text-slate-500">{r.customerName}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        {r.insurer}
                      </p>
                      <p className="text-[11px] uppercase text-slate-400">
                        {r.product}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {r.expiryDate}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={STATE_TONE[r.state]}>{r.state}</Badge>
                      {r.successorLeadId && (
                        <p className="mt-1 font-mono text-[11px] text-slate-400">
                          Lead {r.successorLeadId}
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      {r.state === "open" ? (
                        <Button size="sm" onClick={() => setConverting(r)}>
                          Convert to Lead
                          <ArrowRight size={13} />
                        </Button>
                      ) : r.state === "converted" ? (
                        <Link to="/leads">
                          <Button variant="secondary" size="sm">
                            Open Leads Desk
                          </Button>
                        </Link>
                      ) : (
                        <span className="text-xs text-emerald-600">
                          Completed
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
        open={Boolean(converting)}
        onClose={() => setConverting(null)}
        eyebrow={`POST /v2/renewals/${converting?.id ?? ""}/convert`}
        title={`Convert renewal · ${converting?.policyNumber ?? ""}`}
        description="Creates a renewal sales lead linked to this prior policy."
      >
        <div className="space-y-4">
          <TextField
            label="Next follow-up date & time"
            type="datetime-local"
            value={nextAt}
            onChange={(e) => setNextAt(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setConverting(null)}
            >
              Cancel
            </Button>
            <Button disabled={busy} onClick={() => void handleConvert()}>
              {busy ? "Converting..." : "Create Renewal Lead"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
