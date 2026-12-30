import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Cpu,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Wallet,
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
  fetchWalletOverviewV2,
  lookupVehicleV2,
  purchaseCreditsV2,
  updateUsageLimitV2,
  type CachedVehicleItem,
  type CreditKind,
  type PurchaseItem,
  type UsageEventItem,
  type WalletSummary,
} from "../services/wallets.service";
import { formatCurrency } from "../utils/format";

const EVENT_TONE: Record<UsageEventItem["status"], BadgeTone> = {
  consumed: "info",
  cached: "success",
  reserved: "warning",
  released: "neutral",
};

export default function UsageCreditsPage() {
  const { user } = useApp();
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [purchases, setPurchases] = useState<PurchaseItem[]>([]);
  const [events, setEvents] = useState<UsageEventItem[]>([]);
  const [vehicles, setVehicles] = useState<CachedVehicleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Vehicle lookup
  const [regInput, setRegInput] = useState("");
  const [lookupResult, setLookupResult] = useState<{
    cached: boolean;
    unitsCharged: number;
    vehicle: Omit<CachedVehicleItem, "createdAt">;
  } | null>(null);

  // Top-up modal
  const [topupOpen, setTopupOpen] = useState(false);
  const [topupKind, setTopupKind] = useState<CreditKind>("vehicle");
  const [topupUnits, setTopupUnits] = useState("100");
  const [topupRef, setTopupRef] = useState("");

  // Daily cap
  const [capInput, setCapInput] = useState("50");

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
      const res = await fetchWalletOverviewV2();
      setWallet(res.wallet);
      setCapInput(String(res.wallet.perUserDailyCap));
      setPurchases(res.purchases);
      setEvents(res.usageEvents);
      setVehicles(res.vehicles);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not load wallet.",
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

  async function handleLookup(e: FormEvent) {
    e.preventDefault();
    if (!regInput.trim()) return;
    setBusy(true);
    try {
      const res = await lookupVehicleV2(user?.csrf ?? "", regInput);
      setLookupResult(res);
      showToast(
        res.cached
          ? `Cache hit for ${res.vehicle.registration} — 0 credits charged.`
          : `Vehicle ${res.vehicle.registration} resolved — 1 Vehicle credit consumed.`
      );
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Vehicle lookup failed.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handlePurchase(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await purchaseCreditsV2(user?.csrf ?? "", {
        kind: topupKind,
        units: Number(topupUnits || 0),
        reference: topupRef.trim() || undefined,
      });
      showToast(
        `Added ${res.units} ${res.kind.toUpperCase()} credits (${formatCurrency(res.amountInr)}).`
      );
      setTopupOpen(false);
      setTopupRef("");
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Top-up failed.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveCap(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await updateUsageLimitV2(
        user?.csrf ?? "",
        Number(capInput || 50)
      );
      showToast(`Daily per-user cap updated to ${res.perUserDailyCap} units.`);
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not update cap.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Settings · Phase 12"
        title="Credit Wallet & Integrations"
        description="Manage atomic Vehicle & AI credit balances, per-user daily caps, and cached vehicle registration lookups."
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
            <Button size="sm" onClick={() => setTopupOpen(true)}>
              <Plus size={14} />
              Top up credits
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

      {/* Wallet KPI Strip */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          {
            label: "Vehicle lookup credits",
            value: String(wallet?.vehicleBalance ?? 0),
            note: `${wallet?.vehicleReserved ?? 0} reserved`,
            icon: Car,
          },
          {
            label: "AI extraction credits",
            value: String(wallet?.aiBalance ?? 0),
            note: `${wallet?.aiReserved ?? 0} reserved`,
            icon: Cpu,
          },
          {
            label: "Per-user daily cap",
            value: `${wallet?.perUserDailyCap ?? 50} / day`,
            note: `${vehicles.length} cached vehicles`,
            icon: Shield,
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

      {/* Vehicle Lookup + Daily Cap */}
      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="border-b border-slate-100 pb-4 dark:border-slate-800">
            <CardTitle>Vehicle lookup integration</CardTitle>
            <CardDescription>
              First lookup reserves &amp; consumes 1 Vehicle credit. Repeat
              lookups hit the workspace cache for 0 credits.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <form
              onSubmit={handleLookup}
              className="flex flex-wrap items-end gap-3"
            >
              <div className="min-w-[220px] flex-1">
                <TextField
                  label="Registration number"
                  placeholder="e.g. KA01AB1234"
                  value={regInput}
                  onChange={(e) => setRegInput(e.target.value.toUpperCase())}
                />
              </div>
              <Button type="submit" disabled={busy}>
                <Search size={14} />
                Lookup vehicle
              </Button>
            </form>

            {lookupResult && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-900/60">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {lookupResult.vehicle.registration}
                  </span>
                  <Badge tone={lookupResult.cached ? "success" : "info"}>
                    {lookupResult.cached
                      ? "Cache Hit (0 units)"
                      : "Live Lookup (1 unit)"}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-2 text-slate-600 sm:grid-cols-4 dark:text-slate-300">
                  <p>
                    Make: <strong>{lookupResult.vehicle.make}</strong>
                  </p>
                  <p>
                    Model: <strong>{lookupResult.vehicle.model}</strong>
                  </p>
                  <p>
                    Fuel: <strong>{lookupResult.vehicle.fuel}</strong>
                  </p>
                  <p>
                    RTO / Year:{" "}
                    <strong>
                      {lookupResult.vehicle.rto} · {lookupResult.vehicle.year}
                    </strong>
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b border-slate-100 pb-4 dark:border-slate-800">
            <CardTitle>Usage control</CardTitle>
            <CardDescription>
              Prevent runaway usage by any single user per day.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <form onSubmit={handleSaveCap} className="space-y-3">
              <TextField
                label="Daily cap per user (units)"
                type="number"
                min={1}
                max={5000}
                value={capInput}
                onChange={(e) => setCapInput(e.target.value)}
              />
              <Button type="submit" variant="secondary" size="sm" disabled={busy}>
                Save daily limit
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Usage Events */}
      <Card>
        <CardHeader className="border-b border-slate-100 pb-4 dark:border-slate-800">
          <CardTitle>Credit usage &amp; top-up history</CardTitle>
          <CardDescription>
            Every atomic reservation, consumption, cache hit, and purchase is
            recorded here.
          </CardDescription>
        </CardHeader>
        {events.length === 0 && purchases.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={Wallet}
              title="No credit activity yet"
              description="Run a vehicle lookup above or top up credits to see the usage ledger."
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <th className="px-6 py-3">Action</th>
                  <th className="px-4 py-3">Kind</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3 text-right">Units</th>
                  <th className="px-6 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {events.map((ev) => (
                  <tr
                    key={ev.id}
                    className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                  >
                    <td className="px-6 py-3 text-xs font-medium text-slate-900 dark:text-slate-100">
                      {ev.action}
                    </td>
                    <td className="px-4 py-3 text-xs uppercase text-slate-500">
                      {ev.kind}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {ev.reference}
                    </td>
                    <td className="px-4 py-3 text-right text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {ev.units}
                    </td>
                    <td className="px-6 py-3 text-right">
                      <Badge tone={EVENT_TONE[ev.status]}>{ev.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Top Up Modal */}
      <Modal
        open={topupOpen}
        onClose={() => setTopupOpen(false)}
        eyebrow="POST /v2/wallets/purchases"
        title="Top up broker credits"
        description="Adds Vehicle or AI credits to the workspace wallet."
      >
        <form onSubmit={handlePurchase} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Credit type
            </label>
            <select
              value={topupKind}
              onChange={(e) => setTopupKind(e.target.value as CreditKind)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-[#1E4D8C] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="vehicle">Vehicle Lookup Units (₹15/unit)</option>
              <option value="ai">AI Extraction Units (₹25/unit)</option>
            </select>
          </div>
          <TextField
            label="Units"
            type="number"
            min={1}
            max={10000}
            required
            value={topupUnits}
            onChange={(e) => setTopupUnits(e.target.value)}
          />
          <TextField
            label="Payment / invoice reference"
            placeholder="e.g. INV-2026-88"
            value={topupRef}
            onChange={(e) => setTopupRef(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setTopupOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Adding..." : "Add credits"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
