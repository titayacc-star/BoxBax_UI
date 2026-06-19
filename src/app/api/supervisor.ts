// Supervisor API client — Warehouse API v1.0.0 (/api/v1/*).
// Covers the read-only Phase 1 routes consumed by the Supervisor console:
//   GET /orders               — Orders Inbox (status / date filters, paged)
//   GET /orders/{order_id}    — Order Detail (header + lines)
//   GET /waves/candidates     — Wave Builder candidates (grouped by carrier cut-off)
//   GET /waves/board          — Wave Board Kanban (search + column filters)
//
// NOTE: swagger documents the query parameters for these routes but NOT the
// response bodies (no schema, no components). The shapes below mirror the one
// fully-documented order object (the POST /admin/orders 201 response) and are
// consumed through tolerant mappers in the UI, so unexpected field names
// degrade gracefully instead of crashing.

import { request } from "./auth";

// ---------- Query params ----------

export interface OrdersQuery {
  status?: "released" | "picking" | "packed" | "shipped";
  date_from?: string; // YYYY-MM-DD
  date_to?: string;   // YYYY-MM-DD
  sort?: string;      // default "-released_at" ("-" prefix = desc)
  page?: number;
  page_size?: number;
}

export interface WaveCandidatesQuery {
  carrier_id?: string | number;
  wave_window_id?: string | number;
}

export interface WaveBoardQuery {
  q?: string;
  status?: string;     // column filter
  picker_id?: string;
}

// ---------- Loose response shapes (bodies undocumented in swagger) ----------

/** A single order as returned by the orders list / detail. All fields optional
 *  because the exact backend shape isn't pinned by swagger; mappers fall back. */
export interface ApiOrder {
  order_id?: string;
  id?: string;
  order_number?: string;
  status?: string;
  sales_channel?: string;
  customer?: { customer_name?: string; name?: string; phone?: string; email?: string | null } | string;
  customer_name?: string;
  shipping_address?: string;
  address?: string;
  carrier_id?: string | number;
  carrier_name?: string;
  carrier?: string | { carrier_id?: string | number; carrier_name?: string; name?: string };
  wave?: string;
  wave_id?: string;
  line_count?: number | string;
  lines?: ApiOrderLine[] | number;
  order_total?: string | number;
  value?: number;
  released_at?: string;
  created_at?: string;
  updated_at?: string;
  [k: string]: unknown;
}

export interface ApiOrderLine {
  order_line_id?: string;
  line_id?: number | string;
  line_number?: number | string;
  isbn13?: string;
  isbn?: string;
  title?: string;
  name?: string;
  unit_price?: string | number;
  qty?: number | string;
  line_subtotal?: string | number;
  status?: string;
  [k: string]: unknown;
}

/** Wave card / board column entry. Field names are best-effort. */
export interface ApiWave {
  wave_id?: string;
  id?: string;
  wave_number?: string;
  column?: string;
  status?: string;
  order_count?: number | string;
  orders?: number | string;
  line_count?: number | string;
  progress?: number | string;
  pickers?: string[];
  sla_risk?: string;
  [k: string]: unknown;
}

/** Wave Builder candidate group (by carrier cut-off). */
export interface ApiWaveCandidateGroup {
  carrier_id?: string | number;
  carrier_name?: string;
  cutoff?: string;
  wave_window_id?: string | number;
  order_count?: number | string;
  line_count?: number | string;
  tours_required?: number | string;
  orders?: ApiOrder[];
  [k: string]: unknown;
}

// Generic list envelopes the backend might use; the extractor tries each.
type ListEnvelope<T> = { orders?: T[]; waves?: T[]; candidates?: T[]; data?: T[]; items?: T[] } | T[];

/** Pull an array out of whatever envelope the endpoint returns. */
export function extractList<T>(res: ListEnvelope<T>, ...keys: string[]): T[] {
  if (Array.isArray(res)) return res;
  const obj = res as Record<string, unknown>;
  for (const k of [...keys, "data", "items"]) {
    if (Array.isArray(obj[k])) return obj[k] as T[];
  }
  return [];
}

// ---------- Helpers ----------

function qs(params: Record<string, unknown>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

/** Carrier reference row (GET /carriers). Field names are best-effort. */
export interface RefCarrier {
  carrier_id?: string | number;
  carrier_code?: string;
  carrier_name?: string;
  name?: string;
  [k: string]: unknown;
}

// ---------- Endpoints ----------

/** Carriers reference (read-only) — available to non-admin roles. Use for id→name. */
export function getCarriersRef(): Promise<ListEnvelope<RefCarrier>> {
  return request<ListEnvelope<RefCarrier>>("/carriers");
}

/** Orders Inbox. Returns the raw envelope; use extractList(res, "orders"). */
export function getOrders(query: OrdersQuery = {}): Promise<ListEnvelope<ApiOrder>> {
  return request<ListEnvelope<ApiOrder>>(`/orders${qs(query as Record<string, unknown>)}`);
}

/** Read-only Order Detail. */
export function getOrder(orderId: string): Promise<ApiOrder> {
  return request<ApiOrder>(`/orders/${encodeURIComponent(orderId)}`);
}

/** Wave Builder candidates grouped by carrier cut-off. */
export function getWaveCandidates(
  query: WaveCandidatesQuery = {},
): Promise<ListEnvelope<ApiWaveCandidateGroup>> {
  return request<ListEnvelope<ApiWaveCandidateGroup>>(
    `/waves/candidates${qs(query as Record<string, unknown>)}`,
  );
}

/** Wave Board Kanban. Use extractList(res, "waves"). */
export function getWaveBoard(query: WaveBoardQuery = {}): Promise<ListEnvelope<ApiWave>> {
  return request<ListEnvelope<ApiWave>>(`/waves/board${qs(query as Record<string, unknown>)}`);
}
