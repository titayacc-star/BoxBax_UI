import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Eye, EyeOff, Loader2, RotateCw } from "lucide-react";
import logoUrl from "../../asset/Logo.svg";
import { login, getHealth, ApiError, type LoginResponse } from "../api/auth";
import { AnimatedLogo } from "./AnimatedLogo";

type HealthStatus = "checking" | "online" | "offline";

type Role = "picker" | "packer" | "supervisor" | "admin";

interface LoginScreenProps {
  onLogin: (session: LoginResponse) => void;
}

// Quick-access tiles for demo accounts (all seeded with password "password").
// These now authenticate against the real API — no local mock validation.
const ROLE_TILES = [
  { role: "picker"     as Role, label: "Picker",     hint: "picker1",     color: "from-blue-500 to-blue-600",     icon: "🏃" },
  { role: "packer"     as Role, label: "Packer",     hint: "packer1",     color: "from-emerald-500 to-emerald-600", icon: "📦" },
  { role: "supervisor" as Role, label: "Supervisor", hint: "supervisor1", color: "from-violet-500 to-violet-600", icon: "👁" },
  { role: "admin"      as Role, label: "Admin",      hint: "admin1",      color: "from-amber-500 to-amber-600",   icon: "⚙️" },
];

export function LoginScreen({ onLogin }: LoginScreenProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // GET /health — System health check. Probe the server on mount (and on
  // demand via Retry) so the user knows whether the API/VPN is reachable
  // before attempting to sign in. Non-blocking: sign-in stays enabled.
  const [health, setHealth] = useState<HealthStatus>("checking");

  useEffect(() => {
    let cancelled = false;
    setHealth("checking");
    getHealth().then((ok) => {
      if (!cancelled) setHealth(ok ? "online" : "offline");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const checkHealth = () => {
    setHealth("checking");
    getHealth().then((ok) => setHealth(ok ? "online" : "offline"));
  };

  const doLogin = async (u: string, p: string) => {
    const name = u.trim();
    if (!name || !p) {
      setError("Please enter your username and password.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      // POST /api/v1/auth/login — Login with AD credentials
      const session = await login(name, p);
      // Validation: a user must have at least one role assigned to sign in.
      if (session.roles.length === 0) {
        setError("No role assigned to this account. Please contact your administrator.");
        return;
      }
      onLogin(session);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Sign in failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = () => doLogin(username, password);

  const quickLogin = (hint: string) => {
    setUsername(hint);
    setPassword("password");
    doLogin(hint, "password");
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Top bar */}
      <div className="bg-[#898E46] border-b border-[#898E46]/10 px-6 py-4 flex items-center gap-3 shadow-sm">
        <div className="w-9 h-9 p-1.5 rounded-xl bg-white/10 flex items-center justify-center">
            <img src={logoUrl} alt="Logo" className="w-9 h-9 object-contain" />
        </div>
        <div>
          <p className="text-sm font-bold text-[#EAA0A9] tracking-wide">Box-Bax</p>
          <p className="text-xs text-white/80 font-medium">Warehouse Management System</p>
        </div>
      </div>

      <div className="flex-1 flex flex-col justify-center px-6 py-8 max-w-md mx-auto w-full">
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <AnimatedLogo />
          <h1 className="text-gray-900 mb-1">Sign in</h1>
          <p className="text-gray-500 text-sm mb-4">Use your AD account credentials</p>

          {/* System health (GET /health) */}
          <div className="mb-6 flex items-center gap-2 text-xs">
            <span
              className={`w-2 h-2 rounded-full ${
                health === "online"
                  ? "bg-emerald-500"
                  : health === "offline"
                    ? "bg-red-500"
                    : "bg-gray-300 animate-pulse"
              }`}
            />
            <span className="text-gray-500">
              {health === "checking"
                ? "Checking system status…"
                : health === "online"
                  ? "System online"
                  : "Can't reach the server"}
            </span>
            {health === "offline" && (
              <button
                type="button"
                onClick={checkHealth}
                className="ml-auto flex items-center gap-1 text-gray-600 hover:text-gray-900 transition-colors"
              >
                <RotateCw size={12} />
                Retry
              </button>
            )}
          </div>

          {health === "offline" && (
            <div className="mb-6 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 leading-relaxed">
              The system is unreachable. Check your VPN connection — you can
              still try to sign in once it's back online.
            </div>
          )}

          {/* Form */}
          <div className="space-y-3 mb-6">
            <div>
              <label className="text-sm text-gray-600 mb-1.5 block">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                placeholder="AD username"
                autoComplete="username"
                className="w-full px-4 py-3 rounded-xl bg-white border border-gray-200 text-gray-900 placeholder:text-gray-400 outline-none focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10 transition-all"
              />
            </div>
            <div>
              <label className="text-sm text-gray-600 mb-1.5 block">Password</label>
              <div className="relative">
                <input
                  type={showPw ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                  placeholder="Password"
                  autoComplete="current-password"
                  className="w-full px-4 py-3 pr-12 rounded-xl bg-white border border-gray-200 text-gray-900 placeholder:text-gray-400 outline-none focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400"
                >
                  {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
          </div>

          {error && (
            <p className="text-red-500 text-sm mb-4 px-3 py-2 bg-red-50 rounded-lg">{error}</p>
          )}

          <button
            onClick={handleLogin}
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-gray-900 text-white font-medium flex items-center justify-center gap-2 active:scale-98 transition-all disabled:opacity-60"
          >
            {loading ? <Loader2 size={18} className="animate-spin" /> : null}
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </motion.div>

      </div>
    </div>
  );
}
