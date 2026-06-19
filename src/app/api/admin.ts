// Admin API client — generated against swagger.json (Warehouse API v1.0.0)
// Covers the /api/v1/admin/* routes used by the Admin Portal:
//   GET  /admin/carriers          — list active carriers
//   GET  /admin/books/{isbn13}    — look up a catalog title by ISBN-13
//   POST /admin/orders            — create a manual order
// Reuses the shared `request` helper (auth header, VPN header, error mapping).

import { request } from "./auth";

// ---------- Types (from swagger schemas) ----------

/** Item from GET /api/v1/admin/carriers */
export interface AdminCarrier {
  carrier_id: string;
  carrier_code: string;
  carrier_name: string;
}

export interface CarriersResponse {
  carriers: AdminCarrier[];
}

/** GET /api/v1/admin/books/{isbn13} → 200 */
export interface BookLookup {
  isbn13: string;
  title: string;
  /** Decimal string, e.g. "295.00" */
  unit_price: string;
  is_active: boolean;
}

/** Request body for POST /api/v1/admin/orders */
export interface CreateOrderRequest {
  customer: {
    customer_name: string;
    phone: string;
    email?: string;
  };
  shipping_address: string;
  /** Active carrier_id from GET /admin/carriers */
  carrier_id: string | number;
  /** credit_card | bank_transfer | cod */
  payment_method: string;
  /** paid | cod */
  payment_status: string;
  /** At least one order line */
  lines: { isbn13: string; qty: number }[];
}

/** Line item in the create-order response */
export interface CreatedOrderLine {
  order_line_id: string;
  line_number: number | string;
  isbn13: string;
  title: string;
  unit_price: string;
  qty: number | string;
  line_subtotal: string;
  status: string;
}

/** POST /api/v1/admin/orders → 201 */
export interface CreateOrderResponse {
  order_id: string;
  order_number: string;
  status: string;
  sales_channel: string;
  customer: {
    customer_id: string;
    customer_name: string;
    phone: string;
    email: string | null;
  };
  shipping_address: string;
  carrier_id: string;
  payment_method: string;
  payment_status: string;
  line_count: number | string;
  order_total: string;
  lines: CreatedOrderLine[];
  released_at?: string;
  created_by?: string;
  created_at?: string;
}

// ---------- Endpoints ----------

/** List active carriers for the manual-order carrier picker. */
export function getCarriers(): Promise<CarriersResponse> {
  return request<CarriersResponse>("/admin/carriers");
}

/**
 * Look up a catalog title by checksum-valid ISBN-13.
 * Throws ApiError(404) when the ISBN is not in the catalog.
 */
export function lookupBook(isbn13: string): Promise<BookLookup> {
  return request<BookLookup>(`/admin/books/${encodeURIComponent(isbn13)}`);
}

/** Create a manual order. Resolves with the persisted order (201). */
export function createOrder(payload: CreateOrderRequest): Promise<CreateOrderResponse> {
  return request<CreateOrderResponse>("/admin/orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// ---------- Orders inbox ----------

/** Query params for GET /api/v1/admin/orders (all optional). */
export interface AdminOrdersQuery {
  /** Partial, case-insensitive customer-name match. */
  q?: string;
  /** Created date lower bound (inclusive), YYYY-MM-DD or ISO 8601. */
  created_from?: string;
  /** Created date upper bound (inclusive), YYYY-MM-DD or ISO 8601. */
  created_to?: string;
  /** Optional order status filter (e.g. "released"). */
  status?: string;
  /** 1-based page number. */
  page?: number;
  /** Page size (default 20, max 100). */
  limit?: number;
}

/** One row in the admin Orders inbox (GET /api/v1/admin/orders → 200 data[]). */
export interface AdminOrderListItem {
  order_id: string;
  order_number: string;
  customer_name: string;
  carrier_name: string;
  status: string;
  /** May arrive as number or numeric string. */
  line_count: number | string;
  /** Decimal string, e.g. "890.00". */
  order_total: string;
  created_at: string;
}

/** GET /api/v1/admin/orders → 200 (paged envelope). */
export interface AdminOrdersResponse {
  data: AdminOrderListItem[];
  /** page / limit / total may arrive as number or numeric string. */
  page: number | string;
  limit: number | string;
  total: number | string;
}

/** Build a `?a=b&c=d` string, skipping undefined/null/empty values. */
function adminQs(params: Record<string, unknown>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

/** List orders for the admin Orders inbox, with optional search / date / status filters. */
export function listAdminOrders(query: AdminOrdersQuery = {}): Promise<AdminOrdersResponse> {
  return request<AdminOrdersResponse>(
    `/admin/orders${adminQs(query as Record<string, unknown>)}`,
  );
}

// ---------- Dashboard ----------

/** Tile counts from GET /api/v1/dashboard/kpis (each may arrive as number or numeric string). */
export interface DashboardKpiTiles {
  orders_today: number | string;
  waves_in_flight: number | string;
  tours_in_progress: number | string;
  packed_cartons: number | string;
  ready_to_dispatch: number | string;
}

/** GET /api/v1/dashboard/kpis → 200 */
export interface DashboardKpis {
  /** ISO timestamp the snapshot was computed. */
  as_of: string;
  tiles: DashboardKpiTiles;
}

/** Daily Operations KPI tiles for the admin dashboard. */
export function getDashboardKpis(): Promise<DashboardKpis> {
  return request<DashboardKpis>("/dashboard/kpis");
}
