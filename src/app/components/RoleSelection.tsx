import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { LogOut, ChevronRight, ShieldAlert, Loader2 } from "lucide-react";
import logoUrl from "../../asset/Logo.svg";
import { getRoles, ApiError, type ApiRole } from "../api/auth";

type Role = "picker" | "packer" | "supervisor" | "admin";

interface RoleSelectionProps {
  username: string;
  displayName: string;
  roles: Role[];
  // Triggers POST /api/v1/auth/select-role. May be async; rejecting lets this
  // screen surface the error and keep the user on the picker.
  onSelect: (role: Role) => void | Promise<void>;
  onSignOut: () => void;
}

// Visual definition for each role. Kept consistent with the gradient/emoji
// vocabulary used by LoginScreen's ROLE_TILES so the two screens feel like
// part of the same family.
const ROLE_META: Record<
  Role,
  { label: string; description: string; color: string; icon: string }
> = {
  picker: {
    label: "Picker",
    description: "Scan and pick items along the wave route.",
    color: "from-blue-500 to-blue-600",
    icon: "🏃",
  },
  packer: {
    label: "Packer",
    description: "Pack, verify, and label outbound orders.",
    color: "from-emerald-500 to-emerald-600",
    icon: "📦",
  },
  supervisor: {
    label: "Supervisor",
    description: "Monitor waves, assign work, resolve exceptions.",
    color: "from-violet-500 to-violet-600",
    icon: "👁",
  },
  admin: {
    label: "Admin",
    description: "Manage users, roles, and warehouse master data.",
    color: "from-amber-500 to-amber-600",
    icon: "⚙️",
  },
};

// Deterministic display order so the layout doesn't shuffle between users.
const ROLE_ORDER: Role[] = ["picker", "packer", "supervisor", "admin"];

export function RoleSelection({
  username,
  displayName,
  roles,
  onSelect,
  onSignOut,
}: RoleSelectionProps) {
  // GET /api/v1/auth/roles — List assigned roles. The server is the source of
  // truth (assignments may change between login and role selection). The roles
  // passed down from the login response act as the fallback while loading or
  // if the request fails.
  const [apiRoles, setApiRoles] = useState<ApiRole[] | null>(null);
  const [loadingRoles, setLoadingRoles] = useState(true);

  // Tracks the in-flight POST /api/v1/auth/select-role call so the chosen card
  // shows a spinner, the others are disabled, and failures are surfaced.
  const [selecting, setSelecting] = useState<Role | null>(null);
  const [selectError, setSelectError] = useState("");

  const handleSelect = async (role: Role) => {
    if (selecting) return; // guard against double-taps / concurrent selects
    setSelectError("");
    setSelecting(role);
    try {
      await onSelect(role);
      // On success the parent navigates away and this screen unmounts, so we
      // intentionally leave `selecting` set to keep the spinner until then.
    } catch (e) {
      setSelectError(
        e instanceof ApiError
          ? e.message
          : "Couldn't select that role. Please try again.",
      );
      setSelecting(null);
    }
  };

  useEffect(() => {
    let cancelled = false;
    getRoles()
      .then((res) => {
        if (!cancelled) setApiRoles(res.roles);
      })
      .catch(() => {
        /* fall back to roles from the login response */
      })
      .finally(() => {
        if (!cancelled) setLoadingRoles(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Prefer fresh server data; fall back to props.
  const effectiveRoles: Role[] = apiRoles
    ? apiRoles
        .map((r) => r.role_code as Role)
        .filter((r): r is Role => ROLE_ORDER.includes(r))
    : roles;

  // Server-provided name/description per role_code (overrides local copy).
  const apiMeta = new Map(apiRoles?.map((r) => [r.role_code, r]) ?? []);

  // Validation: only display cards for roles that are actually assigned.
  // We intersect the user's assigned roles with the canonical display order
  // so the rendering is both deterministic and authoritative.
  const assignedRoles = ROLE_ORDER.filter((r) => effectiveRoles.includes(r));

  // Defensive fallback. Login already rejects users with zero roles, but if
  // this screen is ever reached without an assignment we surface a clear
  // recovery path instead of an empty page.
  const hasNoRoles = assignedRoles.length === 0;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Top bar — matches LoginScreen exactly for visual continuity */}
      <div className="bg-[#898E46] border-b border-[#898E46]/10 px-6 py-4 flex items-center gap-3 shadow-sm">
        <div className="w-9 h-9 p-1.5 rounded-xl bg-white/10 flex items-center justify-center">
            <img src={logoUrl} alt="Logo" className="w-9 h-9 object-contain" />
        </div>
        <div className="flex-1">
          <p className="text-sm font-bold text-[#EAA0A9] tracking-wide">Box-Bax</p>
          <p className="text-xs text-white/80 font-medium">Warehouse Management System</p>
        </div>
        <button
          onClick={onSignOut}
          className="flex items-center gap-1.5 text-xs text-white/80 hover:text-[#EAA0A9] hover:bg-white/10 transition-colors px-2 py-1.5 rounded-lg active:scale-95"
        >
          <LogOut size={14} />
          Sign out
        </button>
      </div>

      <div className="flex-1 flex flex-col justify-center px-6 py-8 max-w-md mx-auto w-full">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <p className="text-xs text-gray-400 uppercase tracking-wider mb-2">
            Signed in as {username}
          </p>
          <h1 className="text-gray-900 mb-1">Hi, {displayName}</h1>
          <p className="text-gray-500 text-sm mb-8 flex items-center gap-2">
            {loadingRoles && !apiRoles && (
              <Loader2 size={14} className="animate-spin text-gray-400" />
            )}
            {hasNoRoles
              ? "You don't have any roles yet."
              : assignedRoles.length === 1
              ? "Continue with your assigned role."
              : `You have ${assignedRoles.length} roles. Choose one to continue.`}
          </p>
        </motion.div>

        {/* Empty / no-role state */}
        {hasNoRoles && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.1 }}
            className="rounded-2xl border border-amber-200 bg-amber-50 p-5"
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
                <ShieldAlert size={18} className="text-amber-700" />
              </div>
              <div>
                <p className="text-sm font-medium text-amber-900 mb-1">
                  No role assigned
                </p>
                <p className="text-xs text-amber-800 leading-relaxed">
                  Your account exists but no role has been granted. Please
                  contact your warehouse administrator to request access.
                </p>
              </div>
            </div>
            <button
              onClick={onSignOut}
              className="mt-4 w-full py-2.5 rounded-xl bg-white border border-amber-200 text-amber-900 text-sm font-medium active:scale-98 transition-all"
            >
              Back to sign in
            </button>
          </motion.div>
        )}

        {/* Select-role error */}
        {selectError && (
          <p className="text-red-500 text-sm mb-4 px-3 py-2 bg-red-50 rounded-lg">
            {selectError}
          </p>
        )}

        {/* Role cards — only assigned roles are rendered */}
        {!hasNoRoles && (
          <div className="space-y-3">
            {assignedRoles.map((role, idx) => {
              const meta = ROLE_META[role];
              // Prefer the name/description served by GET /auth/roles.
              const remote = apiMeta.get(role);
              const label = remote?.role_name ?? meta.label;
              const description = remote?.description ?? meta.description;
              const isSelecting = selecting === role;
              const disabled = selecting !== null;
              return (
                <motion.button
                  key={role}
                  onClick={() => handleSelect(role)}
                  disabled={disabled}
                  aria-busy={isSelecting}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: 0.1 + idx * 0.06 }}
                  className={`group relative overflow-hidden bg-gradient-to-br ${meta.color} rounded-2xl p-5 text-white text-left active:scale-98 transition-transform w-full shadow-sm hover:shadow-md disabled:active:scale-100 ${disabled && !isSelecting ? "opacity-50" : ""}`}
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center text-2xl shrink-0">
                      <span>{meta.icon}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-base leading-tight">
                        {label}
                      </p>
                      <p className="text-white/75 text-xs mt-0.5 leading-snug">
                        {description}
                      </p>
                    </div>
                    {isSelecting ? (
                      <Loader2
                        size={20}
                        className="text-white animate-spin shrink-0"
                      />
                    ) : (
                      <ChevronRight
                        size={20}
                        className="text-white/70 group-hover:translate-x-0.5 transition-transform shrink-0"
                      />
                    )}
                  </div>
                </motion.button>
              );
            })}
          </div>
        )}

        {/* Footer hint — multi-role helper text only when relevant */}
        {!hasNoRoles && assignedRoles.length > 1 && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.3 }}
            className="text-center text-xs text-gray-400 mt-6"
          >
            You can switch roles anytime by signing out.
          </motion.p>
        )}
      </div>
    </div>
  );
}
