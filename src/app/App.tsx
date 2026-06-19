import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LoginScreen } from "./components/LoginScreen";
import { RoleSelection } from "./components/RoleSelection";
import { PickerApp } from "./components/PickerApp";
import { PackerApp } from "./components/PackerApp";
import { SupervisorApp } from "./components/SupervisorApp";
import { AdminPortal } from "./components/AdminPortal";
import { logout, selectRole, switchRole, type LoginResponse } from "./api/auth";

type Role = "picker" | "packer" | "supervisor" | "admin";

const KNOWN_ROLES: Role[] = ["picker", "packer", "supervisor", "admin"];

interface SessionUser {
  username: string;
  displayName: string;
  roles: Role[];
  selectedRole: Role | null;
}

export default function App() {
  const [user, setUser] = useState<SessionUser | null>(null);

  // Receives the real API response from POST /api/v1/auth/login
  const handleLogin = (session: LoginResponse) => {
    setUser({
      username: session.user.ad_username,
      displayName: session.user.display_name,
      roles: session.roles
        .map((r) => r.role_code as Role)
        .filter((r) => KNOWN_ROLES.includes(r)),
      // Always start with no role chosen so the selection page is shown
      // after every successful login — even for single-role users.
      selectedRole: null,
    });
  };

  // POST /api/v1/auth/select-role — await so the server is the source of truth
  // for the active role and where to send the user (redirect.surface/path).
  // Throws on failure; RoleSelection catches it to show an inline error and
  // keeps the user on the picker so they can retry.
  const handleSelectRole = async (role: Role) => {
    const res = await selectRole(role);

    // Resolve the surface to render. Prefer the server's confirmed active_role,
    // then the redirect surface, and fall back to the clicked role if neither
    // maps to a known surface.
    const asRole = (v: string | null | undefined): Role | null =>
      v && KNOWN_ROLES.includes(v as Role) ? (v as Role) : null;

    const target =
      asRole(res.active_role) ?? asRole(res.redirect?.surface) ?? role;

    setUser((u) => (u ? { ...u, selectedRole: target } : u));
  };

  // POST /api/v1/auth/logout — invalidate the session server-side, then clear
  // the local session. We await so the server drops the session before the UI
  // returns to the login screen; auth.ts also clears the stored token in its
  // own finally. The finally here guarantees the user is signed out locally
  // even if the request fails (e.g. network/VPN drop) so they are never left
  // in a half-authenticated state.
  const handleSignOut = async () => {
    try {
      await logout();
    } finally {
      setUser(null);
    }
  };

  // POST /api/v1/auth/switch-role — clear the active role and return to the
  // picker. The server responds with active_role: null and a fresh roles array,
  // so we refresh the assigned roles from it (assignments may have changed).
  // If the call fails we still clear locally so the user is never trapped in a
  // surface; RoleSelection re-fetches roles on mount as a backstop.
  const handleBackToRoles = async () => {
    try {
      const res = await switchRole();
      const roles = res.roles
        .map((r) => r.role_code as Role)
        .filter((r) => KNOWN_ROLES.includes(r));
      setUser((u) => (u ? { ...u, roles, selectedRole: null } : u));
    } catch {
      setUser((u) => (u ? { ...u, selectedRole: null } : u));
    }
  };

  // 1. Not signed in → Login
  if (!user) {
    return (
      <AnimatePresence mode="wait">
        <motion.div
          key="login"
          className="size-full"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <LoginScreen onLogin={handleLogin} />
        </motion.div>
      </AnimatePresence>
    );
  }

  // 2. Signed in but no role selected → Role Selection
  if (!user.selectedRole) {
    return (
      <AnimatePresence mode="wait">
        <motion.div
          key="role-selection"
          className="size-full"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.25 }}
        >
          <RoleSelection
            username={user.username}
            displayName={user.displayName}
            roles={user.roles}
            onSelect={handleSelectRole}
            onSignOut={handleSignOut}
          />
        </motion.div>
      </AnimatePresence>
    );
  }

  // 3. Signed in with selected role → corresponding app
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={`${user.username}-${user.selectedRole}`}
        className="size-full"
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -20 }}
        transition={{ duration: 0.25 }}
      >
        {user.selectedRole === "picker" && (
          <PickerApp
            username={user.username}
            displayName={user.displayName}
            onSignOut={handleSignOut}
            onBackToRoles={handleBackToRoles}
          />
        )}
        {user.selectedRole === "packer" && (
          <PackerApp
            username={user.username}
            displayName={user.displayName}
            onSignOut={handleSignOut}
            onBackToRoles={handleBackToRoles}
          />
        )}
        {user.selectedRole === "supervisor" && (
          <SupervisorApp
            username={user.username}
            displayName={user.displayName}
            onSignOut={handleSignOut}
            onBackToRoles={handleBackToRoles}
            roles={user.roles}
          />
        )}
        {user.selectedRole === "admin" && (
          <AdminPortal
            username={user.username}
            displayName={user.displayName}
            onSignOut={handleSignOut}
          />
        )}
      </motion.div>
    </AnimatePresence>
  );
}
