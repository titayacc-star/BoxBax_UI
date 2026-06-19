# Admin Manual Order Entry — Design Notes

Companion document for `admin-manual-order-entry-prototype.html`.

## Overview

A web screen used by the **Warehouse Administrator** (Pranee S.) to manually create customer orders in Phase 1, where no marketplace, storefront, or OMS feed exists yet. The admin types or scans the customer + payment details and order lines, hits **Create Order**, and the order lands in the Supervisor's Orders Inbox in `released` status, eligible for the next Wave Builder run.

Source spec: `phase-1-supervisor-console.md`, Method 2 (Page 11) and acceptance criteria 35–39.

---

## 1. Lens 1 — Intent & Screen Goals

| Screen | User intent | Screen goal | Primary action | Secondary actions | Failure modes |
|---|---|---|---|---|---|
| 1. Orders Inbox | "I need to add a phone-in order before the wave cuts off." | Show the day's released/picking/packed/shipped orders and expose the Admin-only `+ Add Order` entry point. | `+ Add Order` (Admin only) | Filter, search, open order detail | Empty inbox (no orders today) |
| 2. Add Order — Empty | "Capture this customer's order cleanly, line by line." | Single-screen form covering customer, payment, and lines. | `Create Order` | Cancel, `+ Add Line` | First load with no data |
| 3. Add Order — ISBN autocomplete | "I half-remember the ISBN — find the book." | Inline lookup against Book Catalog with title + price visible. | Pick the right suggestion | Keep typing, ESC to dismiss | No matches yet (typing) |
| 4. Add Order — Ready to create | "Review and commit." | Show the assembled order with running total. | `Create Order` | Edit any section, remove a line | n/a |
| 5. Add Order — Validation errors | "Why won't it save?" | Tell the admin exactly which fields are missing and where. | Fix the fields | Cancel | Multiple required fields blank, qty=0 |
| 6. Add Order — ISBN not found | "The book I scanned isn't in the catalog." | Block the bad line without losing the rest. Offer a path forward. | Search Books | Remove the bad line | n/a |
| 7. Order Created — Success | "Did it work?" | Confirm the persist and surface the new order in the inbox. | View the new order | `+ Add Order` again | Server error (out of scope here) |

The form has **one primary action** (`Create Order`). Everything else is secondary. The footer is sticky so that primary action is always reachable as the admin scrolls through long order line lists.

---

## 2. Lens 2 — Information Architecture

### Sitemap

```
Supervisor Console (left nav)
└─ Orders
   ├─ Inbox ───────────► [+ Add Order] (Admin only, AC #35)
   │                       │
   │                       └─► Add Order form ───► Create ───► back to Inbox + toast
   │                              │   ▲                                 │
   │                              │   └── Cancel ───────────────────────┘
   │                              │
   │                              ├── ISBN autocomplete (inline panel)
   │                              ├── Validation error state (banner + per-field)
   │                              └── ISBN-not-found state (per-line)
   └─ Order Detail (read-only, Phase 1)
```

### Navigation model

Persistent left rail (Supervisor Console). The Add Order form is a **full-page route** under Orders, not a modal. Reason: it's a focus task with ~12 fields and a variable-length lines table — too much for a dialog, and the admin needs the full canvas. Modal is reserved for short confirmations.

### Per-screen content hierarchy

**Inbox** — H1 "Inbox" → status filter row → `+ Add Order` (top-right, Admin only) → orders table sorted by `released_at` desc.

**Add Order form** — Two equal columns at the top (`Customer & Shipping` | `Payment`) → full-width `Order lines` table below → sticky footer (`Cancel`, `Create Order`). The two-column header is exactly what the spec describes ("left column Customer & Shipping, right column Payment"). Putting Order lines below — not in a third column — is intentional: lines are variable length, the running total needs space, and ISBN autocomplete needs full width to show title + price + meta.

**Filled / review screens** (3, 4, 6) — Once a section is filled, it collapses to a one-line **summary card** with an inline Edit link. This reduces scroll while keeping the data visible. Pattern: progressive summarisation.

---

## 3. Lens 3 — Psychology & Interaction

The non-obvious calls:

- **`+ Add Order` button position.** Top-right of the Orders Inbox, primary color. This is the only place in the Supervisor Console with a write action for orders in Phase 1, so it needs to feel like an obvious tool the admin reaches for — not an "advanced action" buried in a menu. Hidden entirely for non-admin roles (AC #35), not just disabled — disabled buttons are confusing in role-based UIs.

- **Admin role badge in the sidebar avatar.** A small green `ADMIN` pill next to "Pranee S." This makes it visible *why* the admin sees `+ Add Order` and the supervisor sitting next to her doesn't. Avoids "why can't I see that button?" support tickets.

- **ISBN-first line entry.** The first column in the lines table is ISBN, not title. The admin always has the ISBN (printed on the back of the book or in the customer's message). Title and price are derived. Putting them in editable inputs would invite the admin to type them and create catalog-divergent data.

- **Auto-fill is immediate and visible.** When the ISBN matches, the title appears beside the input within the same row (no separate "Look up" button). The lookup is the typing — there's no extra step. This is the spec ("System auto-fill title and unit price") rendered as a real interaction pattern.

- **ISBN-not-found doesn't reset the form.** When the catalog lookup fails, only the bad line is flagged red; everything else stays. Losing 10 minutes of typing because one book wasn't in the catalog is a trust-killer.

- **Validation strategy: hybrid.** Required-field errors surface **on submit** (not on blur) — the admin is going head-down through the form and constant red flashes would feel hostile. The on-submit error banner gives a roll-up count ("4 fields need attention") plus per-field hints. ISBN-not-found, by contrast, is **inline** (debounced after typing settles) because the admin can fix it immediately.

- **Sticky footer with role attribution.** "Created by Pranee S. (admin) · will be audited as `order_created`" reminds the admin every action is logged (AC #34, #39). Light deterrent for sloppy entries; helps audit traceability mentally.

- **Success toast with the new order number prominent.** `ORD-20260531-0043` is the thing the admin will read back to the customer on the phone. It's surfaced large, monospace, and copyable. The toast also includes a "View" link to jump to the new order.

- **Highlighted new row in the inbox.** Green ring + green tint on the just-created row for ~3 seconds. Saves the admin from scanning the list for the order they just created (it's at the top because the list is `released_at` desc, but the highlight removes any doubt).

- **No "Save as draft."** Phase 1 is happy-path only — draft orders would be a new state machine. The Cancel button confirms before discarding if any field is dirty (not shown but flagged as an open question below).

---

## 4. Lens 4 — UI Patterns Chosen

| Screen / area | Pattern used | Why this pattern | Alternative considered |
|---|---|---|---|
| Orders Inbox | **Data table with top-bar actions** | Standard inventory/orders pattern (Shopify, Linear, NetSuite) — admin recognises it instantly. | Card list — rejected, too low-density for an ops console. |
| `+ Add Order` button | **Primary CTA in top-right** | Convention in every CRUD admin tool (Shopify, Stripe, Notion). Eye lands on it without a search. | Floating action button — rejected, FABs are a mobile pattern. |
| Add Order form layout | **Full-page form, two-column header + full-width lines table + sticky footer** | Matches Shopify's Draft Order, Stripe Invoice creation, QuickBooks New Invoice. | Side-panel drawer — rejected, too narrow for lines table + autocomplete. Modal — same reason. |
| ISBN entry | **Search-as-you-type autocomplete** with rich items (title, ISBN, price) | Industry standard — Amazon Vendor Central, Shopify product picker. Removes a two-step "search then add" flow. | Separate modal product picker — rejected, slower and breaks scan-keyboard flow. |
| Carrier / payment method | **Native `<select>` dropdown** | Carrier list is small (≤8) and seeded — autocomplete adds no value. Native control is keyboard-friendly and accessible by default. | Combobox/autocomplete — overkill. |
| Payment status | **Two-option radio with status dots** (Paid / COD) | Binary choice with semantic colour (green / amber). Radios beat select for ≤3 visible options. | Toggle — rejected, "Paid vs COD" isn't a true binary on/off. |
| Customer / Payment after fill | **Collapse to summary card with inline Edit** | Reduces scroll once the section is done; review pattern from checkout flows. | Always expanded — rejected, the lines table is the focus point. |
| Validation errors | **On-submit banner + per-field inline messages** | Banner gives the "what's wrong" overview; per-field tells the admin where to look (AC #37: "block save and display the failing field inline"). | Only-banner — rejected, doesn't pinpoint. Only-inline — rejected, requires the admin to scan the whole form. |
| ISBN-not-found | **Inline red row with link to Books catalog** | Spec wording: "block the line and display 'ISBN not found in catalog'." Keeps the rest of the form intact. | Toast — rejected, leaves the bad line unflagged. |
| Success | **Toast + highlighted new row + return to inbox** | Classic CRUD-create pattern (Linear, Jira). Confirms persist + shows landing place. | Open the new order detail — rejected, the spec says return to the Orders Inbox. |
| Currency | **Thai Baht (฿) symbol, two-decimal format** | The seeded carriers (Flash / Kerry / J&T / Thai Post / Best / Ninja) signal a Thailand deployment. Currency localisation reinforces realism. | USD / generic — rejected, doesn't fit the seeded carrier list. |

---

## 5. Design tokens

- **Accent:** Tailwind blue scale aliased to `accent` (`#2563eb` primary). Used for primary buttons, links, active nav, highlighted inputs.
- **Status colors:** Released = blue, Picking = amber, Packed = green, Shipped = neutral. Consistent with the spec's status taxonomy.
- **Validation:** red-600 borders + red-50 backgrounds for invalid fields, red-700 message text.
- **Typography:** Inter, 14px body, 12px supporting text, 18px H1.
- **Spacing:** Tailwind 4px scale. Cards use `p-5` (20px) inside, `gap-6` (24px) between cards.
- **Radius:** `rounded-md` (6px) for inputs, `rounded-lg` (8px) for cards and the device frame inner area.
- **Currency:** Baht (`฿ 1,234.00`), 2 decimals, Thai numbering. Carriers shown in the dropdown match the spec's seeded list.

---

## 6. Open questions

- **Cancel-with-dirty-form behaviour** — should clicking Cancel after typing data prompt a "Discard order?" confirmation? Default proposal: yes, but only if any field is touched. Confirm with BA.
- **Phone number format** — Thai mobile (`08x-xxx-xxxx`) shown as placeholder. Should the system enforce a regex, or accept any string for Phase 1? AC #37 says "phone is required" but is silent on format.
- **Shipping cost** — the prototype shows a "Shipping (est.)" line under the subtotal. The spec doesn't mention how shipping is calculated in Phase 1. Likely needs a carrier rate table — flag for backend spec.
- **Stock guard** — should the form warn if the ordered qty exceeds available shelf stock? Phase 1 happy-path implies no, but worth a confirmation: a `released` order that can never be picked is a downstream problem for the supervisor.
- **Substitution rules in Add Order** — substitution rules are referenced in the Short-pick Queue (AC #18). Should the admin also see "alternative editions available" hints in this form? Out of scope for Phase 1 happy path.
- **Bulk import / CSV** — frequently raised when a customer phones with a long order. Out of scope for Phase 1; flag for Phase 2.
- **Duplicate-customer detection** — typing a customer phone or name might match an existing customer. Phase 1 has no customer master, so no dedup; flag for Phase 2.
