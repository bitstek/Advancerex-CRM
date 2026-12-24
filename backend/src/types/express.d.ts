export interface BrokerContext {
  id: string;
  slug: string;
  name: string;
  state: "active" | "invited" | "assigned" | "suspended";
  treeVersion: number;
}

export interface AuthContext {
  sessionId: string;
  userId: string;
  brokerId: string;
  email: string;
  name: string;
  roles: string[];
  accessScope: "Company" | "Branch" | "Team" | "Own";
  csrfToken: string;
  treeVersion: number;
}

declare global {
  namespace Express {
    interface Request {
      broker?: BrokerContext;
      auth?: AuthContext;
    }
  }
}

export {};
