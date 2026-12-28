import { FileText, ArrowRight } from "lucide-react";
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
import { fetchAllQuotesV2, type QuoteRecord } from "../services/sales.service";
import { formatCurrency } from "../utils/format";

const QUOTE_TONE: Record<QuoteRecord["state"], BadgeTone> = {
  offered: "info",
  selected: "success",
  superseded: "neutral",
};

export default function QuotationsPage() {
  const [quotes, setQuotes] = useState<QuoteRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchAllQuotesV2()
      .then((res) => {
        if (active) setQuotes(res.items);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <PageHeader
        eyebrow="Sales · Phase 5"
        title="Quotations"
        description="All insurer offers recorded across leads. Open a lead on the Leads desk to compare or lock a quote."
        actions={
          <Link to="/leads">
            <Button variant="secondary" size="sm">
              Go to Leads desk
              <ArrowRight size={14} />
            </Button>
          </Link>
        }
      />

      <Card>
        <CardHeader className="border-b border-slate-100 pb-5 dark:border-slate-800">
          <div>
            <CardTitle>Quotation register</CardTitle>
            <CardDescription>
              Amounts are stored in integer INR paise and displayed in INR.
            </CardDescription>
          </div>
        </CardHeader>

        {loading ? (
          <CardContent className="py-10 text-center text-xs text-slate-500">
            Loading quotations...
          </CardContent>
        ) : quotes.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={FileText}
              title="No quotations yet"
              description="Open any lead in the Leads desk to add and compare insurer offers."
              action={
                <Link to="/leads">
                  <Button size="sm">Open Leads desk</Button>
                </Link>
              }
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <th className="px-6 py-3">Insurer</th>
                  <th className="px-4 py-3">Cover</th>
                  <th className="px-4 py-3">Rev</th>
                  <th className="px-4 py-3 text-right">Net</th>
                  <th className="px-4 py-3 text-right">Payable</th>
                  <th className="px-4 py-3">Valid until</th>
                  <th className="px-6 py-3">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {quotes.map((q) => {
                  const expired = q.validUntil < today;
                  return (
                    <tr
                      key={q.id}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                    >
                      <td className="px-6 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {q.insurer}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {q.leadId}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs capitalize text-slate-600 dark:text-slate-300">
                        {q.type.replace("_", " ")}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge tone="neutral">v{q.revision}</Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                        {formatCurrency(Math.round(q.net / 100))}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(Math.round(q.payable / 100))}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                        {q.validUntil}{" "}
                        {expired && <Badge tone="danger">Expired</Badge>}
                      </td>
                      <td className="px-6 py-3.5">
                        <Badge tone={QUOTE_TONE[q.state]}>{q.state}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
