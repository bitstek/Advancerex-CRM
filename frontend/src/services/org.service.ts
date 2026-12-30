export type BrokerStatus = "active" | "invited" | "assigned" | "suspended";

export interface BrokerRecord {
  id: string;
  name: string;
  slug: string;
  plan: "Pilot" | "Starter" | "Growth";
  aiUnits: number;
  vehicleUnits: number;
  adminEmail: string;
  status: BrokerStatus;
  inviteExpires?: string;
  suspendedReason?: string;
  devInviteUrl?: string;
}

export interface MemberRecord {
  id: string;
  userId: string;
  name: string;
  email: string;
  roleCode: string;
  role: string;
  scope: "Company" | "Branch" | "Team" | "Own";
  mfa: "enabled" | "pending";
  state: "active" | "invited";
  lastActive: string;
  devInviteUrl?: string;
}

export interface AccessRequestRecord {
  id: string;
  email: string;
  role: string;
  state: string;
  createdAt: string;
}

export type AccessScope = "Company" | "Branch" | "Team" | "Own";

export interface OrgNode {
  id: string;
  name: string;
  email: string;
  roleTitle: string;
  accessScope: AccessScope;
  parentId: string | null;
  openCases: number;
}

export interface PendingTransfer {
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

interface ApiErrorBody {
  error?: { message?: string };
}

async function v2Fetch<T>(
  path: string,
  options: { method?: string; body?: unknown; csrf?: string } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options.csrf) {
    headers["X-CSRF-Token"] = options.csrf;
  }

  const res = await fetch(`/v2${path}`, {
    method: options.method ?? "GET",
    credentials: "include",
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as ApiErrorBody;
      if (data.error?.message) message = data.error.message;
    } catch {
      // Keep default
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

// Brokers (Platform)
export function fetchBrokersV2(): Promise<{ items: BrokerRecord[] }> {
  return v2Fetch("/platform/brokers");
}

export function createBrokerV2(
  csrf: string,
  payload: {
    name: string;
    slug: string;
    plan: "Pilot" | "Starter" | "Growth";
    aiUnits: number;
    vehicleUnits: number;
    adminEmail: string;
  }
): Promise<BrokerRecord> {
  return v2Fetch("/platform/brokers", { method: "POST", body: payload, csrf });
}

export function updateBrokerStateV2(
  csrf: string,
  brokerId: string,
  payload: { state: "active" | "suspended"; reason?: string }
): Promise<{ id: string; status: BrokerStatus; suspendedReason?: string }> {
  return v2Fetch(`/platform/brokers/${brokerId}`, {
    method: "PATCH",
    body: payload,
    csrf,
  });
}

// Memberships & Access Requests
export function fetchMembershipsV2(): Promise<{ items: MemberRecord[] }> {
  return v2Fetch("/memberships");
}

export function inviteMemberV2(
  csrf: string,
  payload: {
    email: string;
    role: string;
    scope: "Company" | "Branch" | "Team" | "Own";
  }
): Promise<MemberRecord> {
  return v2Fetch("/memberships", { method: "POST", body: payload, csrf });
}

export function fetchAccessRequestsV2(): Promise<{
  items: AccessRequestRecord[];
}> {
  return v2Fetch("/access-requests");
}

export function decideAccessRequestV2(
  csrf: string,
  requestId: string,
  decision: "approve" | "reject"
): Promise<{ id: string; state: string; membership?: MemberRecord }> {
  return v2Fetch(`/access-requests/${requestId}/decision`, {
    method: "POST",
    body: { decision },
    csrf,
  });
}

// Org Tree & Transfers
export function fetchOrgTreeV2(): Promise<{
  version: number;
  nodes: OrgNode[];
  pendingTransfers: PendingTransfer[];
}> {
  return v2Fetch("/org/tree");
}

export function requestOrgTransferV2(
  csrf: string,
  payload: {
    nodeId: string;
    parentId: string;
    effectiveDate: string;
    openCasesAction: "retain" | "reassign";
  }
): Promise<PendingTransfer> {
  return v2Fetch("/org/transfers", { method: "POST", body: payload, csrf });
}

export function decideOrgTransferV2(
  csrf: string,
  transferId: string,
  decision: "approve" | "reject"
): Promise<{ id: string; treeVersion?: number; state: "approved" | "rejected" }> {
  return v2Fetch(`/org/transfers/${transferId}/approve`, {
    method: "POST",
    body: { decision },
    csrf,
  });
}
