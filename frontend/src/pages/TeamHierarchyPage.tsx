import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  GitBranch,
  History,
  List,
  Network,
  Users,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";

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

type AccessScope = "Company" | "Branch" | "Team" | "Own";

interface OrgNode {
  id: string;
  name: string;
  email: string;
  roleTitle: string;
  accessScope: AccessScope;
  parentId: string | null;
  openCases: number;
}

interface PendingTransfer {
  id: string;
  nodeId: string;
  memberName: string;
  fromParent: string;
  toParentId: string;
  toParentName: string;
  effectiveDate: string;
  affectedCount: number;
  openCasesAction: "retain" | "reassign";
  state: "pending" | "approved" | "rejected";
}

const INITIAL_NODES: OrgNode[] = [
  {
    id: "n1",
    name: "Vikram Mehta",
    email: "vikram@rexinsurance.in",
    roleTitle: "Regional Lead",
    accessScope: "Branch",
    parentId: null,
    openCases: 2,
  },
  {
    id: "n2",
    name: "Rahul Sharma",
    email: "rahul@rexinsurance.in",
    roleTitle: "RM 01",
    accessScope: "Team",
    parentId: "n1",
    openCases: 8,
  },
  {
    id: "n3",
    name: "Ananya Verma",
    email: "ananya@rexinsurance.in",
    roleTitle: "RM 02",
    accessScope: "Team",
    parentId: "n1",
    openCases: 5,
  },
  {
    id: "n4",
    name: "Kiran Desai",
    email: "kiran@rexinsurance.in",
    roleTitle: "Agent 01",
    accessScope: "Own",
    parentId: "n2",
    openCases: 3,
  },
  {
    id: "n5",
    name: "Neha Kulkarni",
    email: "neha@rexinsurance.in",
    roleTitle: "Agent 02",
    accessScope: "Own",
    parentId: "n3",
    openCases: 4,
  },
  {
    id: "n6",
    name: "Suresh Nair",
    email: "suresh@rexinsurance.in",
    roleTitle: "Sub-agent 01",
    accessScope: "Own",
    parentId: "n4",
    openCases: 1,
  },
];

const INITIAL_TRANSFERS: PendingTransfer[] = [
  {
    id: "tr1",
    nodeId: "n4",
    memberName: "Kiran Desai",
    fromParent: "Rahul Sharma (RM 01)",
    toParentId: "n3",
    toParentName: "Ananya Verma (RM 02)",
    effectiveDate: "2027-01-01",
    affectedCount: 2,
    openCasesAction: "retain",
    state: "pending",
  },
];

const SCOPE_TONE: Record<AccessScope, BadgeTone> = {
  Company: "accent",
  Branch: "info",
  Team: "success",
  Own: "neutral",
};

function getDescendantIds(nodes: OrgNode[], rootId: string): Set<string> {
  const result = new Set<string>();
  const stack = [rootId];
  while (stack.length) {
    const current = stack.pop()!;
    for (const node of nodes) {
      if (node.parentId === current && !result.has(node.id)) {
        result.add(node.id);
        stack.push(node.id);
      }
    }
  }
  return result;
}

export default function TeamHierarchyPage() {
  const [nodes, setNodes] = useState<OrgNode[]>(INITIAL_NODES);
  const [treeVersion, setTreeVersion] = useState(4);
  const [transfers, setTransfers] = useState<PendingTransfer[]>(INITIAL_TRANSFERS);
  const [viewMode, setViewMode] = useState<"table" | "tree">("table");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    n1: true,
    n2: true,
    n3: true,
    n4: true,
  });
  const [toast, setToast] = useState<string | null>(null);

  // Move modal state
  const [moveTarget, setMoveTarget] = useState<OrgNode | null>(null);
  const [newParentId, setNewParentId] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("2027-01-01");
  const [openCasesAction, setOpenCasesAction] = useState<"retain" | "reassign">(
    "retain"
  );
  const [moveError, setMoveError] = useState<string | null>(null);

  const nodeById = useMemo(() => {
    const map = new Map<string, OrgNode>();
    for (const n of nodes) map.set(n.id, n);
    return map;
  }, [nodes]);

  const pendingTransfers = useMemo(
    () => transfers.filter((t) => t.state === "pending"),
    [transfers]
  );

  const totalOpenCases = useMemo(
    () => nodes.reduce((sum, n) => sum + n.openCases, 0),
    [nodes]
  );

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }

  function openMoveModal(node: OrgNode) {
    setMoveTarget(node);
    const firstValid = nodes.find(
      (n) =>
        n.id !== node.id &&
        n.id !== node.parentId &&
        !getDescendantIds(nodes, node.id).has(n.id)
    );
    setNewParentId(firstValid?.id ?? "");
    setEffectiveDate("2027-01-01");
    setOpenCasesAction("retain");
    setMoveError(null);
  }

  const moveCandidates = useMemo(() => {
    if (!moveTarget) return [];
    const descendants = getDescendantIds(nodes, moveTarget.id);
    return nodes.filter(
      (n) =>
        n.id !== moveTarget.id &&
        n.id !== moveTarget.parentId &&
        !descendants.has(n.id)
    );
  }, [moveTarget, nodes]);

  const moveImpact = useMemo(() => {
    if (!moveTarget) return { descendants: 0, openCases: 0 };
    const descIds = getDescendantIds(nodes, moveTarget.id);
    let cases = moveTarget.openCases;
    descIds.forEach((id) => {
      cases += nodeById.get(id)?.openCases ?? 0;
    });
    return { descendants: descIds.size, openCases: cases };
  }, [moveTarget, nodes, nodeById]);

  function handleMoveSubmit(e: FormEvent) {
    e.preventDefault();
    if (!moveTarget) return;
    if (!newParentId) {
      setMoveError("Select a valid reporting parent (cycles are blocked).");
      return;
    }
    if (!effectiveDate) {
      setMoveError("Select an effective date for the new tree version.");
      return;
    }

    const fromNode = moveTarget.parentId
      ? nodeById.get(moveTarget.parentId)
      : undefined;
    const toNode = nodeById.get(newParentId);
    if (!toNode) return;

    const transfer: PendingTransfer = {
      id: `tr${transfers.length + 1}`,
      nodeId: moveTarget.id,
      memberName: moveTarget.name,
      fromParent: fromNode
        ? `${fromNode.name} (${fromNode.roleTitle})`
        : "Root",
      toParentId: toNode.id,
      toParentName: `${toNode.name} (${toNode.roleTitle})`,
      effectiveDate,
      affectedCount: moveImpact.descendants + 1,
      openCasesAction,
      state: "pending",
    };

    setTransfers((prev) => [transfer, ...prev]);
    setMoveTarget(null);
    showToast(
      `Transfer request queued for ${moveTarget.name} → ${toNode.name}. Awaiting independent admin approval.`
    );
  }

  function handleApproveTransfer(transfer: PendingTransfer) {
    setNodes((prev) =>
      prev.map((n) =>
        n.id === transfer.nodeId ? { ...n, parentId: transfer.toParentId } : n
      )
    );
    setTransfers((prev) =>
      prev.map((t) =>
        t.id === transfer.id ? { ...t, state: "approved" } : t
      )
    );
    setTreeVersion((v) => v + 1);
    showToast(
      `Approved. Tree version bumped to v${treeVersion + 1}. Original seller history preserved.`
    );
  }

  function handleRejectTransfer(transfer: PendingTransfer) {
    setTransfers((prev) =>
      prev.map((t) =>
        t.id === transfer.id ? { ...t, state: "rejected" } : t
      )
    );
    showToast(`Transfer for ${transfer.memberName} rejected.`);
  }

  function renderTreeBranch(parentId: string | null, depth = 0) {
    const children = nodes.filter((n) => n.parentId === parentId);
    if (children.length === 0) return null;

    return (
      <div
        className={
          depth > 0 ? "ml-6 border-l border-slate-200 pl-5 sm:ml-8 dark:border-slate-700" : ""
        }
      >
        {children.map((node) => {
          const hasChildren = nodes.some((n) => n.parentId === node.id);
          const isExpanded = expanded[node.id] ?? true;

          return (
            <div key={node.id} className="pt-3 first:pt-0">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs transition-colors hover:border-brand-200 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-brand-600/70">
                <div className="flex min-w-0 items-center gap-3">
                  {hasChildren ? (
                    <button
                      type="button"
                      onClick={() =>
                        setExpanded((prev) => ({
                          ...prev,
                          [node.id]: !isExpanded,
                        }))
                      }
                      aria-label={isExpanded ? "Collapse branch" : "Expand branch"}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      {isExpanded ? (
                        <ChevronDown size={15} />
                      ) : (
                        <ChevronRight size={15} />
                      )}
                    </button>
                  ) : (
                    <span className="w-[23px]" />
                  )}
                  <Avatar
                    name={node.name}
                    size="sm"
                    tone={depth === 0 ? "navy" : depth === 1 ? "amber" : "light"}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {node.name}
                      </p>
                      <Badge tone="neutral">{node.roleTitle}</Badge>
                      <Badge tone={SCOPE_TONE[node.accessScope]}>
                        {node.accessScope}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      {node.email}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs font-medium tabular-nums text-slate-500">
                    {node.openCases} open cases
                  </span>
                  {node.parentId && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openMoveModal(node)}
                    >
                      <ArrowRightLeft size={13} />
                      Move
                    </Button>
                  )}
                </div>
              </div>

              {hasChildren && isExpanded && (
                <div className="mt-1">{renderTreeBranch(node.id, depth + 1)}</div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Settings · Phase 4 UI"
        title="Team & reporting hierarchy"
        description="Versioned org trees with cycle protection. Job titles remain separate from permissions, and original seller attribution on issued policies is never rewritten."
        actions={
          <div className="flex items-center gap-2">
            <Badge tone="info" className="px-3 py-1.5 text-xs">
              <GitBranch size={13} />
              Tree v{treeVersion} (Active)
            </Badge>
            <div className="flex rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === "table"
                    ? "bg-brand-900 text-white dark:bg-accent-400 dark:text-brand-950"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                <List size={13} />
                Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode("tree")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === "tree"
                    ? "bg-brand-900 text-white dark:bg-accent-400 dark:text-brand-950"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                <Network size={13} />
                Tree
              </button>
            </div>
          </div>
        }
      />

      {toast && (
        <div
          role="status"
          className="mb-5 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* KPI summary */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Active tree version",
            value: `v${treeVersion}`,
            note: "Atomic switch on approval",
            icon: GitBranch,
          },
          {
            label: "Hierarchy members",
            value: nodes.length,
            note: "Across 4 levels",
            icon: Users,
          },
          {
            label: "Pending transfers",
            value: pendingTransfers.length,
            note: "Requires admin sign-off",
            icon: ArrowRightLeft,
          },
          {
            label: "Total open cases",
            value: totalOpenCases,
            note: "Retain or reassign on move",
            icon: History,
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

      {/* Main reporting structure card */}
      <Card className="mb-6">
        <CardHeader className="border-b border-slate-100 pb-5 dark:border-slate-800">
          <div>
            <CardTitle>Reporting structure</CardTitle>
            <CardDescription>
              Each member has one reporting parent per active tree version.
              Historical commissions stay pinned to the version at sale time.
            </CardDescription>
          </div>
        </CardHeader>

        {viewMode === "table" ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <th className="px-6 py-3">Member</th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Reports to</th>
                  <th className="px-4 py-3">Access</th>
                  <th className="px-4 py-3 text-right">Open cases</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {nodes.map((node) => {
                  const parent = node.parentId
                    ? nodeById.get(node.parentId)
                    : undefined;
                  return (
                    <tr
                      key={node.id}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                    >
                      <td className="px-6 py-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar
                            name={node.name}
                            size="sm"
                            tone={parent ? "light" : "navy"}
                          />
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {node.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {node.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge tone="neutral">{node.roleTitle}</Badge>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                        {parent
                          ? `${parent.name} · ${parent.roleTitle}`
                          : "— (Root)"}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge tone={SCOPE_TONE[node.accessScope]}>
                          {node.accessScope}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {node.openCases}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        {node.parentId ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openMoveModal(node)}
                          >
                            <ArrowRightLeft size={13} />
                            Move member
                          </Button>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Branch root
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <CardContent className="bg-slate-50/50 py-6 dark:bg-slate-950/35">
            {renderTreeBranch(null)}
          </CardContent>
        )}
      </Card>

      {/* Pending Transfers panel */}
      <Card>
        <CardHeader className="border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <CardTitle>Pending transfer approvals</CardTitle>
            <CardDescription>
              Independent admin sign-off validates cycles and publishes the next
              tree version atomically.
            </CardDescription>
          </div>
          <Badge tone={pendingTransfers.length > 0 ? "warning" : "success"}>
            {pendingTransfers.length} pending
          </Badge>
        </CardHeader>
        <CardContent className="space-y-3 pt-4">
          {pendingTransfers.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500">
              No pending hierarchy transfers. All reporting changes are live on{" "}
              <span className="font-semibold text-slate-700">
                v{treeVersion}
              </span>
              .
            </p>
          ) : (
            pendingTransfers.map((tr) => (
              <div
                key={tr.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4 sm:flex-row sm:items-center dark:border-amber-500/30 dark:bg-amber-500/10"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {tr.memberName}
                    </p>
                    <Badge tone="warning">Pending approval</Badge>
                    <Badge tone="neutral">{tr.affectedCount} affected</Badge>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {tr.fromParent}{" "}
                    <span className="mx-1 text-slate-400">→</span>{" "}
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {tr.toParentName}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Effective {tr.effectiveDate} · Open cases:{" "}
                    <span className="font-medium capitalize text-slate-700 dark:text-slate-200">
                      {tr.openCasesAction}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleRejectTransfer(tr)}
                  >
                    Reject
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleApproveTransfer(tr)}
                  >
                    Approve &amp; bump tree
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Move Member Modal */}
      <Modal
        open={Boolean(moveTarget)}
        onClose={() => setMoveTarget(null)}
        eyebrow="POST /v2/org/transfers"
        title={`Move ${moveTarget?.name ?? ""}`}
        description="Preview affected people, open work, and cycle safety before requesting an admin-approved transfer."
        footer={
          <>
            <Button variant="secondary" onClick={() => setMoveTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" form="move-member-form">
              Request transfer
            </Button>
          </>
        }
      >
        <form
          id="move-member-form"
          onSubmit={handleMoveSubmit}
          className="space-y-4"
          noValidate
        >
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
            <p className="font-semibold text-slate-800">Impact preview</p>
            <p className="mt-1">
              Moving{" "}
              <span className="font-semibold text-slate-900">
                {moveTarget?.name}
              </span>{" "}
              also repositions{" "}
              <span className="font-semibold text-slate-900">
                {moveImpact.descendants} descendant
                {moveImpact.descendants === 1 ? "" : "s"}
              </span>{" "}
              ({moveImpact.openCases} open cases total).
            </p>
          </div>

          <SelectField
            label="New reporting parent"
            value={newParentId}
            onChange={(e) => setNewParentId(e.target.value)}
            options={moveCandidates.map((c) => ({
              label: `${c.name} — ${c.roleTitle} (${c.accessScope})`,
              value: c.id,
            }))}
            hint="Self and descendants are excluded automatically to prevent reporting cycles."
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Effective date"
              type="date"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
            />
            <SelectField
              label="Open cases handling"
              value={openCasesAction}
              onChange={(e) =>
                setOpenCasesAction(e.target.value as "retain" | "reassign")
              }
              options={[
                { label: "Retain with current owner", value: "retain" },
                { label: "Reassign explicitly", value: "reassign" },
              ]}
            />
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-brand-200/80 bg-brand-50/60 px-3.5 py-2.5 text-xs text-brand-900">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-brand-700" />
            <span>
              Original seller attribution and commission history on issued
              policies remain unchanged.
            </span>
          </div>

          {moveError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              {moveError}
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
