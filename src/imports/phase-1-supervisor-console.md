# Phase 1 — Supervisor Console (Happy-Path)

Web Application
Overview
This feature allow Warehouse Supervisor to release customer orders into the warehouse, build and approve waves, inspect and split tours in the Wave Detail screen, schedule daily Wave Windows per carrier cut-off, choose and tune the active Routing Strategy (S-shape / ACO / TSP) with a "Simulate on Last Wave" preview, monitor real-time wave progress on a Kanban board, and sign-off the daily carrier manifest at cut-off,
So that supervisor able to drive the end-to-end happy path of order → wave → pick → pack → dispatch in Phase 1 with full ownership of wave management and routing strategy, without any of the advanced reports, exception queues, replenishment, RMA, or wider admin governance screens (those are scoped to Phase 2).

## Precondition

1. User connect VPN.
2. User login by AD account.
3. User account has Supervisor role assigned (a stub User & Role admin must exist so this seed account can be created; the full Admin Portal is Phase 2).
4. At least one warehouse, one zone, and one active carrier must be seeded by the implementation team before Phase 1 go-live (Wave Windows and Routing Strategy are now managed by the supervisor in Phase 1, so only an initial empty configuration needs to be seeded).
5. System default landing page is Dashboard → Daily Operations (a simplified Phase 1 dashboard with five tiles only).
6. **Scope exclusions for Phase 1**: Reports menu, Inventory (replenishment, cycle count, slot optimizer, receiving), Short-pick queue, Pack exception queue, Returns / RMA, Tracking lookup, and the wider Admin branch (Users & Roles, Zones & Devices, Carriers, Cartonization Rules, Notification Templates, Integration Health, Audit Trail) — all deferred to Phase 2. **Wave Windows and Routing Strategy are now in Phase 1.**

## Method 1 : Drive a Wave from Release to Dispatch

### Screen Detail

**Page 1**: Daily Operations Dashboard (Phase 1, simplified) — five KPI tiles: orders today, waves in flight, tours in progress, packed cartons, ready to dispatch.

[Screenshot: Simplified dashboard with five KPI tiles only, no exception cards, no SLA risk widgets. Left navigation collapsed to Phase 1 entries only: Dashboard, Orders, Waves, Shipping, Master Data (read-only).]

**Page 2**: Orders Inbox — list of orders in `released`, `picking`, `packed`, `shipped` states. Cancelled, on-hold, manual entry are Phase 2.

[Screenshot: Orders Inbox grid with columns Order #, Customer, Channel, Lines, Status, Released At, Wave. Filter rail limited to status and date range.]

**Page 3**: Wave Builder — list of candidate released orders grouped by carrier cut-off, with projected pick time, walk-meters, and tour count.

[Screenshot: Wave Builder with candidate-orders table on the left, projected metrics on the right, primary "Approve Wave" button, secondary "Reject" button.]

**Page 4**: Wave Detail — detail of a single wave with orders, lines, tour list, the routing algorithm used, and a "Split Across Pickers" action.

[Screenshot: Wave header (wave number, status, carrier, cut-off, projected minutes), tabs Orders / Tours / Routing; Tours tab shows ordered stop list per tour with the picker assigned; primary buttons "Split Across Pickers", "Re-route", and "Reassign Tour".]

**Page 5**: Wave Board — Kanban with the four columns Building / Picking / Packing / Complete and a real-time progress bar per wave.

[Screenshot: Kanban with cards showing wave number, order count, line count, est. minutes, assigned picker(s).]

**Page 6**: Wave Windows — list of daily wave-build windows per carrier with start / end time and active toggle.

[Screenshot: Wave Windows grid with columns Carrier, Window Start, Window End, Days of Week, Active, plus "+ Add Wave Window" primary button top-right.]

**Page 7**: Routing Strategy — radio of S-shape / ACO / TSP with per-strategy parameter card and "Simulate on Last Wave" button.

[Screenshot: Three radio options with parameters card (S-shape: aisle traversal direction; ACO: ants, iterations, evaporation; TSP: time-budget), "Simulate on Last Wave" button, walk-meter comparison chart between the active strategy and the simulated one.]

**Page 8**: Daily Manifest — list of `packed` shipments grouped by carrier, with build manifest and sign-off buttons.

[Screenshot: Manifest screen with carrier panel headers, list of shipments per carrier, "Build Manifest" button, "Sign Manifest" primary button.]

### User Step

1. Navigate to Supervisor Console URL.
2. Authenticate by **AD account**.
3. Review the **Daily Operations** dashboard tiles.
4. Click **Orders → Inbox** to confirm orders are released and ready for wave.
5. (One-time / occasional) Click **Waves → Wave Windows** to add or adjust the daily wave-build windows per carrier.
6. (One-time / occasional) Click **Waves → Routing Strategy** to select the active routing algorithm (S-shape / ACO / TSP) and tune parameters; click **Simulate on Last Wave** to preview walk-meter savings before applying.
7. Click **Waves → Wave Builder** to build a candidate wave grouped by carrier cut-off.
8. Click **Approve Wave** to lock the wave; System generates pick tours using the active routing strategy and pushes them to pickers.
9. Click **Waves → Wave Detail** for the approved wave to inspect tours and stop order.
10. If a wave is too large for one picker, click **Split Across Pickers** in Wave Detail to split it into parallel tours.
11. Click **Waves → Wave Board** to monitor wave progress in real-time.
12. At carrier cut-off, click **Shipping → Daily Manifest → Build Manifest**.
13. Click **Sign Manifest** to lock the manifest for carrier hand-off.
14. Click **Sign Out** when finished.

## Acceptance Criteria

1. System default landing page is **Dashboard → Daily Operations** after successful login.
2. System hide all Phase 2 menu entries (Reports, Inventory, Returns/RMA, Tracking Lookup, Admin, Short-pick queue, Exception queue) in Phase 1 — the entries do not render at all.
3. When click **Orders → Inbox**, System display all orders in `released`, `picking`, `packed`, `shipped` status, sorted by `released_at` descending.
4. When click an Order row, System display a read-only Order Detail panel including order header, line items, payment status, and shipping address. (Manual order edit and cancel are Phase 2.)
5. When click **Waves → Wave Builder**, System list candidate `released` orders grouped by carrier cut-off, and display projected pick time, walk-meters, and tour count before approval.
6. When click **Approve Wave**, System transition order status from `released` to `picking`, lock the wave, generate pick tours using the currently active routing strategy (configured under Waves → Routing Strategy), and push tours to assigned pickers.
7. When click **Reject Wave**, System return orders to the `released` queue and discard the proposed tours.
8. When click **Waves → Wave Detail** for an approved wave, System display the wave header, the list of orders and lines, the ordered stop list per tour, the picker assigned to each tour, and the routing algorithm used to generate the tour.
9. When click **Wave Detail → Split Across Pickers**, System split the wave into the requested number of parallel tours (2 by default, configurable up to 4) using the active routing strategy, re-assign tours to available pickers in the wave's zone, and notify the affected pickers.
10. When click **Wave Detail → Re-route**, System regenerate the tour stops for the selected wave using the currently active routing strategy without changing the order assignment; allowed only while wave status is `assigned` and no stops have been picked.
11. When click **Wave Detail → Reassign Tour**, System reassign a single tour from its current picker to another available picker in the wave's zone.
12. System refresh the **Wave Board** Kanban within 5 seconds when waves move between Building → Picking → Packing → Complete.
13. When click **Waves → Wave Windows → Add Wave Window**, System require carrier, window start, window end, and days of week; on save, System validate that no two windows overlap for the same carrier; on overlap, System block save and display "Window overlaps with existing window".
14. When click **Waves → Wave Windows → Save**, System apply the new schedule from the next calendar day; in-flight wave windows for today are preserved.
15. When click **Waves → Routing Strategy → Save**, System apply the strategy to the next wave only; in-flight waves continue with their original strategy.
16. When click **Waves → Routing Strategy → Simulate on Last Wave**, System re-run the selected strategy against the most recent completed wave and display a comparison of walk-meters, total minutes, and stop count between the active and simulated strategy.
17. When click **Shipping → Daily Manifest → Build Manifest**, System aggregate all `packed` shipments by carrier and generate a manifest PDF + electronic feed.
18. When click **Sign Manifest**, System lock the manifest from further edits and transition the shipments' carrier-hand-off state.
19. System display the left-hand navigation in fixed top-to-bottom order for Phase 1: Dashboard → Orders → Waves → Shipping → Master Data.
20. System render the Waves branch in fixed top-to-bottom order: Wave Builder → Wave Board → Wave Detail → Wave Windows → Routing Strategy.
21. System render **Master Data** in Phase 1 as read-only (Books, Shelf Locations, Cartons, Totes can be viewed but not edited; full CRUD is Phase 2).
22. When click **Sign Out**, System invalidate the session and redirect to the login screen.
23. System log every supervisor action that changes state (approve wave, reject wave, split wave, re-route, reassign tour, save wave window, save routing strategy, sign manifest) to the audit trail with user, timestamp, entity, and before/after payload.

## Field Description

| ID | Element | Class (Active State) | Field Name | Field Type | Required | Description |
|----|---------|----------------------|------------|------------|----------|-------------|
| web-supervisor-nav-dashboard | Box | nav-item-active | Dashboard | Button, Clickable | No | Opens Phase 1 Daily Operations dashboard. |
| web-supervisor-nav-orders | Box | nav-item-active | Orders | Button, Clickable | No | Expands Orders branch (Inbox + Order Detail only in Phase 1). |
| web-supervisor-nav-orders-inbox | Box | nav-item-active | Inbox | Button, Clickable | No | Opens Orders Inbox grid (F-ORD-02). |
| web-supervisor-nav-orders-detail | Box | nav-item-active | Order Detail | Button, Clickable | No | Opens read-only Order Detail (F-ORD-03). |
| web-supervisor-nav-waves | Box | nav-item-active | Waves | Button, Clickable | No | Expands Waves branch (Builder / Board / Detail / Wave Windows / Routing Strategy in Phase 1). |
| web-supervisor-nav-waves-builder | Box | nav-item-active | Wave Builder | Button, Clickable | No | Opens Wave Builder (F-WAV-01, F-WAV-02). |
| web-supervisor-nav-waves-board | Box | nav-item-active | Wave Board | Button, Clickable | No | Opens Wave Board Kanban (F-WAV-07). |
| web-supervisor-nav-waves-detail | Box | nav-item-active | Wave Detail | Button, Clickable | No | Opens detail of selected wave with orders, tours, and routing (F-WAV-04, F-WAV-05, F-WAV-06). |
| web-supervisor-nav-waves-windows | Box | nav-item-active | Wave Windows | Button, Clickable | No | Opens Wave Window scheduling (F-ADM-04 — promoted to Phase 1). |
| web-supervisor-nav-waves-routing | Box | nav-item-active | Routing Strategy | Button, Clickable | No | Opens Routing Strategy selection and simulation (F-ADM-05, F-WAV-04 — promoted to Phase 1). |
| web-supervisor-nav-shipping | Box | nav-item-active | Shipping | Button, Clickable | No | Expands Shipping branch (Daily Manifest only in Phase 1). |
| web-supervisor-nav-shipping-manifest | Box | nav-item-active | Daily Manifest | Button, Clickable | No | Opens daily manifest build screen (F-SHP-04). |
| web-supervisor-nav-md | Box | nav-item-active | Master Data | Button, Clickable | No | Expands Master Data branch (read-only in Phase 1). |
| web-supervisor-nav-md-books | Box | nav-item-active | Books (read-only) | Button, Clickable | No | Opens read-only Book Catalog (F-MD-01). |
| web-supervisor-nav-md-shelves | Box | nav-item-active | Shelf Locations (read-only) | Button, Clickable | No | Opens read-only Shelf Location list (F-MD-04). |
| web-supervisor-nav-md-cartons | Box | nav-item-active | Cartons (read-only) | Button, Clickable | No | Opens read-only Carton Catalog (F-MD-07). |
| web-supervisor-nav-md-totes | Box | nav-item-active | Totes (read-only) | Button, Clickable | No | Opens read-only Tote Register (F-MD-08). |
| web-supervisor-tile-orders-today | Text | tile-active | Orders Today Tile | Text | No | KPI tile showing orders received today. |
| web-supervisor-tile-waves-flight | Text | tile-active | Waves In Flight Tile | Text | No | KPI tile showing waves currently in flight. |
| web-supervisor-tile-tours-progress | Text | tile-active | Tours In Progress Tile | Text | No | KPI tile showing pick tours currently in progress. |
| web-supervisor-tile-packed-cartons | Text | tile-active | Packed Cartons Tile | Text | No | KPI tile showing cartons packed today. |
| web-supervisor-tile-ready-dispatch | Text | tile-active | Ready to Dispatch Tile | Text | No | KPI tile showing cartons staged for carrier pickup. |
| web-supervisor-btn-approve-wave | Button | btn-primary-active | Approve Wave | Button, Clickable | Yes | Locks the proposed wave and triggers tour generation. |
| web-supervisor-btn-reject-wave | Button | btn-secondary-active | Reject Wave | Button, Clickable | No | Returns orders to released queue and discards proposed tours. |
| web-supervisor-btn-split-wave | Button | btn-secondary-active | Split Across Pickers | Button, Clickable | No | Splits a wave into N parallel tours and re-assigns to available pickers (F-WAV-05). |
| web-supervisor-input-split-count | Autocomplete text | input-active | Split Count | Autocomplete text | Yes | Number of parallel tours (2 default, up to 4). |
| web-supervisor-btn-reroute | Button | btn-secondary-active | Re-route | Button, Clickable | No | Regenerates tour stops with the active routing strategy (pre-pick only). |
| web-supervisor-btn-reassign-tour | Button | btn-secondary-active | Reassign Tour | Button, Clickable | No | Reassigns a single tour to a different picker in the same zone (F-WAV-06). |
| web-supervisor-btn-add-window | Button | btn-primary-active | Add Wave Window | Button, Clickable | Yes | Opens add wave-window form. |
| web-supervisor-input-window-carrier | Autocomplete text | dropdown-active | Window Carrier | Autocomplete text | Yes | Carrier the wave window applies to. |
| web-supervisor-input-window-start | Autocomplete text | input-active | Window Start | Autocomplete text | Yes | Start time of the wave window (24h). |
| web-supervisor-input-window-end | Autocomplete text | input-active | Window End | Autocomplete text | Yes | End time of the wave window (24h). |
| web-supervisor-input-window-days | Autocomplete text | input-active | Days of Week | Autocomplete text | Yes | Days of the week the window applies (Mon–Sun). |
| web-supervisor-toggle-window-active | Button | toggle-active | Window Active | Button, Clickable | Yes | Activates or deactivates the wave window. |
| web-supervisor-btn-save-window | Button | btn-primary-active | Save Wave Window | Button, Clickable | Yes | Persists the wave window after overlap validation. |
| web-supervisor-radio-routing | Box | radio-active | Routing Strategy | Button, Clickable | Yes | Radio: S-shape / ACO / TSP (F-WAV-04, F-ADM-05). |
| web-supervisor-card-routing-params | Box | card-active | Routing Parameters | Box | No | Per-strategy parameter card (S-shape traversal direction; ACO ants/iterations/evaporation; TSP time-budget). |
| web-supervisor-btn-simulate-routing | Button | btn-secondary-active | Simulate on Last Wave | Button, Clickable | No | Re-runs the selected strategy against the most recent completed wave and shows comparison. |
| web-supervisor-btn-save-routing | Button | btn-primary-active | Save Routing Strategy | Button, Clickable | Yes | Applies the selected strategy to the next wave. |
| web-supervisor-chart-routing-compare | Box | chart-active | Routing Comparison Chart | Box | No | Walk-meter and minute comparison between active and simulated strategy. |
| web-supervisor-btn-build-manifest | Button | btn-primary-active | Build Manifest | Button, Clickable | Yes | Aggregates packed shipments by carrier and generates manifest. |
| web-supervisor-btn-sign-manifest | Button | btn-primary-active | Sign Manifest | Button, Clickable | Yes | Locks the daily manifest after supervisor sign-off. |
| web-supervisor-btn-signout | Button | btn-link-active | Sign Out | Button, Clickable | No | Invalidates session and returns user to login screen. |
