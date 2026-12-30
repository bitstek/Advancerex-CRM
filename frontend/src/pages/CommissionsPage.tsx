import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  HandCoins,
  Plus,
  RefreshCw,
  RotateCcw,
  Sliders,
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
  cancelPolicyCommissionV2,
  createGridV2,
  fetchCommissionsV2,
  fetchGridsV2,
  previewGridV2,
  publishGridV2,
  retryCommissionV2,
  type AllocationState,
  type CommissionAllocationItem,
  type CommissionBasis,
  type GridItem,
  type GridPreviewResult,
} from "../services/commissions.service";
import type { PolicyProduct } from "../services/policies.service";
import { formatCurrency } from "../utils/format";

const ALLOC_TONE: Record<AllocationState, BadgeTone> = {
  posted: "success",
  held: "warning",
  reversed: "danger",
};

export default function CommissionsPage() {
  const { user } = useApp();
  const [tab, setTab] = useState<"allocations" | "grids">("allocations");
  const [allocations, setAllocations] = useState<CommissionAllocationItem[]>(
    []
  );
  const [grids, setGrids] = useState<GridItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Create grid modal
  const [openCreate, setOpenCreate] = useState(false);
  const [product, setProduct] = useState<PolicyProduct>("motor");
  const [insurer, setInsurer] = useState("HDFC ERGO");
  const [basis, setBasis] = useState<CommissionBasis>("net");
  const [poolPct, setPoolPct] = useState("25");
  const [stepPct, setStepPct] = useState("2");
  const [fromDate, setFromDate] = useState("2026-12-01");
  const [priority, setPriority] = useState("10");

  // Simulator modal
  const [simGrid, setSimGrid] = useState<GridItem | null>(null);
  const [simNetInr, setSimNetInr] = useState("10000");
  const [simLevels, setSimLevels] = useState("3");
  const [simResult, setSimResult] = useState<GridPreviewResult | null>(null);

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
      const [allocRes, gridRes] = await Promise.all([
        fetchCommissionsV2(),
        fetchGridsV2(),
      ]);
      setAllocations(allocRes.items);
      setGrids(gridRes.items);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not load commission data.",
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

  async function handleCreateGrid(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await createGridV2(user?.csrf ?? "", {
        product,
        insurer: insurer.trim(),
        basis,
        poolBps: Math.round(Number(poolPct || 0) * 100),
        stepBps: Math.round(Number(stepPct || 0) * 100),
        from: fromDate,
        priority: Number(priority || 10),
      });
      showToast(
        `Commission grid ${created.id} created (draft v${created.version}). Simulate or publish to activate.`
      );
      setOpenCreate(false);
      await loadAll();
      setTab("grids");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to create grid.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSimulate(e: FormEvent) {
    e.preventDefault();
    if (!simGrid) return;
    setBusy(true);
    try {
      const res = await previewGridV2(user?.csrf ?? "", simGrid.id, {
        version: simGrid.version,
        net: Math.round(Number(simNetInr || 0) * 100),
        levels: Number(simLevels || 3),
      });
      setSimResult(res);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Simulation failed.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handlePublish(g: GridItem) {
    setBusy(true);
    try {
      const res = await publishGridV2(user?.csrf ?? "", g.id, {
        version: g.version,
      });
      showToast(
        `Grid ${g.insurer} (${g.product}) published at v${res.version}. Retry any held commissions to post payouts.`
      );
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Publish failed.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRetry(a: CommissionAllocationItem) {
    setBusy(true);
    try {
      const res = await retryCommissionV2(user?.csrf ?? "", a.id, {
        policyVersion: a.policyVersion,
        reason: "Published matching commission grid",
      });
      if (res.allocationState === "posted") {
        showToast(`Commission ${a.policyNumber} calculated & posted!`);
      } else {
        showToast(res.holdReason ?? "Still held — publish a matching grid.", "error");
      }
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Retry failed.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleReverse(a: CommissionAllocationItem) {
    setBusy(true);
    try {
      await cancelPolicyCommissionV2(user?.csrf ?? "", a.policyId, {
        version: a.policyVersion,
        reason: "Policy cancelled / commission reversed",
      });
      showToast(`Commission for ${a.policyNumber} marked reversed.`);
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Reversal failed.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  const totalCash = allocations
    .filter((a) => a.state === "posted")
    .reduce((sum, a) => sum + a.cash, 0);
  const totalTarget = allocations
    .filter((a) => a.state === "posted")
    .reduce((sum, a) => sum + a.target, 0);
  const heldCount = allocations.filter((a) => a.state === "held").length;

  return (
    <div>
      <PageHeader
        eyebrow="Accounts & Finance · Phase 10"
        title="Commission Engine & Grids"
        description="Configure versioned insurer commission grids, simulate RM/Agent/Sub-agent splits, and calculate policy payouts."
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
            <Button size="sm" onClick={() => setOpenCreate(true)}>
              <Plus size={14} />
              New commission grid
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

      {/* KPI Cards */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          {
            label: "Posted cash payable",
            value: formatCurrency(Math.round(totalCash / 100)),
            note: "Agent & Sub-agent earnings",
            icon: HandCoins,
          },
          {
            label: "RM target credits",
            value: formatCurrency(Math.round(totalTarget / 100)),
            note: "Non-cash target contribution",
            icon: Sliders,
          },
          {
            label: "Held for grid match",
            value: String(heldCount),
            note: "Publish grid & retry",
            icon: AlertTriangle,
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
            ["allocations", `Policy allocations (${allocations.length})`],
            ["grids", `Commission grids (${grids.length})`],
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

      {tab === "allocations" ? (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-4 dark:border-slate-800">
            <CardTitle>Policy commission allocations</CardTitle>
            <CardDescription>
              Frozen calculations per issued policy. Held policies can be
              retried once a matching grid is published.
            </CardDescription>
          </CardHeader>
          {loading ? (
            <CardContent className="py-10 text-center text-xs text-slate-500">
              Calculating &amp; loading allocations...
            </CardContent>
          ) : allocations.length === 0 ? (
            <CardContent>
              <EmptyState
                icon={HandCoins}
                title="No issued policies yet"
                description="Issue a policy in Phase 8 to calculate commissions automatically."
              />
            </CardContent>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                    <th className="px-6 py-3">Policy &amp; Customer</th>
                    <th className="px-4 py-3">Insurer / Basis</th>
                    <th className="px-4 py-3 text-right">Cash Payable</th>
                    <th className="px-4 py-3 text-right">RM Target</th>
                    <th className="px-4 py-3">State</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {allocations.map((a) => (
                    <tr
                      key={a.id}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                    >
                      <td className="px-6 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {a.policyNumber}{" "}
                          <span className="font-mono text-[11px] font-normal text-slate-400">
                            v{a.policyVersion}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">
                          {a.customerName}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                          {a.insurer} ({a.product.toUpperCase()})
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Basis {formatCurrency(Math.round(a.basisAmount / 100))}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(Math.round(a.cash / 100))}
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs tabular-nums text-slate-600 dark:text-slate-300">
                        {formatCurrency(Math.round(a.target / 100))}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge tone={ALLOC_TONE[a.state]}>{a.state}</Badge>
                        {a.holdReason && (
                          <p className="mt-1 max-w-[220px] text-[11px] text-amber-700 dark:text-amber-300">
                            {a.holdReason}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        {a.state === "held" && (
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => void handleRetry(a)}
                          >
                            <RefreshCw size={13} />
                            Retry
                          </Button>
                        )}
                        {a.state === "posted" && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busy}
                            onClick={() => void handleReverse(a)}
                          >
                            <RotateCcw size={13} />
                            Reverse
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-4 dark:border-slate-800">
            <CardTitle>Commission rate grids</CardTitle>
            <CardDescription>
              Create draft grids, simulate hierarchy splits, and publish to
              activate payouts.
            </CardDescription>
          </CardHeader>
          {grids.length === 0 ? (
            <CardContent>
              <EmptyState
                icon={Calculator}
                title="No commission grids configured"
                description="Create a grid (e.g. HDFC ERGO · Motor · 25% pool · 2% step) and publish it to calculate policy payouts."
                action={
                  <Button size="sm" onClick={() => setOpenCreate(true)}>
                    <Plus size={14} />
                    New commission grid
                  </Button>
                }
              />
            </CardContent>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                    <th className="px-6 py-3">Insurer &amp; Product</th>
                    <th className="px-4 py-3">Pool / Step</th>
                    <th className="px-4 py-3">Effective From</th>
                    <th className="px-4 py-3">State</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {grids.map((g) => (
                    <tr
                      key={g.id}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                    >
                      <td className="px-6 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {g.insurer}{" "}
                          <span className="font-mono text-[11px] font-normal text-slate-400">
                            v{g.version}
                          </span>
                        </p>
                        <p className="text-[11px] uppercase text-slate-500">
                          {g.product} · Basis: {g.basis} · Priority {g.priority}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {(g.poolBps / 100).toFixed(2)}% pool ·{" "}
                        {(g.stepBps / 100).toFixed(2)}% step
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                        {g.from}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge
                          tone={
                            g.state === "published" ? "success" : "warning"
                          }
                        >
                          {g.state}
                        </Badge>
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setSimGrid(g);
                              setSimResult(null);
                            }}
                          >
                            <Calculator size={13} />
                            Simulate
                          </Button>
                          {g.state === "draft" && (
                            <Button
                              size="sm"
                              disabled={busy}
                              onClick={() => void handlePublish(g)}
                            >
                              Publish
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

      {/* Create Grid Modal */}
      <Modal
        open={openCreate}
        onClose={() => setOpenCreate(false)}
        eyebrow="POST /v2/grids"
        title="Create commission grid"
        description="Define insurer rate pool and per-level deduction in percentages."
      >
        <form onSubmit={handleCreateGrid} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Product
              </label>
              <select
                value={product}
                onChange={(e) => setProduct(e.target.value as PolicyProduct)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-[#1E4D8C] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="motor">Motor</option>
                <option value="health">Health</option>
                <option value="life">Life</option>
                <option value="sme">SME</option>
              </select>
            </div>
            <TextField
              label="Insurer (or *)"
              required
              value={insurer}
              onChange={(e) => setInsurer(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Pool rate (%)"
              type="number"
              step="0.01"
              required
              value={poolPct}
              onChange={(e) => setPoolPct(e.target.value)}
            />
            <TextField
              label="Step deduction (%)"
              type="number"
              step="0.01"
              required
              value={stepPct}
              onChange={(e) => setStepPct(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <TextField
              label="Effective from"
              type="date"
              required
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Basis
              </label>
              <select
                value={basis}
                onChange={(e) => setBasis(e.target.value as CommissionBasis)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-[#1E4D8C] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="net">Net premium</option>
                <option value="gross">Gross premium</option>
              </select>
            </div>
            <TextField
              label="Priority"
              type="number"
              required
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setOpenCreate(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Creating..." : "Create draft grid"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Simulator Modal */}
      <Modal
        open={Boolean(simGrid)}
        onClose={() => setSimGrid(null)}
        eyebrow={`POST /v2/grids/${simGrid?.id ?? ""}/preview`}
        title={`Simulate · ${simGrid?.insurer ?? ""} (${simGrid?.product ?? ""})`}
        description="Preview payouts without creating obligations."
      >
        <form onSubmit={handleSimulate} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Net premium (INR)"
              type="number"
              required
              value={simNetInr}
              onChange={(e) => setSimNetInr(e.target.value)}
            />
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Sales hierarchy levels
              </label>
              <select
                value={simLevels}
                onChange={(e) => setSimLevels(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-[#1E4D8C] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="1">1 level (RM only)</option>
                <option value="2">2 levels (RM + Agent)</option>
                <option value="3">3 levels (RM + Agent + Sub-agent)</option>
              </select>
            </div>
          </div>
          <Button type="submit" disabled={busy}>
            Run simulation
          </Button>

          {simResult && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-900/60">
              <div className="grid grid-cols-2 gap-2">
                <p>
                  Total pool:{" "}
                  <strong>{formatCurrency(Math.round(simResult.pool / 100))}</strong>
                </p>
                <p>
                  Direct seller:{" "}
                  <strong>{formatCurrency(Math.round(simResult.seller / 100))}</strong>
                </p>
                <p>
                  Parent agent:{" "}
                  <strong>{formatCurrency(Math.round(simResult.agent / 100))}</strong>
                </p>
                <p>
                  RM target:{" "}
                  <strong>{formatCurrency(Math.round(simResult.target / 100))}</strong>
                </p>
              </div>
              {simResult.ties > 0 && (
                <p className="mt-2 font-medium text-rose-600">
                  Warning: {simResult.ties} overlapping published grid tie(s)
                  detected.
                </p>
              )}
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
