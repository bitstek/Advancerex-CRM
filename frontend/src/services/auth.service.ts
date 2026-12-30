export interface WorkspaceInfo {
  id: string;
  slug: string;
  name: string;
}

export interface LoginChallengeResponse {
  challengeId: string;
  expiresIn: number;
}

export interface VerifyResponse {
  userId: string;
  name: string;
  email: string;
  roles: string[];
  accessScope: string;
  home: string;
  csrf: string;
}

export interface MeResponse {
  id: string;
  name: string;
  email: string;
  roles: string[];
  accessScope: string;
  brokerId: string;
  brokerSlug: string;
  brokerName: string;
  treeVersion: number;
  csrf: string;
}

interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
  };
}

async function v2Request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`/v2${path}`, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    ...init,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as ApiErrorBody;
      if (body.error?.message) {
        message = body.error.message;
      }
    } catch {
      // Keep default message
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export function fetchWorkspaceV2(): Promise<WorkspaceInfo> {
  return v2Request<WorkspaceInfo>("/workspace", { method: "GET" });
}

export function loginV2(
  email: string,
  password: string
): Promise<LoginChallengeResponse> {
  return v2Request<LoginChallengeResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function verifyMfaV2(
  challengeId: string,
  code: string
): Promise<VerifyResponse> {
  return v2Request<VerifyResponse>("/auth/verify", {
    method: "POST",
    body: JSON.stringify({ challengeId, code }),
  });
}

export function fetchMeV2(): Promise<MeResponse> {
  return v2Request<MeResponse>("/me", { method: "GET" });
}

export function logoutV2(csrfToken: string): Promise<{ signedOut: boolean }> {
  return v2Request<{ signedOut: boolean }>("/auth/logout", {
    method: "POST",
    headers: { "X-CSRF-Token": csrfToken },
  });
}

export function requestRecoveryV2(
  email: string
): Promise<{ state: "received" }> {
  return v2Request<{ state: "received" }>("/auth/recovery", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export function requestAccessV2(
  email: string,
  role: string
): Promise<{ state: "received" }> {
  return v2Request<{ state: "received" }>("/access-requests", {
    method: "POST",
    body: JSON.stringify({ email, role }),
  });
}

export function activateInviteV2(
  inviteToken: string,
  password: string
): Promise<{ email: string; brokerSlug: string; state: "active" }> {
  return v2Request<{ email: string; brokerSlug: string; state: "active" }>(
    "/auth/activate",
    {
      method: "POST",
      body: JSON.stringify({ inviteToken, password }),
    }
  );
}
