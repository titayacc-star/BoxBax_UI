// Auth API client — generated against swagger.json (Warehouse Login API v1.0.0)
// All endpoints are under /api/v1. In dev, Vite proxies /api → the backend.

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";

// ---------- Types (from swagger schemas) ----------

export interface ApiRole {
  role_code: string;
  role_name: string;
  description?: string | null;
}

export interface ApiUser {
  user_id: string;
  display_name: string;
  ad_username: string;
}

/** POST /api/v1/auth/login → 200 */
export interface LoginResponse {
  session_id: string;
  expires_at: string;
  user: ApiUser;
  roles: ApiRole[];
  active_role: null;
}

/** POST /api/v1/auth/select-role → 200 */
export interface SelectRoleResponse {
  active_role: string;
  redirect: { surface: string; path: string };
}

/** GET /api/v1/auth/session → 200 */
export interface SessionResponse {
  session_id: string;
  user: { user_id: string; display_name: string };
  active_role: string | null;
  vpn_verified: boolean;
  status: string;
  expires_at: string | null;
}

/** POST /api/v1/auth/switch-role → 200 */
export interface SwitchRoleResponse {
  active_role: null;
  roles: ApiRole[];
}

/** GET /api/v1/auth/roles → 200 */
export interface RolesResponse {
  roles: ApiRole[];
  active_role: string | null;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// ---------- Session token ----------

let sessionId: string | null = sessionStorage.getItem("session_id");

export function getSessionId() {
  return sessionId;
}

function setSessionId(id: string | null) {
  sessionId = id;
  if (id) sessionStorage.setItem("session_id", id);
  else sessionStorage.removeItem("session_id");
}

// ---------- Fetch helper ----------

export async function request<T>(
  path: string,
  init: RequestInit & { auth?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    // Login is VPN-gated per swagger: "send X-VPN-Verified: true"
    "X-VPN-Verified": "true",
    ...(init.headers as Record<string, string>),
  };
  if (init.auth !== false && sessionId) {
    headers["Authorization"] = `Bearer ${sessionId}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/v1${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Check your VPN/network connection.");
  }

  if (!res.ok) {
    let message = "";
    try {
      const body = await res.json();
      const raw = body?.message ?? body?.error ?? "";
      if (typeof raw === "string") {
        message = raw;
      } else if (Array.isArray(raw)) {
        message = raw.filter((m) => typeof m === "string").join(" ");
      } else if (raw && typeof raw === "object") {
        // Nested error objects (e.g. { message: { message: "..." } })
        const nested = (raw as any).message ?? (raw as any).error;
        if (typeof nested === "string") message = nested;
      }
    } catch {
      /* non-JSON error body */
    }
    if (!message) {
      message =
        res.status === 401
          ? "Invalid username or password."
          : res.status === 403
            ? "Access denied. Check VPN connection or assigned roles."
            : `Request failed (${res.status}).`;
    }
    throw new ApiError(res.status, message);
  }
  return (await res.json()) as T;
}

// ---------- Endpoints ----------

/**
 * GET /health — System health check. Lives at the API root (not under
 * /api/v1) and needs no auth. Resolves `true` when the server is reachable and
 * returns 2xx, `false` otherwise. Never throws, so callers can use it for a
 * lightweight reachability/VPN probe without wrapping it in try/catch.
 */
export async function getHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/health`, { method: "GET" });
    return res.ok;
  } catch {
    return false;
  }
}

/** Login with AD credentials. Optional device binding via device_code. */
export async function login(
  username: string,
  password: string,
  deviceCode?: string,
): Promise<LoginResponse> {
  const data = await request<LoginResponse>("/auth/login", {
    method: "POST",
    auth: false,
    body: JSON.stringify({
      username,
      password,
      ...(deviceCode ? { device_code: deviceCode } : {}),
    }),
  });
  setSessionId(data.session_id);
  return data;
}

/** List assigned roles. */
export function getRoles(): Promise<RolesResponse> {
  return request<RolesResponse>("/auth/roles");
}

/** Select active role. */
export function selectRole(roleCode: string): Promise<SelectRoleResponse> {
  return request<SelectRoleResponse>("/auth/select-role", {
    method: "POST",
    body: JSON.stringify({ role_code: roleCode }),
  });
}

/** Clear active role (back to role picker). */
export function switchRole(): Promise<SwitchRoleResponse> {
  return request<SwitchRoleResponse>("/auth/switch-role", { method: "POST" });
}

/** Logout and invalidate session. */
export async function logout(): Promise<void> {
  try {
    await request("/auth/logout", { method: "POST" });
  } finally {
    setSessionId(null);
  }
}

/** Current session state (route guard). */
export function getSession(): Promise<SessionResponse> {
  return request<SessionResponse>("/auth/session");
}
