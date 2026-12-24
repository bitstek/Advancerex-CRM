import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

/** Temporary UI-preview user. Replace with the real session in Phase 3. */
export const PREVIEW_USER: AppUser = {
  id: "preview-rm",
  name: "Rahul Sharma",
  email: "rahul@rexinsurance.example",
  role: "Relationship Manager",
};

interface AppContextValue {
  user: AppUser | null;
  setUser: (user: AppUser | null) => void;
  isPreview: boolean;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);

  const value = useMemo(
    () => ({ user, setUser, isPreview: user?.id === PREVIEW_USER.id }),
    [user]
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
