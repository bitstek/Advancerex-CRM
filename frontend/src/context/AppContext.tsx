import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { fetchMeV2 } from "../services/auth.service";

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: string;
  roles: string[];
  accessScope: string;
  brokerName?: string;
  brokerSlug?: string;
  csrf: string;
}

interface AppContextValue {
  user: AppUser | null;
  setUser: (user: AppUser | null) => void;
  authLoading: boolean;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

function formatRoleLabel(roles: string[]): string {
  const first = roles[0];
  if (!first) return "Member";
  const labels: Record<string, string> = {
    broker_admin: "Broker Super Admin",
    rm: "Relationship Manager",
    agent: "Agent / POSP",
    sub_agent: "Sub-agent",
    backend: "Backend / MIS",
    accounts: "Accounts",
  };
  return labels[first] ?? first;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchMeV2()
      .then((me) => {
        if (!active) return;
        setUser({
          id: me.id,
          name: me.name,
          email: me.email,
          role: formatRoleLabel(me.roles),
          roles: me.roles,
          accessScope: me.accessScope,
          brokerName: me.brokerName,
          brokerSlug: me.brokerSlug,
          csrf: me.csrf,
        });
      })
      .catch(() => {
        // No active session cookie — user remains unauthenticated
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo(
    () => ({
      user,
      setUser,
      authLoading,
    }),
    [user, authLoading]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);

  if (!context) {
    throw new Error("useApp must be used inside an AppProvider");
  }

  return context;
}
