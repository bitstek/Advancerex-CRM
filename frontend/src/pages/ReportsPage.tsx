import {
  AlertTriangle,
  BarChart3,
  Download,
  RefreshCw,
} from "lucide-react";
import { useEffect, useState } from "react";

import PageHeader from "../components/PageHeader";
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
  fetchReportV2,
  getReportExportUrl,
  type ReportKind,
  type ReportTableData,
} from "../services/reports.service";

const REPORT_TABS: Array<{ id: ReportKind; label: string }> = [
  { id: "policies", label: "Policies" },
  { id: "commissions", label: "Commissions" },
  { id: "settlements", label: "Settlements" },
  { id: "renewals", label: "Renewals" },
  { id: "usage", label: "Credit Usage" },
];

export default function ReportsPage() {
  const [kind, setKind] = useState<ReportKind>("policies");
  const [product, setProduct] = useState("all");
  const [report, setReport] = useState<ReportTableData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadReport() {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchReportV2(kind, product);
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load report.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, product]);

  const showProductFilter =
    kind === "policies" || kind === "commissions" || kind === "renewals";

  return (
    <div>
      <PageHeader
        eyebrow="Accounts & Finance · Phase 13"
        title="Reports & Audit Exports"
        description="Reconcile broker policies, commissions, payable settlements, renewals, and credit usage with scoped CSV exports."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadReport()}
              disabled={loading}
            >
              <RefreshCw size={14} />
              Refresh
            </Button>
            <a href={getReportExportUrl(kind, product)}>
              <Button size="sm">
                <Download size={14} />
                Export CSV
              </Button>
            </a>
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="mb-5 flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
        >
          <AlertTriangle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2 dark:border-slate-800">
        <div className="flex flex-wrap gap-1">
          {REPORT_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setKind(t.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                kind === t.id
                  ? "bg-[#EFF5FF] text-[#1E4D8C] dark:bg-sky-500/15 dark:text-[#93C5FD]"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {showProductFilter && (
          <select
            aria-label="Filter by product"
            value={product}
            onChange={(e) => setProduct(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-[#1E4D8C] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">All products</option>
            <option value="motor">Motor</option>
            <option value="health">Health</option>
            <option value="life">Life</option>
            <option value="sme">SME</option>
          </select>
        )}
      </div>

      <Card>
        <CardHeader className="border-b border-slate-100 pb-4 dark:border-slate-800">
          <CardTitle className="capitalize">{kind} report</CardTitle>
          <CardDescription>
            {report ? `${report.rows.length} record(s) in current broker scope.` : "Loading..."}
          </CardDescription>
        </CardHeader>

        {loading ? (
          <CardContent className="py-10 text-center text-xs text-slate-500">
            Generating report...
          </CardContent>
        ) : !report || report.rows.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={BarChart3}
              title={`No ${kind} records yet`}
              description="Records will appear here automatically as your team creates policies, commissions, settlements, and renewals."
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  {report.columns.map((col) => (
                    <th key={col} className="px-4 py-3 first:px-6 last:px-6">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {report.rows.map((row, idx) => (
                  <tr
                    key={idx}
                    className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                  >
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className="px-4 py-3 text-xs text-slate-700 first:px-6 first:font-semibold first:text-slate-900 last:px-6 dark:text-slate-300 dark:first:text-slate-100"
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
