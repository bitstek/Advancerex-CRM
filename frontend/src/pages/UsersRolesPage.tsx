import {
  CheckCircle2,
  Mail,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";

import PageHeader from "../components/PageHeader";
import Avatar from "../components/ui/Avatar";
import Badge, { type BadgeTone } from "../components/ui/Badge";
import Button from "../components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/Card";
import Modal from "../components/ui/Modal";
import SelectField from "../components/ui/SelectField";
import TextField from "../components/ui/TextField";
import { useApp } from "../context/AppContext";
import {
  decideAccessRequestV2,
  fetchAccessRequestsV2,
  fetchMembershipsV2,
  inviteMemberV2,
  type AccessRequestRecord,
  type MemberRecord,
} from "../services/org.service";

const ROLE_MATRIX = [
  {
    module: "Leads & Customers",
    admin: "Full",
    rm: "Team",
    agent: "Own",
    backend: "Assigned",
    accounts: "—",
  },
  {
    module: "Quotes & Payment Links",
    admin: "Full",
    rm: "Team",
    agent: "View own",
    backend: "Execute",
    accounts: "View",
  },
  {
    module: "Policy PDF Review & Approve",
    admin: "Approve",
    rm: "View team",
    agent: "View own",
    backend: "Verify",
    accounts: "View",
  },
  {
    module: "Commission Grids & Rates",
    admin: "Publish",
    rm: "Masked",
    agent: "Masked",
    backend: "—",
    accounts: "View",
  },
  {
    module: "Settlements & Journals",
    admin: "Config",
    rm: "—",
    agent: "—",
    backend: "—",
    accounts: "Prep / Approve",
  },
  {
    module: "Org Tree & Memberships",
    admin: "Approve",
    rm: "View team",
    agent: "—",
    backend: "—",
    accounts: "—",
  },
];

function cellTone(value: string): BadgeTone {
  if (value === "—") return "neutral";
  if (value === "Masked") return "warning";
  if (
    value === "Full" ||
    value === "Publish" ||
    value === "Approve" ||
    value === "Prep / Approve"
  ) {
    return "success";
  }
  return "info";
}

export default function UsersRolesPage() {
  const { user } = useApp();
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [accessRequests, setAccessRequests] = useState<AccessRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"members" | "matrix">("members");
  const [search, setSearch] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState("rm");
  const [newScope, setNewScope] = useState<MemberRecord["scope"]>("Team");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [devInviteLink, setDevInviteLink] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchMembershipsV2(),
      fetchAccessRequestsV2().catch(() => ({ items: [] })),
    ])
      .then(([memRes, reqRes]) => {
        if (!active) return;
        setMembers(memRes.items);
        setAccessRequests(reqRes.items);
      })
      .catch((err) => {
        if (active) {
          setToast(
            err instanceof Error ? err.message : "Could not load members."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter(
      (m) =>
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q)
    );
  }, [members, search]);

  async function handleInvite(e: FormEvent) {
    e.preventDefault();
    if (!newEmail.trim() || !newEmail.includes("@")) {
      setError("Enter a valid work email address.");
      return;
    }

    try {
      const created = await inviteMemberV2(user?.csrf ?? "", {
        email: newEmail.trim(),
        role: newRole,
        scope: newScope,
      });

      setMembers((prev) => [created, ...prev]);
      setInviteOpen(false);
      setNewEmail("");
      setError(null);
      setDevInviteLink(created.devInviteUrl ?? null);
      setToast(`Invitation issued to ${created.email} (POST /v2/memberships).`);
      if (!created.devInviteUrl) {
        window.setTimeout(() => setToast(null), 5000);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send invitation."
      );
    }
  }

  async function handleDecision(id: string, decision: "approve" | "reject") {
    try {
      const res = await decideAccessRequestV2(user?.csrf ?? "", id, decision);
      setAccessRequests((prev) => prev.filter((r) => r.id !== id));
      if (res.membership) {
        setMembers((prev) => [res.membership!, ...prev]);
        setDevInviteLink(res.membership.devInviteUrl ?? null);
      }
      setToast(
        decision === "approve"
          ? "Access request approved and invitation issued."
          : "Access request rejected."
      );
      if (!res.membership?.devInviteUrl) {
        window.setTimeout(() => setToast(null), 5000);
      }
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Action failed.");
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Settings · Phase 4 UI"
        title="Users & roles"
        description="Manage broker memberships, enforce MFA across privileged roles, and verify field-level permission boundaries."
        actions={
          <Button
            onClick={() => {
              setError(null);
              setInviteOpen(true);
            }}
          >
            <Plus size={16} />
            Invite member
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

      {/* Tabs */}
      <div className="mb-5 flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        {[
          { id: "members", label: "Members", icon: UserCog },
          { id: "matrix", label: "Role & permission matrix", icon: Shield },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as "members" | "matrix")}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                active
                  ? "border-brand-900 text-brand-900 dark:border-accent-400 dark:text-accent-300"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              <Icon size={15} />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "members" ? (
        <div className="space-y-6">
          {accessRequests.length > 0 && (
            <Card>
              <CardHeader className="border-b border-slate-100 pb-4 dark:border-slate-800">
                <div>
                  <CardTitle>Pending access requests</CardTitle>
                  <CardDescription>
                    Submitted from the login page. Approve to issue a single-use
                    workspace invite.
                  </CardDescription>
                </div>
                <Badge tone="warning">{accessRequests.length} pending</Badge>
              </CardHeader>
              <CardContent className="space-y-3 pt-4">
                {accessRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-amber-50/40 px-4 py-3 dark:border-amber-500/30 dark:bg-amber-500/10"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {req.email}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Requested role:{" "}
                        <span className="font-medium">{req.role}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleDecision(req.id, "reject")}
                      >
                        Reject
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => handleDecision(req.id, "approve")}
                      >
                        Approve &amp; invite
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <Card>
          <CardHeader className="flex-col gap-3 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
            <div>
              <CardTitle>Broker memberships</CardTitle>
              <CardDescription>
                Admins can grant only delegated roles within this workspace.
              </CardDescription>
            </div>
            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, role..."
                className="h-9 w-60 rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-brand-400 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:hover:border-slate-600 dark:focus:border-accent-400"
              />
            </div>
          </CardHeader>
          {loading ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Loading broker memberships...
            </div>
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <th className="px-6 py-3">Member</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Scope</th>
                  <th className="px-4 py-3">MFA</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Last active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((m) => (
                  <tr
                    key={m.id}
                    className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                  >
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-3">
                        <Avatar
                          name={m.name}
                          size="sm"
                          tone={m.state === "active" ? "navy" : "light"}
                        />
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {m.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{m.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {m.role}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone="info">{m.scope}</Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={m.mfa === "enabled" ? "success" : "warning"}>
                        <ShieldCheck size={12} />
                        {m.mfa === "enabled" ? "Enabled" : "Pending"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge
                        tone={m.state === "active" ? "success" : "warning"}
                      >
                        {m.state === "active" ? "Active" : "Invited"}
                      </Badge>
                    </td>
                    <td className="px-6 py-3.5 text-right text-xs text-slate-500">
                      {m.lastActive}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
        </Card>
        </div>
      ) : (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-5 dark:border-slate-800">
            <div>
              <CardTitle>Field &amp; action permission matrix</CardTitle>
              <CardDescription>
                Sales roles see their own payable amount without exposing
                insurer rates or another member&apos;s earnings.
              </CardDescription>
            </div>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <th className="px-6 py-3">Capability</th>
                  <th className="px-4 py-3">Super Admin</th>
                  <th className="px-4 py-3">RM</th>
                  <th className="px-4 py-3">Agent</th>
                  <th className="px-4 py-3">Backend / MIS</th>
                  <th className="px-6 py-3">Accounts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {ROLE_MATRIX.map((row) => (
                  <tr
                    key={row.module}
                    className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                  >
                    <td className="px-6 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                      {row.module}
                    </td>
                    {[row.admin, row.rm, row.agent, row.backend, row.accounts].map(
                      (val, idx) => (
                        <td key={idx} className="px-4 py-3.5">
                          <Badge tone={cellTone(val)}>{val}</Badge>
                        </td>
                      )
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        eyebrow="POST /v2/memberships"
        title="Invite team member"
        description="Send a workspace-scoped invitation. The member will complete MFA enrollment on first sign-in."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="invite-member-form">
              Send invite
            </Button>
          </>
        }
      >
        <form
          id="invite-member-form"
          onSubmit={handleInvite}
          className="space-y-4"
          noValidate
        >
          <TextField
            label="Work email"
            type="email"
            placeholder="member@company.com"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            leadingIcon={<Mail size={16} />}
          />
          <SelectField
            label="Role"
            value={newRole}
            onChange={(e) => setNewRole(e.target.value)}
            options={[
              { label: "Relationship Manager", value: "rm" },
              { label: "Agent / POSP", value: "agent" },
              { label: "Sub-agent", value: "sub_agent" },
              { label: "Backend / MIS", value: "backend" },
              { label: "Accounts", value: "accounts" },
            ]}
          />
          <SelectField
            label="Access scope"
            value={newScope}
            onChange={(e) =>
              setNewScope(e.target.value as MemberRecord["scope"])
            }
            options={[
              { label: "Own records only", value: "Own" },
              { label: "Team subtree", value: "Team" },
              { label: "Branch", value: "Branch" },
              { label: "Company-wide", value: "Company" },
            ]}
          />
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              {error}
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
