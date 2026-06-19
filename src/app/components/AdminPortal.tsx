import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Users, Map, Truck, Clock, Navigation, Package, Bell,
  Activity, FileText, LogOut, ChevronRight, ChevronDown,
  Plus, Edit3, CheckCircle2, XCircle, AlertTriangle,
  Settings, Search, ToggleLeft, ToggleRight, Wifi, WifiOff, Shield,
  Eye, ArrowLeft, MapPin, Clock as ClockIcon,
  type LucideIcon,
} from "lucide-react";
import { USERS, CARRIERS_DATA, INTEGRATIONS, AUDIT_LOGS, CARTONS, type Order, type OrderStatusHistory } from "./mockData";
import { OrdersAddForm } from "./OrdersAddForm";
import logoUrl from "../../asset/Logo.svg";
import { MobileSelect } from "./MobileSelect";
import { listAdminOrders, type AdminOrderListItem } from "../api/admin";

// Valid order statuses (mirrors mockData Order["status"]).
const ORDER_STATUSES: Order["status"][] = ["released", "picking", "packed", "shipped", "delivered", "cancelled"];

/** Coerce number|string|unknown → number with a fallback. */
function toNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/** Normalise an ISO / "YYYY-MM-DD HH:MM:SS" timestamp to "YYYY-MM-DD HH:MM". */
function normaliseTimestamp(raw: string): string {
  if (!raw) return "";
  const s = raw.replace("T", " ");
  // Keep up to minutes: "YYYY-MM-DD HH:MM"
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[ ]?(\d{2}:\d{2})?/);
  if (!m) return s;
  return m[2] ? `${m[1]} ${m[2]}` : m[1];
}

/** Map an admin Orders-inbox row (GET /admin/orders) to the UI Order shape. */
function mapAdminOrder(o: AdminOrderListItem): Order {
  const rawStatus = String(o.status ?? "released");
  const status = (ORDER_STATUSES as string[]).includes(rawStatus)
    ? (rawStatus as Order["status"])
    : "released";
  const createdAt = normaliseTimestamp(String(o.created_at ?? ""));
  return {
    id: String(o.order_id ?? o.order_number),
    orderNumber: String(o.order_number ?? o.order_id ?? "—"),
    customer: String(o.customer_name ?? "—"),
    channel: "Admin",
    lines: toNum(o.line_count, 0),
    value: toNum(o.order_total, 0),
    status,
    releasedAt: createdAt.slice(11, 16),
    updatedAt: createdAt,
    wave: "—",
    carrier: String(o.carrier_name ?? "—"),
    // created_at drives the "Created" column via the first status-history entry.
    statusHistory: createdAt
      ? [{ status, changedAt: createdAt, changedBy: "—" }]
      : [],
  };
}

type AdminSection =
  | "orders" | "users" | "zones" | "carriers" | "wave-windows"
  | "routing" | "cartonization" | "notifications"
  | "integration" | "audit";

interface AdminPortalProps {
  username: string;
  displayName: string;
  onSignOut: () => void;
}

const NAV_ITEMS: { id: AdminSection; label: string; icon: LucideIcon }[] = [
  { id: "orders", label: "Orders", icon: Package },
  // Phase 1: only Orders menu is active — uncomment below for future phases
  // { id: "users", label: "Users & Roles", icon: Users },
  // { id: "zones", label: "Zones & Devices", icon: Map },
  // { id: "carriers", label: "Carriers", icon: Truck },
  // { id: "wave-windows", label: "Wave Windows", icon: Clock },
  // { id: "routing", label: "Routing", icon: Navigation },
  // { id: "cartonization", label: "Cartonization", icon: Package },
  // { id: "notifications", label: "Notifications", icon: Bell },
  // { id: "integration", label: "Integration", icon: Activity },
  // { id: "audit", label: "Audit Trail", icon: FileText },
];

export function AdminPortal({ username, displayName, onSignOut }: AdminPortalProps) {
  const [section, setSection] = useState<AdminSection>("orders");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [users, setUsers] = useState(USERS);
  const [carriers, setCarriers] = useState(CARRIERS_DATA);
  const [routing, setRouting] = useState<"s-shape" | "aco" | "tsp">("s-shape");
  const [showUserDrawer, setShowUserDrawer] = useState(false);
  const [newUserRole, setNewUserRole] = useState("Admin");
  const [newUserZone, setNewUserZone] = useState("All");
  const [showCarrierDrawer, setShowCarrierDrawer] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, "testing" | "ok" | "fail">>({});
  const [cartons, setCartons] = useState(CARTONS.map((c) => ({ ...c, active: true })));
  const [activeNotifTab, setActiveNotifTab] = useState<"email" | "sms" | "line">("email");
  const [orders, setOrders] = useState<Order[]>([]);
  const [showOrderForm, setShowOrderForm] = useState(false);
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);
  const [orderSearch, setOrderSearch] = useState("");
  const [orderDateFrom, setOrderDateFrom] = useState("");
  const [orderDateTo, setOrderDateTo] = useState("");
  // Orders inbox (GET /api/v1/admin/orders) — server-side q/date/status filters.
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  // Re-fetch when the search box or date range changes, debounced so typing
  // doesn't fire a request per keystroke.
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setOrdersLoading(true);
      setOrdersError(null);
      listAdminOrders({
        q: orderSearch.trim() || undefined,
        created_from: orderDateFrom || undefined,
        created_to: orderDateTo || undefined,
      })
        .then((res) => {
          setOrders((res.data ?? []).map(mapAdminOrder));
        })
        .catch((e) => {
          // API-only: no mock fallback. Clear the list and surface the error.
          setOrders([]);
          setOrdersError(e instanceof Error ? e.message : "Failed to load orders");
        })
        .finally(() => setOrdersLoading(false));
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [orderSearch, orderDateFrom, orderDateTo]);

  // Create date = first status-history entry (order released/created)
  const getOrderCreatedAt = (o: Order) => o.statusHistory[0]?.changedAt ?? o.updatedAt;
  const getOrderCreatedDate = (o: Order) => getOrderCreatedAt(o).split(" ")[0]; // YYYY-MM-DD

  // The API applies q / created_from / created_to server-side, so we render
  // its results directly.
  const filteredOrders = orders;

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const toggleUser = (id: string) => {
    setUsers((prev) => prev.map((u) => u.id === id ? { ...u, active: !u.active } : u));
    showToast("User status updated · audit entry written");
  };

  const toggleCarrier = (id: string) => {
    setCarriers((prev) => prev.map((c) => c.id === id ? { ...c, active: !c.active } : c));
    showToast("Carrier updated");
  };

  const testConnection = (id: string, name: string) => {
    setTestResults((prev) => ({ ...prev, [id]: "testing" }));
    setTimeout(() => {
      setTestResults((prev) => ({ ...prev, [id]: Math.random() > 0.2 ? "ok" : "fail" }));
    }, 1400);
  };

  const Sidebar = () => (
    <div className="w-60 bg-white border-r border-gray-100 flex flex-col h-full">
      <div className="px-4 py-5 border-b border-gray-100 bg-[#898E46]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center">
            <img src={logoUrl} alt="Logo" className="w-8 h-8 object-contain" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#EAA0A9] tracking-wide">Admin Portal</p>
            <p className="text-xs text-white/80 font-medium">System Configuration</p>
          </div>
        </div>
      </div>
      <nav className="flex-1 py-3 px-2 space-y-0.5">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => { setSection(id); setSidebarOpen(false); }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm transition-colors ${
              section === id ? "bg-gray-100 text-gray-900 font-medium" : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </nav>
      <div className="border-t border-gray-100 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-orange-100 flex items-center justify-center">
            <span className="text-orange-600 text-xs font-medium">{displayName[0]}</span>
          </div>
          <p className="text-xs text-gray-700">{displayName}</p>
        </div>
        <button onClick={onSignOut} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400">
          <LogOut size={14} />
        </button>
      </div>
    </div>
  );

  const renderContent = () => {
    switch (section) {
      // ─ ORDERS ───────────────────────────────────────────────────────────
      case "orders":
        if (showOrderForm) {
          return (
            <OrdersAddForm
              adminDisplayName={displayName}
              onCreate={(order) => {
                setOrders((prev) => [order, ...prev]);
                setShowOrderForm(false);
                showToast(`Order ${order.orderNumber} created`);
              }}
              onCancel={() => setShowOrderForm(false)}
            />
          );
        }
        if (viewingOrder) {
          return <OrderDetail order={viewingOrder} onBack={() => setViewingOrder(null)} onCancelOrder={(orderId, reason) => {
            const now = new Date();
            const timestamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
            setOrders((prev) => prev.map((o) => o.id === orderId ? {
              ...o,
              status: "cancelled" as const,
              updatedAt: timestamp,
              statusHistory: [...o.statusHistory, { status: "cancelled" as const, changedAt: timestamp, changedBy: displayName, note: reason }],
            } : o));
            setViewingOrder((prev) => prev && prev.id === orderId ? {
              ...prev,
              status: "cancelled" as const,
              updatedAt: timestamp,
              statusHistory: [...prev.statusHistory, { status: "cancelled" as const, changedAt: timestamp, changedBy: displayName, note: reason }],
            } : prev);
            showToast(`Order cancelled`);
          }} />;
        }
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-gray-900">Orders</h2>
              <button
                onClick={() => setShowOrderForm(true)}
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-900 text-white text-sm font-medium"
              >
                <Plus size={14} /> Create Order
              </button>
            </div>
            {/* Search & date-range filter */}
            <div className="flex flex-col md:flex-row gap-2 md:items-center">
              <div className="relative flex-1">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search order no., customer, carrier…"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 bg-white text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-400"
                />
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <input
                  type="date"
                  value={orderDateFrom}
                  onChange={(e) => setOrderDateFrom(e.target.value)}
                  className="min-w-0 flex-1 px-2 py-2 rounded-xl border border-gray-200 bg-white text-sm text-gray-600 focus:outline-none focus:border-gray-400"
                  aria-label="Created from"
                />
                <span className="text-xs text-gray-400 flex-shrink-0">to</span>
                <input
                  type="date"
                  value={orderDateTo}
                  onChange={(e) => setOrderDateTo(e.target.value)}
                  className="min-w-0 flex-1 px-2 py-2 rounded-xl border border-gray-200 bg-white text-sm text-gray-600 focus:outline-none focus:border-gray-400"
                  aria-label="Created to"
                />
                {(orderSearch || orderDateFrom || orderDateTo) && (
                  <button
                    onClick={() => { setOrderSearch(""); setOrderDateFrom(""); setOrderDateTo(""); }}
                    className="flex-shrink-0 p-2 rounded-xl border border-gray-200 text-gray-400 hover:bg-gray-50"
                    aria-label="Clear filters"
                  >
                    <XCircle size={15} />
                  </button>
                )}
              </div>
            </div>
            {/* Connection / fallback banner */}
            {ordersError && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-700">
                <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
                <span>Couldn’t load orders ({ordersError}). Check your VPN/network connection and try again.</span>
              </div>
            )}
            {/* Desktop table */}
            <div className="hidden md:block bg-white rounded-2xl border border-gray-100 overflow-hidden">
              <div className="grid grid-cols-7 px-4 py-2.5 bg-gray-50 text-xs font-medium text-gray-500 uppercase tracking-wider">
                <span className="col-span-2">Order</span>
                <span>Created</span>
                <span>Status</span>
                <span>Carrier</span>
                <span className="text-right">Value</span>
                <span className="text-right">Action</span>
              </div>
              {ordersLoading && filteredOrders.length === 0 && (
                <div className="px-4 py-8 text-center text-sm text-gray-400">Loading orders…</div>
              )}
              {!ordersLoading && filteredOrders.length === 0 && (
                <div className="px-4 py-8 text-center text-sm text-gray-400">No orders match your filters.</div>
              )}
              {filteredOrders.map((order) => (
                <div key={order.id} className="grid grid-cols-7 px-4 py-3 border-b border-gray-50 last:border-0 items-center">
                  <div className="col-span-2">
                    <p className="text-sm font-medium text-gray-900 font-mono">{order.orderNumber}</p>
                    <p className="text-xs text-gray-400">{order.customer}</p>
                  </div>
                  <span className="text-xs text-gray-600 tabular-nums">{getOrderCreatedDate(order)}</span>
                  <div>
                    <OrderStatusBadge status={order.status} />
                    {order.status === "picking" && order.tourId && (
                      <p className="text-xs text-blue-600 font-mono mt-1">{order.tourId}</p>
                    )}
                  </div>
                  <span className="text-xs text-gray-600">{order.carrier}</span>
                  <span className="text-xs font-medium text-gray-900 text-right tabular-nums">฿ {order.value.toLocaleString()}</span>
                  <div className="flex justify-end">
                    <button
                      onClick={() => setViewingOrder(order)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-600 hover:bg-gray-50 transition-colors"
                    >
                      <Eye size={13} /> View
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {/* Mobile cards */}
            <div className="md:hidden space-y-2">
              {ordersLoading && filteredOrders.length === 0 && (
                <div className="bg-white rounded-2xl border border-gray-100 px-4 py-8 text-center text-sm text-gray-400">
                  Loading orders…
                </div>
              )}
              {!ordersLoading && filteredOrders.length === 0 && (
                <div className="bg-white rounded-2xl border border-gray-100 px-4 py-8 text-center text-sm text-gray-400">
                  No orders match your filters.
                </div>
              )}
              {filteredOrders.map((order) => (
                <button
                  key={order.id}
                  onClick={() => setViewingOrder(order)}
                  className="w-full bg-white rounded-2xl border border-gray-100 p-4 text-left active:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium text-gray-900 font-mono">{order.orderNumber}</p>
                    <div className="text-right">
                      <OrderStatusBadge status={order.status} />
                      {order.status === "picking" && order.tourId && (
                        <p className="text-xs text-blue-600 font-mono mt-1">{order.tourId}</p>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 mb-1">{order.customer}</p>
                  <p className="text-xs text-gray-400 mb-2 flex items-center gap-1">
                    <ClockIcon size={11} /> Created {getOrderCreatedDate(order)}
                  </p>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-gray-500">{order.carrier}</span>
                    <span className="text-sm font-medium text-gray-900 tabular-nums">฿ {order.value.toLocaleString()}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        );

      // ─ USERS & ROLES ───────────────────────────────────────────────────
      case "users":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-gray-900">Users & Roles</h2>
              <button
                onClick={() => setShowUserDrawer(true)}
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-900 text-white text-sm font-medium"
              >
                <Plus size={14} /> Add User
              </button>
            </div>
            {/* Role filter */}
            <div className="flex gap-2 flex-wrap">
              {["All", "Admin", "Packer", "Picker", "Supervisor"].map((role) => (
                <button key={role} className="px-3 py-1.5 rounded-full bg-white border border-gray-200 text-xs text-gray-600 hover:border-gray-400 transition-colors">
                  {role}
                </button>
              ))}
            </div>
            {/* Desktop table */}
            <div className="hidden md:block bg-white rounded-2xl border border-gray-100 overflow-hidden">
              <div className="grid grid-cols-6 px-4 py-2.5 bg-gray-50 text-xs font-medium text-gray-500 uppercase tracking-wider">
                <span className="col-span-2">User</span>
                <span>Role</span>
                <span>Zone</span>
                <span>Last Login</span>
                <span>Active</span>
              </div>
              {users.map((user) => (
                <div key={user.id} className="grid grid-cols-6 px-4 py-3 border-b border-gray-50 last:border-0 items-center">
                  <div className="col-span-2 flex items-center gap-2">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${user.active ? "bg-blue-100" : "bg-gray-100"}`}>
                      <span className={`text-xs font-medium ${user.active ? "text-blue-600" : "text-gray-400"}`}>{user.displayName[0]}</span>
                    </div>
                    <div>
                      <p className={`text-sm font-medium ${user.active ? "text-gray-900" : "text-gray-400"}`}>{user.displayName}</p>
                      <p className="text-xs text-gray-400">{user.username}</p>
                    </div>
                  </div>
                  <RoleBadge role={user.role} />
                  <span className="text-xs text-gray-600">{user.zone}</span>
                  <span className="text-xs text-gray-500">{user.lastLogin.split(" ")[1]}</span>
                  <button onClick={() => toggleUser(user.id)}>
                    {user.active
                      ? <ToggleRight size={22} className="text-blue-500" />
                      : <ToggleLeft size={22} className="text-gray-300" />
                    }
                  </button>
                </div>
              ))}
            </div>
            {/* Mobile cards */}
            <div className="md:hidden space-y-2">
              {users.map((user) => (
                <div key={user.id} className="bg-white rounded-2xl border border-gray-100 p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${user.active ? "bg-blue-100" : "bg-gray-100"}`}>
                        <span className={`text-xs font-medium ${user.active ? "text-blue-600" : "text-gray-400"}`}>{user.displayName[0]}</span>
                      </div>
                      <div>
                        <p className={`text-sm font-medium ${user.active ? "text-gray-900" : "text-gray-400"}`}>{user.displayName}</p>
                        <p className="text-xs text-gray-400">{user.username}</p>
                      </div>
                    </div>
                    <button onClick={() => toggleUser(user.id)}>
                      {user.active
                        ? <ToggleRight size={24} className="text-blue-500" />
                        : <ToggleLeft size={24} className="text-gray-300" />
                      }
                    </button>
                  </div>
                  <div className="flex items-center gap-3 mt-3 pt-3 border-t border-gray-50">
                    <RoleBadge role={user.role} />
                    <span className="text-xs text-gray-500">{user.zone}</span>
                    <span className="text-xs text-gray-400 ml-auto">{user.lastLogin.split(" ")[1]}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      // ─ ZONES & DEVICES ──────────────────────────────────────────────────
      case "zones":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-gray-900">Zones & Devices</h2>
              <button className="flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-900 text-white text-sm font-medium">
                <Plus size={14} /> Add Device
              </button>
            </div>
            {[
              { zone: "Zone A", devices: [{ serial: "TC22-001", type: "Handheld", user: "picker1", status: "online" }, { serial: "TC22-002", type: "Handheld", user: "picker2", status: "online" }] },
              { zone: "Zone B", devices: [{ serial: "TC22-003", type: "Handheld", user: "picker3", status: "offline" }] },
              { zone: "Pack A", devices: [{ serial: "TAB-001", type: "Tablet", user: "packer1", status: "online" }] },
              { zone: "Pack B", devices: [{ serial: "TAB-002", type: "Tablet", user: "packer2", status: "online" }] },
            ].map(({ zone, devices }) => (
              <div key={zone} className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                <div className="px-4 py-3 bg-gray-50 border-b border-gray-100">
                  <p className="font-medium text-gray-900 text-sm">{zone}</p>
                </div>
                {devices.map((d) => (
                  <div key={d.serial} className="px-4 py-3 flex items-center justify-between border-b border-gray-50 last:border-0">
                    <div className="flex items-center gap-3">
                      {d.status === "online"
                        ? <Wifi size={15} className="text-emerald-500" />
                        : <WifiOff size={15} className="text-gray-300" />
                      }
                      <div>
                        <p className="text-sm text-gray-900 font-mono">{d.serial}</p>
                        <p className="text-xs text-gray-500">{d.type} · {d.user}</p>
                      </div>
                    </div>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${d.status === "online" ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-500"}`}>
                      {d.status}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        );

      // ─ CARRIERS ─────────────────────────────────────────────────────────
      case "carriers":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-gray-900">Carriers</h2>
              <button
                onClick={() => setShowCarrierDrawer(true)}
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-900 text-white text-sm font-medium"
              >
                <Plus size={14} /> Add Carrier
              </button>
            </div>
            <div className="space-y-2">
              {carriers.map((carrier) => {
                const testStatus = testResults[carrier.id];
                return (
                  <div key={carrier.id} className="bg-white rounded-2xl border border-gray-100 p-4">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center">
                          <Truck size={18} className="text-gray-500" />
                        </div>
                        <div>
                          <p className="font-medium text-gray-900 text-sm">{carrier.name}</p>
                          <p className="text-xs font-mono text-gray-400">{carrier.accountId}</p>
                          <p className="text-xs text-gray-500 mt-0.5">Cut-off {carrier.cutoff} · {carrier.labelTemplate}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button onClick={() => toggleCarrier(carrier.id)}>
                          {carrier.active
                            ? <ToggleRight size={22} className="text-blue-500" />
                            : <ToggleLeft size={22} className="text-gray-300" />
                          }
                        </button>
                      </div>
                    </div>
                    <div className="flex gap-2 mt-3">
                      <button
                        onClick={() => testConnection(carrier.id, carrier.name)}
                        disabled={testStatus === "testing"}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-700 disabled:opacity-50"
                      >
                        {testStatus === "testing" ? (
                          <span className="w-3 h-3 rounded-full border-2 border-gray-400 border-t-transparent animate-spin" />
                        ) : testStatus === "ok" ? (
                          <CheckCircle2 size={12} className="text-emerald-500" />
                        ) : testStatus === "fail" ? (
                          <XCircle size={12} className="text-red-500" />
                        ) : (
                          <Activity size={12} />
                        )}
                        {testStatus === "testing" ? "Testing..." : testStatus === "ok" ? "Connected" : testStatus === "fail" ? "Failed" : "Test Connection"}
                      </button>
                      <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-700">
                        <Edit3 size={12} /> Edit
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );

      // ─ WAVE WINDOWS ────────────────────────────────────────────────────
      case "wave-windows":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-gray-900">Wave Windows</h2>
              <button className="flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-900 text-white text-sm font-medium">
                <Plus size={14} /> Add Window
              </button>
            </div>
            {[
              { carrier: "Flash Express", start: "08:00", end: "11:00", tours: 3 },
              { carrier: "Kerry Express", start: "09:00", end: "13:00", tours: 2 },
              { carrier: "J&T Express", start: "07:30", end: "12:00", tours: 2 },
              { carrier: "Thai Post EMS", start: "08:00", end: "10:00", tours: 1 },
            ].map((w) => (
              <div key={w.carrier} className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center justify-between">
                <div>
                  <p className="font-medium text-gray-900 text-sm">{w.carrier}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{w.start} – {w.end} · {w.tours} waves/day</p>
                </div>
                <button className="p-2 rounded-lg hover:bg-gray-50">
                  <Edit3 size={15} className="text-gray-400" />
                </button>
              </div>
            ))}
          </div>
        );

      // ─ ROUTING STRATEGY ────────────────────────────────────────────────
      case "routing":
        return (
          <div className="space-y-4">
            <h2 className="text-gray-900">Routing Strategy</h2>
            <div className="space-y-2">
              {[
                { id: "s-shape" as const, label: "S-shape (Default)", desc: "Standard serpentine aisle traversal. Predictable and simple.", params: ["Aisle traversal direction: Left-to-right"] },
                { id: "aco" as const, label: "ACO — Ant Colony Optimization", desc: "Probabilistic optimization inspired by ant pheromone trails.", params: ["Ants: 50", "Iterations: 100", "Evaporation rate: 0.5"] },
                { id: "tsp" as const, label: "TSP — Travelling Salesman", desc: "Optimal shortest-path solution. High computation cost.", params: ["Time budget: 30s per wave"] },
              ].map((opt) => (
                <div
                  key={opt.id}
                  className={`rounded-2xl border-2 p-4 transition-colors ${routing === opt.id ? "border-blue-500 bg-blue-50" : "border-gray-200 bg-white"}`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      onClick={() => setRouting(opt.id)}
                      className={`w-5 h-5 rounded-full border-2 flex-shrink-0 mt-0.5 flex items-center justify-center ${routing === opt.id ? "border-blue-500 bg-blue-500" : "border-gray-300"}`}
                    >
                      {routing === opt.id && <span className="w-2 h-2 rounded-full bg-white" />}
                    </button>
                    <div className="flex-1">
                      <p className="font-medium text-gray-900 text-sm">{opt.label}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{opt.desc}</p>
                      {routing === opt.id && (
                        <div className="mt-3 space-y-1.5">
                          {opt.params.map((p) => (
                            <div key={p} className="flex items-center justify-between bg-white rounded-lg px-3 py-2">
                              <span className="text-xs text-gray-600">{p.split(":")[0]}</span>
                              <span className="text-xs font-medium text-gray-900">{p.split(":")[1]?.trim()}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                onClick={() => showToast("Strategy saved · applies to next wave")}
                className="flex-1 py-3 rounded-xl bg-gray-900 text-white text-sm font-medium"
              >
                Save Strategy
              </button>
              <button
                onClick={() => showToast("Simulation complete · walk meters: 1,240m vs 1,180m")}
                className="flex-1 py-3 rounded-xl border border-gray-200 text-gray-700 text-sm font-medium"
              >
                Simulate on Last Wave
              </button>
            </div>
          </div>
        );

      // ─ CARTONIZATION ───────────────────────────────────────────────────
      case "cartonization":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-gray-900">Cartonization Rules</h2>
              <button className="flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-900 text-white text-sm font-medium">
                <Plus size={14} /> Add Carton
              </button>
            </div>
            <div className="space-y-2">
              {cartons.map((carton) => (
                <div key={carton.id} className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center">
                      <Package size={18} className="text-gray-500" />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900 text-sm">{carton.name}</p>
                      <p className="text-xs text-gray-500">{carton.dimensions} · tare {carton.tare}kg · max {carton.maxWeight}kg</p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      if (cartons.filter((c) => c.active).length <= 1 && carton.active) {
                        showToast("At least one carton must remain active");
                        return;
                      }
                      setCartons((prev) => prev.map((c) => c.id === carton.id ? { ...c, active: !c.active } : c));
                    }}
                  >
                    {carton.active
                      ? <ToggleRight size={22} className="text-blue-500" />
                      : <ToggleLeft size={22} className="text-gray-300" />
                    }
                  </button>
                </div>
              ))}
            </div>
            <button
              onClick={() => showToast("Cartonization rules saved")}
              className="w-full py-3 rounded-xl bg-gray-900 text-white text-sm font-medium"
            >
              Save Rules
            </button>
          </div>
        );

      // ─ NOTIFICATION TEMPLATES ──────────────────────────────────────────
      case "notifications":
        return (
          <div className="space-y-4">
            <h2 className="text-gray-900">Notification Templates</h2>
            <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
              {(["email", "sms", "line"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveNotifTab(tab)}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium capitalize transition-colors ${activeNotifTab === tab ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}
                >
                  {tab.toUpperCase()}
                </button>
              ))}
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
              <p className="text-sm font-medium text-gray-700">Order Confirmed</p>
              <div className="bg-gray-50 rounded-xl p-3">
                <textarea
                  rows={5}
                  defaultValue={
                    activeNotifTab === "email"
                      ? `Dear {{customer_name}},\n\nYour order {{order_number}} has been confirmed.\nEstimated delivery: {{estimated_delivery}}\n\nThank you for shopping with us!`
                      : activeNotifTab === "sms"
                      ? `[WMS] Order {{order_number}} confirmed. Track: {{tracking_url}}`
                      : `📦 ออเดอร์ {{order_number}} ได้รับการยืนยันแล้ว\nติดตาม: {{tracking_url}}`
                  }
                  className="w-full bg-transparent text-sm text-gray-700 font-mono resize-none outline-none"
                />
              </div>
              <div className="bg-blue-50 rounded-xl p-3">
                <p className="text-xs text-blue-600 font-medium mb-2">Available placeholders</p>
                <div className="flex flex-wrap gap-1.5">
                  {["{{customer_name}}", "{{order_number}}", "{{tracking_url}}", "{{estimated_delivery}}", "{{carrier_name}}"].map((p) => (
                    <span key={p} className="text-xs bg-white px-2 py-0.5 rounded-lg border border-blue-200 text-blue-700 font-mono">{p}</span>
                  ))}
                </div>
              </div>
              <button
                onClick={() => showToast("Template saved · validation passed")}
                className="w-full py-3 rounded-xl bg-gray-900 text-white text-sm font-medium"
              >
                Save Template
              </button>
            </div>
          </div>
        );

      // ─ INTEGRATION HEALTH ───────────────────────────────────────────────
      case "integration":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-gray-900">Integration Health</h2>
              <span className="flex items-center gap-1 text-xs text-emerald-600">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Live
              </span>
            </div>
            <div className="space-y-2">
              {INTEGRATIONS.map((integ) => (
                <div key={integ.id} className={`bg-white rounded-2xl border-l-4 border border-gray-100 p-4 ${
                  integ.status === "healthy" ? "border-l-emerald-400" :
                  integ.status === "degraded" ? "border-l-amber-400" : "border-l-red-400"
                }`}>
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${
                          integ.status === "healthy" ? "bg-emerald-500" :
                          integ.status === "degraded" ? "bg-amber-500 animate-pulse" : "bg-red-500 animate-pulse"
                        }`} />
                        <p className="font-medium text-gray-900 text-sm">{integ.name}</p>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">Last success: {integ.lastSuccess}</p>
                    </div>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      integ.status === "healthy" ? "bg-emerald-100 text-emerald-700" :
                      integ.status === "degraded" ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-700"
                    }`}>
                      {integ.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 sm:gap-2 mt-3">
                    {[
                      { label: "Errors 24h", value: integ.errors24h, warn: integ.errors24h > 0 },
                      { label: "p95 Latency", value: `${integ.latencyP95}ms`, warn: integ.latencyP95 > 200 },
                      { label: "Status", value: integ.status, warn: integ.status !== "healthy" },
                    ].map(({ label, value, warn }) => (
                      <div key={label} className="bg-gray-50 rounded-lg px-2 py-1.5 text-center">
                        <p className={`text-xs font-medium ${warn ? "text-amber-600" : "text-gray-900"}`}>{value}</p>
                        <p className="text-xs text-gray-400 mt-0.5">{label}</p>
                      </div>
                    ))}
                  </div>
                  <button className="mt-2 text-xs text-blue-500 hover:underline">View Logs</button>
                </div>
              ))}
            </div>
          </div>
        );

      // ─ AUDIT TRAIL ──────────────────────────────────────────────────────
      case "audit":
        return (
          <div className="space-y-4">
            <h2 className="text-gray-900">Audit Trail</h2>
            <div className="flex gap-2">
              <div className="flex-1 relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  placeholder="Filter by actor, action, entity..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-gray-200 text-sm text-gray-900 outline-none"
                />
              </div>
            </div>
            <p className="text-xs text-gray-400">Read-only · No edit or delete · Paginated 50/page</p>
            <div className="space-y-2">
              {AUDIT_LOGS.map((log) => (
                <div key={log.id} className="bg-white rounded-2xl border border-gray-100 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full font-mono">{log.action}</span>
                        <span className="text-xs text-gray-500">{log.actor}</span>
                      </div>
                      <p className="text-sm text-gray-900 mt-1">{log.entity}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{log.details}</p>
                    </div>
                    <p className="text-xs text-gray-400 flex-shrink-0">{log.timestamp.split(" ")[1]}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex overflow-x-hidden">
      {/* Desktop sidebar */}
      <div className="hidden lg:flex flex-col w-60 min-h-screen sticky top-0 h-screen overflow-y-auto">
        <Sidebar />
      </div>

      {/* Mobile sidebar overlay */}
      <AnimatePresence>
        {sidebarOpen && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-black/40 lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSidebarOpen(false)}
            />
            <motion.div
              className="fixed left-0 top-0 bottom-0 z-50 w-60 lg:hidden shadow-xl"
              initial={{ x: -240 }}
              animate={{ x: 0 }}
              exit={{ x: -240 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
            >
              <Sidebar />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
        <div className="lg:hidden bg-[#898E46] border-b border-[#898E46]/10 px-4 pt-12 pb-4 flex items-center gap-3 shadow-sm">
          <button onClick={() => setSidebarOpen(true)} className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-white hover:text-[#EAA0A9]">
            <Settings size={16} />
          </button>
          <p className="font-bold text-[#EAA0A9] flex-1 capitalize tracking-wide">{NAV_ITEMS.find(n => n.id === section)?.label}</p>
          <button onClick={onSignOut} className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-white hover:text-[#EAA0A9]">
            <LogOut size={16} />
          </button>
        </div>

        <div className="flex-1 p-4 lg:p-6 overflow-y-auto">
          {renderContent()}
        </div>
      </div>

      {/* User drawer */}
      <AnimatePresence>
        {showUserDrawer && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-black/40"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowUserDrawer(false)}
            />
            <motion.div
              className="fixed right-0 top-0 bottom-0 z-50 w-full sm:w-80 bg-white shadow-xl flex flex-col"
              initial={{ x: 320 }}
              animate={{ x: 0 }}
              exit={{ x: 320 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                <h3 className="text-gray-900">Add User</h3>
                <button onClick={() => setShowUserDrawer(false)} className="p-1.5 rounded-lg hover:bg-gray-100">
                  <XCircle size={18} className="text-gray-400" />
                </button>
              </div>
              <div className="flex-1 p-5 space-y-4 overflow-y-auto">
                {[
                  { label: "Username (AD) *", placeholder: "e.g. john.doe" },
                  { label: "Display Name *", placeholder: "Full name" },
                ].map(({ label, placeholder }) => (
                  <div key={label}>
                    <label className="text-sm text-gray-600 mb-1.5 block">{label}</label>
                    <input
                      placeholder={placeholder}
                      className="w-full px-4 py-3 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-900 outline-none focus:border-gray-400"
                    />
                  </div>
                ))}
                <div>
                  <label className="text-sm text-gray-600 mb-1.5 block">Role *</label>
                  <MobileSelect
                    value={newUserRole}
                    onChange={setNewUserRole}
                    title="Role"
                    options={["Admin", "Packer", "Picker", "Supervisor"].map((r) => ({ value: r, label: r }))}
                    className="w-full px-4 py-3 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-900 outline-none"
                  />
                </div>
                <div>
                  <label className="text-sm text-gray-600 mb-1.5 block">Zone Scope</label>
                  <MobileSelect
                    value={newUserZone}
                    onChange={setNewUserZone}
                    title="Zone Scope"
                    options={["All", "Zone A", "Zone B", "Pack A", "Pack B"].map((z) => ({ value: z, label: z }))}
                    className="w-full px-4 py-3 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-900 outline-none"
                  />
                </div>
              </div>
              <div className="p-5 border-t border-gray-100">
                <button
                  onClick={() => { setShowUserDrawer(false); showToast("User created · audit entry written"); }}
                  className="w-full py-3 rounded-xl bg-gray-900 text-white text-sm font-medium"
                >
                  Create User
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-6 left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-50 bg-gray-900 text-white px-4 py-3 rounded-2xl shadow-lg flex items-center gap-2 text-sm font-medium sm:whitespace-nowrap"
          >
            <CheckCircle2 size={16} />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function OrderDetail({ order, onBack, onCancelOrder }: { order: Order; onBack: () => void; onCancelOrder: (orderId: string, reason: string) => void }) {
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const statusSteps: Order["status"][] = ["released", "picking", "packed", "shipped", "delivered"];
  const currentIdx = statusSteps.indexOf(order.status);
  const isCancelled = order.status === "cancelled";

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
          <ArrowLeft size={18} className="text-gray-600" />
        </button>
        <div className="flex-1">
          <h2 className="text-gray-900 font-mono">{order.orderNumber}</h2>
          <div className="flex items-center gap-2 mt-0.5">
            <ClockIcon size={12} className="text-gray-400" />
            <span className="text-xs text-gray-500">Last updated: {order.updatedAt}</span>
          </div>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      {/* Cancel reason dialog */}
      {showCancelDialog && (
        <>
          <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setShowCancelDialog(false)} />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-5 space-y-4">
              <div className="flex items-center gap-2">
                <AlertTriangle size={18} className="text-red-500" />
                <h3 className="text-gray-900 font-medium">Cancel Order</h3>
              </div>
              <p className="text-sm text-gray-600">
                Are you sure you want to cancel <span className="font-mono font-medium">{order.orderNumber}</span>? This action cannot be undone.
              </p>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Cancel reason <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Customer requested cancellation, Out of stock, Duplicate order..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-red-200 focus:border-red-300"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => { setShowCancelDialog(false); setCancelReason(""); }}
                  className="px-4 py-2 border border-gray-200 bg-white text-sm rounded-lg text-gray-700 hover:bg-gray-50 font-medium"
                >
                  Keep Order
                </button>
                <button
                  onClick={() => {
                    if (!cancelReason.trim()) return;
                    onCancelOrder(order.id, cancelReason.trim());
                    setShowCancelDialog(false);
                    setCancelReason("");
                  }}
                  disabled={!cancelReason.trim()}
                  className={`px-4 py-2 text-sm rounded-lg font-medium ${
                    cancelReason.trim()
                      ? "bg-red-600 hover:bg-red-700 text-white"
                      : "bg-gray-200 text-gray-400 cursor-not-allowed"
                  }`}
                >
                  Confirm Cancel
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Order info */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-gray-400 mb-1">Customer</p>
            <p className="text-sm font-medium text-gray-900">{order.customer}</p>
          </div>
          <div>
            <p className="text-xs text-gray-400 mb-1">Channel</p>
            <p className="text-sm text-gray-900">{order.channel}</p>
          </div>
          <div>
            <p className="text-xs text-gray-400 mb-1">Carrier</p>
            <p className="text-sm text-gray-900">{order.carrier}</p>
          </div>
          <div>
            <p className="text-xs text-gray-400 mb-1">Wave</p>
            <p className="text-sm text-gray-900 font-mono">{order.wave}</p>
          </div>
          {order.status === "picking" && order.tourId && (
            <div>
              <p className="text-xs text-gray-400 mb-1">Tour ID</p>
              <p className="text-sm text-blue-600 font-mono">{order.tourId}</p>
            </div>
          )}
          <div>
            <p className="text-xs text-gray-400 mb-1">Lines</p>
            <p className="text-sm text-gray-900">{order.lines}</p>
          </div>
          <div>
            <p className="text-xs text-gray-400 mb-1">Value</p>
            <p className="text-sm font-medium text-gray-900 tabular-nums">฿ {order.value.toLocaleString()}</p>
          </div>
        </div>
        {order.address && (
          <div className="mt-4 pt-4 border-t border-gray-100">
            <div className="flex items-start gap-2">
              <MapPin size={14} className="text-gray-400 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-xs text-gray-400 mb-1">Shipping Address</p>
                <p className="text-sm text-gray-700">{order.address}</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Status progress (non-cancelled) */}
      {!isCancelled && (
        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-4">Progress</p>
          <div className="flex items-center gap-1">
            {statusSteps.map((step, i) => (
              <div key={step} className="flex-1 flex items-center gap-1">
                <div className={`h-1.5 flex-1 rounded-full ${i <= currentIdx ? "bg-blue-500" : "bg-gray-200"}`} />
                {i === statusSteps.length - 1 ? null : null}
              </div>
            ))}
          </div>
          <div className="flex justify-between mt-2">
            {statusSteps.map((step, i) => (
              <span key={step} className={`text-[10px] sm:text-xs capitalize text-center ${i <= currentIdx ? "text-blue-600 font-medium" : "text-gray-400"}`}>
                {step}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Status Update History */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4">
        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-4">Status History</p>
        <div className="relative">
          {/* Timeline line */}
          <div className="absolute left-[7px] top-2 bottom-2 w-px bg-gray-200" />
          <div className="space-y-4">
            {[...order.statusHistory].reverse().map((entry, i) => (
              <div key={i} className="flex items-start gap-3 relative">
                <div className={`w-[15px] h-[15px] rounded-full border-2 flex-shrink-0 z-10 ${
                  i === 0
                    ? "border-blue-500 bg-blue-500"
                    : "border-gray-300 bg-white"
                }`}>
                  {i === 0 && <span className="block w-full h-full rounded-full" />}
                </div>
                <div className="flex-1 -mt-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <OrderStatusBadge status={entry.status} />
                    <span className="text-xs text-gray-400">{entry.changedAt}</span>
                  </div>
                  <p className="text-xs text-gray-600 mt-1">by {entry.changedBy}</p>
                  {entry.note && (
                    <p className="text-xs text-gray-400 mt-0.5 italic">{entry.note}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Cancellation reason banner — shown when cancelled from short pick or packed */}
      {isCancelled && (() => {
        const cancelEntry = [...order.statusHistory].reverse().find(e => e.status === "cancelled");
        const prevStatus = order.statusHistory.length >= 2
          ? order.statusHistory[order.statusHistory.length - 2]?.status
          : null;
        const isFromShortPickOrPacked = prevStatus === "picking" || prevStatus === "packed";
        if (!isFromShortPickOrPacked || !cancelEntry?.note) return null;
        return (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-4">
            <div className="flex items-start gap-2">
              <AlertTriangle size={16} className="text-red-500 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-xs font-medium text-red-700 mb-1">
                  Cancelled from {prevStatus === "picking" ? "Short Pick" : "Packed"} process
                </p>
                <p className="text-sm text-red-600">{cancelEntry.note}</p>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Cancel button at bottom */}
      {order.status !== "cancelled" && order.status !== "delivered" && (
        <div className="pt-2">
          <button
            onClick={() => setShowCancelDialog(true)}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-2xl border border-red-200 text-sm text-red-600 hover:bg-red-50 transition-colors font-medium"
          >
            <XCircle size={16} /> Cancel Order
          </button>
        </div>
      )}
    </div>
  );
}

function OrderStatusBadge({ status }: { status: Order["status"] }) {
  const map: Record<Order["status"], string> = {
    released:  "bg-blue-100 text-blue-700",
    picking:   "bg-amber-100 text-amber-700",
    packed:    "bg-violet-100 text-violet-700",
    shipped:   "bg-emerald-100 text-emerald-700",
    delivered: "bg-green-100 text-green-700",
    cancelled: "bg-red-100 text-red-500",
  };
  return <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${map[status] ?? "bg-gray-100 text-gray-600"}`}>{status}</span>;
}

function RoleBadge({ role }: { role: string }) {
  const map: Record<string, string> = {
    Admin: "bg-orange-100 text-orange-700",
    Packer: "bg-emerald-100 text-emerald-700",
    Picker: "bg-blue-100 text-blue-700",
    Supervisor: "bg-violet-100 text-violet-700",
  };
  return <span className={`text-xs px-2 py-0.5 rounded-full ${map[role] ?? "bg-gray-100 text-gray-600"}`}>{role}</span>;
}
