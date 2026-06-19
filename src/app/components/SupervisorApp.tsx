import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  LayoutDashboard, ShoppingBag, Waves, Package, Truck,
  LogOut, ChevronRight, ChevronDown, CheckCircle2, Clock,
  Activity, FileText, ChevronLeft, X, Search, Filter,
  Save, Play, Calendar, BarChart2, RotateCcw,
  Users, AlertTriangle, Eye, Menu, Camera, PackageCheck,
  Printer, RefreshCw, MapPin, Tag, MessageSquare, ArrowUpRight,
  Archive, ArrowRight, ScanLine
} from "lucide-react";
import { ORDERS, WAVE_CARDS, USERS, Order, WaveCard } from "./mockData";
import logoUrl from "../../asset/Logo.svg";
import { MobileSelect } from "./MobileSelect";
import { getDashboardKpis, type DashboardKpis } from "../api/admin";
import {
  getOrders, getOrder, getWaveBoard, getWaveCandidates, getCarriersRef, extractList,
  type ApiOrder, type ApiOrderLine, type ApiWave, type ApiWaveCandidateGroup, type RefCarrier,
} from "../api/supervisor";

// ─── TYPES ───────────────────────────────────────────────────────────────────

type NavSection =
  | "dashboard"
  | "orders-inbox" | "orders-detail"
  | "waves-builder" | "waves-board" | "waves-detail" | "waves-windows" | "waves-routing"
  | "picking-shortpicks"
  | "packing-exceptions"
  | "shipping-manifest"
  | "md-books" | "md-shelves" | "md-cartons" | "md-totes";

interface ShortPick {
  id: string;
  tourId: string;
  stopNumber: number;
  totalStops: number;
  picker: string;
  location: string;
  isbn: string;
  title: string;
  reason: "missing" | "damaged";
  status: "pending" | "resolved" | "escalated";
  triggeredAt: string;
  resolution?: "substitute" | "cancel" | "reassign";
  substituteIsbn?: string;
  continuationChosen?: "skip" | "supervisor" | "substitute";
  note?: string;
}

type PackExceptionReason = "damaged_on_shelf" | "damaged_in_transit" | "mis_pick" | "customer_note" | "label_failure";

interface PackException {
  id: string;
  packer: string;
  station: string;
  orderId: string;
  orderNumber: string;
  reason: PackExceptionReason;
  status: "open" | "resolved";
  raisedAt: string;
  photoUrl: string;
  note?: string;
  // Damage-specific context (used by Substitute / Cancel Line / Reassign flows).
  // For mis_pick: `isbn` / `title` / `affectedLocation` describe the CORRECT/expected book
  // and the shelf it should have come from.
  isbn?: string;
  title?: string;
  affectedLocation?: string;
  // Mis-pick: the book the packer actually has in hand (the wrong one).
  wrongIsbn?: string;
  wrongTitle?: string;
  resolution?: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

// Alternative shelf locations for substitute lookups (system check during Substitute action)
interface AltShelf { location: string; onHand: number; zone: string; distanceFromPack: number; }
const ALT_LOCATIONS_BY_ISBN: Record<string, AltShelf[]> = {
  "9780062315007": [
    { location: "B02-B01-S01-P02", onHand: 55, zone: "Zone B", distanceFromPack: 42 },
    { location: "B04-B03-S02-P01", onHand: 12, zone: "Zone B", distanceFromPack: 58 },
  ],
  "9780525559474": [
    { location: "A03-B04-S02-P03", onHand: 23, zone: "Zone A", distanceFromPack: 28 },
  ],
  "9780385333498": [
    { location: "A01-B05-S01-P02", onHand: 18, zone: "Zone A", distanceFromPack: 35 },
    { location: "C02-B01-S03-P04", onHand: 4,  zone: "Zone C", distanceFromPack: 72 },
  ],
  // ISBNs without entry → considered out-of-stock (Cancel Line is the only option)
};

// Idle pickers nearby (used by Reassign), distance is meters to the substitute shelf
interface NearbyPicker { username: string; displayName: string; zone: string; distanceMeters: number; activeTours: number; status: "idle" | "busy"; }
const NEARBY_PICKERS: NearbyPicker[] = [
  { username: "picker3", displayName: "Dam Somboon",   zone: "Zone A", distanceMeters: 12, activeTours: 0, status: "idle" },
  { username: "picker1", displayName: "Somsak Thongdee", zone: "Zone A", distanceMeters: 28, activeTours: 1, status: "busy" },
  { username: "picker2", displayName: "Noi Kaewsai",   zone: "Zone B", distanceMeters: 46, activeTours: 0, status: "idle" },
];

type RoutingStrategy = "s-shape" | "aco" | "tsp";

interface GeneratedTour {
  id: string;
  picker: string;
  stops: number;
  status: "Pending" | "In Progress";
  strategy: string;
}

interface WaveWindow {
  id: string;
  carrier: string;
  windowStart: string;
  windowEnd: string;
  days: string[];
  active: boolean;
}

interface SupervisorAppProps {
  username: string;
  displayName: string;
  onSignOut: () => void;
  onBackToRoles: () => void;
  /** All roles the signed-in user holds. Controls Phase 1 admin-only entry points. */
  roles?: ("picker" | "packer" | "supervisor" | "admin")[];
}

// ─── PHASE 1 NAV TREE ────────────────────────────────────────────────────────

const NAV_TREE = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, target: "dashboard" as NavSection, children: [] },
  {
    id: "orders", label: "Orders", icon: ShoppingBag, children: [
      { id: "orders-inbox", label: "Inbox", target: "orders-inbox" as NavSection },
    ],
  },
  {
    id: "waves", label: "Waves", icon: Waves, children: [
      { id: "waves-builder", label: "Wave Builder", target: "waves-builder" as NavSection },
      { id: "waves-board", label: "Wave Board", target: "waves-board" as NavSection },
      { id: "waves-windows", label: "Wave Windows", target: "waves-windows" as NavSection },
      { id: "waves-routing", label: "Routing Strategy", target: "waves-routing" as NavSection },
    ],
  },
  {
    id: "fulfillment", label: "Fulfillment", icon: Activity, children: [
      { id: "picking-shortpicks", label: "Short Picks", target: "picking-shortpicks" as NavSection, comingSoon: true },
    ],
  },
  {
    id: "packing", label: "Packing", icon: PackageCheck, children: [
      { id: "packing-exceptions", label: "Exception Queue", target: "packing-exceptions" as NavSection, comingSoon: true },
    ],
  },
  {
    id: "shipping", label: "Shipping", icon: Truck, children: [
      { id: "shipping-manifest", label: "Daily Manifest", target: "shipping-manifest" as NavSection },
    ],
  },
];

const WAVE_WINDOW_SEED: WaveWindow[] = [
  { id: "WW001", carrier: "Flash Express", windowStart: "08:00", windowEnd: "10:00", days: ["Mon", "Tue", "Wed", "Thu", "Fri"], active: true },
  { id: "WW002", carrier: "Kerry Express", windowStart: "09:00", windowEnd: "11:00", days: ["Mon", "Tue", "Wed", "Thu", "Fri"], active: true },
  { id: "WW003", carrier: "J&T Express", windowStart: "07:30", windowEnd: "09:30", days: ["Mon", "Wed", "Fri"], active: false },
];

const ALL_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const CARRIERS = ["Flash Express", "Kerry Express", "J&T Express", "Thai Post EMS", "Best Express", "Ninja Van"];

const SHORT_PICKS_SEED: ShortPick[] = [
  { id: "SP001", tourId: "TOUR-0517-01A", stopNumber: 3, totalStops: 6, picker: "picker1 (Somsak)", location: "A-03-02", isbn: "9780062316097", title: "The Alchemist", reason: "missing", status: "pending", triggeredAt: "09:08", note: "Shelf empty. Checked A-03-01 and A-03-03 — no stock found." },
  { id: "SP002", tourId: "TOUR-0517-01B", stopNumber: 5, totalStops: 8, picker: "picker2 (Noi)", location: "B-07-14", isbn: "9780143127741", title: "Sapiens", reason: "damaged", status: "escalated", triggeredAt: "09:22", note: "Cover torn and pages water-damaged. Unit unsellable." },
  { id: "SP003", tourId: "TOUR-0517-02A", stopNumber: 1, totalStops: 5, picker: "picker3 (Dam)", location: "C-01-08", isbn: "9780525559474", title: "The Midnight Library", reason: "missing", status: "resolved", triggeredAt: "08:45", resolution: "substitute", substituteIsbn: "9780525559481", continuationChosen: "substitute", note: "Bin label correct but stock count shows 0. Possible miscount." },
  { id: "SP004", tourId: "TOUR-0517-01A", stopNumber: 6, totalStops: 6, picker: "picker1 (Somsak)", location: "A-05-11", isbn: "9781250301697", title: "Atomic Habits", reason: "damaged", status: "pending", triggeredAt: "09:35", note: "Shrink wrap punctured, book bent at spine. Cannot fulfil." },
];

const PACK_EXCEPTIONS_SEED: PackException[] = [
  { id: "PEX001", packer: "packer4 (Lek)",  station: "PACK-01", orderId: "ORD-20260517-001", orderNumber: "ORD-0517-001", reason: "damaged_on_shelf",   status: "open",     raisedAt: "09:12", photoUrl: "📷", isbn: "9780062315007", title: "The Alchemist",                  affectedLocation: "B02-B01-S01-P02", note: "Front cover creased and spine cracked. Found during QC scan." },
  { id: "PEX002", packer: "packer5 (Kwan)", station: "PACK-03", orderId: "ORD-20260517-004", orderNumber: "ORD-0517-004", reason: "mis_pick",            status: "open",     raisedAt: "09:28", photoUrl: "📷", isbn: "9780385333498", title: "Hitchhiker's Guide to the Galaxy", affectedLocation: "A01-B05-S01-P02", wrongIsbn: "9780141439518", wrongTitle: "Pride and Prejudice",                                       note: "Packer scanned ISBN 9780141439518 but the order calls for 9780385333498. Wrong title in the tote." },
  { id: "PEX003", packer: "packer4 (Lek)",  station: "PACK-01", orderId: "ORD-20260517-007", orderNumber: "ORD-0517-007", reason: "label_failure",       status: "open",     raisedAt: "09:41", photoUrl: "📷",                                                                                          note: "Zebra printer jam — label smeared. Needs reprint." },
  { id: "PEX004", packer: "packer6 (Bee)",  station: "PACK-02", orderId: "ORD-20260517-002", orderNumber: "ORD-0517-002", reason: "damaged_in_transit",  status: "resolved", raisedAt: "08:55", photoUrl: "📷", isbn: "9780525559474", title: "The Midnight Library",          affectedLocation: "A03-B04-S02-P03", note: "Water damage on 2 units. Tote was wet on arrival from pick zone.", resolution: "Substitute approved — Pick Tour TOUR-0517-04S dispatched to picker3", resolvedBy: "Supervisor (Krit)", resolvedAt: "09:10" },
  { id: "PEX005", packer: "packer5 (Kwan)", station: "PACK-03", orderId: "ORD-20260517-009", orderNumber: "ORD-0517-009", reason: "customer_note",       status: "open",     raisedAt: "10:02", photoUrl: "📷",                                                                                          note: "Customer note says 'gift wrap please' but no gift-wrap material at station." },
  { id: "PEX006", packer: "packer6 (Bee)",  station: "PACK-02", orderId: "ORD-20260517-011", orderNumber: "ORD-0517-011", reason: "damaged_on_shelf",    status: "resolved", raisedAt: "08:30", photoUrl: "📷", isbn: "9780000000000", title: "Old Stock Title (out of catalog)", affectedLocation: "C03-B02-S01-P04", note: "Pages yellowed and musty smell — old stock.",                          resolution: "Cancel line — out of stock, refund queued, customer notified.",  resolvedBy: "Supervisor (Krit)", resolvedAt: "08:50" },
  { id: "PEX007", packer: "packer4 (Lek)",  station: "PACK-01", orderId: "ORD-20260517-013", orderNumber: "ORD-0517-013", reason: "damaged_in_transit",  status: "open",     raisedAt: "10:18", photoUrl: "📷", isbn: "9780385333498", title: "Hitchhiker's Guide to the Galaxy", affectedLocation: "A01-B05-S01-P02", note: "Corner crushed during conveyor transfer. Pages still intact but cover unsellable." },
];

// ─── API → LOCAL MAPPERS ──────────────────────────────────────────────────────
// Response bodies aren't pinned by swagger, so these read each field with
// fallbacks and never throw on a missing key.

const ORDER_STATUSES: Order["status"][] = ["released", "picking", "packed", "shipped", "delivered", "cancelled"];

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/** Resolve a human carrier name from whatever the order payload carries,
 *  using a carrier_id → carrier_name lookup (from GET /admin/carriers) as fallback. */
function resolveCarrier(o: ApiOrder, carrierMap: Record<string, string>): string | null {
  const rec = o as Record<string, unknown>;
  const nameFromId = (id: unknown) =>
    id == null ? null : carrierMap[String(id)] ?? `Carrier ${id}`;

  // Direct name fields (snake_case or camelCase).
  if (o.carrier_name) return String(o.carrier_name);
  if (typeof rec.carrierName === "string" && rec.carrierName) return rec.carrierName;

  // Nested carrier object.
  if (o.carrier && typeof o.carrier === "object") {
    const c = o.carrier as Record<string, unknown>;
    if (typeof c.carrier_name === "string" && c.carrier_name) return c.carrier_name;
    if (typeof c.name === "string" && c.name) return c.name;
    const nested = nameFromId(c.carrier_id ?? c.id);
    if (nested) return nested;
  }

  // Plain string carrier.
  if (typeof o.carrier === "string" && o.carrier) return o.carrier;

  // Id-only fields under any common spelling.
  return nameFromId(o.carrier_id ?? rec.carrierId ?? rec.carrier_code ?? rec.carrierCode);
}

function mapApiOrder(o: ApiOrder, carrierMap: Record<string, string> = {}): Order {
  const customerName = typeof o.customer === "string"
    ? o.customer
    : o.customer?.customer_name ?? o.customer?.name ?? o.customer_name ?? "—";
  const rawStatus = String(o.status ?? "released");
  const status = (ORDER_STATUSES as string[]).includes(rawStatus) ? (rawStatus as Order["status"]) : "released";
  const lineArray = Array.isArray(o.lines) ? (o.lines as ApiOrderLine[]) : null;
  const lineCount = typeof o.lines === "number"
    ? o.lines
    : lineArray ? lineArray.length : num(o.line_count, 0);
  // No order_total in the detail payload — derive it from the lines when present.
  let value = num(o.order_total ?? o.value, 0);
  if (!value && lineArray) {
    value = lineArray.reduce((s, l) => s + num(l.unit_price) * num(l.qty, 1), 0);
  }
  const carrier = resolveCarrier(o, carrierMap);
  const wave = o.wave ?? o.wave_id;
  return {
    id: String(o.order_id ?? o.id ?? o.order_number ?? crypto.randomUUID()),
    orderNumber: String(o.order_number ?? o.order_id ?? o.id ?? "—"),
    customer: customerName,
    channel: "Admin",
    lines: lineCount,
    value,
    status,
    releasedAt: String(o.released_at ?? "").slice(11, 16) || String(o.released_at ?? "—"),
    updatedAt: String(o.updated_at ?? o.created_at ?? ""),
    wave: wave ? String(wave) : "—",
    carrier: carrier ?? "—",
    address: (o.shipping_address ?? o.address) as string | undefined,
    statusHistory: [],
  };
}

const WAVE_COLUMNS: WaveCard["column"][] = ["Building", "Picking", "Packing", "Complete"];

function mapApiWave(w: ApiWave): WaveCard {
  const rawCol = String(w.column ?? w.status ?? "Building");
  const column = (WAVE_COLUMNS as string[]).includes(rawCol)
    ? (rawCol as WaveCard["column"])
    : rawCol.toLowerCase().includes("pick") ? "Picking"
    : rawCol.toLowerCase().includes("pack") ? "Packing"
    : rawCol.toLowerCase().includes("complete") ? "Complete" : "Building";
  const rawRisk = String(w.sla_risk ?? "low");
  const slaRisk = (["low", "medium", "high"] as string[]).includes(rawRisk)
    ? (rawRisk as WaveCard["slaRisk"]) : "low";
  return {
    id: String(w.wave_id ?? w.id ?? w.wave_number ?? crypto.randomUUID()),
    waveNumber: String(w.wave_number ?? w.wave_id ?? w.id ?? "—"),
    orderCount: num(w.order_count ?? w.orders, 0),
    lineCount: num(w.line_count, 0),
    pickers: Array.isArray(w.pickers) ? w.pickers : [],
    progress: num(w.progress, 0),
    slaRisk,
    column,
  };
}

// ─── COMPONENT ───────────────────────────────────────────────────────────────

export function SupervisorApp({ username, displayName, onSignOut, onBackToRoles, roles = [] }: SupervisorAppProps) {
  // Phase 1 — Admin Manual Order Entry (Method 2) is visible only when the
  // signed-in user holds the admin role. See AC #35 in phase-1-supervisor-console.md.
  const isAdmin = roles.includes("admin");
  const [activeSection, setActiveSection] = useState<NavSection>("dashboard");
  const [expandedNav, setExpandedNav] = useState<string[]>(["orders", "waves", "fulfillment"]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [orders, setOrders] = useState<Order[]>(ORDERS);
  const [waves, setWaves] = useState<WaveCard[]>(WAVE_CARDS);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [selectedWave, setSelectedWave] = useState<WaveCard | null>(null);
  const [waveDetailTab, setWaveDetailTab] = useState<"orders" | "tours" | "routing">("orders");
  const [toast, setToast] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Daily Operations KPI tiles (GET /api/v1/dashboard/kpis)
  const [kpiData, setKpiData] = useState<DashboardKpis | null>(null);
  const [kpiLoading, setKpiLoading] = useState(true);
  const [kpiError, setKpiError] = useState<string | null>(null);

  const loadKpis = () => {
    setKpiLoading(true);
    setKpiError(null);
    getDashboardKpis()
      .then((d) => setKpiData(d))
      .catch((e) => setKpiError(e instanceof Error ? e.message : "Failed to load KPIs"))
      .finally(() => setKpiLoading(false));
  };

  useEffect(() => { loadKpis(); }, []);

  // Carrier id → name lookup (GET /admin/carriers) so orders can show carrier
  // names even when the order payload only carries carrier_id.
  const carrierMapRef = useRef<Record<string, string>>({});

  // Orders Inbox (GET /orders). Keeps mock as fallback if the fetch fails.
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  const loadOrders = () => {
    setOrdersLoading(true);
    setOrdersError(null);
    getOrders({ sort: "-released_at" })
      .then((res) => {
        const list = extractList<ApiOrder>(res, "orders").map((o) => mapApiOrder(o, carrierMapRef.current));
        if (list.length) setOrders(list);
      })
      .catch((e) => setOrdersError(e instanceof Error ? e.message : "Failed to load orders"))
      .finally(() => setOrdersLoading(false));
  };

  // Load the carrier lookup first, then the orders (so names resolve on first paint).
  useEffect(() => {
    getCarriersRef()
      .then((res) => {
        const m: Record<string, string> = {};
        extractList<RefCarrier>(res, "carriers").forEach((c) => {
          if (c.carrier_id != null) m[String(c.carrier_id)] = c.carrier_name ?? c.name ?? String(c.carrier_id);
        });
        carrierMapRef.current = m;
      })
      .catch(() => { /* carrier names just won't resolve; ids still shown */ })
      .finally(() => loadOrders());
  }, []);

  // Order Detail (GET /orders/{id}) — fetched lazily when an order is opened.
  const [orderDetailLines, setOrderDetailLines] = useState<ApiOrderLine[] | null>(null);
  const [orderDetailLoading, setOrderDetailLoading] = useState(false);

  const openOrder = (order: Order) => {
    setSelectedOrder(order);
    setOrderDetailLines(null);
    navigate("orders-detail");
    setOrderDetailLoading(true);
    getOrder(order.id)
      .then((d) => {
        const lines = Array.isArray(d.lines) ? (d.lines as ApiOrderLine[]) : [];
        setOrderDetailLines(lines);
        // Enrich the header from the detail endpoint, but don't clobber fields the
        // detail payload omits (carrier, wave) — keep the values from the inbox row.
        const mapped = mapApiOrder(d, carrierMapRef.current);
        setSelectedOrder((prev) => (prev && prev.id === order.id ? {
          ...prev,
          ...mapped,
          carrier: mapped.carrier !== "—" ? mapped.carrier : prev.carrier,
          wave: mapped.wave !== "—" ? mapped.wave : prev.wave,
          value: mapped.value || prev.value,
        } : prev));
      })
      .catch(() => setOrderDetailLines([]))
      .finally(() => setOrderDetailLoading(false));
  };

  // Wave Board (GET /waves/board).
  const [wavesLoading, setWavesLoading] = useState(true);
  const [wavesError, setWavesError] = useState<string | null>(null);

  const loadWaveBoard = () => {
    setWavesLoading(true);
    setWavesError(null);
    getWaveBoard({ q: boardSearchQuery, status: boardColumnFilter === "all" ? undefined : boardColumnFilter })
      .then((res) => {
        const list = extractList<ApiWave>(res, "waves").map(mapApiWave);
        if (list.length) setWaves(list);
      })
      .catch((e) => setWavesError(e instanceof Error ? e.message : "Failed to load wave board"))
      .finally(() => setWavesLoading(false));
  };

  useEffect(() => { loadWaveBoard(); }, []);

  // Wave Builder candidates (GET /waves/candidates).
  const [candidates, setCandidates] = useState<ApiWaveCandidateGroup[] | null>(null);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [candidatesError, setCandidatesError] = useState<string | null>(null);

  const loadCandidates = () => {
    setCandidatesLoading(true);
    setCandidatesError(null);
    getWaveCandidates()
      .then((res) => setCandidates(extractList<ApiWaveCandidateGroup>(res, "candidates")))
      .catch((e) => setCandidatesError(e instanceof Error ? e.message : "Failed to load candidates"))
      .finally(() => setCandidatesLoading(false));
  };

  useEffect(() => { loadCandidates(); }, []);

  // Wave Windows state
  const [waveWindows, setWaveWindows] = useState<WaveWindow[]>(WAVE_WINDOW_SEED);
  const [showAddWindow, setShowAddWindow] = useState(false);
  const [newWindow, setNewWindow] = useState<Partial<WaveWindow>>({ carrier: "", windowStart: "", windowEnd: "", days: [], active: true });
  const [windowError, setWindowError] = useState("");

  // Routing Strategy state
  const [routingStrategy, setRoutingStrategy] = useState<RoutingStrategy>("s-shape");
  const [sShapeDir, setSShapeDir] = useState<"left-first" | "right-first">("left-first");
  const [acoAnts, setAcoAnts] = useState(20);
  const [acoIter, setAcoIter] = useState(100);
  const [acoEvap, setAcoEvap] = useState(0.3);
  const [tspBudget, setTspBudget] = useState(30);

  // Manifest state
  const [manifestBuilt, setManifestBuilt] = useState(false);
  const [manifestSigned, setManifestSigned] = useState(false);

  // Split wave state
  const [splitCount, setSplitCount] = useState(2);

  // Wave detail setup sub-view
  const [waveSetupView, setWaveSetupView] = useState<"main" | "setup">("main");
  const [showSplitConfirm, setShowSplitConfirm] = useState(false);
  const [showRerouteConfirm, setShowRerouteConfirm] = useState(false);
  const [showReassignConfirm, setShowReassignConfirm] = useState(false);
  const [reassignFromTour, setReassignFromTour] = useState("");
  const [reassignToPicker, setReassignToPicker] = useState("");

  // Generated tours from Approve Wave
  const [generatedTours, setGeneratedTours] = useState<GeneratedTour[]>([]);
  const [generatedWaveId, setGeneratedWaveId] = useState("");
  const [detailBackTo, setDetailBackTo] = useState<"waves-board" | "waves-builder">("waves-board");
  const [showApprovedModal, setShowApprovedModal] = useState(false);
  const [showRejectConfirm, setShowRejectConfirm] = useState(false);
  const [showRejectDone, setShowRejectDone] = useState(false);
  const [boardColumnFilter, setBoardColumnFilter] = useState<string>("all");
  const [boardSearchQuery, setBoardSearchQuery] = useState("");

  // Short Picks state
  const [shortPicks, setShortPicks] = useState<ShortPick[]>(SHORT_PICKS_SEED);
  const [shortPickView, setShortPickView] = useState<"list" | "detail">("list");
  const [selectedShortPick, setSelectedShortPick] = useState<ShortPick | null>(null);
  const [shortPickFilter, setShortPickFilter] = useState<string>("all");
  const [shortPickSearch, setShortPickSearch] = useState("");
  const [showSubstituteModal, setShowSubstituteModal] = useState(false);
  const [showCancelLineModal, setShowCancelLineModal] = useState(false);
  const [showReassignStopModal, setShowReassignStopModal] = useState(false);
  const [spSubstituteIsbn, setSpSubstituteIsbn] = useState("");
  const [spReassignPicker, setSpReassignPicker] = useState("");

  // Pack Exception Queue state
  const [packExceptions, setPackExceptions] = useState<PackException[]>(PACK_EXCEPTIONS_SEED);
  const [packExFilter, setPackExFilter] = useState<string>("all");
  const [packExSearch, setPackExSearch] = useState("");
  const [showResolveModal, setShowResolveModal] = useState(false);
  const [selectedPackEx, setSelectedPackEx] = useState<PackException | null>(null);
  const [resolveNote, setResolveNote] = useState("");
  // Damage flow — action chooser + 3 dedicated modals
  const [showDamageChooserModal, setShowDamageChooserModal] = useState(false);
  const [showPackSubstituteModal, setShowPackSubstituteModal] = useState(false);
  const [showPackCancelLineModal, setShowPackCancelLineModal] = useState(false);
  const [showPackReassignModal, setShowPackReassignModal] = useState(false);
  const [packSubstituteLocation, setPackSubstituteLocation] = useState("");
  const [packReassignPicker, setPackReassignPicker] = useState("");
  const [cancelLineReason, setCancelLineReason] = useState<"out_of_stock" | "discontinued" | "supervisor_decision">("out_of_stock");
  const [cancelLineAck, setCancelLineAck] = useState(false);
  // Label flow modals
  const [showReprintLabelModal, setShowReprintLabelModal] = useState(false);
  const [showTrackingLookupModal, setShowTrackingLookupModal] = useState(false);
  // Mis-pick flow
  const [showRepickModal, setShowRepickModal] = useState(false);
  const [repickCorrectIsbn, setRepickCorrectIsbn] = useState("");
  // Mis-pick — action chooser + dedicated Reassign modal
  const [showMispickChooserModal, setShowMispickChooserModal] = useState(false);
  const [showMispickReassignModal, setShowMispickReassignModal] = useState(false);
  const [mispickPicker, setMispickPicker] = useState("");
  const [mispickAck, setMispickAck] = useState(false);
  // Customer note flow
  const [showAcknowledgeNoteModal, setShowAcknowledgeNoteModal] = useState(false);
  const [showEscalateNoteModal, setShowEscalateNoteModal] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const handleApproveWave = (_waveId: string, releasedCount: number) => {
    const newWaveId = "W-0517-03";
    const strategyLabel = routingStrategy === "aco" ? "ACO" : routingStrategy === "tsp" ? "TSP (Nearest Neighbour)" : "S-shape (left-first)";
    const half = Math.ceil(releasedCount / 2);
    const tours: GeneratedTour[] = [
      { id: "TOUR-0517-03A", picker: "picker1 (Somsak)", stops: half + 2, status: "Pending", strategy: strategyLabel },
      { id: "TOUR-0517-03B", picker: "picker2 (Noi)", stops: releasedCount - half + 2, status: "Pending", strategy: strategyLabel },
    ];
    // Move all released orders → picking
    setOrders((prev) => prev.map((o) => o.status === "released" ? { ...o, status: "picking" as const, wave: newWaveId } : o));
    // Add the new wave card to the board in Picking column
    setWaves((prev) => [
      ...prev,
      {
        id: newWaveId,
        waveNumber: newWaveId,
        column: "Picking" as const,
        orderCount: releasedCount,
        lineCount: releasedCount * 2,
        progress: 0,
        pickers: tours.map((t) => t.picker.split(" ")[0]),
        slaRisk: "low" as const,
      },
    ]);
    setGeneratedTours(tours);
    setGeneratedWaveId(newWaveId);
    setWaveDetailTab("tours");
    setDetailBackTo("waves-builder");
    setShowApprovedModal(true);
  };

  const handleRejectWave = () => {
    setOrders((prev) => prev.map((o) => o.status === "picking" && o.wave === "-" ? { ...o, status: "released" as const } : o));
    setShowRejectConfirm(false);
    setShowRejectDone(true);
  };

  const toggleNav = (id: string) => {
    setExpandedNav((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };

  const navigate = (section: NavSection) => {
    setActiveSection(section);
    setSidebarOpen(false);
  };

  const filteredOrders = orders.filter((o) => {
    const q = searchQuery.toLowerCase();
    const matchQ = o.orderNumber.toLowerCase().includes(q) || o.customer.toLowerCase().includes(q);
    const matchStatus = statusFilter === "all" || o.status === statusFilter;
    return matchQ && matchStatus;
  });

  // ─── SIDEBAR ───────────────────────────────────────────────────────────────

  const Sidebar = () => (
    <div className="w-60 bg-white border-r border-gray-100 flex flex-col h-full">
      <div className="px-4 pt-4 pb-1">
        <button
          onClick={onBackToRoles}
          className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600 active:scale-95 transition-all py-1"
        >
          <ChevronLeft size={13} />
          Back to Roles
        </button>
      </div>
      <div className="px-4 pb-5 border-b border-gray-100">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0">
            <img src={logoUrl} alt="Logo" className="w-8 h-8 object-contain" />
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-900">WMS Console</p>
            <p className="text-xs text-gray-400">Phase 1 · Supervisor</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
        {NAV_TREE.map((item) => {
          const Icon = item.icon;
          if (item.children.length === 0) {
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.target!)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm transition-colors ${
                  activeSection === item.target ? "bg-gray-100 text-gray-900 font-medium" : "text-gray-500 hover:bg-gray-50 hover:text-gray-700"
                }`}
              >
                <Icon size={15} />
                {item.label}
              </button>
            );
          }
          const expanded = expandedNav.includes(item.id);
          const isChildActive = item.children.some((c) => c.target === activeSection);
          return (
            <div key={item.id}>
              <button
                onClick={() => toggleNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm transition-colors ${
                  isChildActive ? "text-gray-900 font-medium" : "text-gray-500 hover:bg-gray-50 hover:text-gray-700"
                }`}
              >
                <Icon size={15} className="flex-shrink-0" />
                <span className="flex-1">{item.label}</span>
                {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </button>
              {expanded && (
                <div className="ml-6 mt-0.5 space-y-0.5 border-l border-gray-100 pl-3">
                  {item.children.filter((c: any) => !c.adminOnly || isAdmin).map((child: any) => {
                    const isComingSoon = child.comingSoon === true;
                    const spBadge = !isComingSoon && child.target === "picking-shortpicks"
                      ? shortPicks.filter((s) => s.status === "pending" || s.status === "escalated").length
                      : !isComingSoon && child.target === "packing-exceptions"
                      ? packExceptions.filter((e) => e.status === "open").length
                      : 0;
                    return (
                      <button
                        key={child.id}
                        onClick={() => { if (!isComingSoon) navigate(child.target); }}
                        disabled={isComingSoon}
                        className={`w-full flex items-center justify-between px-2 py-2 rounded-md text-sm transition-colors ${
                          isComingSoon
                            ? "text-gray-300 cursor-not-allowed"
                            : activeSection === child.target
                            ? "bg-gray-100 text-gray-900 font-medium"
                            : "text-gray-500 hover:bg-gray-50 hover:text-gray-700"
                        }`}
                      >
                        <span>{child.label}</span>
                        {isComingSoon && (
                          <span className="text-[10px] bg-gray-100 text-gray-400 rounded-full px-1.5 py-0.5 leading-tight font-medium flex-shrink-0">
                            Coming Soon
                          </span>
                        )}
                        {spBadge > 0 && (
                          <span className="text-xs bg-red-500 text-white rounded-full px-1.5 py-0.5 min-w-[18px] text-center leading-tight font-semibold flex-shrink-0">
                            {spBadge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-gray-100 px-3 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-full bg-violet-100 flex items-center justify-center flex-shrink-0">
            <span className="text-violet-600 text-xs font-medium">{displayName[0]}</span>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-gray-700 truncate">{displayName}</p>
            <p className="text-xs text-gray-400 truncate">{username}</p>
          </div>
        </div>
        <button onClick={onSignOut} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 flex-shrink-0" title="Sign out">
          <LogOut size={14} />
        </button>
      </div>
    </div>
  );

  // ─── CONTENT ───────────────────────────────────────────────────────────────

  const renderContent = () => {
    switch (activeSection) {

      // ── DASHBOARD ────────────────────────────────────────────────────────
      case "dashboard": {
        // Tiles map 1:1 to GET /dashboard/kpis → tiles.{key}
        const kpiTiles: {
          key: keyof DashboardKpis["tiles"];
          label: string;
          color: string;
          bg: string;
          icon: React.ReactNode;
        }[] = [
          { key: "orders_today", label: "Orders Today", color: "text-blue-600", bg: "bg-blue-50", icon: <ShoppingBag size={18} className="text-blue-500" /> },
          { key: "waves_in_flight", label: "Waves In Flight", color: "text-violet-600", bg: "bg-violet-50", icon: <Waves size={18} className="text-violet-500" /> },
          { key: "tours_in_progress", label: "Tours In Progress", color: "text-amber-600", bg: "bg-amber-50", icon: <Activity size={18} className="text-amber-500" /> },
          { key: "packed_cartons", label: "Packed Cartons", color: "text-emerald-600", bg: "bg-emerald-50", icon: <Package size={18} className="text-emerald-500" /> },
          { key: "ready_to_dispatch", label: "Ready to Dispatch", color: "text-gray-700", bg: "bg-gray-100", icon: <Truck size={18} className="text-gray-500" /> },
        ];
        const asOf = kpiData?.as_of ? new Date(kpiData.as_of) : null;
        const asOfLabel = asOf && !isNaN(asOf.getTime())
          ? `as of ${String(asOf.getHours()).padStart(2, "0")}:${String(asOf.getMinutes()).padStart(2, "0")} · Phase 1`
          : "Phase 1";
        return (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-gray-900 mb-0.5">Daily Operations</h2>
                <p className="text-sm text-gray-400">{asOfLabel}</p>
              </div>
              <button
                onClick={loadKpis}
                disabled={kpiLoading}
                title="Refresh KPIs"
                className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 disabled:opacity-50 flex-shrink-0"
              >
                <RefreshCw size={15} className={kpiLoading ? "animate-spin" : ""} />
              </button>
            </div>

            {kpiError ? (
              <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle size={16} className="text-red-500 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-red-800">{kpiError}</p>
                </div>
                <button
                  onClick={loadKpis}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-white text-xs font-medium text-red-700 hover:bg-red-50 flex-shrink-0"
                >
                  <RotateCcw size={12} /> Retry
                </button>
              </div>
            ) : (
              /* 5 KPI tiles */
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                {kpiTiles.map((tile) => {
                  const value = kpiData ? Number(kpiData.tiles[tile.key]) : null;
                  return (
                    <div key={tile.key} className="bg-white rounded-2xl p-4 border border-gray-100">
                      <div className={`w-8 h-8 rounded-xl ${tile.bg} flex items-center justify-center mb-3`}>{tile.icon}</div>
                      {kpiLoading ? (
                        <div className="h-8 w-12 rounded bg-gray-100 animate-pulse" />
                      ) : (
                        <p className={`text-2xl font-semibold ${tile.color} tabular-nums`}>{value?.toLocaleString() ?? "—"}</p>
                      )}
                      <p className="text-xs font-medium text-gray-700 mt-0.5">{tile.label}</p>
                    </div>
                  );
                })}
              </div>
            )}

          </div>
        );
      }

      // ── ORDERS INBOX ─────────────────────────────────────────────────────
      case "orders-inbox": {
        const STATUS_CHIPS = [
          { key: "all", label: "All" },
          { key: "released", label: "Released" },
          { key: "picking", label: "Picking" },
          { key: "packed", label: "Packed" },
          { key: "shipped", label: "Shipped" },
        ];
        const STATUS_LEFT_BAR: Record<string, string> = {
          released: "bg-blue-400",
          picking: "bg-violet-400",
          packed: "bg-amber-400",
          shipped: "bg-emerald-400",
          delivered: "bg-gray-300",
          cancelled: "bg-red-300",
        };
        const STATUS_LABEL_COLOR: Record<string, string> = {
          released: "text-blue-600",
          picking: "text-violet-600",
          packed: "text-amber-600",
          shipped: "text-emerald-600",
          delivered: "text-gray-500",
          cancelled: "text-red-500",
        };
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-gray-900">Orders Inbox</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  {ordersLoading ? "Loading…" : `${filteredOrders.length} orders`} &middot; sorted by Released At (desc)
                </p>
              </div>
              <button
                onClick={loadOrders}
                disabled={ordersLoading}
                title="Refresh orders"
                className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 disabled:opacity-50"
              >
                <RefreshCw size={15} className={ordersLoading ? "animate-spin" : ""} />
              </button>
            </div>
            {ordersError && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-center gap-2">
                <AlertTriangle size={14} className="text-amber-500 flex-shrink-0" />
                <p className="text-xs text-amber-800">{ordersError} · showing cached data</p>
              </div>
            )}

            {/* Search */}
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search order #, customer…"
                className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-white border border-gray-200 text-sm text-gray-900 outline-none focus:border-gray-400"
              />
            </div>

            {/* Status chips */}
            <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
              {STATUS_CHIPS.map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => setStatusFilter(key)}
                  className={`flex-shrink-0 px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
                    statusFilter === key
                      ? "bg-gray-900 text-white"
                      : "bg-white border border-gray-200 text-gray-500 hover:border-gray-400 hover:text-gray-700"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Order cards */}
            <div className="space-y-2">
              {filteredOrders.length === 0 ? (
                <div className="bg-white rounded-2xl border border-gray-100 py-12 text-center text-gray-400 text-sm">
                  No orders match the filter
                </div>
              ) : filteredOrders.map((order) => (
                <button
                  key={order.id}
                  onClick={() => openOrder(order)}
                  className="w-full flex items-stretch bg-white rounded-2xl border border-gray-100 hover:border-gray-200 hover:shadow-sm transition-all text-left overflow-hidden"
                >
                  {/* Left status bar */}
                  <div className={`w-1 flex-shrink-0 ${STATUS_LEFT_BAR[order.status] ?? "bg-gray-200"}`} />

                  {/* Content */}
                  <div className="flex-1 px-4 py-3 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-semibold text-gray-900">{order.orderNumber}</span>
                      <span className={`text-xs font-bold uppercase tracking-wide ${STATUS_LABEL_COLOR[order.status] ?? "text-gray-500"}`}>
                        {order.status}
                      </span>
                    </div>
                    <p className="text-sm text-gray-700 mb-1">{order.customer}</p>
                    <p className="text-xs text-gray-400">
                      {order.lines} {order.lines === 1 ? "line" : "lines"} &nbsp;·&nbsp; Released {order.releasedAt} &nbsp;·&nbsp; {order.carrier}
                    </p>
                  </div>

                  {/* Chevron */}
                  <div className="flex items-center pr-3 pl-2 flex-shrink-0">
                    <ChevronRight size={16} className="text-gray-300" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        );
      }

      // ── ORDER DETAIL ──────────────────────────────────────────────────────
      case "orders-detail":
        if (!selectedOrder) return (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-gray-400">
            <ShoppingBag size={36} className="text-gray-200" />
            <p className="text-sm">Select an order from the Inbox</p>
            <button onClick={() => navigate("orders-inbox")} className="text-sm text-blue-500 hover:underline">Go to Inbox</button>
          </div>
        );
        return (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <button onClick={() => navigate("orders-inbox")} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200">
                <ChevronLeft size={16} className="text-gray-600" />
              </button>
              <h2 className="text-gray-900">{selectedOrder.orderNumber}</h2>
              <StatusBadge status={selectedOrder.status} />
              <span className="ml-1 text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">Read-only</span>
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
              {[
                { label: "Customer", value: selectedOrder.customer },
                { label: "Channel", value: selectedOrder.channel },
                { label: "Value", value: `฿${selectedOrder.value.toLocaleString()}` },
                { label: "Carrier", value: selectedOrder.carrier },
                { label: "Wave", value: selectedOrder.wave || "—" },
                { label: "Released", value: selectedOrder.releasedAt },
              ].reduce<{ label: string; value: string }[][]>((rows, item, i) => {
                if (i % 2 === 0) rows.push([item]);
                else rows[rows.length - 1].push(item);
                return rows;
              }, []).map((row, ri, arr) => (
                <div key={ri} className={`grid grid-cols-2 ${ri < arr.length - 1 ? "border-b border-gray-100" : ""}`}>
                  {row.map(({ label, value }, ci) => (
                    <div key={label} className={`p-3 ${ci === 0 && row.length > 1 ? "border-r border-gray-100" : ""}`}>
                      <p className="text-xs text-gray-400">{label}</p>
                      <p className="text-sm font-medium text-gray-900 mt-0.5">{value}</p>
                    </div>
                  ))}
                </div>
              ))}
            </div>


            {/* Shipping address */}
            {selectedOrder.address && (
              <div className="bg-white rounded-xl p-4 border border-gray-100">
                <p className="text-xs text-gray-400 mb-1">Shipping Address</p>
                <p className="text-sm text-gray-900 leading-relaxed">{selectedOrder.address}</p>
              </div>
            )}
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <p className="font-medium text-gray-900 text-sm mb-3">
                Line Items ({orderDetailLines ? orderDetailLines.length : selectedOrder.lines})
              </p>
              {orderDetailLoading ? (
                Array.from({ length: Math.max(1, selectedOrder.lines) }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3 py-2.5 border-b border-gray-50 last:border-0">
                    <div className="w-8 h-10 rounded-md bg-gray-100 animate-pulse flex-shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3.5 w-40 rounded bg-gray-100 animate-pulse" />
                      <div className="h-3 w-28 rounded bg-gray-100 animate-pulse" />
                    </div>
                  </div>
                ))
              ) : orderDetailLines && orderDetailLines.length > 0 ? (
                orderDetailLines.map((line, i) => (
                  <div key={line.line_id ?? line.order_line_id ?? i} className="flex items-center gap-3 py-2.5 border-b border-gray-50 last:border-0">
                    <div className="w-8 h-10 rounded-md bg-blue-100 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-900 truncate">{line.title ?? line.name ?? "—"}</p>
                      <p className="text-xs text-gray-400 font-mono">
                        {line.isbn ?? line.isbn13 ?? "—"} · Qty {line.qty ?? 1}
                        {line.unit_price != null ? ` · ฿${Number(line.unit_price).toLocaleString()}` : ""}
                      </p>
                    </div>
                    <StatusBadge status={selectedOrder.status} />
                  </div>
                ))
              ) : (
                <p className="text-sm text-gray-400 py-3 text-center">No line items returned.</p>
              )}
            </div>
          </div>
        );

      // ── WAVE BUILDER ─────────────────────────────────────────────────────
      case "waves-builder": {
        const releasedOrders = orders.filter((o) => o.status === "released");
        if (releasedOrders.length === 0) {
          return (
            <>
            <div className="space-y-4">
              <h2 className="text-gray-900">Wave Builder</h2>
              <div className="bg-white rounded-2xl border border-gray-100 p-10 flex flex-col items-center gap-3 text-center">
                <div className="w-12 h-12 rounded-full bg-emerald-50 flex items-center justify-center">
                  <CheckCircle2 size={22} className="text-emerald-500" />
                </div>
                <p className="font-medium text-gray-700">All orders are in progress</p>
                <p className="text-sm text-gray-400">No released orders waiting for wave assignment.</p>
                <button onClick={() => navigate("waves-board")} className="mt-2 px-4 py-2 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors flex items-center gap-2">
                  <Activity size={14} /> View Wave Board
                </button>
              </div>
            </div>
            {/* ── Approved modal ── */}
            <AnimatePresence>
              {showApprovedModal && (
                <>
                  <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowApprovedModal(false)} />
                  <motion.div className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-5 max-w-sm mx-auto" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0"><CheckCircle2 size={18} className="text-emerald-600" /></div>
                        <div>
                          <p className="font-semibold text-gray-900">Wave Approved</p>
                          <p className="text-xs text-gray-400 mt-0.5">{generatedWaveId} · {generatedTours.length} tours generated</p>
                        </div>
                      </div>
                      <button onClick={() => setShowApprovedModal(false)}><X size={18} className="text-gray-400" /></button>
                    </div>
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Assigned Tours</p>
                      {generatedTours.map((t) => (
                        <div key={t.id} className="flex items-center gap-3 bg-gray-50 rounded-xl px-4 py-3">
                          <div className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-gray-900 font-mono">{t.id}</p>
                            <p className="text-xs text-gray-500 truncate">{t.picker} · {t.stops} stops</p>
                          </div>
                          <span className="text-xs px-2 py-0.5 rounded-full bg-gray-200 text-gray-500 flex-shrink-0">Queued</span>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-gray-400 text-center">Routed via <span className="font-medium text-gray-600">{generatedTours[0]?.strategy}</span></p>
                    <button onClick={() => { setShowApprovedModal(false); navigate("waves-detail"); }} className="w-full py-3 rounded-xl bg-gray-900 text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-gray-800 transition-colors">
                      <Eye size={15} /> View Wave Detail
                    </button>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
            </>
          );
        }
        return (
          <>
          <div className="space-y-4">
            <h2 className="text-gray-900">Wave Builder</h2>
            <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <p className="font-medium text-gray-900 text-sm">Candidate Orders ({releasedOrders.length})</p>
                <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">Grouped by carrier cut-off</span>
              </div>
              {candidatesError && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-center gap-2">
                  <AlertTriangle size={14} className="text-amber-500 flex-shrink-0" />
                  <p className="text-xs text-amber-800">{candidatesError}</p>
                </div>
              )}
              {candidates && candidates.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  {candidates.map((g, i) => (
                    <div key={g.carrier_id != null ? String(g.carrier_id) : i} className="bg-gray-50 rounded-xl p-3">
                      <p className="text-sm font-semibold text-gray-900 truncate">{g.carrier_name ?? `Carrier ${g.carrier_id ?? i + 1}`}</p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {Number(g.order_count ?? (g.orders?.length ?? 0))} orders
                        {g.cutoff ? ` · cut-off ${g.cutoff}` : ""}
                        {g.tours_required != null ? ` · ${Number(g.tours_required)} tours` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3">
                {[
                  {
                    label: "Tours Required",
                    value: candidates && candidates.length
                      ? String(candidates.reduce((n, g) => n + Number(g.tours_required ?? 0), 0) || candidates.length)
                      : candidatesLoading ? "…" : "2",
                  },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-gray-50 rounded-xl p-3 text-center">
                    <p className="font-semibold text-gray-900">{value}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{label}</p>
                  </div>
                ))}
              </div>

              <div className="divide-y divide-gray-50">
                {releasedOrders.map((o) => (
                  <div key={o.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="text-sm font-medium text-gray-900">{o.orderNumber}</p>
                      <p className="text-xs text-gray-400">{o.customer} · {o.carrier}</p>
                    </div>
                    <span className="text-xs text-gray-500">{o.lines} lines</span>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => handleApproveWave("W002", releasedOrders.length)}
                  className="flex-1 py-3 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors"
                >
                  Approve Wave
                </button>
                <button
                  onClick={() => setShowRejectConfirm(true)}
                  className="flex-1 py-3 rounded-xl border border-red-200 text-red-600 text-sm font-medium hover:bg-red-50 transition-colors"
                >
                  Reject
                </button>
              </div>
            </div>
          </div>

          {/* ── Approved modal ── */}

          <AnimatePresence>
            {showApprovedModal && (
              <>
                <motion.div
                  className="fixed inset-0 z-40 bg-black/40"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  onClick={() => setShowApprovedModal(false)}
                />
                <motion.div
                  className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-5 max-w-sm mx-auto"
                  initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                >
                  {/* Header */}
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0">
                        <CheckCircle2 size={18} className="text-emerald-600" />
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">Wave Approved</p>
                        <p className="text-xs text-gray-400 mt-0.5">{generatedWaveId} · {generatedTours.length} tours generated</p>
                      </div>
                    </div>
                    <button onClick={() => setShowApprovedModal(false)} className="text-gray-400 hover:text-gray-600">
                      <X size={18} />
                    </button>
                  </div>

                  {/* Tour list */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Assigned Tours</p>
                    {generatedTours.map((t) => (
                      <div key={t.id} className="flex items-center gap-3 bg-gray-50 rounded-xl px-4 py-3">
                        <div className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-gray-900 font-mono">{t.id}</p>
                          <p className="text-xs text-gray-500 truncate">{t.picker} · {t.stops} stops</p>
                        </div>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-gray-200 text-gray-500 flex-shrink-0">Queued</span>
                      </div>
                    ))}
                  </div>

                  {/* Strategy note */}
                  <p className="text-xs text-gray-400 text-center">
                    Routed via <span className="font-medium text-gray-600">{generatedTours[0]?.strategy}</span>
                  </p>

                  {/* CTA */}
                  <button
                    onClick={() => { setShowApprovedModal(false); navigate("waves-detail"); }}
                    className="w-full py-3 rounded-xl bg-gray-900 text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-gray-800 transition-colors"
                  >
                    <Eye size={15} /> View Wave Detail
                  </button>
                </motion.div>
              </>
            )}
          </AnimatePresence>

          {/* ── Reject confirm modal ── */}
          <AnimatePresence>
            {showRejectConfirm && (
              <>
                <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowRejectConfirm(false)} />
                <motion.div
                  className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-4 max-w-sm mx-auto"
                  initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                        <AlertTriangle size={18} className="text-red-500" />
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">Reject Wave?</p>
                        <p className="text-xs text-gray-400 mt-0.5">All candidate orders will return to the released queue.</p>
                      </div>
                    </div>
                    <button onClick={() => setShowRejectConfirm(false)}><X size={18} className="text-gray-400" /></button>
                  </div>
                  <p className="text-sm text-gray-600 bg-gray-50 rounded-xl px-4 py-3">
                    This will discard the proposed tour plan and release all {releasedOrders.length} candidate orders back for the next wave window.
                  </p>
                  <div className="flex gap-2">
                    <button onClick={() => setShowRejectConfirm(false)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50 transition-colors">
                      Cancel
                    </button>
                    <button onClick={handleRejectWave} className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition-colors">
                      Confirm Reject
                    </button>
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>

          {/* ── Reject done modal ── */}
          <AnimatePresence>
            {showRejectDone && (
              <>
                <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowRejectDone(false)} />
                <motion.div
                  className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-4 max-w-sm mx-auto"
                  initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                >
                  <div className="flex flex-col items-center gap-3 py-2 text-center">
                    <div className="w-12 h-12 rounded-full bg-amber-100 flex items-center justify-center">
                      <RotateCcw size={20} className="text-amber-600" />
                    </div>
                    <p className="font-semibold text-gray-900">Wave Rejected</p>
                    <p className="text-sm text-gray-500">Orders have been returned to the released queue and are ready for the next wave window.</p>
                  </div>
                  <button onClick={() => setShowRejectDone(false)} className="w-full py-3 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors">
                    Got it
                  </button>
                </motion.div>
              </>
            )}
          </AnimatePresence>
          </>
        );
      }

      // ── WAVE BOARD ───────────────────────────────────────────────────────
      case "waves-board": {
        const columns: WaveCard["column"][] = ["Building", "Picking", "Packing", "Complete"];
        const COLUMN_CHIP_COLOR: Record<string, string> = {
          Building: "bg-gray-100 text-gray-600",
          Picking: "bg-blue-100 text-blue-700",
          Packing: "bg-violet-100 text-violet-700",
          Complete: "bg-emerald-100 text-emerald-700",
        };
        const filteredWaves = waves
          .filter((w) => boardColumnFilter === "all" || w.column === boardColumnFilter)
          .filter((w) => {
            const q = boardSearchQuery.toLowerCase();
            return !q || w.waveNumber.toLowerCase().includes(q) || w.pickers.some((p) => p.toLowerCase().includes(q));
          });
        const WaveCard_ = ({ wave }: { wave: WaveCard }) => (
          <div
            className={`rounded-2xl border-2 p-4 bg-white cursor-pointer hover:shadow-sm transition-shadow ${
              wave.slaRisk === "high" ? "border-red-200" :
              wave.slaRisk === "medium" ? "border-amber-200" : "border-gray-100"
            }`}
            onClick={() => { setSelectedWave(wave); setDetailBackTo("waves-board"); navigate("waves-detail"); }}
          >
            <div className="flex items-start justify-between mb-2">
              <div>
                <p className="font-semibold text-gray-900 text-sm">{wave.waveNumber}</p>
                <p className="text-xs text-gray-400 mt-0.5">{wave.orderCount} orders · {wave.lineCount} lines</p>
              </div>
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0 ${COLUMN_CHIP_COLOR[wave.column] ?? "bg-gray-100 text-gray-500"}`}>{wave.column}</span>
            </div>
            {wave.slaRisk !== "low" && (
              <div className="flex items-center gap-1 mb-2">
                <AlertTriangle size={11} className={wave.slaRisk === "high" ? "text-red-400" : "text-amber-400"} />
                <span className={`text-xs ${wave.slaRisk === "high" ? "text-red-500" : "text-amber-500"}`}>SLA {wave.slaRisk}</span>
              </div>
            )}
            <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all ${
                wave.slaRisk === "high" ? "bg-red-400" :
                wave.column === "Complete" ? "bg-emerald-400" :
                wave.slaRisk === "medium" ? "bg-amber-400" : "bg-blue-400"
              }`} style={{ width: `${wave.progress}%` }} />
            </div>
            <p className="text-xs text-gray-400 mt-1.5">{wave.progress}% · {wave.pickers.join(", ")}</p>
          </div>
        );
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-gray-900">Wave Board</h2>
              <div className="flex items-center gap-3">
                {wavesError ? (
                  <span className="flex items-center gap-1.5 text-xs text-amber-600">
                    <AlertTriangle size={12} /> {wavesError}
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-xs text-emerald-600">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    {wavesLoading ? "Loading…" : "Live"}
                  </span>
                )}
                <button
                  onClick={loadWaveBoard}
                  disabled={wavesLoading}
                  title="Refresh board"
                  className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 disabled:opacity-50"
                >
                  <RefreshCw size={14} className={wavesLoading ? "animate-spin" : ""} />
                </button>
              </div>
            </div>

            {/* Search */}
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={boardSearchQuery}
                onChange={(e) => setBoardSearchQuery(e.target.value)}
                placeholder="Search wave #, picker…"
                className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-white border border-gray-200 text-sm text-gray-900 outline-none focus:border-gray-400"
              />
            </div>

            {/* Column chips */}
            <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
              {[{ key: "all", label: "All", count: waves.length }, ...columns.map((c) => ({ key: c, label: c, count: waves.filter((w) => w.column === c).length }))].map(({ key, label, count }) => (
                <button
                  key={key}
                  onClick={() => setBoardColumnFilter(key)}
                  className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                    boardColumnFilter === key ? "bg-gray-900 text-white" : "bg-white border border-gray-200 text-gray-500 hover:border-gray-400 hover:text-gray-700"
                  }`}
                >
                  {label}
                  <span className={`text-xs px-1.5 py-0.5 rounded-full ${boardColumnFilter === key ? "bg-white/20 text-white" : "bg-gray-100 text-gray-500"}`}>{count}</span>
                </button>
              ))}
            </div>

            {/* Wave list */}
            <div className="space-y-2">
              {filteredWaves.length === 0 ? (
                <div className="bg-white rounded-2xl border border-gray-100 py-12 text-center text-gray-400 text-sm">
                  No waves in {boardColumnFilter}
                </div>
              ) : filteredWaves.map((wave) => <WaveCard_ key={wave.id} wave={wave} />)}
            </div>
          </div>
        );
      }

      // ── WAVE DETAIL ───────────────────────────────────────────────────────
      case "waves-detail": {
        const fromBuilder = detailBackTo === "waves-builder";
        const wave = selectedWave ?? waves[0];
        const waveId = fromBuilder ? generatedWaveId : (wave?.waveNumber ?? "W-0517-01");

        const boardTourList = [
          { id: "TOUR-001", picker: "picker1 (Somsak)", stops: 6, status: "In Progress" as const, progress: 67, strategy: "S-shape (left-first)" },
          { id: "TOUR-002", picker: "picker2 (Noi)", stops: 4, status: "Pending" as const, progress: 0, strategy: "S-shape (left-first)" },
        ];
        const displayTours = fromBuilder
          ? generatedTours.map((t) => ({ id: t.id, picker: t.picker, stops: t.stops, status: t.status, progress: 0, strategy: t.strategy }))
          : boardTourList;

        const orderList = orders.filter((o) => o.status === "picking" || o.status === "released").slice(0, 5);
        const strategy = displayTours[0]?.strategy ?? "S-shape (left-first)";

        const availablePickers = [
          { id: "picker1", name: "picker1 (Somsak)" },
          { id: "picker2", name: "picker2 (Noi)" },
          { id: "picker3", name: "picker3 (Dam)" },
        ];

        // ── SETUP SUB-PAGE ──────────────────────────────────────────────────
        if (waveSetupView === "setup") {
          return (
            <>
            <div className="space-y-4">
              {/* Header */}
              <div className="flex items-center gap-3">
                <button onClick={() => setWaveSetupView("main")} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200">
                  <ChevronLeft size={16} />
                </button>
                <div>
                  <h2 className="text-gray-900">Wave Setup</h2>
                  <p className="text-xs text-gray-400">{waveId} · adjust tour configuration</p>
                </div>
              </div>

              {/* ① Split Across Pickers */}
              <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-violet-50 flex items-center justify-center flex-shrink-0">
                    <Users size={16} className="text-violet-600" />
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900 text-sm">Split Across Pickers</p>
                    <p className="text-xs text-gray-400 mt-0.5">Divide this wave into parallel tours and assign to multiple pickers.</p>
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-xs text-gray-500">Number of pickers</label>
                  <div className="flex gap-2">
                    {[2, 3, 4].map((n) => (
                      <button key={n} onClick={() => setSplitCount(n)}
                        className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition-colors ${splitCount === n ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>
                        {n}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-gray-400">{displayTours.length} current tour{displayTours.length > 1 ? "s" : ""} → split into {splitCount} parallel tours</p>
                </div>
                <button onClick={() => setShowSplitConfirm(true)}
                  className="w-full py-2.5 rounded-xl bg-violet-600 text-white text-sm font-medium hover:bg-violet-700 transition-colors flex items-center justify-center gap-2">
                  <Users size={14} /> Split Across Pickers
                </button>
              </div>

              {/* ② Re-route */}
              <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center flex-shrink-0">
                    <RotateCcw size={16} className="text-blue-600" />
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900 text-sm">Re-route Tours</p>
                    <p className="text-xs text-gray-400 mt-0.5">Regenerate tour stop order using the active routing strategy. Order assignments are unchanged.</p>
                  </div>
                </div>
                <div className="bg-gray-50 rounded-xl px-4 py-3 space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-400">Active strategy</span>
                    <span className="font-medium text-gray-700">{strategy}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-400">Tours affected</span>
                    <span className="font-medium text-gray-700">{displayTours.filter((t) => t.progress === 0).length} (unpicked only)</span>
                  </div>
                </div>
                <button onClick={() => setShowRerouteConfirm(true)}
                  className="w-full py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors flex items-center justify-center gap-2">
                  <RotateCcw size={14} /> Re-route Tours
                </button>
              </div>

              {/* ③ Reassign Tour */}
              <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 flex items-center justify-center flex-shrink-0">
                    <Users size={16} className="text-amber-600" />
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900 text-sm">Reassign Tour</p>
                    <p className="text-xs text-gray-400 mt-0.5">Move a single tour from its current picker to another available picker in the same zone.</p>
                  </div>
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="text-xs text-gray-500 mb-1.5 block">Tour to reassign</label>
                    <MobileSelect
                      value={reassignFromTour}
                      onChange={setReassignFromTour}
                      placeholder="Select tour…"
                      title="Tour to reassign"
                      className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 outline-none focus:border-gray-400"
                      options={displayTours.map((t) => ({ value: t.id, label: `${t.id} — ${t.picker}` }))}
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-500 mb-1.5 block">Assign to picker</label>
                    <MobileSelect
                      value={reassignToPicker}
                      onChange={setReassignToPicker}
                      placeholder="Select picker…"
                      title="Assign to picker"
                      className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 outline-none focus:border-gray-400"
                      options={availablePickers
                        .filter((p) => !displayTours.find((t) => t.id === reassignFromTour && t.picker.startsWith(p.id)))
                        .map((p) => ({ value: p.id, label: p.name }))}
                    />
                  </div>
                </div>
                <button
                  onClick={() => { if (reassignFromTour && reassignToPicker) setShowReassignConfirm(true); }}
                  disabled={!reassignFromTour || !reassignToPicker}
                  className="w-full py-2.5 rounded-xl bg-amber-500 text-white text-sm font-medium hover:bg-amber-600 transition-colors flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed">
                  <Users size={14} /> Reassign Tour
                </button>
              </div>
            </div>

            {/* Split confirm modal */}
            <AnimatePresence>
              {showSplitConfirm && (
                <>
                  <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowSplitConfirm(false)} />
                  <motion.div className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-4 max-w-sm mx-auto"
                    initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-full bg-violet-100 flex items-center justify-center flex-shrink-0"><Users size={16} className="text-violet-600" /></div>
                      <div>
                        <p className="font-semibold text-gray-900">Confirm Split</p>
                        <p className="text-xs text-gray-400 mt-0.5">{waveId} will be split into {splitCount} parallel tours.</p>
                      </div>
                      <button onClick={() => setShowSplitConfirm(false)} className="ml-auto"><X size={16} className="text-gray-400" /></button>
                    </div>
                    <div className="bg-violet-50 rounded-xl px-4 py-3 space-y-2">
                      <p className="text-xs font-medium text-violet-700">Pickers to be notified</p>
                      {availablePickers.slice(0, splitCount).map((p) => (
                        <div key={p.id} className="flex items-center gap-2 text-xs text-violet-600">
                          <div className="w-1.5 h-1.5 rounded-full bg-violet-400" />
                          {p.name} — tour reassignment alert
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-gray-400">Stops will be redistributed evenly. In-progress stops are not affected.</p>
                    <div className="flex gap-2">
                      <button onClick={() => setShowSplitConfirm(false)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50">Cancel</button>
                      <button onClick={() => { setShowSplitConfirm(false); setWaveSetupView("main"); showToast(`Wave split into ${splitCount} tours · ${splitCount} pickers notified`); }}
                        className="flex-1 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-medium hover:bg-violet-700 transition-colors">
                        Confirm Split
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>

            {/* Re-route confirm modal */}
            <AnimatePresence>
              {showRerouteConfirm && (
                <>
                  <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowRerouteConfirm(false)} />
                  <motion.div className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-4 max-w-sm mx-auto"
                    initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0"><RotateCcw size={16} className="text-blue-600" /></div>
                      <div>
                        <p className="font-semibold text-gray-900">Confirm Re-route</p>
                        <p className="text-xs text-gray-400 mt-0.5">Stop order will be regenerated. Order assignments unchanged.</p>
                      </div>
                      <button onClick={() => setShowRerouteConfirm(false)} className="ml-auto"><X size={16} className="text-gray-400" /></button>
                    </div>
                    <div className="bg-blue-50 rounded-xl px-4 py-3 space-y-1.5 text-xs">
                      <div className="flex justify-between"><span className="text-gray-500">Strategy</span><span className="font-medium text-blue-700">{strategy}</span></div>
                      <div className="flex justify-between"><span className="text-gray-500">Tours re-routed</span><span className="font-medium text-blue-700">{displayTours.filter((t) => t.progress === 0).length}</span></div>
                      <div className="flex justify-between"><span className="text-gray-500">In-progress tours</span><span className="text-gray-400">skipped (already picking)</span></div>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => setShowRerouteConfirm(false)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50">Cancel</button>
                      <button onClick={() => { setShowRerouteConfirm(false); setWaveSetupView("main"); showToast("Tours re-routed · stop order updated"); }}
                        className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors">
                        Confirm Re-route
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>

            {/* Reassign confirm modal */}
            <AnimatePresence>
              {showReassignConfirm && (
                <>
                  <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowReassignConfirm(false)} />
                  <motion.div className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-4 max-w-sm mx-auto"
                    initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0"><Users size={16} className="text-amber-600" /></div>
                      <div>
                        <p className="font-semibold text-gray-900">Confirm Reassign</p>
                        <p className="text-xs text-gray-400 mt-0.5">The tour will be moved to the new picker immediately.</p>
                      </div>
                      <button onClick={() => setShowReassignConfirm(false)} className="ml-auto"><X size={16} className="text-gray-400" /></button>
                    </div>
                    <div className="bg-amber-50 rounded-xl px-4 py-3 space-y-2 text-xs">
                      <div className="flex justify-between"><span className="text-gray-500">Tour</span><span className="font-mono font-medium text-gray-800">{reassignFromTour}</span></div>
                      <div className="flex justify-between"><span className="text-gray-500">Current picker</span><span className="text-gray-700">{displayTours.find((t) => t.id === reassignFromTour)?.picker ?? "—"}</span></div>
                      <div className="flex justify-between"><span className="text-gray-500">New picker</span><span className="font-medium text-amber-700">{availablePickers.find((p) => p.id === reassignToPicker)?.name ?? "—"}</span></div>
                    </div>
                    <p className="text-xs text-gray-400">The new picker will receive an in-app notification with the updated tour.</p>
                    <div className="flex gap-2">
                      <button onClick={() => setShowReassignConfirm(false)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50">Cancel</button>
                      <button onClick={() => { setShowReassignConfirm(false); setReassignFromTour(""); setReassignToPicker(""); setWaveSetupView("main"); showToast(`${reassignFromTour} reassigned to ${availablePickers.find((p) => p.id === reassignToPicker)?.name ?? reassignToPicker}`); }}
                        className="flex-1 py-2.5 rounded-xl bg-amber-500 text-white text-sm font-medium hover:bg-amber-600 transition-colors">
                        Confirm Reassign
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
            </>
          );
        }

        // ── MAIN WAVE DETAIL VIEW ───────────────────────────────────────────
        return (
          <div className="space-y-4">
            {/* Header */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate(fromBuilder ? "waves-builder" : "waves-board")}
                className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200"
              >
                <ChevronLeft size={16} />
              </button>
              <div>
                <h2 className="text-gray-900">{waveId}</h2>
                <p className="text-xs text-gray-400">Flash Express · Cut-off 16:00</p>
              </div>
              <span className={`ml-auto text-xs px-2 py-0.5 rounded-full ${fromBuilder ? "bg-emerald-100 text-emerald-700" : "bg-blue-100 text-blue-700"}`}>
                {fromBuilder ? "Just Approved" : "Picking"}
              </span>
            </div>

            {/* Summary tiles */}
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: "Orders", value: fromBuilder ? orders.filter((o) => o.status === "released").length : (wave?.orderCount ?? 14) },
                { label: "Tours", value: displayTours.length },
              ].map(({ label, value }) => (
                <div key={label} className="bg-white rounded-xl p-3 border border-gray-100 text-center">
                  <p className="font-semibold text-gray-900">{value}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{label}</p>
                </div>
              ))}
            </div>

            {/* Setup button — only when wave is Building (released) or Picking (picked) */}
            {(wave?.column === "Building" || wave?.column === "Picking") && (
            <button
              disabled
              className="w-full py-2.5 rounded-xl border border-gray-100 text-gray-300 text-sm font-medium cursor-not-allowed flex items-center justify-center gap-2"
            >
              <Filter size={14} /> Wave Setup
              <span className="text-xs bg-gray-100 text-gray-400 px-1.5 py-0.5 rounded-full">Coming Soon</span>
            </button>
            )}

            {/* Tabs */}
            <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
              <div className="flex border-b border-gray-100">
                {(["orders", "tours", "routing"] as const).map((tab) => (
                  <button key={tab} onClick={() => setWaveDetailTab(tab)}
                    className={`flex-1 py-2.5 text-sm font-medium capitalize transition-colors ${
                      waveDetailTab === tab ? "border-b-2 border-gray-900 text-gray-900" : "text-gray-400 hover:text-gray-600"
                    }`}>
                    {tab === "orders" ? "Orders" : tab === "tours" ? `Tours (${displayTours.length})` : "Routing"}
                  </button>
                ))}
              </div>
              <div className="p-4">
                {waveDetailTab === "orders" && (
                  <div className="space-y-2">
                    {orderList.map((o) => (
                      <div key={o.id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                        <div>
                          <p className="text-sm font-medium text-gray-900">{o.orderNumber}</p>
                          <p className="text-xs text-gray-400">{o.customer} · {o.lines} lines</p>
                        </div>
                        <StatusBadge status={o.status} />
                      </div>
                    ))}
                  </div>
                )}
                {waveDetailTab === "tours" && (
                  <div className="space-y-3">
                    {displayTours.map((t) => (
                      <div key={t.id} className="border border-gray-100 rounded-xl p-4 space-y-3">
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-sm font-semibold text-gray-900 font-mono">{t.id}</p>
                            <p className="text-xs text-gray-500 mt-0.5">{t.picker}</p>
                          </div>
                          <span className={`text-xs px-2 py-0.5 rounded-full ${t.status === "In Progress" ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-500"}`}>
                            {t.status}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                          {[{ label: "Stops", value: t.stops }].map(({ label, value }) => (
                            <div key={label} className="bg-gray-50 rounded-lg px-3 py-2 text-center">
                              <p className="text-sm font-semibold text-gray-900">{value}</p>
                              <p className="text-xs text-gray-400">{label}</p>
                            </div>
                          ))}
                        </div>
                        {t.progress > 0 && (
                          <>
                            <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                              <div className="h-full bg-blue-400 rounded-full" style={{ width: `${t.progress}%` }} />
                            </div>
                            <p className="text-xs text-gray-400">{t.progress}% complete</p>
                          </>
                        )}
                        {t.progress === 0 && (
                          <div className="flex items-center gap-1.5 text-xs text-amber-600">
                            <Clock size={12} />
                            <span>Queued · waiting for picker to start</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {waveDetailTab === "routing" && (
                  <div className="space-y-2">
                    {[
                      { label: "Algorithm", value: strategy },
                      { label: "Generated", value: fromBuilder ? "Just now" : "09:12 AM" },
                      { label: "Total Stops", value: `${displayTours.reduce((s, t) => s + t.stops, 0)} stops` },
                    ].map(({ label, value }) => (
                      <div key={label} className="flex justify-between py-2 border-b border-gray-50 last:border-0">
                        <span className="text-sm text-gray-400">{label}</span>
                        <span className="text-sm font-medium text-gray-900">{value}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      }

      // ── WAVE WINDOWS ─────────────────────────────────────────────────────
      case "waves-windows":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-gray-900">Wave Windows</h2>
            </div>

            {/* Window list */}
            <div className="space-y-2">
              {waveWindows.map((ww) => (
                <div key={ww.id} className="bg-white rounded-2xl border border-gray-100 px-4 py-3.5 flex items-start gap-3">
                  {/* Left: carrier + day chips */}
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-gray-900">{ww.carrier}</p>
                      <span className="text-xs text-gray-400 tabular-nums">{ww.windowStart} – {ww.windowEnd}</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {ALL_DAYS.map((d) => {
                        const active = ww.days.includes(d);
                        return (
                          <span key={d} className={`px-2 py-0.5 rounded-md text-xs font-medium ${active ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-400"}`}>
                            {d}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                  {/* Right: toggle */}
                  <button
                    onClick={() => {
                      setWaveWindows((prev) => prev.map((w) => w.id === ww.id ? { ...w, active: !w.active } : w));
                      showToast(`${ww.carrier} window ${ww.active ? "deactivated" : "activated"}`);
                    }}
                    className={`w-10 h-5 rounded-full transition-colors relative flex-shrink-0 mt-1 ${ww.active ? "bg-emerald-500" : "bg-gray-200"}`}
                  >
                    <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${ww.active ? "left-5" : "left-0.5"}`} />
                  </button>
                </div>
              ))}
            </div>

            {/* Add window modal */}
            <AnimatePresence>
              {showAddWindow && (
                <>
                  <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowAddWindow(false)} />
                  <motion.div
                    className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-4 max-w-md mx-auto"
                    initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-gray-900">Add Wave Window</p>
                      <button onClick={() => setShowAddWindow(false)}><X size={18} className="text-gray-400" /></button>
                    </div>
                    <div className="space-y-3">
                      <div>
                        <label className="text-xs text-gray-500 mb-1 block">Carrier *</label>
                        <MobileSelect
                          value={newWindow.carrier ?? ""}
                          onChange={(v) => setNewWindow((p) => ({ ...p, carrier: v }))}
                          placeholder="Select carrier…"
                          title="Carrier"
                          className="w-full px-3 py-2.5 rounded-lg border border-gray-200 text-sm text-gray-900 outline-none focus:border-gray-400"
                          options={CARRIERS.map((c) => ({ value: c, label: c }))}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-xs text-gray-500 mb-1 block">Window Start *</label>
                          <input type="time" value={newWindow.windowStart} onChange={(e) => setNewWindow((p) => ({ ...p, windowStart: e.target.value }))}
                            className="w-full px-3 py-2.5 rounded-lg border border-gray-200 text-sm text-gray-900 outline-none focus:border-gray-400" />
                        </div>
                        <div>
                          <label className="text-xs text-gray-500 mb-1 block">Window End *</label>
                          <input type="time" value={newWindow.windowEnd} onChange={(e) => setNewWindow((p) => ({ ...p, windowEnd: e.target.value }))}
                            className="w-full px-3 py-2.5 rounded-lg border border-gray-200 text-sm text-gray-900 outline-none focus:border-gray-400" />
                        </div>
                      </div>
                      <div>
                        <label className="text-xs text-gray-500 mb-1.5 block">Days of Week *</label>
                        <div className="flex flex-wrap gap-1.5">
                          {ALL_DAYS.map((d) => {
                            const sel = newWindow.days?.includes(d);
                            return (
                              <button
                                key={d}
                                onClick={() => setNewWindow((p) => ({ ...p, days: sel ? p.days?.filter((x) => x !== d) : [...(p.days ?? []), d] }))}
                                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${sel ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
                              >
                                {d}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      {windowError && <p className="text-xs text-red-500 bg-red-50 px-3 py-2 rounded-lg">{windowError}</p>}
                    </div>
                    <button
                      onClick={() => {
                        if (!newWindow.carrier || !newWindow.windowStart || !newWindow.windowEnd || !newWindow.days?.length) {
                          setWindowError("All fields are required"); return;
                        }
                        const overlap = waveWindows.find(
                          (w) => w.carrier === newWindow.carrier &&
                            newWindow.days?.some((d) => w.days.includes(d)) &&
                            newWindow.windowStart! < w.windowEnd &&
                            newWindow.windowEnd! > w.windowStart
                        );
                        if (overlap) { setWindowError("Window overlaps with existing window"); return; }
                        const id = `WW${String(waveWindows.length + 1).padStart(3, "0")}`;
                        setWaveWindows((prev) => [...prev, { ...(newWindow as WaveWindow), id }]);
                        setShowAddWindow(false);
                        showToast("Wave window saved · applies from tomorrow");
                      }}
                      className="w-full py-3 rounded-xl bg-gray-900 text-white text-sm font-medium flex items-center justify-center gap-2"
                    >
                      <Save size={15} /> Save Wave Window
                    </button>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        );

      // ── ROUTING STRATEGY ─────────────────────────────────────────────────
      case "waves-routing":
        return (
          <div className="space-y-4">
            <h2 className="text-gray-900">Routing Strategy</h2>

            {/* Strategy radio */}
            <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
              <p className="text-sm font-medium text-gray-700 mb-1">Active Algorithm</p>
              {([
                { id: "s-shape" as const, label: "S-shape", desc: "Simple serpentine aisle traversal — fast, predictable", comingSoon: false },
                { id: "aco" as const, label: "ACO (Ant Colony)", desc: "Probabilistic optimisation — better for large warehouses", comingSoon: true },
                { id: "tsp" as const, label: "TSP (Nearest Neighbour)", desc: "Greedy shortest-path — low overhead, good accuracy", comingSoon: true },
              ]).map(({ id, label, desc, comingSoon }) => (
                <div key={id} className={`flex items-start gap-3 p-3 rounded-xl border-2 transition-colors ${comingSoon ? "border-gray-100 opacity-50 cursor-not-allowed" : routingStrategy === id ? "border-gray-900 bg-gray-50 cursor-pointer" : "border-gray-100 hover:border-gray-200 cursor-pointer"}`}
                  onClick={() => { if (!comingSoon) setRoutingStrategy(id); }}>
                  <input type="radio" name="routing" value={id} checked={routingStrategy === id} disabled={comingSoon} onChange={() => { if (!comingSoon) setRoutingStrategy(id); }} className="mt-0.5 accent-gray-900" />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-gray-900">{label}</p>
                      {comingSoon && <span className="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full">Coming Soon</span>}
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5">{desc}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Per-strategy params */}
            <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
              <p className="text-sm font-medium text-gray-700">Parameters</p>
              {routingStrategy === "s-shape" && (
                <div>
                  <label className="text-xs text-gray-500 mb-1.5 block">Aisle Traversal Direction</label>
                  <div className="flex gap-2">
                    {(["left-first", "right-first"] as const).map((d) => (
                      <button key={d} onClick={() => setSShapeDir(d)}
                        className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-colors ${sShapeDir === d ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>
                        {d === "left-first" ? "Left first" : "Right first"}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {routingStrategy === "aco" && (
                <div className="space-y-3">
                  {[
                    { label: "Ants", value: acoAnts, min: 5, max: 100, step: 5, set: setAcoAnts },
                    { label: "Iterations", value: acoIter, min: 10, max: 500, step: 10, set: setAcoIter },
                  ].map(({ label, value, min, max, step, set }) => (
                    <div key={label}>
                      <div className="flex justify-between mb-1">
                        <label className="text-xs text-gray-500">{label}</label>
                        <span className="text-xs font-medium text-gray-900">{value}</span>
                      </div>
                      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))}
                        className="w-full accent-gray-900" />
                    </div>
                  ))}
                  <div>
                    <div className="flex justify-between mb-1">
                      <label className="text-xs text-gray-500">Evaporation rate</label>
                      <span className="text-xs font-medium text-gray-900">{acoEvap.toFixed(2)}</span>
                    </div>
                    <input type="range" min={0.05} max={0.95} step={0.05} value={acoEvap} onChange={(e) => setAcoEvap(Number(e.target.value))}
                      className="w-full accent-gray-900" />
                  </div>
                </div>
              )}
              {routingStrategy === "tsp" && (
                <div>
                  <div className="flex justify-between mb-1">
                    <label className="text-xs text-gray-500">Time budget (seconds)</label>
                    <span className="text-xs font-medium text-gray-900">{tspBudget}s</span>
                  </div>
                  <input type="range" min={5} max={120} step={5} value={tspBudget} onChange={(e) => setTspBudget(Number(e.target.value))}
                    className="w-full accent-gray-900" />
                </div>
              )}
            </div>

            <button
              onClick={() => showToast("Routing strategy saved · applies to next wave")}
              className="w-full py-3 rounded-xl bg-gray-900 text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-gray-800 transition-colors"
            >
              <Save size={15} /> Save Routing Strategy
            </button>
          </div>
        );

      // ── SHORT PICKS ───────────────────────────────────────────────────────
      case "picking-shortpicks": {
        const SP_STATUS_COLOR: Record<string, string> = {
          pending: "bg-amber-100 text-amber-700",
          escalated: "bg-red-100 text-red-700",
          resolved: "bg-emerald-100 text-emerald-700",
        };
        const SP_REASON_COLOR: Record<string, string> = {
          missing: "bg-orange-100 text-orange-700",
          damaged: "bg-red-100 text-red-700",
        };
        const filteredShortPicks = shortPicks
          .filter((sp) => shortPickFilter === "all" || sp.status === shortPickFilter)
          .filter((sp) => {
            const q = shortPickSearch.toLowerCase();
            return !q || sp.title.toLowerCase().includes(q) || sp.tourId.toLowerCase().includes(q) || sp.picker.toLowerCase().includes(q) || sp.isbn.includes(q) || sp.location.toLowerCase().includes(q);
          });
        const pendingCount = shortPicks.filter((sp) => sp.status === "pending").length;
        const escalatedCount = shortPicks.filter((sp) => sp.status === "escalated").length;

        // ── DETAIL SUB-VIEW ────────────────────────────────────────────────
        if (shortPickView === "detail" && selectedShortPick) {
          const sp = selectedShortPick;
          return (
            <>
            <div className="space-y-4">
              {/* Header */}
              <div className="flex items-center gap-3">
                <button onClick={() => { setShortPickView("list"); setSelectedShortPick(null); }} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 flex-shrink-0">
                  <ChevronLeft size={16} />
                </button>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-gray-900">Short Pick · {sp.id}</h2>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0 ${SP_STATUS_COLOR[sp.status]}`}>
                      {sp.status.charAt(0).toUpperCase() + sp.status.slice(1)}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">Reported at {sp.triggeredAt}</p>
                </div>
              </div>

              {/* Stop info — single box */}
              <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                {[
                  { label: "Tour", value: sp.tourId },
                  { label: "Stop", value: `#${sp.stopNumber} of ${sp.totalStops}` },
                  { label: "Picker", value: sp.picker },
                  { label: "Location", value: sp.location },
                  { label: "ISBN", value: sp.isbn },
                  { label: "Title", value: sp.title },
                ].reduce<{ label: string; value: string }[][]>((rows, item, i) => {
                  if (i % 2 === 0) rows.push([item]);
                  else rows[rows.length - 1].push(item);
                  return rows;
                }, []).map((row, ri, arr) => (
                  <div key={ri} className={`grid grid-cols-2 ${ri < arr.length - 1 ? "border-b border-gray-100" : ""}`}>
                    {row.map(({ label, value }, ci) => (
                      <div key={label} className={`p-3 ${ci === 0 && row.length > 1 ? "border-r border-gray-100" : ""}`}>
                        <p className="text-xs text-gray-400">{label}</p>
                        <p className="text-sm font-medium text-gray-900 mt-0.5">{value}</p>
                      </div>
                    ))}
                  </div>
                ))}
              </div>

              {/* Picker report — exception + note */}
              <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
                <p className="text-sm font-semibold text-gray-900">Picker Report</p>
                <div className="flex items-center gap-3">
                  <p className="text-xs text-gray-400 w-20 flex-shrink-0">Exception</p>
                  <span className={`text-xs px-2.5 py-1 rounded-full font-semibold ${SP_REASON_COLOR[sp.reason]}`}>
                    {sp.reason === "missing" ? "Item Missing" : "Item Damaged"}
                  </span>
                </div>
                {sp.note && (
                  <div className="flex items-start gap-3">
                    <p className="text-xs text-gray-400 w-20 flex-shrink-0 pt-0.5">Note</p>
                    <p className="text-sm text-gray-700 leading-relaxed">{sp.note}</p>
                  </div>
                )}
              </div>

              {/* Supervisor resolution */}
              {sp.status !== "resolved" ? (
                <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
                  <p className="text-sm font-semibold text-gray-900">Resolve Short Pick</p>
                  <p className="text-xs text-gray-400">The system will update the affected pick tour stops, pick events, and order lines.</p>
                  <div className="space-y-2">
                    <button onClick={() => { setSpSubstituteIsbn(""); setShowSubstituteModal(true); }}
                      className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl bg-violet-50 border border-violet-100 hover:bg-violet-100 transition-colors text-left">
                      <div className="w-8 h-8 rounded-lg bg-violet-100 flex items-center justify-center flex-shrink-0">
                        <RotateCcw size={15} className="text-violet-600" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-violet-900">Substitute</p>
                        <p className="text-xs text-violet-600 mt-0.5">Replace with an alternative ISBN · re-notify picker</p>
                      </div>
                    </button>
                    <button onClick={() => setShowCancelLineModal(true)}
                      className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl bg-red-50 border border-red-100 hover:bg-red-100 transition-colors text-left">
                      <div className="w-8 h-8 rounded-lg bg-red-100 flex items-center justify-center flex-shrink-0">
                        <X size={15} className="text-red-600" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-red-900">Cancel Line</p>
                        <p className="text-xs text-red-600 mt-0.5">Remove Item from order · notify customer</p>
                      </div>
                    </button>
                    <button onClick={() => { setSpReassignPicker(""); setShowReassignStopModal(true); }}
                      className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl bg-amber-50 border border-amber-100 hover:bg-amber-100 transition-colors text-left">
                      <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center flex-shrink-0">
                        <Users size={15} className="text-amber-600" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-amber-900">Reassign</p>
                        <p className="text-xs text-amber-600 mt-0.5">Transfer stop to another available picker</p>
                      </div>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-4 flex items-center gap-3">
                  <CheckCircle2 size={20} className="text-emerald-500 flex-shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-emerald-900">Resolved</p>
                    <p className="text-xs text-emerald-700 mt-0.5">
                      {sp.resolution === "substitute" ? `Substituted with ISBN ${sp.substituteIsbn}` :
                       sp.resolution === "cancel" ? "Order line cancelled · customer notified" :
                       "Stop reassigned to new picker"}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Substitute modal */}
            <AnimatePresence>
              {showSubstituteModal && (
                <>
                  <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowSubstituteModal(false)} />
                  <motion.div className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-4 max-w-sm mx-auto"
                    initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-violet-100 flex items-center justify-center flex-shrink-0">
                          <RotateCcw size={17} className="text-violet-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">Substitute Item</p>
                          <p className="text-xs text-gray-400 mt-0.5">Stop #{sp.stopNumber} · {sp.tourId}</p>
                        </div>
                      </div>
                      <button onClick={() => setShowSubstituteModal(false)}><X size={18} className="text-gray-400" /></button>
                    </div>
                    <div className="bg-gray-50 rounded-xl px-4 py-3 space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-gray-400">Original ISBN</span>
                        <span className="font-mono text-gray-700">{sp.isbn}</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-gray-400">Title</span>
                        <span className="text-gray-700">{sp.title}</span>
                      </div>
                    </div>
                    <div>
                      <label className="text-xs text-gray-500 mb-1.5 block">Substitute ISBN *</label>
                      <input value={spSubstituteIsbn} onChange={(e) => setSpSubstituteIsbn(e.target.value)}
                        placeholder="Enter substitute ISBN…"
                        className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-mono text-gray-900 outline-none focus:border-violet-400" />
                    </div>
                    <p className="text-xs text-gray-400 bg-violet-50 px-3 py-2.5 rounded-xl">After confirming, the system will update the pick tour stop and re-notify <span className="font-medium text-violet-700">{sp.picker}</span> with the substitute ISBN.</p>
                    <div className="flex gap-2">
                      <button onClick={() => setShowSubstituteModal(false)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50">Cancel</button>
                      <button
                        onClick={() => {
                          if (!spSubstituteIsbn.trim()) return;
                          setShortPicks((prev) => prev.map((s) => s.id === sp.id ? { ...s, status: "resolved" as const, resolution: "substitute" as const, substituteIsbn: spSubstituteIsbn } : s));
                          setSelectedShortPick((prev) => prev ? { ...prev, status: "resolved", resolution: "substitute", substituteIsbn: spSubstituteIsbn } : prev);
                          setShowSubstituteModal(false);
                          showToast(`Picker re-notified · substitute ISBN ${spSubstituteIsbn}`);
                        }}
                        disabled={!spSubstituteIsbn.trim()}
                        className="flex-1 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-medium hover:bg-violet-700 transition-colors disabled:opacity-40">
                        Confirm Substitute
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>

            {/* Cancel Line modal */}
            <AnimatePresence>
              {showCancelLineModal && (
                <>
                  <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowCancelLineModal(false)} />
                  <motion.div className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-4 max-w-sm mx-auto"
                    initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                          <AlertTriangle size={17} className="text-red-500" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">Cancel Order Line</p>
                          <p className="text-xs text-gray-400 mt-0.5">Stop #{sp.stopNumber} · {sp.tourId}</p>
                        </div>
                      </div>
                      <button onClick={() => setShowCancelLineModal(false)}><X size={18} className="text-gray-400" /></button>
                    </div>
                    <div className="bg-red-50 rounded-xl px-4 py-3 space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-gray-500">ISBN</span><span className="font-mono text-gray-700">{sp.isbn}</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-gray-500">Title</span><span className="text-gray-700">{sp.title}</span>
                      </div>
                    </div>
                    <p className="text-xs text-gray-500">This will remove the line item from its order and trigger a partial refund notification to the customer. The pick tour stop will be marked as cancelled.</p>
                    <div className="flex gap-2">
                      <button onClick={() => setShowCancelLineModal(false)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50">Cancel</button>
                      <button
                        onClick={() => {
                          setShortPicks((prev) => prev.map((s) => s.id === sp.id ? { ...s, status: "resolved" as const, resolution: "cancel" as const } : s));
                          setSelectedShortPick((prev) => prev ? { ...prev, status: "resolved", resolution: "cancel" } : prev);
                          setShowCancelLineModal(false);
                          showToast("Order line cancelled · customer notified");
                        }}
                        className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition-colors">
                        Cancel Line
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>

            {/* Reassign Stop modal */}
            <AnimatePresence>
              {showReassignStopModal && (
                <>
                  <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowReassignStopModal(false)} />
                  <motion.div className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-4 max-w-sm mx-auto"
                    initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
                          <Users size={17} className="text-amber-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">Reassign Stop</p>
                          <p className="text-xs text-gray-400 mt-0.5">Stop #{sp.stopNumber} from {sp.picker}</p>
                        </div>
                      </div>
                      <button onClick={() => setShowReassignStopModal(false)}><X size={18} className="text-gray-400" /></button>
                    </div>
                    <div>
                      <label className="text-xs text-gray-500 mb-1.5 block">Assign to picker</label>
                      <MobileSelect
                        value={spReassignPicker}
                        onChange={setSpReassignPicker}
                        placeholder="Select picker…"
                        title="Assign to picker"
                        className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 outline-none focus:border-amber-400"
                        options={["picker1 (Somsak)", "picker2 (Noi)", "picker3 (Dam)"]
                          .filter((p) => p !== sp.picker)
                          .map((p) => ({ value: p, label: p }))}
                      />
                    </div>
                    <p className="text-xs text-gray-400 bg-amber-50 px-3 py-2.5 rounded-xl">The stop will be removed from {sp.picker}&apos;s tour and added to the selected picker&apos;s active tour in the same zone.</p>
                    <div className="flex gap-2">
                      <button onClick={() => setShowReassignStopModal(false)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50">Cancel</button>
                      <button
                        onClick={() => {
                          if (!spReassignPicker) return;
                          setShortPicks((prev) => prev.map((s) => s.id === sp.id ? { ...s, status: "resolved" as const, resolution: "reassign" as const } : s));
                          setSelectedShortPick((prev) => prev ? { ...prev, status: "resolved", resolution: "reassign" } : prev);
                          setShowReassignStopModal(false);
                          showToast(`Stop #${sp.stopNumber} reassigned to ${spReassignPicker}`);
                        }}
                        disabled={!spReassignPicker}
                        className="flex-1 py-2.5 rounded-xl bg-amber-500 text-white text-sm font-medium hover:bg-amber-600 transition-colors disabled:opacity-40">
                        Confirm Reassign
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
            </>
          );
        }

        // ── LIST VIEW ────────────────────────────────────────────────────────
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-gray-900">Short Picks</h2>
                {pendingCount > 0 && <p className="text-xs text-gray-400 mt-0.5">{pendingCount} unresolved · needs action</p>}
              </div>
              <span className="flex items-center gap-1.5 text-xs text-emerald-600">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </span>
            </div>

            {/* Escalated banner */}
            {escalatedCount > 0 && (
              <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3 flex items-center gap-3">
                <AlertTriangle size={15} className="text-red-500 flex-shrink-0" />
                <p className="text-sm text-red-700 font-medium">{escalatedCount} escalated — supervisor action required</p>
              </div>
            )}

            {/* Search */}
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={shortPickSearch}
                onChange={(e) => setShortPickSearch(e.target.value)}
                placeholder="Search tour, picker, title, ISBN…"
                className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-white border border-gray-200 text-sm text-gray-900 outline-none focus:border-gray-400"
              />
            </div>

            {/* Filter chips */}
            <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
              {[
                { key: "all", label: "All", count: shortPicks.length },
                { key: "pending", label: "Pending", count: pendingCount },
                { key: "escalated", label: "Escalated", count: escalatedCount },
                { key: "resolved", label: "Resolved", count: shortPicks.filter((s) => s.status === "resolved").length },
              ].map(({ key, label, count }) => (
                <button key={key} onClick={() => setShortPickFilter(key)}
                  className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                    shortPickFilter === key ? "bg-gray-900 text-white" : "bg-white border border-gray-200 text-gray-500 hover:border-gray-400 hover:text-gray-700"
                  }`}>
                  {label}
                  <span className={`text-xs px-1.5 py-0.5 rounded-full ${shortPickFilter === key ? "bg-white/20 text-white" : "bg-gray-100 text-gray-500"}`}>{count}</span>
                </button>
              ))}
            </div>

            {/* Short pick cards — resolve status only */}
            <div className="space-y-2">
              {filteredShortPicks.length === 0 ? (
                <div className="bg-white rounded-2xl border border-gray-100 py-12 text-center text-gray-400 text-sm">No short picks match</div>
              ) : filteredShortPicks.map((sp) => (
                <button key={sp.id} onClick={() => { setSelectedShortPick(sp); setShortPickView("detail"); }}
                  className="w-full flex items-stretch bg-white rounded-2xl border border-gray-100 hover:border-gray-200 hover:shadow-sm transition-all text-left overflow-hidden">
                  <div className={`w-1 flex-shrink-0 ${sp.status === "escalated" ? "bg-red-400" : sp.status === "pending" ? "bg-amber-400" : "bg-emerald-400"}`} />
                  <div className="flex-1 px-4 py-3.5 min-w-0">
                    {/* Row 1: title + resolve status badge */}
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <p className="text-sm font-semibold text-gray-900 truncate">{sp.title}</p>
                      <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold flex-shrink-0 ${SP_STATUS_COLOR[sp.status]}`}>
                        {sp.status === "pending" ? "Pending" : sp.status === "escalated" ? "Escalated" : "Resolved"}
                      </span>
                    </div>
                    {/* Row 2: meta */}
                    <div className="flex items-center gap-2 text-xs text-gray-400 flex-wrap">
                      <span className="font-mono">{sp.tourId}</span>
                      <span className="text-gray-200">·</span>
                      <span>Stop #{sp.stopNumber}</span>
                      <span className="text-gray-200">·</span>
                      <span className="bg-gray-50 text-gray-500 font-mono px-1.5 py-0.5 rounded">{sp.location}</span>
                      <span className="text-gray-200">·</span>
                      <span>{sp.triggeredAt}</span>
                    </div>
                  </div>
                  <div className="flex items-center pr-3 pl-2 flex-shrink-0">
                    <ChevronRight size={16} className="text-gray-300" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        );
      }

      // ── PACK EXCEPTION QUEUE ────────────────────────────────────────────
      case "packing-exceptions": {
        const PE_REASON_LABEL: Record<PackExceptionReason, string> = {
          damaged_on_shelf: "Damaged on Shelf",
          damaged_in_transit: "Damaged in Transit",
          mis_pick: "Mis-pick",
          customer_note: "Customer Note",
          label_failure: "Label Failure",
        };
        const PE_REASON_COLOR: Record<PackExceptionReason, string> = {
          damaged_on_shelf: "bg-red-100 text-red-700",
          damaged_in_transit: "bg-orange-100 text-orange-700",
          mis_pick: "bg-violet-100 text-violet-700",
          customer_note: "bg-blue-100 text-blue-700",
          label_failure: "bg-amber-100 text-amber-700",
        };
        const openCount = packExceptions.filter((e) => e.status === "open").length;
        const resolvedCount = packExceptions.filter((e) => e.status === "resolved").length;
        const filteredPackEx = packExceptions
          .filter((e) => packExFilter === "all" || e.status === packExFilter)
          .filter((e) => {
            const q = packExSearch.toLowerCase();
            return !q || e.packer.toLowerCase().includes(q) || e.orderNumber.toLowerCase().includes(q) || e.station.toLowerCase().includes(q) || PE_REASON_LABEL[e.reason].toLowerCase().includes(q);
          });

        return (
          <>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-gray-900">Pack Exception Queue</h2>
                {openCount > 0 && <p className="text-xs text-gray-400 mt-0.5">{openCount} open · needs supervisor action</p>}
              </div>
              <span className="flex items-center gap-1.5 text-xs text-emerald-600">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </span>
            </div>

            {/* Open alert banner */}
            {openCount > 0 && (
              <div className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-3 flex items-center gap-3">
                <AlertTriangle size={15} className="text-amber-500 flex-shrink-0" />
                <p className="text-sm text-amber-700 font-medium">{openCount} exception{openCount > 1 ? "s" : ""} awaiting resolution</p>
              </div>
            )}

            {/* Search */}
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={packExSearch}
                onChange={(e) => setPackExSearch(e.target.value)}
                placeholder="Search packer, station, order…"
                className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-white border border-gray-200 text-sm text-gray-900 outline-none focus:border-gray-400"
              />
            </div>

            {/* Filter chips */}
            <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
              {[
                { key: "all", label: "All", count: packExceptions.length },
                { key: "open", label: "Open", count: openCount },
                { key: "resolved", label: "Resolved", count: resolvedCount },
              ].map(({ key, label, count }) => (
                <button key={key} onClick={() => setPackExFilter(key)}
                  className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                    packExFilter === key ? "bg-gray-900 text-white" : "bg-white border border-gray-200 text-gray-500 hover:border-gray-400 hover:text-gray-700"
                  }`}>
                  {label}
                  <span className={`text-xs px-1.5 py-0.5 rounded-full ${packExFilter === key ? "bg-white/20 text-white" : "bg-gray-100 text-gray-500"}`}>{count}</span>
                </button>
              ))}
            </div>

            {/* Exception cards */}
            <div className="space-y-2">
              {filteredPackEx.length === 0 ? (
                <div className="bg-white rounded-2xl border border-gray-100 py-12 text-center text-gray-400 text-sm">No exceptions match</div>
              ) : filteredPackEx.map((ex) => (
                <div key={ex.id}
                  className="w-full bg-white rounded-2xl border border-gray-100 hover:border-gray-200 hover:shadow-sm transition-all overflow-hidden">
                  <div className="flex items-stretch">
                    <div className={`w-1 flex-shrink-0 ${ex.status === "open" ? "bg-amber-400" : "bg-emerald-400"}`} />
                    <div className="flex-1 px-4 py-3.5 min-w-0">
                      {/* Row 1: order + reason */}
                      <div className="flex items-center gap-2 mb-1.5 min-w-0">
                        <p className="text-sm font-semibold text-gray-900 truncate">{ex.orderNumber}</p>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0 ${PE_REASON_COLOR[ex.reason]}`}>
                          {PE_REASON_LABEL[ex.reason]}
                        </span>
                      </div>
                      {/* Row 2: meta */}
                      <div className="flex items-center gap-2 text-xs text-gray-400 flex-wrap">
                        <span>{ex.packer}</span>
                        <span className="text-gray-200">·</span>
                        <span className="bg-gray-50 text-gray-500 font-mono px-1.5 py-0.5 rounded">{ex.station}</span>
                        <span className="text-gray-200">·</span>
                        <span>{ex.raisedAt}</span>
                        <span className="text-gray-200">·</span>
                        <span className="flex items-center gap-1 text-gray-400"><Camera size={11} /> Photo</span>
                      </div>
                      {/* Row 3: damage context (ISBN + title + shelf) */}
                      {(ex.reason === "damaged_on_shelf" || ex.reason === "damaged_in_transit") && ex.title && (
                        <div className="flex items-center gap-2 mt-1.5 text-xs text-gray-500 flex-wrap">
                          <Tag size={11} className="text-gray-400" />
                          <span className="font-medium text-gray-700">{ex.title}</span>
                          {ex.isbn && <span className="font-mono text-blue-500">{ex.isbn}</span>}
                          {ex.affectedLocation && (
                            <span className="flex items-center gap-1 text-gray-400">
                              <MapPin size={11} /> <span className="font-mono">{ex.affectedLocation}</span>
                            </span>
                          )}
                        </div>
                      )}
                      {/* Row 3 (mis-pick): wrong picked → correct expected */}
                      {ex.reason === "mis_pick" && ex.wrongIsbn && ex.isbn && (
                        <div className="mt-1.5 flex items-center gap-2 text-xs flex-wrap">
                          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-50 text-red-700">
                            <X size={10} /> <span className="font-mono">{ex.wrongIsbn}</span>
                          </span>
                          <ArrowRight size={11} className="text-gray-300" />
                          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                            <CheckCircle2 size={10} /> <span className="font-mono">{ex.isbn}</span>
                          </span>
                          {ex.affectedLocation && (
                            <span className="flex items-center gap-1 text-gray-400">
                              <MapPin size={11} /> <span className="font-mono">{ex.affectedLocation}</span>
                            </span>
                          )}
                        </div>
                      )}
                      {/* Row 4: note preview */}
                      {ex.note && (
                        <p className="text-xs text-gray-400 mt-1.5 truncate">{ex.note}</p>
                      )}
                    </div>
                    {/* Resolve button — damage cases open the 3-action chooser, others open the simple note modal */}
                    <div className="flex items-center pr-3 pl-2 flex-shrink-0">
                      {ex.status === "open" ? (
                        <button
                          onClick={() => {
                            setSelectedPackEx(ex);
                            setResolveNote("");
                            setPackSubstituteLocation("");
                            setPackReassignPicker("");
                            setCancelLineReason("out_of_stock");
                            setCancelLineAck(false);
                            setMispickPicker("");
                            setMispickAck(false);
                            if (ex.reason === "damaged_on_shelf" || ex.reason === "damaged_in_transit") {
                              setShowDamageChooserModal(true);
                            } else if (ex.reason === "mis_pick") {
                              setShowMispickChooserModal(true);
                            } else {
                              setShowResolveModal(true);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-gray-800 transition-colors flex items-center gap-1.5"
                        >
                          <CheckCircle2 size={13} />
                          Resolve
                        </button>
                      ) : (
                        <div className="flex items-center gap-1 text-xs text-emerald-600">
                          <CheckCircle2 size={13} />
                          <span className="font-medium">Done</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Resolve modal */}
          <AnimatePresence>
            {showResolveModal && selectedPackEx && (
              <>
                <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowResolveModal(false)} />
                <motion.div className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-4 max-w-sm mx-auto"
                  initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0">
                        <CheckCircle2 size={17} className="text-emerald-600" />
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">Resolve Exception</p>
                        <p className="text-xs text-gray-400 mt-0.5">{selectedPackEx.id} · {selectedPackEx.orderNumber}</p>
                      </div>
                    </div>
                    <button onClick={() => setShowResolveModal(false)}><X size={18} className="text-gray-400" /></button>
                  </div>
                  {/* Exception summary */}
                  <div className="bg-gray-50 rounded-xl px-4 py-3 space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-400">Packer</span>
                      <span className="text-gray-700">{selectedPackEx.packer}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-400">Station</span>
                      <span className="font-mono text-gray-700">{selectedPackEx.station}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-400">Reason</span>
                      <span className={`px-2 py-0.5 rounded-full font-medium ${PE_REASON_COLOR[selectedPackEx.reason]}`}>{PE_REASON_LABEL[selectedPackEx.reason]}</span>
                    </div>
                  </div>
                  {/* Packer note */}
                  {selectedPackEx.note && (
                    <div className="bg-amber-50 rounded-xl px-4 py-3">
                      <p className="text-xs text-gray-500 mb-1 font-medium">Packer Note</p>
                      <p className="text-sm text-gray-700">{selectedPackEx.note}</p>
                    </div>
                  )}
                  {/* Resolution note */}
                  <div>
                    <label className="text-xs text-gray-500 mb-1.5 block">Resolution Note *</label>
                    <textarea value={resolveNote} onChange={(e) => setResolveNote(e.target.value)}
                      placeholder="Describe how this was resolved…"
                      rows={3}
                      className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 outline-none focus:border-emerald-400 resize-none" />
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => setShowResolveModal(false)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50">Cancel</button>
                    <button
                      onClick={() => {
                        if (!resolveNote.trim()) return;
                        const now = new Date();
                        const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
                        setPackExceptions((prev) => prev.map((e) => e.id === selectedPackEx.id ? { ...e, status: "resolved" as const, resolution: resolveNote, resolvedBy: `Supervisor (${displayName})`, resolvedAt: timeStr } : e));
                        setShowResolveModal(false);
                        setSelectedPackEx(null);
                        showToast(`Exception ${selectedPackEx.id} resolved`);
                      }}
                      disabled={!resolveNote.trim()}
                      className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 transition-colors disabled:opacity-40">
                      Confirm Resolve
                    </button>
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>

          {/* ─── Damage Action Chooser (3 options) ───────────────────────── */}
          <AnimatePresence>
            {showDamageChooserModal && selectedPackEx && (
              <>
                <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowDamageChooserModal(false)} />
                <motion.div
                  className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-4 max-w-md mx-auto max-h-[90vh] overflow-y-auto"
                  initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                >
                  {/* Header */}
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                        <AlertTriangle size={17} className="text-red-600" />
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">Damaged Book · Choose Action</p>
                        <p className="text-xs text-gray-400 mt-0.5">{selectedPackEx.id} · {selectedPackEx.orderNumber} · {PE_REASON_LABEL[selectedPackEx.reason]}</p>
                      </div>
                    </div>
                    <button onClick={() => setShowDamageChooserModal(false)}><X size={18} className="text-gray-400" /></button>
                  </div>

                  {/* Damage context */}
                  <div className="bg-red-50/60 border border-red-100 rounded-xl px-4 py-3 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Tag size={13} className="text-red-500" />
                      <p className="text-sm font-semibold text-gray-900">{selectedPackEx.title ?? "—"}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                      {selectedPackEx.isbn && <span className="font-mono text-blue-600">{selectedPackEx.isbn}</span>}
                      {selectedPackEx.affectedLocation && (
                        <span className="flex items-center gap-1"><MapPin size={11} /> <span className="font-mono">{selectedPackEx.affectedLocation}</span></span>
                      )}
                      <span>Packer · {selectedPackEx.packer}</span>
                      <span className="font-mono">{selectedPackEx.station}</span>
                    </div>
                    {selectedPackEx.note && <p className="text-xs text-gray-600 italic">"{selectedPackEx.note}"</p>}
                  </div>

                  {/* Three action cards */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Resolution Options</p>

                    {/* 1 — Substitute */}
                    {(() => {
                      const alts = selectedPackEx.isbn ? (ALT_LOCATIONS_BY_ISBN[selectedPackEx.isbn] ?? []) : [];
                      const hasStock = alts.length > 0;
                      const totalOnHand = alts.reduce((s, a) => s + a.onHand, 0);
                      return (
                        <button
                          disabled={!hasStock}
                          onClick={() => {
                            setShowDamageChooserModal(false);
                            setPackSubstituteLocation(alts[0]?.location ?? "");
                            setShowPackSubstituteModal(true);
                          }}
                          className={`w-full text-left rounded-xl border p-3.5 flex items-start gap-3 transition-all ${
                            hasStock
                              ? "border-gray-200 hover:border-blue-300 hover:bg-blue-50/40"
                              : "border-gray-100 bg-gray-50 opacity-60 cursor-not-allowed"
                          }`}
                        >
                          <div className="w-9 h-9 rounded-lg bg-blue-100 flex items-center justify-center flex-shrink-0">
                            <RefreshCw size={16} className="text-blue-600" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-semibold text-gray-900">Substitute</p>
                              <span className="text-xs text-gray-400">— เปลี่ยนเล่มใหม่</span>
                            </div>
                            <p className="text-xs text-gray-500 mt-0.5">
                              {hasStock
                                ? `Found ${alts.length} alt location${alts.length > 1 ? "s" : ""} · ${totalOnHand} on hand. Dispatch a new Pick Tour.`
                                : "No alternate stock available — try Cancel Line."}
                            </p>
                          </div>
                          <ChevronRight size={16} className="text-gray-300 mt-1" />
                        </button>
                      );
                    })()}

                    {/* 2 — Cancel Line */}
                    <button
                      onClick={() => { setShowDamageChooserModal(false); setShowPackCancelLineModal(true); }}
                      className="w-full text-left rounded-xl border border-gray-200 hover:border-red-300 hover:bg-red-50/40 p-3.5 flex items-start gap-3 transition-all"
                    >
                      <div className="w-9 h-9 rounded-lg bg-red-100 flex items-center justify-center flex-shrink-0">
                        <X size={17} className="text-red-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-gray-900">Cancel Line</p>
                          <span className="text-xs text-gray-400">— ยกเลิกรายการ</span>
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">Out of stock. Drop this line from the order and trigger refund + customer notification.</p>
                      </div>
                      <ChevronRight size={16} className="text-gray-300 mt-1" />
                    </button>

                    {/* 3 — Reassign */}
                    {(() => {
                      const alts = selectedPackEx.isbn ? (ALT_LOCATIONS_BY_ISBN[selectedPackEx.isbn] ?? []) : [];
                      const hasStock = alts.length > 0;
                      const idle = NEARBY_PICKERS.filter((p) => p.status === "idle").length;
                      return (
                        <button
                          disabled={!hasStock}
                          onClick={() => {
                            setShowDamageChooserModal(false);
                            setPackSubstituteLocation(alts[0]?.location ?? "");
                            setPackReassignPicker(NEARBY_PICKERS.find((p) => p.status === "idle")?.username ?? NEARBY_PICKERS[0].username);
                            setShowPackReassignModal(true);
                          }}
                          className={`w-full text-left rounded-xl border p-3.5 flex items-start gap-3 transition-all ${
                            hasStock
                              ? "border-gray-200 hover:border-violet-300 hover:bg-violet-50/40"
                              : "border-gray-100 bg-gray-50 opacity-60 cursor-not-allowed"
                          }`}
                        >
                          <div className="w-9 h-9 rounded-lg bg-violet-100 flex items-center justify-center flex-shrink-0">
                            <Users size={16} className="text-violet-600" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-semibold text-gray-900">Reassign</p>
                              <span className="text-xs text-gray-400">— มอบหมายคนใกล้ที่สุด</span>
                            </div>
                            <p className="text-xs text-gray-500 mt-0.5">
                              {hasStock
                                ? `Fast-path. ${idle} idle picker${idle === 1 ? "" : "s"} nearby — pick the closest and dispatch.`
                                : "No alternate stock available."}
                            </p>
                          </div>
                          <ChevronRight size={16} className="text-gray-300 mt-1" />
                        </button>
                      );
                    })()}
                  </div>

                  <button onClick={() => setShowDamageChooserModal(false)} className="w-full py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50">
                    Close
                  </button>
                </motion.div>
              </>
            )}
          </AnimatePresence>

          {/* ─── Substitute Modal — pick alternate shelf, dispatch new Pick Tour ─── */}
          <AnimatePresence>
            {showPackSubstituteModal && selectedPackEx && (
              <>
                <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowPackSubstituteModal(false)} />
                <motion.div
                  className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-4 max-w-md mx-auto max-h-[90vh] overflow-y-auto"
                  initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                        <RefreshCw size={17} className="text-blue-600" />
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">Substitute · Choose Shelf</p>
                        <p className="text-xs text-gray-400 mt-0.5">{selectedPackEx.title} · <span className="font-mono">{selectedPackEx.isbn}</span></p>
                      </div>
                    </div>
                    <button onClick={() => setShowPackSubstituteModal(false)}><X size={18} className="text-gray-400" /></button>
                  </div>

                  {/* Alt shelves */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Alternate Locations</p>
                    {(selectedPackEx.isbn ? (ALT_LOCATIONS_BY_ISBN[selectedPackEx.isbn] ?? []) : []).map((alt) => {
                      const selected = packSubstituteLocation === alt.location;
                      return (
                        <button
                          key={alt.location}
                          onClick={() => setPackSubstituteLocation(alt.location)}
                          className={`w-full text-left rounded-xl border-2 p-3 transition-all ${
                            selected ? "border-blue-500 bg-blue-50/50" : "border-gray-100 hover:border-gray-300"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <MapPin size={14} className={selected ? "text-blue-600" : "text-gray-400"} />
                              <span className="text-sm font-mono font-semibold text-gray-900 truncate">{alt.location}</span>
                              <span className="text-xs text-gray-400 flex-shrink-0">{alt.zone}</span>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              <span className={`text-xs px-2 py-0.5 rounded-full ${alt.onHand > 5 ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                                {alt.onHand} on hand
                              </span>
                              <span className="text-xs text-gray-400">{alt.distanceFromPack}m</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Tour preview */}
                  {packSubstituteLocation && (
                    <div className="bg-gray-50 rounded-xl px-4 py-3 space-y-2">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">New Pick Tour Preview</p>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-400">Tour ID</span>
                        <span className="font-mono text-gray-700">TOUR-0517-{selectedPackEx.id.slice(-3)}S</span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-400">Pick from</span>
                        <span className="font-mono text-gray-700">{packSubstituteLocation}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-400">Stops</span>
                        <span className="text-gray-700">1 (replacement)</span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-400">Assigned to</span>
                        <span className="text-gray-700">picker1 (Somsak) · system default</span>
                      </div>
                      <p className="text-xs text-blue-600 flex items-center gap-1 pt-1">
                        <ArrowUpRight size={11} /> Dispatched to picker's device immediately on confirm.
                      </p>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button onClick={() => { setShowPackSubstituteModal(false); setShowDamageChooserModal(true); }} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50">Back</button>
                    <button
                      disabled={!packSubstituteLocation}
                      onClick={() => {
                        const now = new Date();
                        const t = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
                        const tourId = `TOUR-0517-${selectedPackEx.id.slice(-3)}S`;
                        setPackExceptions((prev) => prev.map((e) => e.id === selectedPackEx.id ? {
                          ...e, status: "resolved" as const,
                          resolution: `Substitute approved — Pick Tour ${tourId} dispatched from ${packSubstituteLocation}.`,
                          resolvedBy: `Supervisor (${displayName})`, resolvedAt: t,
                        } : e));
                        setShowPackSubstituteModal(false);
                        setSelectedPackEx(null);
                        showToast(`Pick Tour ${tourId} dispatched to picker1`);
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-40 flex items-center justify-center gap-1.5"
                    >
                      <Play size={13} /> Dispatch Pick Tour
                    </button>
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>

          {/* ─── Cancel Line Modal ───────────────────────────────────────── */}
          <AnimatePresence>
            {showPackCancelLineModal && selectedPackEx && (
              <>
                <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowPackCancelLineModal(false)} />
                <motion.div
                  className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-4 max-w-md mx-auto max-h-[90vh] overflow-y-auto"
                  initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                        <X size={17} className="text-red-600" />
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">Cancel Line · Confirm</p>
                        <p className="text-xs text-gray-400 mt-0.5">{selectedPackEx.id} · {selectedPackEx.orderNumber}</p>
                      </div>
                    </div>
                    <button onClick={() => setShowPackCancelLineModal(false)}><X size={18} className="text-gray-400" /></button>
                  </div>

                  {/* Line being cancelled */}
                  <div className="bg-gray-50 rounded-xl px-4 py-3 space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-400">Order</span>
                      <span className="font-mono text-gray-700">{selectedPackEx.orderNumber}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-400">Line · Title</span>
                      <span className="text-gray-700 truncate ml-2">{selectedPackEx.title ?? "—"}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-400">ISBN</span>
                      <span className="font-mono text-gray-700">{selectedPackEx.isbn ?? "—"}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-400">Reason</span>
                      <span className={`px-2 py-0.5 rounded-full font-medium ${PE_REASON_COLOR[selectedPackEx.reason]}`}>{PE_REASON_LABEL[selectedPackEx.reason]}</span>
                    </div>
                  </div>

                  {/* Cancel reason picker */}
                  <div>
                    <label className="text-xs text-gray-500 mb-1.5 block">Cancellation Reason *</label>
                    <div className="space-y-1.5">
                      {([
                        { v: "out_of_stock", label: "Out of stock — no alternate shelf available" },
                        { v: "discontinued", label: "Discontinued — title no longer in catalog" },
                        { v: "supervisor_decision", label: "Supervisor decision — quality issue" },
                      ] as const).map((opt) => (
                        <label key={opt.v} className={`flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer transition-colors ${
                          cancelLineReason === opt.v ? "border-red-300 bg-red-50/40" : "border-gray-200 hover:border-gray-300"
                        }`}>
                          <input
                            type="radio" name="cancelReason" checked={cancelLineReason === opt.v}
                            onChange={() => setCancelLineReason(opt.v)}
                            className="accent-red-600"
                          />
                          <span className="text-xs text-gray-700">{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Downstream effects */}
                  <div className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-3 space-y-2">
                    <p className="text-xs font-medium text-amber-700 flex items-center gap-1.5">
                      <AlertTriangle size={12} /> The following will happen on confirm
                    </p>
                    <ul className="text-xs text-amber-800 space-y-1 ml-5 list-disc">
                      <li>Update <span className="font-mono bg-white px-1 rounded">order_lines</span> · status = <span className="font-mono">cancelled</span></li>
                      <li>Trigger refund request to payment service</li>
                      <li>Notify customer via SMS + email</li>
                      <li>Release any remaining lines for packing</li>
                    </ul>
                  </div>

                  {/* Ack */}
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={cancelLineAck} onChange={(e) => setCancelLineAck(e.target.checked)} className="accent-red-600" />
                    <span className="text-xs text-gray-600">I confirm there is no alternate stock available and the customer will be refunded.</span>
                  </label>

                  <div className="flex gap-2">
                    <button onClick={() => { setShowPackCancelLineModal(false); setShowDamageChooserModal(true); }} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50">Back</button>
                    <button
                      disabled={!cancelLineAck}
                      onClick={() => {
                        const now = new Date();
                        const t = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
                        const reasonText = cancelLineReason === "out_of_stock" ? "out of stock" : cancelLineReason === "discontinued" ? "discontinued" : "supervisor decision";
                        setPackExceptions((prev) => prev.map((e) => e.id === selectedPackEx.id ? {
                          ...e, status: "resolved" as const,
                          resolution: `Line cancelled · ${reasonText}. Refund queued, customer notified.`,
                          resolvedBy: `Supervisor (${displayName})`, resolvedAt: t,
                        } : e));
                        setShowPackCancelLineModal(false);
                        setSelectedPackEx(null);
                        showToast("Line cancelled · refund queued");
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition-colors disabled:opacity-40 flex items-center justify-center gap-1.5"
                    >
                      <X size={13} /> Cancel Line
                    </button>
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>

          {/* ─── Reassign Modal — choose nearest picker ──────────────────── */}
          <AnimatePresence>
            {showPackReassignModal && selectedPackEx && (
              <>
                <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowPackReassignModal(false)} />
                <motion.div
                  className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-4 max-w-md mx-auto max-h-[90vh] overflow-y-auto"
                  initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-violet-100 flex items-center justify-center flex-shrink-0">
                        <Users size={17} className="text-violet-600" />
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">Reassign · Nearest Picker</p>
                        <p className="text-xs text-gray-400 mt-0.5">{selectedPackEx.title} · From <span className="font-mono">{packSubstituteLocation || "—"}</span></p>
                      </div>
                    </div>
                    <button onClick={() => setShowPackReassignModal(false)}><X size={18} className="text-gray-400" /></button>
                  </div>

                  {/* Picker list — sorted by distance */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Available Pickers</p>
                      <p className="text-xs text-gray-400">Sorted by distance</p>
                    </div>
                    {[...NEARBY_PICKERS].sort((a, b) => a.distanceMeters - b.distanceMeters).map((p, idx) => {
                      const selected = packReassignPicker === p.username;
                      return (
                        <button
                          key={p.username}
                          onClick={() => setPackReassignPicker(p.username)}
                          className={`w-full text-left rounded-xl border-2 p-3 transition-all ${
                            selected ? "border-violet-500 bg-violet-50/50" : "border-gray-100 hover:border-gray-300"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-medium flex-shrink-0 ${
                              selected ? "bg-violet-100 text-violet-700" : "bg-gray-100 text-gray-500"
                            }`}>
                              {p.displayName[0]}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-semibold text-gray-900">{p.displayName}</p>
                                {idx === 0 && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-violet-100 text-violet-700 font-medium">CLOSEST</span>
                                )}
                              </div>
                              <p className="text-xs text-gray-400 mt-0.5">
                                {p.username} · {p.zone} · {p.activeTours} active tour{p.activeTours === 1 ? "" : "s"}
                              </p>
                            </div>
                            <div className="text-right flex-shrink-0">
                              <p className="text-sm font-semibold text-gray-900">{p.distanceMeters}m</p>
                              <span className={`text-xs px-1.5 py-0.5 rounded-full ${p.status === "idle" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                                {p.status === "idle" ? "Idle" : "Busy"}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Dispatch preview */}
                  {packReassignPicker && (
                    <div className="bg-gray-50 rounded-xl px-4 py-3 space-y-1.5">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Dispatch Preview</p>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-400">Tour ID</span>
                        <span className="font-mono text-gray-700">TOUR-0517-{selectedPackEx.id.slice(-3)}R</span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-400">Pick from</span>
                        <span className="font-mono text-gray-700">{packSubstituteLocation || "—"}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-400">Assigned to</span>
                        <span className="text-gray-700 font-medium">{packReassignPicker}</span>
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button onClick={() => { setShowPackReassignModal(false); setShowDamageChooserModal(true); }} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50">Back</button>
                    <button
                      disabled={!packReassignPicker}
                      onClick={() => {
                        const now = new Date();
                        const t = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
                        const tourId = `TOUR-0517-${selectedPackEx.id.slice(-3)}R`;
                        setPackExceptions((prev) => prev.map((e) => e.id === selectedPackEx.id ? {
                          ...e, status: "resolved" as const,
                          resolution: `Reassigned — Pick Tour ${tourId} from ${packSubstituteLocation} dispatched to ${packReassignPicker}.`,
                          resolvedBy: `Supervisor (${displayName})`, resolvedAt: t,
                        } : e));
                        setShowPackReassignModal(false);
                        setSelectedPackEx(null);
                        showToast(`Reassigned to ${packReassignPicker}`);
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-medium hover:bg-violet-700 transition-colors disabled:opacity-40 flex items-center justify-center gap-1.5"
                    >
                      <ArrowUpRight size={13} /> Confirm Reassign
                    </button>
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>

          {/* ─── Mis-pick Action Chooser ─────────────────────────────────── */}
          <AnimatePresence>
            {showMispickChooserModal && selectedPackEx && (
              <>
                <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowMispickChooserModal(false)} />
                <motion.div
                  className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-4 max-w-md mx-auto max-h-[90vh] overflow-y-auto"
                  initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                >
                  {/* Header */}
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-violet-100 flex items-center justify-center flex-shrink-0">
                        <ScanLine size={17} className="text-violet-600" />
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">Mis-pick · Choose Action</p>
                        <p className="text-xs text-gray-400 mt-0.5">{selectedPackEx.id} · {selectedPackEx.orderNumber} · {selectedPackEx.station}</p>
                      </div>
                    </div>
                    <button onClick={() => setShowMispickChooserModal(false)}><X size={18} className="text-gray-400" /></button>
                  </div>

                  {/* Wrong vs Correct context */}
                  <div className="rounded-xl border border-gray-100 overflow-hidden">
                    {/* Wrong book in hand */}
                    <div className="bg-red-50/60 px-4 py-3 border-b border-gray-100">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-red-600">In Packer's Hand · Wrong</span>
                      </div>
                      <p className="text-sm font-semibold text-gray-900">{selectedPackEx.wrongTitle ?? "—"}</p>
                      <p className="text-xs font-mono text-red-700 mt-0.5">{selectedPackEx.wrongIsbn ?? "—"}</p>
                    </div>
                    {/* Arrow divider */}
                    <div className="flex items-center justify-center bg-white py-1">
                      <ArrowRight size={14} className="text-gray-300 rotate-90" />
                    </div>
                    {/* Correct book expected */}
                    <div className="bg-emerald-50/60 px-4 py-3">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Order Requires · Correct</span>
                      </div>
                      <p className="text-sm font-semibold text-gray-900">{selectedPackEx.title ?? "—"}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs font-mono text-emerald-700">{selectedPackEx.isbn ?? "—"}</span>
                        {selectedPackEx.affectedLocation && (
                          <span className="flex items-center gap-1 text-xs text-gray-500">
                            <MapPin size={11} /> <span className="font-mono">{selectedPackEx.affectedLocation}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Packer note */}
                  {selectedPackEx.note && (
                    <p className="text-xs text-gray-600 italic px-1">"{selectedPackEx.note}"</p>
                  )}

                  {/* Two action cards */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Resolution Options</p>

                    {/* 1 — Reassign (recommended) */}
                    {(() => {
                      const idle = NEARBY_PICKERS.filter((p) => p.status === "idle").length;
                      return (
                        <button
                          onClick={() => {
                            setShowMispickChooserModal(false);
                            setMispickPicker(NEARBY_PICKERS.find((p) => p.status === "idle")?.username ?? NEARBY_PICKERS[0].username);
                            setMispickAck(false);
                            setShowMispickReassignModal(true);
                          }}
                          className="w-full text-left rounded-xl border border-gray-200 hover:border-violet-300 hover:bg-violet-50/40 p-3.5 flex items-start gap-3 transition-all"
                        >
                          <div className="w-9 h-9 rounded-lg bg-violet-100 flex items-center justify-center flex-shrink-0">
                            <Users size={16} className="text-violet-600" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-semibold text-gray-900">Reassign</p>
                              <span className="text-xs text-gray-400">— ส่งคืน Tote + หยิบเล่มที่ถูกต้องใหม่</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-violet-100 text-violet-700 font-semibold">RECOMMENDED</span>
                            </div>
                            <p className="text-xs text-gray-500 mt-0.5">
                              Packer drops wrong book into a clearance tote. System dispatches a new pick task from <span className="font-mono">{selectedPackEx.affectedLocation ?? "—"}</span>. {idle} idle picker{idle === 1 ? "" : "s"} nearby.
                            </p>
                          </div>
                          <ChevronRight size={16} className="text-gray-300 mt-1" />
                        </button>
                      );
                    })()}

                    {/* 2 — Cancel Line (fallback) */}
                    <button
                      onClick={() => { setShowMispickChooserModal(false); setShowPackCancelLineModal(true); }}
                      className="w-full text-left rounded-xl border border-gray-200 hover:border-red-300 hover:bg-red-50/40 p-3.5 flex items-start gap-3 transition-all"
                    >
                      <div className="w-9 h-9 rounded-lg bg-red-100 flex items-center justify-center flex-shrink-0">
                        <X size={17} className="text-red-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-gray-900">Cancel Line</p>
                          <span className="text-xs text-gray-400">— ยกเลิกรายการ</span>
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">No alternate stock or customer cancelled. Drop the line, refund and notify the customer.</p>
                      </div>
                      <ChevronRight size={16} className="text-gray-300 mt-1" />
                    </button>
                  </div>

                  <button onClick={() => setShowMispickChooserModal(false)} className="w-full py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50">
                    Close
                  </button>
                </motion.div>
              </>
            )}
          </AnimatePresence>

          {/* ─── Mis-pick Reassign Modal ─────────────────────────────────── */}
          <AnimatePresence>
            {showMispickReassignModal && selectedPackEx && (() => {
              const clearanceToteId = `TOTE-CLR-${selectedPackEx.id.slice(-3)}`;
              const newTourId = `TOUR-0517-${selectedPackEx.id.slice(-3)}M`;
              const sortedPickers = [...NEARBY_PICKERS].sort((a, b) => a.distanceMeters - b.distanceMeters);
              return (
              <>
                <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowMispickReassignModal(false)} />
                <motion.div
                  className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 bg-white rounded-2xl shadow-xl p-5 space-y-4 max-w-md mx-auto max-h-[90vh] overflow-y-auto"
                  initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                >
                  {/* Header */}
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-violet-100 flex items-center justify-center flex-shrink-0">
                        <Users size={17} className="text-violet-600" />
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">Reassign · Recover & Re-pick</p>
                        <p className="text-xs text-gray-400 mt-0.5">{selectedPackEx.id} · {selectedPackEx.orderNumber}</p>
                      </div>
                    </div>
                    <button onClick={() => setShowMispickReassignModal(false)}><X size={18} className="text-gray-400" /></button>
                  </div>

                  {/* Step 1 — Quarantine wrong book to clearance tote */}
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-amber-500 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">1</div>
                      <p className="text-sm font-semibold text-gray-900">Quarantine wrong book</p>
                    </div>
                    <div className="flex items-start gap-2.5 bg-white rounded-lg px-3 py-2.5 border border-amber-100">
                      <Archive size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-gray-500">Clearance Tote (auto-assigned)</p>
                        <p className="text-sm font-mono font-semibold text-gray-900">{clearanceToteId}</p>
                        <p className="text-xs text-gray-500 mt-1">
                          Packer drops <span className="font-medium text-gray-700">{selectedPackEx.wrongTitle}</span>{" "}
                          <span className="font-mono text-red-600">{selectedPackEx.wrongIsbn}</span> into this tote and scans the tote label.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Step 2 — Dispatch new Pick Tour */}
                  <div className="rounded-xl border border-violet-200 bg-violet-50/40 p-4 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-violet-600 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">2</div>
                      <p className="text-sm font-semibold text-gray-900">Dispatch new pick</p>
                    </div>
                    <div className="bg-white rounded-lg p-3 border border-violet-100 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-400">New Tour ID</span>
                        <span className="font-mono text-gray-700">{newTourId}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-400">Book</span>
                        <span className="text-gray-700 truncate ml-2">{selectedPackEx.title}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-400">ISBN</span>
                        <span className="font-mono text-emerald-700">{selectedPackEx.isbn}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-400">Pick from</span>
                        <span className="font-mono text-gray-700">{selectedPackEx.affectedLocation}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-400">Deliver to</span>
                        <span className="font-mono text-gray-700">{selectedPackEx.station}</span>
                      </div>
                    </div>

                    {/* Picker list — sorted by distance */}
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Assign Picker</p>
                        <p className="text-[10px] text-gray-400">Sorted by distance</p>
                      </div>
                      {sortedPickers.map((p, idx) => {
                        const selected = mispickPicker === p.username;
                        return (
                          <button
                            key={p.username}
                            onClick={() => setMispickPicker(p.username)}
                            className={`w-full text-left rounded-lg border-2 p-2.5 transition-all ${
                              selected ? "border-violet-500 bg-white" : "border-transparent bg-white/60 hover:border-gray-200"
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium flex-shrink-0 ${
                                selected ? "bg-violet-100 text-violet-700" : "bg-gray-100 text-gray-500"
                              }`}>
                                {p.displayName[0]}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="text-sm font-semibold text-gray-900 truncate">{p.displayName}</p>
                                  {idx === 0 && (
                                    <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-violet-100 text-violet-700 font-medium flex-shrink-0">CLOSEST</span>
                                  )}
                                </div>
                                <p className="text-[11px] text-gray-400">{p.zone} · {p.activeTours} active</p>
                              </div>
                              <div className="text-right flex-shrink-0">
                                <p className="text-xs font-semibold text-gray-900">{p.distanceMeters}m</p>
                                <span className={`text-[10px] px-1.5 py-0 rounded-full ${p.status === "idle" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                                  {p.status === "idle" ? "Idle" : "Busy"}
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Effects */}
                  <div className="bg-gray-50 border border-gray-100 rounded-xl px-4 py-3 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">On Confirm</p>
                    <ul className="text-xs text-gray-600 space-y-1 ml-4 list-disc">
                      <li>Packer device shows: "Drop in {clearanceToteId} & scan tote"</li>
                      <li>Pick Tour <span className="font-mono">{newTourId}</span> dispatched to <span className="font-medium">{mispickPicker || "—"}</span></li>
                      <li>Order line returned to <span className="font-mono">picking</span> status; pack station {selectedPackEx.station} kept open</li>
                      <li>Inventory: wrong unit flagged for re-shelving audit</li>
                    </ul>
                  </div>

                  {/* Ack */}
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input type="checkbox" checked={mispickAck} onChange={(e) => setMispickAck(e.target.checked)} className="accent-violet-600 mt-0.5" />
                    <span className="text-xs text-gray-600">I confirm the packer will quarantine the wrong book and a new pick will be dispatched.</span>
                  </label>

                  <div className="flex gap-2">
                    <button onClick={() => { setShowMispickReassignModal(false); setShowMispickChooserModal(true); }} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50">Back</button>
                    <button
                      disabled={!mispickPicker || !mispickAck}
                      onClick={() => {
                        const now = new Date();
                        const t = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
                        setPackExceptions((prev) => prev.map((e) => e.id === selectedPackEx.id ? {
                          ...e, status: "resolved" as const,
                          resolution: `Reassigned · Wrong book → ${clearanceToteId}. Pick Tour ${newTourId} from ${selectedPackEx.affectedLocation} dispatched to ${mispickPicker} → ${selectedPackEx.station}.`,
                          resolvedBy: `Supervisor (${displayName})`, resolvedAt: t,
                        } : e));
                        setShowMispickReassignModal(false);
                        setSelectedPackEx(null);
                        showToast(`${newTourId} dispatched · wrong unit → ${clearanceToteId}`);
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-medium hover:bg-violet-700 transition-colors disabled:opacity-40 flex items-center justify-center gap-1.5"
                    >
                      <ArrowUpRight size={13} /> Confirm Reassign
                    </button>
                  </div>
                </motion.div>
              </>
              );
            })()}
          </AnimatePresence>
          </>
        );
      }

      // ── DAILY MANIFEST ────────────────────────────────────────────────────
      case "shipping-manifest":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-gray-900">Daily Manifest</h2>
              <p className="text-sm text-gray-400">17 May 2026</p>
            </div>
            {[
              { carrier: "Flash Express", cutoff: "16:00", shipments: 14, status: "Flash" },
              { carrier: "Kerry Express", cutoff: "15:30", shipments: 9, status: "Kerry" },
              { carrier: "J&T Express", cutoff: "14:00", shipments: 6, status: "JNT" },
            ].map((c) => (
              <div key={c.carrier} className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">{c.carrier}</p>
                    <p className="text-xs text-gray-400 mt-0.5">Cut-off {c.cutoff} · {c.shipments} shipments</p>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${manifestSigned ? "bg-emerald-100 text-emerald-700" : manifestBuilt ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-500"}`}>
                    {manifestSigned ? "Signed" : manifestBuilt ? "Built" : "Pending"}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-gray-50 rounded-lg p-2.5 text-center">
                    <p className="font-semibold text-gray-900">{c.shipments}</p>
                    <p className="text-xs text-gray-400">Shipments</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-2.5 text-center">
                    <p className="font-semibold text-gray-900">{c.cutoff}</p>
                    <p className="text-xs text-gray-400">Cut-off</p>
                  </div>
                </div>
              </div>
            ))}
            <div className="flex gap-2">
              <button
                onClick={() => { setManifestBuilt(true); showToast("Manifest built · PDF generated"); }}
                disabled={manifestBuilt}
                className={`flex-1 py-3 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-colors ${manifestBuilt ? "bg-gray-100 text-gray-400" : "bg-gray-900 text-white hover:bg-gray-800"}`}
              >
                <FileText size={15} /> Build Manifest
              </button>
              <button
                onClick={() => { setManifestSigned(true); showToast("Manifest signed and locked · carrier notified"); }}
                disabled={!manifestBuilt || manifestSigned}
                className={`flex-1 py-3 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-colors ${manifestSigned ? "bg-gray-100 text-gray-400" : !manifestBuilt ? "bg-gray-100 text-gray-300 cursor-not-allowed" : "bg-emerald-600 text-white hover:bg-emerald-700"}`}
              >
                <CheckCircle2 size={15} /> Sign Manifest
              </button>
            </div>
          </div>
        );

      // ── MASTER DATA (read-only) ───────────────────────────────────────────
      case "md-books": {
        const BOOK_CATALOG = [
          { isbn: "9780156012195", title: "The Little Prince", author: "Antoine de Saint-Exupéry", color: "#8B5CF6", weight: "0.22 kg", dims: "18×12×1.5 cm", stock: 42, reserved: 5, shelf: "A01-B03-S02-P04" },
          { isbn: "9780385333498", title: "The Hitchhiker's Guide to the Galaxy", author: "Douglas Adams", color: "#3B82F6", weight: "0.35 kg", dims: "20×13×2 cm", stock: 18, reserved: 3, shelf: "A01-B05-S01-P02" },
          { isbn: "9780141439518", title: "Pride and Prejudice", author: "Jane Austen", color: "#EC4899", weight: "0.40 kg", dims: "20×13×2.5 cm", stock: 31, reserved: 8, shelf: "A02-B02-S03-P06" },
          { isbn: "9780743273565", title: "The Great Gatsby", author: "F. Scott Fitzgerald", color: "#10B981", weight: "0.28 kg", dims: "19×12×2 cm", stock: 9, reserved: 2, shelf: "B01-B02-S03-P04" },
          { isbn: "9780062315007", title: "The Alchemist", author: "Paulo Coelho", color: "#F59E0B", weight: "0.32 kg", dims: "21×14×2 cm", stock: 55, reserved: 10, shelf: "B02-B01-S01-P02" },
          { isbn: "9780307277671", title: "No Country for Old Men", author: "Cormac McCarthy", color: "#6B7280", weight: "0.38 kg", dims: "21×14×2 cm", stock: 7, reserved: 1, shelf: "A03-B01-S04-P01" },
          { isbn: "9780525559474", title: "The Midnight Library", author: "Matt Haig", color: "#0EA5E9", weight: "0.36 kg", dims: "21×14×2.5 cm", stock: 23, reserved: 4, shelf: "A03-B04-S02-P03" },
          { isbn: "9780593311776", title: "Atomic Habits", author: "James Clear", color: "#F97316", weight: "0.42 kg", dims: "21×14×2.5 cm", stock: 0, reserved: 0, shelf: "A04-B02-S01-P05" },
        ];
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-gray-900">Books</h2>
              <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full flex items-center gap-1"><Eye size={11} /> Read-only · {BOOK_CATALOG.length} titles</span>
            </div>
            <div className="space-y-2">
              {BOOK_CATALOG.map((book) => {
                const available = book.stock - book.reserved;
                const stockStatus = book.stock === 0 ? "out" : available <= 3 ? "low" : "ok";
                return (
                  <div key={book.isbn} className="bg-white rounded-2xl border border-gray-100 flex items-stretch overflow-hidden">
                    {/* Main content */}
                    <div className="flex-1 px-4 py-3 min-w-0">
                      <p className="text-sm font-semibold text-gray-900 leading-tight">{book.title}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{book.author}</p>
                      <div className="flex items-center gap-3 mt-2 flex-wrap">
                        <span className="text-xs font-mono text-blue-500">{book.isbn}</span>
                        <span className="text-xs text-gray-400">{book.weight}</span>
                        <span className="text-xs text-gray-400">{book.dims}</span>
                      </div>
                      <p className="text-xs text-gray-400 mt-1">Shelf: <span className="font-mono text-gray-600">{book.shelf}</span></p>
                    </div>

                    {/* Stock panel */}
                    <div className="flex-shrink-0 flex flex-col items-center justify-center px-4 py-3 border-l border-gray-50 min-w-[90px]">
                      <p className={`text-xl font-bold ${stockStatus === "out" ? "text-red-500" : stockStatus === "low" ? "text-amber-500" : "text-gray-900"}`}>
                        {book.stock}
                      </p>
                      <p className="text-xs text-gray-400">in stock</p>
                      <div className={`mt-1.5 text-xs px-2 py-0.5 rounded-full ${
                        stockStatus === "out" ? "bg-red-100 text-red-600" :
                        stockStatus === "low" ? "bg-amber-100 text-amber-600" :
                        "bg-emerald-100 text-emerald-600"
                      }`}>
                        {stockStatus === "out" ? "Out" : stockStatus === "low" ? "Low" : `${available} avail.`}
                      </div>
                      {book.reserved > 0 && <p className="text-xs text-gray-400 mt-1">{book.reserved} reserved</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      }

      case "md-shelves":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-gray-900">Shelf Locations</h2>
              <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full flex items-center gap-1"><Eye size={11} /> Read-only</span>
            </div>
            <div className="space-y-2">
              {[
                { code: "A01-B03-S02-P04", zone: "Zone A", status: "Active" },
                { code: "A01-B05-S01-P02", zone: "Zone A", status: "Active" },
                { code: "A02-B02-S03-P06", zone: "Zone A", status: "Active" },
                { code: "A03-B01-S04-P01", zone: "Zone A", status: "Active" },
                { code: "A03-B04-S02-P03", zone: "Zone A", status: "Active" },
                { code: "A04-B02-S01-P05", zone: "Zone A", status: "Active" },
                { code: "B01-B02-S03-P04", zone: "Zone B", status: "Active" },
                { code: "B02-B01-S01-P02", zone: "Zone B", status: "Active" },
                { code: "B02-B03-S02-P01", zone: "Zone B", status: "Active" },
                { code: "B03-B01-S04-P03", zone: "Zone B", status: "Active" },
              ].map((loc) => (
                <div key={loc.code} className="bg-white rounded-2xl border border-gray-100 flex items-center px-4 py-3 gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold font-mono text-gray-900">{loc.code}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{loc.zone}</p>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 flex-shrink-0">{loc.status}</span>
                  <button
                    onClick={() => showToast(`Viewing position: ${loc.code}`)}
                    className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-600 hover:bg-gray-50 transition-colors"
                  >
                    <Eye size={12} /> View
                  </button>
                </div>
              ))}
            </div>
          </div>
        );

      case "md-cartons":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-gray-900">Cartons</h2>
              <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full flex items-center gap-1"><Eye size={11} /> Read-only</span>
            </div>
            <div className="space-y-2">
              {[
                { name: "Carton S", dims: "24×18×6 cm", tare: "0.08 kg", max: "2 kg" },
                { name: "Carton M", dims: "32×24×8 cm", tare: "0.12 kg", max: "5 kg" },
                { name: "Carton L", dims: "40×30×12 cm", tare: "0.18 kg", max: "10 kg" },
              ].map((c) => (
                <div key={c.name} className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900 text-sm">{c.name}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{c.dims} · Tare {c.tare} · Max {c.max}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case "md-totes":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-gray-900">Totes</h2>
              <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full flex items-center gap-1"><Eye size={11} /> Read-only</span>
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
              <div className="grid grid-cols-4 px-4 py-2.5 bg-gray-50 text-xs font-medium text-gray-400 uppercase tracking-wider">
                <span>Tote ID</span>
                <span>Status</span>
                <span>Location</span>
                <span>Last Used</span>
              </div>
              {[
                { id: "TOTE-001", status: "Available", location: "Zone A", last: "09:14" },
                { id: "TOTE-002", status: "In Use", location: "Pack Zone B", last: "09:12" },
                { id: "TOTE-003", status: "Available", location: "Zone A", last: "09:00" },
                { id: "TOTE-004", status: "In Use", location: "Pack Zone A", last: "09:05" },
                { id: "TOTE-005", status: "Available", location: "Zone B", last: "08:55" },
              ].map((t) => (
                <div key={t.id} className="grid grid-cols-4 px-4 py-3 border-b border-gray-50 last:border-0 items-center">
                  <span className="text-sm font-mono text-gray-900">{t.id}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full w-fit ${t.status === "Available" ? "bg-emerald-100 text-emerald-700" : "bg-blue-100 text-blue-700"}`}>{t.status}</span>
                  <span className="text-xs text-gray-500">{t.location}</span>
                  <span className="text-xs text-gray-400 tabular-nums">{t.last}</span>
                </div>
              ))}
            </div>
          </div>
        );

      default:
        return (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-300">
            <Activity size={40} />
            <p className="text-sm text-gray-400">Select a section from the navigation</p>
          </div>
        );
    }
  };

  // ─── SHELL ─────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Desktop sidebar */}
      <div className="hidden lg:flex flex-col w-60 min-h-screen sticky top-0 h-screen overflow-y-auto flex-shrink-0">
        <Sidebar />
      </div>

      {/* Mobile sidebar overlay */}
      <AnimatePresence>
        {sidebarOpen && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSidebarOpen(false)} />
            <motion.div className="fixed left-0 top-0 bottom-0 z-50 w-60 lg:hidden shadow-xl"
              initial={{ x: -240 }} animate={{ x: 0 }} exit={{ x: -240 }} transition={{ type: "spring", damping: 25, stiffness: 200 }}>
              <Sidebar />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main */}
      <div className="flex-1 flex flex-col min-h-screen min-w-0">
        {/* Mobile top bar */}
        <div className="lg:hidden bg-white border-b border-gray-100 px-4 pt-12 pb-3 flex flex-col">
          {/* Back button — top left, above title row */}
          <div className="pb-3">
            <button
              onClick={onBackToRoles}
              className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600 active:scale-95 transition-all py-1"
            >
              <ChevronLeft size={13} />
              Back to Roles
            </button>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center">
              <Menu size={16} className="text-gray-600" />
            </button>
            <p className="font-semibold text-gray-900 flex-1 text-sm">Supervisor Console</p>
            <button onClick={onSignOut} className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center">
              <LogOut size={16} className="text-gray-500" />
            </button>
          </div>
        </div>

        <div className="flex-1 p-4 lg:p-6 overflow-y-auto">
          {renderContent()}
        </div>
      </div>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-gray-900 text-white px-4 py-3 rounded-2xl shadow-lg flex items-center gap-2 text-sm font-medium whitespace-nowrap"
          >
            <CheckCircle2 size={16} />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── HELPERS ─────────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: Order["status"] }) {
  const map: Record<Order["status"], { label: string; cls: string }> = {
    released: { label: "Released", cls: "bg-blue-100 text-blue-700" },
    picking: { label: "Picking", cls: "bg-violet-100 text-violet-700" },
    packed: { label: "Packed", cls: "bg-amber-100 text-amber-700" },
    shipped: { label: "Shipped", cls: "bg-emerald-100 text-emerald-700" },
    delivered: { label: "Delivered", cls: "bg-gray-100 text-gray-600" },
    cancelled: { label: "Cancelled", cls: "bg-red-100 text-red-600" },
  };
  const { label, cls } = map[status];
  return <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${cls}`}>{label}</span>;
}
