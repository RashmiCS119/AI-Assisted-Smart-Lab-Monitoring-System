import type { InstructorUser } from "@/types";
import { USE_MOCK_DATA, ApiError, apiRequest, delay, setStoredToken, clearStoredToken } from "./api";

const STORAGE_KEY = "labmonitor.session";

const DEMO_USER: InstructorUser = {
  id: "INS-001",
  name: "Dr. Sarah Chen",
  role: "Lab Instructor",
  email: "instructor@lab.edu",
};

export interface LoginCredentials {
  username: string;
  password: string;
  rememberMe: boolean;
}

export interface BackendLoginResponse extends InstructorUser {
  token?: string;
}

export async function login(
  credentials: LoginCredentials,
): Promise<InstructorUser> {
  if (USE_MOCK_DATA) {
    await delay(null, 700);
    if (credentials.password.length < 4) {
      throw new ApiError("Invalid credentials. Check your username and password.");
    }
    const user: InstructorUser = { ...DEMO_USER, email: credentials.username };
    persist(user, credentials.rememberMe);
    return user;
  }

  const res = await apiRequest<BackendLoginResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(credentials),
  });

  if (res.token) {
    setStoredToken(res.token, credentials.rememberMe);
  }

  const user: InstructorUser = {
    id: res.id,
    name: res.name,
    role: res.role,
    email: res.email,
  };

  persist(user, credentials.rememberMe);
  return user;
}

export function logout(): void {
  clearStoredToken();
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
  window.sessionStorage.removeItem(STORAGE_KEY);
}

export function getCurrentUser(): InstructorUser | null {
  if (typeof window === "undefined") return null;
  const raw =
    window.localStorage.getItem(STORAGE_KEY) ??
    window.sessionStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as InstructorUser;
  } catch {
    return null;
  }
}

export function isAuthenticated(): boolean {
  return getCurrentUser() !== null;
}

function persist(user: InstructorUser, remember: boolean) {
  if (typeof window === "undefined") return;
  const store = remember ? window.localStorage : window.sessionStorage;
  store.setItem(STORAGE_KEY, JSON.stringify(user));
}
