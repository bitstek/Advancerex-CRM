import {
  AlertCircle,
  CalendarDays,
  ChevronRight,
  Clock3,
  FileText,
  RefreshCw,
  ShieldCheck,
  Target,
  TrendingUp,
  UserPlus,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import PageHeader from "../components/PageHeader";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import {
  fetchDashboardSummaryV2,
  type DashboardSummary,
} from "../services/reports.service";
import { cn } from "../utils/cn";
import { formatCompactCurrency, formatCurrency, formatLongDate } from "../utils/format";

type ProductLine = "all" | "motor" | "health" | "life" | "sme";
type ViewState = "ready" | "loading" | "empty" | "error";

const PRODUCT_TABS: { id: ProductLine; label: string }[] = [
  { id: "all", label: "All products" },
  { id: "motor", label: "Motor" },
  { id: "health", label: "Health" },
  { id: "life", label: "Life" },
  { id: "sme", label: "SME" },
];

export default function DashboardPage() {
  const [product, setProduct] = useState<ProductLine>("all");
  const [viewState, setViewState] = useState<ViewState>("loading");
  const [summary, setSummary] = useState<DashboardSummary | null>(null);

  useEffect(() => {
    let active = true;
    fetchDashboardSummaryV2()
      .then((data) => {
        if (!active) return;
        setSummary(data);
        setViewState("ready");
      })
      .catch(() => {
        if (!active) return;
        setViewState("error");
      });
    return () => {
      active = false;
    };
  }, []);

  const allTargets = (summary?.productBreakdown ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    actual: p.actualInr,
    target: p.targetInr,
    policies: p.policies,
  }));

  const visibleTargets =
    product === "all"
      ? allTargets
      : allTargets.filter((t) => t.id === product);

  const followUps = summary?.followUps ?? [];

  const totalActual = visibleTargets.reduce((sum, t) => sum + t.actual, 0);
  const totalTarget = visibleTargets.reduce((sum, t) => sum + t.target, 0);
  const totalPolicies = visibleTargets.reduce((sum, t) => sum + t.policies, 0);
  const attainment = totalTarget > 0 ? Math.round((totalActual / totalTarget) * 100) : 0;

  return (
    <div>
      <PageHeader
        eyebrow={`Relationship Manager · ${formatLongDate(new Date())}`}
        title="Performance & Inbox"
        description="Issue-date basis for December 2026. Team net premium is tracked separately from RM target contribution."
        actions={
          <Link to="/leads">
            <Button size="sm">
              <UserPlus size={15} />
              New lead
            </Button>
          </Link>
        }
      />

      {/* Product filter tabs + UI state previewer */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Product line"
          className="inline-flex flex-wrap gap-1 rounded-2xl border border-slate-200/80 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          {PRODUCT_TABS.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={product === tab.id}
              onClick={() => setProduct(tab.id)}
              className={cn(
                "rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors",
                product === tab.id
                  ? "bg-accent-600 text-white dark:bg-accent-500 dark:text-brand-950"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <span className="mr-1 font-medium">State:</span>
          {(["ready", "loading", "empty", "error"] as ViewState[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setViewState(s)}
              className={cn(
                "rounded-lg px-2.5 py-1 capitalize transition-colors",
                viewState === s
                  ? "bg-accent-600 font-semibold text-white dark:bg-accent-500 dark:text-brand-950"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800"
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {viewState === "loading" && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="p-6">
              <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
              <div className="mt-4 h-7 w-32 animate-pulse rounded bg-slate-200" />
              <div className="mt-3 h-3 w-20 animate-pulse rounded bg-slate-100" />
            </Card>
          ))}
        </div>
      )}

      {viewState === "empty" && (
        <Card>
          <EmptyState
            icon={Target}
            badge="No policies this period"
            title="No issued policies match this filter"
            description="Once quotations are paid and verified, your RM target contribution and policy counts will appear here."
            action={
              <Button onClick={() => setViewState("ready")}>
                Restore sample data
              </Button>
            }
          />
        </Card>
      )}

      {viewState === "error" && (
        <Card>
          <EmptyState
            icon={AlertCircle}
            badge="Connection error"
            title="Could not load dashboard metrics"
            description="The dashboard summary endpoint is not reachable. Retry or check your workspace connection."
            action={
              <Button onClick={() => setViewState("ready")}>
                <RefreshCw size={15} />
                Retry
              </Button>
            }
          />
        </Card>
      )}

      {viewState === "ready" && (
        <div className="space-y-6">
          {/* KPI strip */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardContent className="pt-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500">
                    RM Contribution
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF5FF] text-[#1E4D8C] dark:bg-sky-500/15 dark:text-[#93C5FD]">
                    <Target size={16} />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  {formatCompactCurrency(totalActual)}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Target {formatCompactCurrency(totalTarget)} · {attainment}%
                  achieved
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500">
                    Team Net Premium
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <TrendingUp size={16} />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  {formatCompactCurrency(summary?.kpis.postedCommissionCashInr ?? 0)}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Open payables {formatCompactCurrency(summary?.kpis.openPayablesInr ?? 0)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500">
                    Issued Policies
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <ShieldCheck size={16} />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  {totalPolicies}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Verified &amp; active in register
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500">
                    Pending Follow-ups
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFFBEB] text-[#D97706] ring-1 ring-inset ring-[#FDE68A] dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">
                    <Clock3 size={16} />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  {followUps.length}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {summary?.kpis.openRenewals ?? 0} open renewals ·{" "}
                  {summary?.kpis.openClaims ?? 0} open claims
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
            {/* Product target breakdown */}
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Product target split</CardTitle>
                  <CardDescription>
                    Monthly contribution targets (100% weight allocation)
                  </CardDescription>
                </div>
                <Badge tone="info">Dec 2026</Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                {visibleTargets.map((row) => {
                  const pct = Math.min(
                    100,
                    Math.round((row.actual / row.target) * 100)
                  );
                  return (
                    <div key={row.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {row.name}{" "}
                          <span className="font-normal text-slate-400 dark:text-slate-500">
                            · {row.policies} policies
                          </span>
                        </span>
                        <span className="font-medium text-slate-600 dark:text-slate-300">
                          {formatCurrency(row.actual)}{" "}
                          <span className="text-slate-400 dark:text-slate-500">
                            / {formatCurrency(row.target)}
                          </span>
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-[#1E4D8C] transition-all dark:bg-[#60A5FA]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* Urgent follow-ups */}
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Assigned follow-ups</CardTitle>
                  <CardDescription>
                    Sorted by next action timestamp
                  </CardDescription>
                </div>
                <Link
                  to="/leads"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-900"
                >
                  View all
                  <ChevronRight size={14} />
                </Link>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 pt-2 dark:divide-slate-800">
                {followUps.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    No active follow-ups right now.
                  </p>
                ) : (
                  followUps.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.customer}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <FileText size={13} className="shrink-0" />
                        <span className="truncate capitalize">Stage: {item.stage}</span>
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                        <CalendarDays size={12} />
                        <span>{new Date(item.due).toLocaleDateString()}</span>
                      </p>
                    </div>
                    <Badge tone="accent" className="shrink-0 uppercase">
                      {item.product}
                    </Badge>
                  </div>
                )))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
