import { useEffect, useMemo, useState } from "react";
import {
  User, CreditCard, List, Plus, Trash2, Info, AlertCircle,
  CheckCircle2, Book as BookIcon, X, ScanLine, Loader2,
} from "lucide-react";
import type { Order } from "./mockData";
import { BarcodeScanner } from "./BarcodeScanner";
import { MobileSelect } from "./MobileSelect";
import { getCarriers, lookupBook, createOrder, type AdminCarrier } from "../api/admin";
import { ApiError } from "../api/auth";

// Payment methods — value is the API code, label is what the admin sees.
const PAYMENT_METHODS: { code: string; label: string }[] = [
  { code: "credit_card", label: "Credit card" },
  { code: "bank_transfer", label: "Bank transfer" },
  { code: "cod", label: "Cash on delivery" },
];
type PaymentStatus = "paid" | "cod";

// A checksum-valid sample ISBN used only to drive the demo barcode scanner.
const SAMPLE_SCAN_ISBN = "9780132350884";

type LineStatus = "idle" | "looking" | "notfound" | "inactive" | "error";

interface OrderLineDraft {
  id: string;
  isbnInput: string;                                        // raw 13-digit text
  matched?: { isbn13: string; title: string; unitPrice: number };
  qty: number;
  status: LineStatus;
}

function newEmptyLine(): OrderLineDraft {
  return { id: crypto.randomUUID(), isbnInput: "", qty: 1, status: "idle" };
}

interface OrdersAddFormProps {
  /** Called after the order is persisted via POST /admin/orders. */
  onCreate: (order: Order) => void;
  onCancel: () => void;
  adminDisplayName: string;
}

export function OrdersAddForm({ onCreate, onCancel, adminDisplayName }: OrdersAddFormProps) {
  // ── Customer & Shipping ───────────────────────────────────────────────────
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [carrierId, setCarrierId] = useState("");

  // ── Carriers (GET /admin/carriers) ────────────────────────────────────────
  const [carriers, setCarriers] = useState<AdminCarrier[]>([]);
  const [carriersLoading, setCarriersLoading] = useState(true);
  const [carriersError, setCarriersError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setCarriersLoading(true);
    getCarriers()
      .then((r) => { if (alive) { setCarriers(r.carriers); setCarriersError(null); } })
      .catch((e) => { if (alive) setCarriersError(e instanceof Error ? e.message : "Failed to load carriers"); })
      .finally(() => { if (alive) setCarriersLoading(false); });
    return () => { alive = false; };
  }, []);

  // ── Payment ───────────────────────────────────────────────────────────────
  const [paymentMethod, setPaymentMethod] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | "">("");

  // ── Lines ─────────────────────────────────────────────────────────────────
  const [lines, setLines] = useState<OrderLineDraft[]>([newEmptyLine()]);
  const [scanLineId, setScanLineId] = useState<string | null>(null);

  // ── Submit ────────────────────────────────────────────────────────────────
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // ── Derived ───────────────────────────────────────────────────────────────
  const subtotal = useMemo(
    () => lines.reduce((s, l) => s + (l.matched?.unitPrice ?? 0) * l.qty, 0),
    [lines],
  );
  const shippingEst = carrierId ? 45 : 0; // flat est. per spec open question
  const total = subtotal + shippingEst;

  const validLines = lines.filter((l) => l.matched && l.qty >= 1);
  const hasInvalidLine = lines.some((l) => l.isbnInput && !l.matched);

  const errors = {
    customerName: !customerName.trim(),
    phone: !phone.trim(),
    address: !address.trim(),
    carrier: !carrierId,
    paymentMethod: !paymentMethod,
    paymentStatus: !paymentStatus,
    lines: validLines.length === 0,
  };
  const errorCount = Object.values(errors).filter(Boolean).length + (hasInvalidLine ? 1 : 0);
  const canSubmit = errorCount === 0;
  const showErr = (key: keyof typeof errors) => submitted && errors[key];

  // ── Helpers ───────────────────────────────────────────────────────────────
  function updateLine(id: string, patch: Partial<OrderLineDraft>) {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }

  /** Apply a lookup result only if the line still holds the same ISBN (avoids races). */
  function applyLookup(id: string, isbn13: string, patch: Partial<OrderLineDraft>) {
    setLines((prev) =>
      prev.map((l) => (l.id === id && l.isbnInput === isbn13 ? { ...l, ...patch } : l)),
    );
  }

  /** Resolve a 13-digit ISBN against GET /admin/books/{isbn13}. */
  async function runLookup(id: string, isbn13: string) {
    updateLine(id, { status: "looking", matched: undefined });
    try {
      const book = await lookupBook(isbn13);
      if (!book.is_active) {
        applyLookup(id, isbn13, { status: "inactive", matched: undefined });
        return;
      }
      applyLookup(id, isbn13, {
        status: "idle",
        matched: { isbn13: book.isbn13, title: book.title, unitPrice: Number(book.unit_price) },
      });
    } catch (e) {
      const code = e instanceof ApiError ? e.status : 0;
      applyLookup(id, isbn13, { status: code === 404 ? "notfound" : "error", matched: undefined });
    }
  }

  function onIsbnChange(id: string, value: string) {
    const cleaned = value.replace(/\D/g, "").slice(0, 13);
    updateLine(id, { isbnInput: cleaned, matched: undefined, status: "idle" });
    if (cleaned.length === 13) runLookup(id, cleaned);
  }

  function addLine() {
    setLines((prev) => [...prev, newEmptyLine()]);
  }

  function removeLine(id: string) {
    setLines((prev) => (prev.length === 1 ? [newEmptyLine()] : prev.filter((l) => l.id !== id)));
  }

  function handleScan(barcode: string) {
    const cleaned = barcode.replace(/\D/g, "").slice(0, 13);
    if (scanLineId) {
      updateLine(scanLineId, { isbnInput: cleaned, matched: undefined, status: "idle" });
      if (cleaned.length === 13) runLookup(scanLineId, cleaned);
    }
    setScanLineId(null);
  }

  async function handleCreate() {
    setSubmitted(true);
    setSubmitError(null);
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      const res = await createOrder({
        customer: {
          customer_name: customerName.trim(),
          phone: phone.trim(),
          ...(email.trim() ? { email: email.trim() } : {}),
        },
        shipping_address: address.trim(),
        carrier_id: carrierId,
        payment_method: paymentMethod,
        payment_status: paymentStatus as PaymentStatus,
        lines: validLines.map((l) => ({ isbn13: l.matched!.isbn13, qty: l.qty })),
      });
      onCreate(mapResponseToOrder(res, carriers, adminDisplayName));
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "Failed to create order. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4 pb-28">
      {scanLineId && (
        <BarcodeScanner
          prompt="Point camera at the book's barcode"
          simulatedValue={SAMPLE_SCAN_ISBN}
          onScan={handleScan}
          onCancel={() => setScanLineId(null)}
        />
      )}
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs text-gray-400">Orders &nbsp;·&nbsp; Admin manual entry</p>
          <h2 className="text-gray-900">Create new order</h2>
        </div>
        <div className="hidden md:flex items-center gap-1.5 text-xs text-gray-500 bg-blue-50 border border-blue-100 rounded-full px-3 py-1.5">
          <Info size={12} className="text-blue-500" />
          Phase 1 — will be created in <span className="font-semibold text-blue-700">released</span> status
        </div>
      </div>

      {/* Validation banner */}
      {submitted && errorCount > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-3">
          <AlertCircle size={16} className="text-red-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-red-900">
              Can't create order — {errorCount} {errorCount === 1 ? "field needs" : "fields need"} attention
            </p>
            <p className="text-xs text-red-700 mt-0.5">
              Fix the highlighted fields below. At least one order line with a valid ISBN-13 and qty ≥ 1 is required.
            </p>
          </div>
        </div>
      )}

      {/* Submit error banner */}
      {submitError && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-3">
          <AlertCircle size={16} className="text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-800">{submitError}</p>
        </div>
      )}

      {/* Two-column header: Customer & Shipping | Payment */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Customer & Shipping */}
        <section className="bg-white rounded-2xl border border-gray-100 p-4 md:p-5">
          <div className="flex items-center gap-2 mb-4">
            <User size={15} className="text-blue-500" />
            <h3 className="text-sm font-semibold text-gray-900">Customer &amp; Shipping</h3>
          </div>
          <div className="space-y-3">
            <Field label="Customer name" required error={showErr("customerName") ? "Customer name is required" : undefined}>
              <input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Somchai Tanaka"
                className={inputCls(showErr("customerName"))}
              />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Phone" required error={showErr("phone") ? "Phone is required" : undefined}>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="08x-xxx-xxxx"
                  className={inputCls(showErr("phone"))}
                />
              </Field>
              <Field label="Email">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className={inputCls(false)}
                />
              </Field>
            </div>

            <Field label="Shipping address" required error={showErr("address") ? "Shipping address is required" : undefined}>
              <textarea
                rows={3}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House no, street, sub-district, district, province, postcode"
                className={inputCls(showErr("address"))}
              />
            </Field>

            <Field
              label="Carrier"
              required
              error={
                showErr("carrier") ? "Select a carrier" :
                carriersError ? carriersError : undefined
              }
            >
              <MobileSelect
                value={carrierId}
                onChange={setCarrierId}
                disabled={carriersLoading || !!carriersError}
                title="Select carrier"
                placeholder={carriersLoading ? "Loading carriers…" : carriersError ? "Couldn't load carriers" : "Select carrier…"}
                options={carriers.map((c) => ({ value: String(c.carrier_id), label: c.carrier_name }))}
                className={inputCls(showErr("carrier"))}
              />
            </Field>
          </div>
        </section>

        {/* Payment */}
        <section className="bg-white rounded-2xl border border-gray-100 p-4 md:p-5">
          <div className="flex items-center gap-2 mb-4">
            <CreditCard size={15} className="text-blue-500" />
            <h3 className="text-sm font-semibold text-gray-900">Payment</h3>
          </div>
          <div className="space-y-3">
            <Field label="Payment method" required error={showErr("paymentMethod") ? "Select a payment method" : undefined}>
              <MobileSelect
                value={paymentMethod}
                onChange={setPaymentMethod}
                title="Payment method"
                placeholder="Select method…"
                options={PAYMENT_METHODS.map((m) => ({ value: m.code, label: m.label }))}
                className={inputCls(showErr("paymentMethod"))}
              />
            </Field>

            <Field label="Payment status" required error={showErr("paymentStatus") ? "Select payment status" : undefined}>
              <div className="grid grid-cols-2 gap-2">
                {(["paid", "cod"] as PaymentStatus[]).map((s) => {
                  const selected = paymentStatus === s;
                  const err = showErr("paymentStatus");
                  return (
                    <label
                      key={s}
                      className={`flex items-center gap-2 px-3 py-2 border rounded-lg cursor-pointer text-sm transition-colors ${
                        selected
                          ? "border-blue-500 bg-blue-50/60"
                          : err
                          ? "border-red-300 bg-red-50"
                          : "border-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="payment-status"
                        checked={selected}
                        onChange={() => setPaymentStatus(s)}
                        className="accent-blue-600"
                      />
                      <span className="flex items-center gap-1.5">
                        <span className={`w-1.5 h-1.5 rounded-full ${s === "paid" ? "bg-emerald-500" : "bg-amber-500"}`} />
                        {s === "paid" ? "Paid" : "COD"}
                      </span>
                    </label>
                  );
                })}
              </div>
            </Field>

            <div className="mt-2 p-3 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-600 flex gap-2">
              <Info size={13} className="text-gray-500 flex-shrink-0 mt-0.5" />
              For <strong className="font-semibold text-gray-700">COD</strong>, payment is collected by the carrier on delivery. For <strong className="font-semibold text-gray-700">Paid</strong>, the order is eligible for the next Wave Builder run immediately.
            </div>
          </div>
        </section>
      </div>

      {/* Order Lines */}
      <section className="bg-white rounded-2xl border border-gray-100 p-4 md:p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <List size={15} className="text-blue-500" />
            <h3 className="text-sm font-semibold text-gray-900">Order lines</h3>
          </div>
          <div className="hidden sm:flex text-xs text-gray-400 items-center gap-1.5">
            <ScanLine size={12} />
            Scan or type ISBN-13 — title &amp; price auto-fill from Book Catalog
          </div>
        </div>

        {/* Lines — Desktop table */}
        <div className="hidden md:block">
          <table className="w-full text-sm">
            <thead className="text-xs uppercase tracking-wide text-gray-400 border-b border-gray-100">
              <tr>
                <th className="text-left py-2 font-medium w-[45%]">ISBN-13 / Title</th>
                <th className="text-right py-2 font-medium">Unit price</th>
                <th className="text-right py-2 font-medium w-24">Qty</th>
                <th className="text-right py-2 font-medium">Subtotal</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {lines.map((line) => {
                const lineSubtotal = (line.matched?.unitPrice ?? 0) * line.qty;
                const bad = line.status === "notfound" || line.status === "inactive" || line.status === "error";
                return (
                  <tr key={line.id} className={bad ? "bg-red-50/40" : ""}>
                    <td className="py-2.5 pr-3 align-top">
                      {line.matched ? (
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-11 rounded shadow-sm flex items-center justify-center text-white flex-shrink-0 bg-gray-400">
                            <BookIcon size={14} />
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-gray-900 text-sm truncate">{line.matched.title}</p>
                            <p className="font-mono text-xs text-gray-400">{line.matched.isbn13}</p>
                          </div>
                          <button
                            onClick={() => updateLine(line.id, { matched: undefined, isbnInput: "", status: "idle" })}
                            className="ml-auto text-gray-300 hover:text-gray-600"
                            title="Change book"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <div className="relative">
                          <div className="flex items-center gap-2">
                            <div className="relative flex-1">
                              <input
                                value={line.isbnInput}
                                onChange={(e) => onIsbnChange(line.id, e.target.value)}
                                placeholder="Scan or type ISBN-13"
                                className={`w-full px-3 py-2 border rounded-lg text-sm font-mono outline-none focus:ring-2 focus:ring-blue-200 ${
                                  bad ? "border-red-300 bg-red-50" : "border-gray-200 focus:border-blue-400"
                                }`}
                              />
                              {line.status === "looking" && (
                                <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 animate-spin" />
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => setScanLineId(line.id)}
                              title="Scan barcode to add book"
                              className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 border border-blue-200 bg-blue-50 text-blue-600 rounded-lg text-xs font-medium hover:bg-blue-100"
                            >
                              <ScanLine size={14} /> Scan
                            </button>
                          </div>
                          <LineStatusHint status={line.status} />
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 text-right text-gray-700 tabular-nums">
                      {line.matched ? `฿ ${line.matched.unitPrice.toFixed(2)}` : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="py-2.5 pr-1">
                      <input
                        type="number"
                        min={1}
                        value={line.qty}
                        onChange={(e) => updateLine(line.id, { qty: Math.max(0, Number(e.target.value) || 0) })}
                        className={`w-20 px-2 py-1.5 border rounded-lg text-sm text-right tabular-nums outline-none ${
                          submitted && line.matched && line.qty < 1
                            ? "border-red-300 bg-red-50"
                            : "border-gray-200 focus:border-blue-400 focus:ring-2 focus:ring-blue-200"
                        }`}
                      />
                    </td>
                    <td className="py-2.5 text-right font-medium text-gray-900 tabular-nums">
                      {line.matched ? `฿ ${lineSubtotal.toFixed(2)}` : <span className="text-gray-300 font-normal">—</span>}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        onClick={() => removeLine(line.id)}
                        className="text-gray-300 hover:text-red-500"
                        title="Remove line"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Lines — Mobile cards */}
        <div className="md:hidden space-y-3">
          {lines.map((line) => {
            const lineSubtotal = (line.matched?.unitPrice ?? 0) * line.qty;
            const bad = line.status === "notfound" || line.status === "inactive" || line.status === "error";
            return (
              <div key={line.id} className={`border rounded-xl p-3 ${bad ? "bg-red-50/40 border-red-200" : "border-gray-200"}`}>
                {line.matched ? (
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-11 rounded shadow-sm flex items-center justify-center text-white flex-shrink-0 bg-gray-400">
                      <BookIcon size={14} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-gray-900 text-sm truncate">{line.matched.title}</p>
                      <p className="font-mono text-xs text-gray-400 truncate">{line.matched.isbn13}</p>
                    </div>
                    <button
                      onClick={() => updateLine(line.id, { matched: undefined, isbnInput: "", status: "idle" })}
                      className="text-gray-300 hover:text-gray-600 flex-shrink-0"
                      title="Change book"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1 min-w-0">
                        <input
                          value={line.isbnInput}
                          onChange={(e) => onIsbnChange(line.id, e.target.value)}
                          placeholder="Scan or type ISBN-13"
                          className={`w-full px-3 py-2 border rounded-lg text-sm font-mono outline-none focus:ring-2 focus:ring-blue-200 ${
                            bad ? "border-red-300 bg-red-50" : "border-gray-200 focus:border-blue-400"
                          }`}
                        />
                        {line.status === "looking" && (
                          <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 animate-spin" />
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setScanLineId(line.id)}
                        title="Scan barcode"
                        className="flex-shrink-0 p-2 border border-blue-200 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100"
                      >
                        <ScanLine size={16} />
                      </button>
                    </div>
                    <LineStatusHint status={line.status} />
                  </div>
                )}
                {/* Price, Qty, Subtotal row */}
                <div className="flex items-center justify-between mt-3 pt-2 border-t border-gray-100">
                  <div className="flex items-center gap-3">
                    <div className="text-xs text-gray-500">
                      {line.matched ? `฿${line.matched.unitPrice.toFixed(0)}` : "—"} ×
                    </div>
                    <input
                      type="number"
                      min={1}
                      value={line.qty}
                      onChange={(e) => updateLine(line.id, { qty: Math.max(0, Number(e.target.value) || 0) })}
                      className={`w-14 px-2 py-1 border rounded-lg text-sm text-center tabular-nums outline-none ${
                        submitted && line.matched && line.qty < 1
                          ? "border-red-300 bg-red-50"
                          : "border-gray-200 focus:border-blue-400 focus:ring-2 focus:ring-blue-200"
                      }`}
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium text-gray-900 tabular-nums">
                      {line.matched ? `฿ ${lineSubtotal.toFixed(0)}` : "—"}
                    </span>
                    <button
                      onClick={() => removeLine(line.id)}
                      className="text-gray-300 hover:text-red-500 p-1"
                      title="Remove line"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <button
          onClick={addLine}
          className="mt-3 text-sm text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1.5"
        >
          <Plus size={14} /> Add line
        </button>

        {submitted && errors.lines && (
          <p className="mt-2 text-xs text-red-600 flex items-center gap-1">
            <AlertCircle size={11} /> At least one valid line is required (ISBN found in catalog, qty ≥ 1)
          </p>
        )}

        {/* Totals */}
        <div className="mt-5 pt-4 border-t border-gray-100 flex justify-end">
          <div className="w-full max-w-xs space-y-1.5 text-sm">
            <div className="flex justify-between text-gray-500">
              <span>Subtotal ({validLines.reduce((n, l) => n + l.qty, 0)} {validLines.reduce((n, l) => n + l.qty, 0) === 1 ? "book" : "books"})</span>
              <span className="tabular-nums">฿ {subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-gray-500">
              <span>Shipping (est.)</span>
              <span className="tabular-nums">฿ {shippingEst.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-base font-semibold text-gray-900 pt-1.5 border-t border-gray-100">
              <span>Order total</span>
              <span className="tabular-nums">฿ {total.toFixed(2)}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Sticky footer */}
      <div className="fixed left-0 right-0 lg:left-60 bottom-0 bg-white border-t border-gray-200 px-4 md:px-8 py-3 flex items-center justify-between z-10 overflow-x-hidden">
        <div className="text-xs text-gray-500 hidden md:flex items-center gap-2">
          <CheckCircle2 size={13} className={canSubmit ? "text-emerald-500" : "text-gray-300"} />
          Created by <span className="font-medium text-gray-700">{adminDisplayName} (admin)</span>
          <span className="text-gray-300">·</span>
          audited as <code className="font-mono text-[11px] bg-gray-100 px-1.5 py-0.5 rounded">order_created</code>
        </div>
        <div className="flex items-center gap-2 ml-auto">
          <button
            onClick={onCancel}
            disabled={submitting}
            className="px-4 py-2 border border-gray-200 bg-white text-sm rounded-lg text-gray-700 hover:bg-gray-50 font-medium disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            disabled={submitting || (submitted && !canSubmit)}
            className={`px-5 py-2 text-sm rounded-lg font-medium shadow-sm flex items-center gap-2 ${
              submitting || (submitted && !canSubmit)
                ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                : "bg-blue-600 hover:bg-blue-700 text-white"
            }`}
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
            {submitting ? "Creating…" : "Create Order"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Map the API response to the local Order shape used by the orders table ───
function mapResponseToOrder(
  res: import("../api/admin").CreateOrderResponse,
  carriers: AdminCarrier[],
  adminDisplayName: string,
): Order {
  const carrierName =
    carriers.find((c) => String(c.carrier_id) === String(res.carrier_id))?.carrier_name ?? res.carrier_id;

  const now = new Date();
  const ts = res.created_at
    ? formatTimestamp(new Date(res.created_at))
    : formatTimestamp(now);

  const status = (["released", "picking", "packed", "shipped", "delivered", "cancelled"] as const)
    .includes(res.status as Order["status"])
    ? (res.status as Order["status"])
    : "released";

  return {
    id: res.order_id,
    orderNumber: res.order_number,
    customer: res.customer.customer_name,
    channel: "Admin",
    lines: Number(res.line_count),
    value: Number(res.order_total),
    status,
    releasedAt: res.released_at
      ? formatTimestamp(new Date(res.released_at)).split(" ")[1]
      : formatTimestamp(now).split(" ")[1],
    updatedAt: ts,
    wave: "—",
    carrier: carrierName,
    address: res.shipping_address,
    statusHistory: [
      { status, changedAt: ts, changedBy: res.created_by ?? adminDisplayName, note: "Manual entry by admin" },
    ],
  };
}

function formatTimestamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function LineStatusHint({ status }: { status: LineStatus }) {
  if (status === "notfound") {
    return <p className="mt-1 text-xs text-red-600 flex items-center gap-1"><AlertCircle size={11} /> ISBN not found in catalog</p>;
  }
  if (status === "inactive") {
    return <p className="mt-1 text-xs text-red-600 flex items-center gap-1"><AlertCircle size={11} /> Title is inactive and cannot be ordered</p>;
  }
  if (status === "error") {
    return <p className="mt-1 text-xs text-red-600 flex items-center gap-1"><AlertCircle size={11} /> Lookup failed — check connection and retry</p>;
  }
  return null;
}

function inputCls(hasError?: boolean) {
  return `w-full px-3 py-2 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-200 ${
    hasError ? "border-red-300 bg-red-50" : "border-gray-200 focus:border-blue-400 bg-white"
  }`;
}

interface FieldProps {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}

function Field({ label, required, error, children }: FieldProps) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-700 mb-1">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
      {error && (
        <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
          <AlertCircle size={11} /> {error}
        </p>
      )}
    </div>
  );
}
