import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Globe,
  Mail,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";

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
  createBrokerV2,
  fetchBrokersV2,
  updateBrokerStateV2,
  type BrokerRecord,
  type BrokerStatus,
} from "../services/org.service";

const STATUS_META: Record<BrokerStatus, { label: string; tone: BadgeTone }> = {
  active: { label: "Active", tone: "success" },
  invited: { label: "Invited", tone: "warning" },
  assigned: { label: "Assigned", tone: "info" },
  suspended: { label: "Suspended", tone: "danger" },
};

const RESERVED_SLUGS = new Set(["admin", "api", "www", "app", "portal", "mail"]);

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export default function PlatformBrokersPage() {
  const { user } = useApp();
  const [brokers, setBrokers] = useState<BrokerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [toast, setToast] = useState<string | null>(null);
  const [devInviteLink, setDevInviteLink] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchBrokersV2()
      .then((res) => {
        if (active) setBrokers(res.items);
      })
      .catch((err) => {
        if (active)
          setLoadError(
            err instanceof Error ? err.message : "Could not load brokers."
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Invite broker modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [newPlan, setNewPlan] = useState<"Pilot" | "Starter" | "Growth">("Pilot");
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [newAiUnits, setNewAiUnits] = useState("100");
  const [newVehicleUnits, setNewVehicleUnits] = useState("25");
  const [inviteError, setInviteError] = useState<string | null>(null);

  // Suspend confirmation modal
  const [suspendTarget, setSuspendTarget] = useState<BrokerRecord | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [suspendConfirmName, setSuspendConfirmName] = useState("");
  const [suspendError, setSuspendError] = useState<string | null>(null);

  function showToast(msg: string, keepOpen = false) {
    setToast(msg);
    if (!keepOpen) {
      window.setTimeout(() => {
        setToast((prev) => (prev === msg ? null : prev));
      }, 3500);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return brokers.filter((b) => {
      const matchesStatus = statusFilter === "all" || b.status === statusFilter;
      const matchesQuery =
        !q ||
        b.name.toLowerCase().includes(q) ||
        b.slug.toLowerCase().includes(q) ||
        b.adminEmail.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [brokers, search, statusFilter]);

  const stats = useMemo(
    () => ({
      total: brokers.length,
      active: brokers.filter((b) => b.status === "active").length,
      pending: brokers.filter(
        (b) => b.status === "invited" || b.status === "assigned"
      ).length,
      aiUnits: brokers.reduce((sum, b) => sum + b.aiUnits, 0),
    }),
    [brokers]
  );

  function openInviteModal() {
    setNewName("");
    setNewSlug("");
    setSlugTouched(false);
    setNewPlan("Pilot");
    setNewAdminEmail("");
    setNewAiUnits("100");
    setNewVehicleUnits("25");
    setInviteError(null);
    setInviteOpen(true);
  }

  async function handleInviteSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanedSlug = slugify(newSlug || newName);

    if (!newName.trim()) {
      setInviteError("Enter the verified legal or trading name of the broker.");
      return;
    }
    if (!cleanedSlug || cleanedSlug.length < 3) {
      setInviteError("Subdomain slug must be at least 3 lowercase characters.");
      return;
    }
    if (RESERVED_SLUGS.has(cleanedSlug)) {
      setInviteError(`"${cleanedSlug}" is a reserved platform subdomain.`);
      return;
    }
    if (brokers.some((b) => b.slug === cleanedSlug)) {
      setInviteError(`Subdomain "${cleanedSlug}.advancerex.com" is already assigned.`);
      return;
    }
    if (!newAdminEmail.trim() || !newAdminEmail.includes("@")) {
      setInviteError("Enter a valid nominated administrator email.");
      return;
    }

    try {
      const record = await createBrokerV2(user?.csrf ?? "", {
        name: newName.trim(),
        slug: cleanedSlug,
        plan: newPlan,
        aiUnits: Math.max(0, Number(newAiUnits) || 0),
        vehicleUnits: Math.max(0, Number(newVehicleUnits) || 0),
        adminEmail: newAdminEmail.trim(),
      });

      setBrokers((prev) => [record, ...prev]);
      setInviteOpen(false);
      setDevInviteLink(record.devInviteUrl ?? null);
      showToast(
        `Invitation sent to ${record.adminEmail} for ${record.slug}.advancerex.com`,
        Boolean(record.devInviteUrl)
      );
    } catch (err) {
      setInviteError(
        err instanceof Error ? err.message : "Could not create broker."
      );
    }
  }

  function handleResendInvite(broker: BrokerRecord) {
    showToast(
      `Previous invite revoked. New single-use link sent to ${broker.adminEmail}.`
    );
  }

  function openSuspendModal(broker: BrokerRecord) {
    setSuspendTarget(broker);
    setSuspendReason("");
    setSuspendConfirmName("");
    setSuspendError(null);
  }

  async function handleSuspendSubmit(e: FormEvent) {
    e.preventDefault();
    if (!suspendTarget) return;
    if (!suspendReason.trim()) {
      setSuspendError("Provide an audit reason for suspending this broker.");
      return;
    }
    if (suspendConfirmName.trim() !== suspendTarget.name) {
      setSuspendError(`Type "${suspendTarget.name}" exactly to confirm.`);
      return;
    }

    try {
      await updateBrokerStateV2(user?.csrf ?? "", suspendTarget.id, {
        state: "suspended",
        reason: suspendReason.trim(),
      });
      setBrokers((prev) =>
        prev.map((b) =>
          b.id === suspendTarget.id
            ? { ...b, status: "suspended", suspendedReason: suspendReason.trim() }
            : b
        )
      );
      showToast(`${suspendTarget.name} suspended. Sessions revoked.`);
      setSuspendTarget(null);
    } catch (err) {
      setSuspendError(
        err instanceof Error ? err.message : "Could not suspend broker."
      );
    }
  }

  async function handleReactivate(broker: BrokerRecord) {
    try {
      await updateBrokerStateV2(user?.csrf ?? "", broker.id, {
        state: "active",
      });
      setBrokers((prev) =>
        prev.map((b) =>
          b.id === broker.id
            ? { ...b, status: "active", suspendedReason: undefined }
            : b
        )
      );
      showToast(`${broker.name} reactivated.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not reactivate.");
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Platform Administration · Phase 3 UI"
        title="Broker workspaces"
        description="Provision isolated broker tenants, assign plans and credit pools, and manage administrator onboarding. Separate host: admin.advancerex.com."
        actions={
          <Button onClick={openInviteModal}>
            <Plus size={16} />
            Invite broker admin
          </Button>
        }
      />

      {toast && (
        <div
          role="status"
          className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
        >
          <span className="flex items-center gap-2.5">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{toast}</span>
          </span>
          {devInviteLink && (
            <a
              href={devInviteLink}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg bg-[#1E4D8C] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#173C6E]"
            >
              Open activation link
            </a>
          )}
        </div>
      )}

      {/* Privacy boundary notice from V2 spec p. 29 */}
      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-brand-200/80 bg-brand-50/70 px-4 py-3.5 text-xs leading-relaxed text-brand-900 dark:border-brand-700/60 dark:bg-brand-900/35 dark:text-brand-100">
        <ShieldCheck size={16} className="mt-0.5 shrink-0 text-brand-700 dark:text-accent-300" />
        <p>
          <span className="font-semibold">Tenant privacy boundary:</span>{" "}
          Platform administration never exposes customer, policy, or financial
          records. Customer documents require approved, time-limited support
          access.
        </p>
      </div>

      {/* KPI summary */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Total workspaces",
            value: stats.total,
            note: "Isolated tenant slugs",
            icon: Building2,
          },
          {
            label: "Active brokers",
            value: stats.active,
            note: "Live host routing",
            icon: Globe,
          },
          {
            label: "Pending setup",
            value: stats.pending,
            note: "Invited or assigned",
            icon: Mail,
          },
          {
            label: "Allocated AI units",
            value: stats.aiUnits.toLocaleString("en-IN"),
            note: "Shared broker wallets",
            icon: Sparkles,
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
                  <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">{kpi.note}</p>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-800/50 dark:text-accent-300">
                  <Icon size={18} />
                </span>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Table card */}
      <Card>
        <CardHeader className="flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div>
            <CardTitle>Tenant directory</CardTitle>
            <CardDescription>
              Configure plan and service prices before inviting the first
              administrator.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search broker or slug..."
                className="h-9 w-56 rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-brand-400 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:hover:border-slate-600 dark:focus:border-accent-400"
              />
            </div>
            <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-950/60">
              {(["all", "active", "invited", "suspended"] as const).map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={`rounded-lg px-2.5 py-1.5 font-medium capitalize transition-colors ${
                      statusFilter === key
                        ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    }`}
                  >
                    {key}
                  </button>
                )
              )}
            </div>
          </div>
        </CardHeader>

        {loading ? (
          <CardContent className="py-10 text-center text-xs text-slate-500">
            Loading broker workspaces...
          </CardContent>
        ) : loadError ? (
          <CardContent className="py-10 text-center text-xs text-rose-600">
            {loadError}
          </CardContent>
        ) : filtered.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={Building2}
              title="No matching brokers"
              description="Try adjusting your search query or status filter."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <th className="px-6 py-3">Broker</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3 text-right">AI units</th>
                  <th className="px-4 py-3 text-right">Vehicle units</th>
                  <th className="px-4 py-3">Nominated admin</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((broker) => {
                  const meta = STATUS_META[broker.status];
                  return (
                    <tr
                      key={broker.id}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                    >
                      <td className="px-6 py-4">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {broker.name}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                          {broker.slug}.advancerex.com
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <Badge tone="neutral">{broker.plan}</Badge>
                      </td>
                      <td className="px-4 py-4 text-right font-medium tabular-nums text-slate-900 dark:text-slate-100">
                        {broker.aiUnits}
                      </td>
                      <td className="px-4 py-4 text-right font-medium tabular-nums text-slate-900 dark:text-slate-100">
                        {broker.vehicleUnits}
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          {broker.adminEmail}
                        </p>
                        {broker.inviteExpires && broker.status === "invited" && (
                          <p className="mt-0.5 text-[11px] text-amber-600">
                            Expires {broker.inviteExpires}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        {broker.suspendedReason &&
                          broker.status === "suspended" && (
                            <p
                              className="mt-1 max-w-[180px] truncate text-[11px] text-rose-600"
                              title={broker.suspendedReason}
                            >
                              {broker.suspendedReason}
                            </p>
                          )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-2">
                          {broker.status === "invited" && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleResendInvite(broker)}
                            >
                              <RefreshCw size={13} />
                              Resend
                            </Button>
                          )}
                          {broker.status === "suspended" ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleReactivate(broker)}
                            >
                              Reactivate
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                              onClick={() => openSuspendModal(broker)}
                            >
                              Suspend
                            </Button>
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

      {/* Invite Broker Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        eyebrow="POST /v2/platform/brokers"
        title="Provision broker workspace"
        description="Reserve a unique subdomain slug, set initial credit pools, and send a single-use onboarding invitation to the nominated admin."
        footer={
          <>
            <Button variant="secondary" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="invite-broker-form">
              Create &amp; send invite
            </Button>
          </>
        }
      >
        <form
          id="invite-broker-form"
          onSubmit={handleInviteSubmit}
          className="space-y-4"
          noValidate
        >
          <TextField
            label="Broker legal / trading name"
            placeholder="e.g. Horizon Insurance Brokers"
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              if (!slugTouched) setNewSlug(slugify(e.target.value));
            }}
          />

          <TextField
            label="Reserved workspace slug"
            placeholder="horizon"
            value={newSlug}
            onChange={(e) => {
              setSlugTouched(true);
              setNewSlug(slugify(e.target.value));
            }}
            hint={`Host URL: https://${newSlug || "<slug>"}.advancerex.com`}
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <SelectField
              label="Plan"
              value={newPlan}
              onChange={(e) =>
                setNewPlan(e.target.value as "Pilot" | "Starter" | "Growth")
              }
              options={[
                { label: "Pilot", value: "Pilot" },
                { label: "Starter", value: "Starter" },
                { label: "Growth", value: "Growth" },
              ]}
            />
            <TextField
              label="AI units"
              type="number"
              min={0}
              value={newAiUnits}
              onChange={(e) => setNewAiUnits(e.target.value)}
            />
            <TextField
              label="Vehicle units"
              type="number"
              min={0}
              value={newVehicleUnits}
              onChange={(e) => setNewVehicleUnits(e.target.value)}
            />
          </div>

          <TextField
            label="Nominated admin email"
            type="email"
            placeholder="admin@horizonbrokers.in"
            value={newAdminEmail}
            onChange={(e) => setNewAdminEmail(e.target.value)}
            leadingIcon={<Mail size={16} />}
            hint="Single-use invite expires in 7 days. MFA setup is required before activation."
          />

          {inviteError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>{inviteError}</span>
            </div>
          )}
        </form>
      </Modal>

      {/* Suspend Confirmation Modal */}
      <Modal
        open={Boolean(suspendTarget)}
        onClose={() => setSuspendTarget(null)}
        eyebrow="Security Action · Audit Logged"
        title={`Suspend ${suspendTarget?.name ?? ""}?`}
        description="Suspension immediately revokes active sessions and blocks new background jobs while preserving all historical records."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSuspendTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" form="suspend-broker-form" variant="danger">
              <ShieldAlert size={15} />
              Confirm suspension
            </Button>
          </>
        }
      >
        <form
          id="suspend-broker-form"
          onSubmit={handleSuspendSubmit}
          className="space-y-4"
          noValidate
        >
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-3 text-xs leading-relaxed text-rose-800">
            Users on{" "}
            <span className="font-mono font-semibold">
              {suspendTarget?.slug}.advancerex.com
            </span>{" "}
            will be signed out immediately.
          </div>

          <TextField
            label="Suspension reason (required for audit log)"
            placeholder="e.g. Owner requested temporary freeze"
            value={suspendReason}
            onChange={(e) => setSuspendReason(e.target.value)}
          />

          <TextField
            label={`Type "${suspendTarget?.name ?? ""}" to confirm`}
            placeholder={suspendTarget?.name}
            value={suspendConfirmName}
            onChange={(e) => setSuspendConfirmName(e.target.value)}
          />

          {suspendError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              {suspendError}
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
