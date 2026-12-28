import {
  CalendarClock,
  CheckCircle2,
  FileText,
  MessageSquarePlus,
  Plus,
  ShieldCheck,
  UserPlus,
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
import SelectField from "../components/ui/SelectField";
import TextField from "../components/ui/TextField";
import { useApp } from "../context/AppContext";
import {
  addLeadActivityV2,
  createLeadV2,
  createQuoteV2,
  fetchCustomersV2,
  fetchLeadDetailV2,
  fetchLeadsV2,
  fetchQuotesForLeadV2,
  selectQuoteV2,
  type CustomerRecord,
  type LeadDetail,
  type LeadRecord,
  type LeadStage,
  type ProductLine,
  type QuoteRecord,
} from "../services/sales.service";
import { formatCurrency, formatDateTime } from "../utils/format";

const STAGE_TONE: Record<LeadStage, BadgeTone> = {
  new: "info",
  follow_up: "warning",
  quoting: "accent",
  selected: "success",
  won: "success",
  lost: "danger",
};

const STAGE_LABEL: Record<LeadStage, string> = {
  new: "New",
  follow_up: "Follow-up",
  quoting: "Quoting",
  selected: "Quote Selected",
  won: "Won",
  lost: "Lost",
};

export default function LeadsPage() {
  const { user } = useApp();
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [stageFilter, setStageFilter] = useState("all");
  const [productFilter, setProductFilter] = useState("all");
  const [toast, setToast] = useState<string | null>(null);

  // New Lead modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newCustomerId, setNewCustomerId] = useState("");
  const [newProduct, setNewProduct] = useState<ProductLine>("motor");
  const [newSource, setNewSource] = useState("referral");
  const [newNextAt, setNewNextAt] = useState(() =>
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 16)
  );
  const [createError, setCreateError] = useState<string | null>(null);

  // Lead & Quotation Desk modal
  const [deskLead, setDeskLead] = useState<LeadDetail | null>(null);
  const [deskQuotes, setDeskQuotes] = useState<QuoteRecord[]>([]);
  const [deskLoading, setDeskLoading] = useState(false);

  // Activity form
  const [actChannel, setActChannel] = useState<
    "call" | "whatsapp" | "email" | "meeting"
  >("call");
  const [actOutcome, setActOutcome] = useState("interested");
  const [actNotes, setActNotes] = useState("");
  const [actNextAt, setActNextAt] = useState(() =>
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 16)
  );

  // Quote form
  const [quoteInsurer, setQuoteInsurer] = useState("");
  const [quoteType, setQuoteType] = useState("comprehensive");
  const [quoteNetInr, setQuoteNetInr] = useState("");
  const [quotePayableInr, setQuotePayableInr] = useState("");
  const [quoteValidUntil, setQuoteValidUntil] = useState(() =>
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [deskError, setDeskError] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }

  async function loadLeads() {
    setLoading(true);
    try {
      const [leadsRes, custRes] = await Promise.all([
        fetchLeadsV2({ stage: stageFilter, product: productFilter }),
        fetchCustomersV2(),
      ]);
      setLeads(leadsRes.items);
      setCustomers(custRes.items);
      if (!newCustomerId && custRes.items[0]) {
        setNewCustomerId(custRes.items[0].id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not load leads.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadLeads();
  }, [stageFilter, productFilter]);

  async function openDesk(leadId: string) {
    setDeskLoading(true);
    setDeskError(null);
    try {
      const [detail, quotesRes] = await Promise.all([
        fetchLeadDetailV2(leadId),
        fetchQuotesForLeadV2(leadId),
      ]);
      setDeskLead(detail);
      setDeskQuotes(quotesRes.items);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not load lead.");
    } finally {
      setDeskLoading(false);
    }
  }

  async function handleCreateLead(e: FormEvent) {
    e.preventDefault();
    setCreateError(null);
    if (!newCustomerId) {
      setCreateError("Select a customer first (create one in Customers if empty).");
      return;
    }

    try {
      const created = await createLeadV2(user?.csrf ?? "", {
        customerId: newCustomerId,
        product: newProduct,
        source: newSource,
        nextAt: newNextAt ? new Date(newNextAt).toISOString() : undefined,
      });
      setLeads((prev) => [created, ...prev]);
      setCreateOpen(false);
      showToast(`Lead created for ${created.customerName}.`);
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : "Could not create lead."
      );
    }
  }

  async function handleAddActivity(e: FormEvent) {
    e.preventDefault();
    if (!deskLead) return;
    setDeskError(null);

    try {
      await addLeadActivityV2(user?.csrf ?? "", deskLead.id, {
        channel: actChannel,
        outcome: actOutcome,
        notes: actNotes,
        nextAt: actNextAt
          ? new Date(actNextAt).toISOString()
          : deskLead.nextAt,
        version: deskLead.version,
      });
      setActNotes("");
      await openDesk(deskLead.id);
      await loadLeads();
      showToast("Follow-up activity logged.");
    } catch (err) {
      setDeskError(
        err instanceof Error ? err.message : "Could not log activity."
      );
    }
  }

  async function handleAddQuote(e: FormEvent) {
    e.preventDefault();
    if (!deskLead) return;
    setDeskError(null);

    const netPaise = Math.round((Number(quoteNetInr) || 0) * 100);
    const payablePaise = Math.round((Number(quotePayableInr) || 0) * 100);

    if (!quoteInsurer.trim() || payablePaise <= 0) {
      setDeskError("Enter an insurer name and a positive payable INR amount.");
      return;
    }

    try {
      await createQuoteV2(user?.csrf ?? "", deskLead.id, {
        insurer: quoteInsurer.trim(),
        type: quoteType,
        net: netPaise,
        payable: payablePaise,
        validUntil: quoteValidUntil,
      });
      setQuoteInsurer("");
      setQuoteNetInr("");
      setQuotePayableInr("");
      await openDesk(deskLead.id);
      await loadLeads();
      showToast("Insurer quote added.");
    } catch (err) {
      setDeskError(err instanceof Error ? err.message : "Could not add quote.");
    }
  }

  async function handleSelectQuote(quote: QuoteRecord) {
    if (!deskLead) return;
    setDeskError(null);
    try {
      await selectQuoteV2(user?.csrf ?? "", quote.id, {
        version: quote.version,
        payable: quote.payable,
      });
      await openDesk(deskLead.id);
      await loadLeads();
      showToast(`Selected ${quote.insurer} (Rev ${quote.revision}).`);
    } catch (err) {
      setDeskError(
        err instanceof Error ? err.message : "Could not select quote."
      );
    }
  }

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <PageHeader
        eyebrow="Sales · Phase 5"
        title="Leads & Quotation Desk"
        description="Track enquiries sorted by next follow-up, record contact outcomes, and lock the selected insurer quote."
        actions={
          <Button
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
          >
            <Plus size={16} />
            New lead
          </Button>
        }
      />

      {toast && (
        <div
          role="status"
          className="mb-5 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
        >
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <Card>
        <CardHeader className="flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div>
            <CardTitle>Pipeline</CardTitle>
            <CardDescription>
              Seller attribution is derived from the authenticated membership.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by product"
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="all">All products</option>
              <option value="motor">Motor</option>
              <option value="health">Health</option>
              <option value="life">Life</option>
              <option value="sme">SME</option>
            </select>
            <select
              aria-label="Filter by stage"
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="all">All stages</option>
              <option value="new">New</option>
              <option value="follow_up">Follow-up</option>
              <option value="quoting">Quoting</option>
              <option value="selected">Quote Selected</option>
            </select>
          </div>
        </CardHeader>

        {loading ? (
          <CardContent className="py-10 text-center text-xs text-slate-500">
            Loading leads...
          </CardContent>
        ) : leads.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={UserPlus}
              title="No leads match this filter"
              description="Create a customer first, then open a lead to log follow-ups and insurer quotes."
              action={
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus size={14} />
                  Create lead
                </Button>
              }
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <th className="px-6 py-3">Customer</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Seller</th>
                  <th className="px-4 py-3">Next follow-up</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-6 py-3 text-right">Desk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {leads.map((lead) => (
                  <tr
                    key={lead.id}
                    className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                  >
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {lead.customerName}
                      </p>
                      <p className="font-mono text-[11px] text-slate-400">
                        {lead.id} · {lead.source}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone="neutral" className="uppercase">
                        {lead.product}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {lead.ownerName}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarClock size={13} className="text-slate-400" />
                        {formatDateTime(lead.nextAt)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={STAGE_TONE[lead.stage]}>
                        {STAGE_LABEL[lead.stage]}
                      </Badge>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openDesk(lead.id)}
                      >
                        <FileText size={13} />
                        Open desk
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* New Lead Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        eyebrow="POST /v2/leads"
        title="Create lead"
        description="Link a customer and product line. Seller ownership is derived from your active session."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="create-lead-form">
              Create lead
            </Button>
          </>
        }
      >
        <form
          id="create-lead-form"
          onSubmit={handleCreateLead}
          className="space-y-4"
          noValidate
        >
          <SelectField
            label="Customer"
            value={newCustomerId}
            onChange={(e) => setNewCustomerId(e.target.value)}
            options={
              customers.length > 0
                ? customers.map((c) => ({ label: c.name, value: c.id }))
                : [{ label: "No customers found — add one first", value: "" }]
            }
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Product"
              value={newProduct}
              onChange={(e) => setNewProduct(e.target.value as ProductLine)}
              options={[
                { label: "Motor", value: "motor" },
                { label: "Health", value: "health" },
                { label: "Life", value: "life" },
                { label: "SME", value: "sme" },
              ]}
            />
            <SelectField
              label="Source"
              value={newSource}
              onChange={(e) => setNewSource(e.target.value)}
              options={[
                { label: "Referral", value: "referral" },
                { label: "Direct", value: "direct" },
                { label: "Renewal", value: "renewal" },
                { label: "Partner", value: "partner" },
              ]}
            />
          </div>
          <TextField
            label="Next follow-up"
            type="datetime-local"
            value={newNextAt}
            onChange={(e) => setNewNextAt(e.target.value)}
          />
          {createError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              {createError}
            </div>
          )}
        </form>
      </Modal>

      {/* Lead & Quotation Desk Modal (Section 30) */}
      <Modal
        open={Boolean(deskLead) || deskLoading}
        onClose={() => setDeskLead(null)}
        eyebrow={
          deskLead
            ? `${deskLead.product.toUpperCase()} · Seller: ${deskLead.ownerName} · v${deskLead.version}`
            : "Loading"
        }
        title={deskLead?.customerName ?? "Lead & Quotation Desk"}
        description={
          deskLead
            ? `Next action: ${formatDateTime(deskLead.nextAt)} · Stage: ${STAGE_LABEL[deskLead.stage]}`
            : undefined
        }
        size="lg"
      >
        {deskLoading || !deskLead ? (
          <p className="py-8 text-center text-xs text-slate-500">
            Loading lead details &amp; quotes...
          </p>
        ) : (
          <div className="space-y-6">
            {deskError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                {deskError}
              </div>
            )}

            {/* Insurer Quotes List */}
            <div>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.1em] text-slate-500">
                Insurer offers ({deskQuotes.length})
              </h3>
              {deskQuotes.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-700">
                  No quotes recorded yet. Add an offer below.
                </p>
              ) : (
                <div className="space-y-2">
                  {deskQuotes.map((q) => {
                    const isExpired = q.validUntil < todayStr;
                    const isSelected = q.state === "selected";
                    return (
                      <div
                        key={q.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 px-4 py-3 dark:border-slate-800"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {q.insurer}
                            </span>
                            <Badge tone="neutral">
                              Rev {q.revision} · {q.type}
                            </Badge>
                            {isSelected && (
                              <Badge tone="success">
                                <ShieldCheck size={12} />
                                Selected
                              </Badge>
                            )}
                            {isExpired && (
                              <Badge tone="danger">Expired</Badge>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Net {formatCurrency(Math.round(q.net / 100))} ·
                            Payable{" "}
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {formatCurrency(Math.round(q.payable / 100))}
                            </span>{" "}
                            · Valid until {q.validUntil}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant={isSelected ? "secondary" : "primary"}
                          disabled={isExpired || isSelected}
                          onClick={() => handleSelectQuote(q)}
                        >
                          {isSelected ? "Selected" : "Select quote"}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Add Quote Form */}
              <form
                onSubmit={handleAddQuote}
                className="mt-4 grid gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 sm:grid-cols-5 dark:border-slate-800 dark:bg-slate-950/40"
              >
                <input
                  type="text"
                  placeholder="Insurer (e.g. HDFC ERGO)"
                  value={quoteInsurer}
                  onChange={(e) => setQuoteInsurer(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <input
                  type="number"
                  placeholder="Net (₹)"
                  value={quoteNetInr}
                  onChange={(e) => setQuoteNetInr(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <input
                  type="number"
                  placeholder="Payable (₹)"
                  value={quotePayableInr}
                  onChange={(e) => setQuotePayableInr(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={quoteValidUntil}
                    onChange={(e) => setQuoteValidUntil(e.target.value)}
                    className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <Button type="submit" size="sm">
                    Add
                  </Button>
                </div>
                <div className="sm:col-span-5">
                  <select
                    aria-label="Cover type"
                    value={quoteType}
                    onChange={(e) => setQuoteType(e.target.value)}
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="comprehensive">Comprehensive</option>
                    <option value="third_party">Third Party</option>
                    <option value="stand_alone_od">Standalone OD</option>
                    <option value="family_floater">Family Floater</option>
                  </select>
                </div>
              </form>
            </div>

            {/* Follow-up Activity Log */}
            <div>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.1em] text-slate-500">
                Follow-up history ({deskLead.activities.length})
              </h3>
              <form
                onSubmit={handleAddActivity}
                className="mb-3 grid gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-950/40"
              >
                <select
                  value={actChannel}
                  onChange={(e) =>
                    setActChannel(
                      e.target.value as "call" | "whatsapp" | "email" | "meeting"
                    )
                  }
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="call">Call</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">Email</option>
                  <option value="meeting">Meeting</option>
                </select>
                <input
                  type="text"
                  placeholder="Outcome (e.g. interested)"
                  value={actOutcome}
                  onChange={(e) => setActOutcome(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <input
                  type="datetime-local"
                  value={actNextAt}
                  onChange={(e) => setActNextAt(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <Button type="submit" size="sm">
                  <MessageSquarePlus size={13} />
                  Log call
                </Button>
                <input
                  type="text"
                  placeholder="Notes (preserved across revisions)"
                  value={actNotes}
                  onChange={(e) => setActNotes(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs sm:col-span-4 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </form>

              {deskLead.activities.length > 0 && (
                <div className="space-y-2">
                  {deskLead.activities.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 px-3.5 py-2.5 text-xs dark:border-slate-800"
                    >
                      <div>
                        <span className="font-semibold capitalize text-slate-800 dark:text-slate-200">
                          {a.channel}
                        </span>{" "}
                        · <span className="text-slate-600 dark:text-slate-300">{a.outcome}</span>
                        {a.notes && (
                          <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                            {a.notes}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {a.actorName}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
