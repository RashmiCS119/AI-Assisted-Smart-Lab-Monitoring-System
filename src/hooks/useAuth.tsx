import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { InstructorUser } from "@/types";
import * as authService from "@/services/authService";

interface AuthContextValue {
  user: InstructorUser | null;
  ready: boolean;
  isAuthenticated: boolean;
  login: (creds: authService.LoginCredentials) => Promise<InstructorUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<InstructorUser | null>(null);
  const [ready, setReady] = useState(false);

  // Session is read after hydration to avoid SSR/client markup mismatches.
  useEffect(() => {
    setUser(authService.getCurrentUser());
    setReady(true);
  }, []);

  const login = useCallback(async (creds: authService.LoginCredentials) => {
    const next = await authService.login(creds);
    setUser(next);
    return next;
  }, []);

  const logout = useCallback(() => {
    authService.logout();
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, ready, isAuthenticated: user !== null, login, logout }),
    [user, ready, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
