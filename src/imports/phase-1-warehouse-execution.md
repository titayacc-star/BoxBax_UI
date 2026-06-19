# Phase 1 — Warehouse Execution (Picker + Packer Happy-Path)

Web Application
Overview
This feature allow Warehouse Picker and Warehouse Packer to execute the happy-path of Phase 3 (Pick from Mini-Load Shelf) and Phase 4 (Pack & Label) on the warehouse floor — picker scans an empty tote, walks the routed stops, scans shelf and ISBN-13, confirms quantity, drops the tote; packer scans the tote at the pack bench, verifies every ISBN, weighs, requests a label from TMS, prints, and marks the order packed,
So that picker and packer able to move every Phase 1 order from `released` through `picking` to `packed` with full scan-by-scan audit, without offline mode, short-pick branching, gift-wrap, repack exceptions, or cartonization overrides (those are scoped to Phase 2).

## Precondition

1. User connect VPN (warehouse Wi-Fi).
2. Picker login by AD account on a registered handheld; Packer login by AD account on a registered mobile device (smartphone or compact handheld at the pack bench — full-width portrait layout, not a split-pane tablet).
3. Device and station are seeded by the implementation team in `users` and `device` records before Phase 1 go-live (the full Admin Portal that manages device registration is Phase 2).
4. A pick tour has been assigned to the picker by the WMS (the supervisor has approved a wave in **Phase 1 — Supervisor Console**).
5. Label printer (Zebra ZPL) and pack scale are online and reachable from the pack station.
6. **Scope exclusions for Phase 1**: Picker offline mode, short-pick branching (`Skip & continue` / `Call supervisor` / `Substitute`), Pack gift-wrap, packing slip / promo insert workflow, damage / repack exception flow, cartonization override, Pack station Exception Queue, Pack station Settings → Printer Config — all deferred to Phase 2. Phase 1 supports the happy path only; any deviation falls back to the supervisor by phone until Phase 2 ships the exception UIs.

## Method 1 : Picker — Execute a Pick Tour (Phase 1 happy path)

### Screen Detail

**Page 1**: Picker Home / My Tours — single list of tours assigned to the picker with stop count and line count. No My Stats footer in Phase 1.

[Screenshot: Mobile home screen with a large "Start Next Tour" button and a single list of My Tours below.]

**Page 2**: Tote Pairing — full-screen prompt to scan an empty tote.

[Screenshot: Centred scan viewfinder with "Scan empty tote to begin".]

**Page 3**: Active Tour — fullscreen stop screen with turn-by-turn direction, shelf address in 48pt, expected ISBN, expected qty, primary buttons Scan Shelf / Scan ISBN.

[Screenshot: Stop 3 of 12 with shelf address `A12-B05-S03-P07` in 48pt, expected ISBN with cover thumbnail, qty 2, two primary buttons.]

**Page 4**: Tour Complete + Drop Tote — instruction to walk to the assigned pack zone and scan the drop barcode.

[Screenshot: Green check mark, "Tour Complete", drop-zone code in 36pt, "Scan Drop Zone" button.]

### User Step — Picker

1. Authenticate by **AD account** on the handheld.
2. Tap **Start Next Tour**.
3. Scan the **empty tote** when prompted.
4. Walk to the first stop following the on-screen **turn-by-turn direction**.
5. Tap **Scan Shelf** and scan the shelf barcode.
6. Tap **Scan ISBN** and scan the ISBN-13 barcode on the book.
7. Confirm the **quantity** placed in the tote.
8. Tap **Next Stop** and repeat steps 4–7 until all stops complete.
9. Walk to the assigned **drop-off pack zone** and scan the drop-zone barcode.
10. Tap **Sign Out** at end of shift.

## Method 2 : Packer — Pack a Picked Tote (Phase 1 happy path)

### Screen Detail

The Packer experience in Phase 1 is mobile-first: every screen is a single full-width column in portrait orientation, designed for a smartphone or compact handheld held in one hand at the pack bench. There are no split panes, no side-by-side panels, and no horizontal scrolling. Primary actions are full-width sticky buttons at the bottom of the screen, within easy thumb reach. Each step of the flow (Scan Tote → Expected Contents → Verify ISBN → Cartonize → Weigh & Label → Pack Complete) is its own screen so the packer never has to switch focus across two regions while their hands are on the books.

**Page 5**: Pack Home — single-column portrait screen with a header bar (packer name, sign-out), a large full-width "Scan Tote to Begin" target occupying the centre of the viewport, and a collapsible "Waiting Totes" section below showing the queue count and an expandable list (collapsed by default to keep the scan target the dominant element).

[Screenshot: Portrait mobile view — top app bar "Pack Bench" with packer initials chip on the right, centred camera viewfinder labelled "Scan Tote to Begin" filling roughly 60% of the screen, "Waiting Totes (3)" collapsible row underneath showing count badge, no sidebars, no split panes.]

**Page 6**: Tote Loaded — Expected Contents list. Full-width vertical list of expected ISBN lines, one row per line with cover thumbnail (left), title + ISBN (centre), expected qty / scanned qty + green tick state (right). Sticky primary "Scan Next ISBN" button anchored to the bottom of the viewport.

[Screenshot: Portrait mobile view — top bar with tote ID and order number, vertical scrollable list of expected ISBN rows each 88pt tall, untick / tick indicator on the right of each row, full-width sticky "Scan Next ISBN" primary button anchored at the bottom safe-area inset.]

**Page 7**: Verify ISBN — fullscreen camera viewfinder with the currently-targeted line shown as a thin context strip at the top (ISBN expected, title, qty needed). Cancel button as a secondary action returns to Page 6.

[Screenshot: Portrait mobile view — top context strip "Verifying: ISBN 978-616-XXX-XXX-X · qty 2", centred camera viewfinder with crosshair filling the rest of the viewport, full-width "Cancel" secondary button anchored at the bottom.]

**Page 8**: All Verified — Carton Recommendation. After every line shows a green tick, this screen presents a single recommendation card (recommended carton name, inner dimensions, fill rate %, expected weight) and a single full-width primary CTA "Accept & Continue to Weigh". No override dropdown in Phase 1.

[Screenshot: Portrait mobile view — green success banner "All items verified", recommendation card centred with carton name in large type, dimensions and fill-rate beneath, full-width sticky "Accept & Continue to Weigh" primary button anchored at the bottom.]

**Page 9**: Weigh & Label — single-column readout. Large numeric scale reading (48pt+), beneath it the expected weight and computed variance with an OK / Re-check status pill. Full-width primary "Print Label" CTA at the bottom, disabled while variance is out of tolerance. Once the label is issued, the screen replaces the CTA with the printed-label confirmation strip showing tracking number, and a new full-width "Mark Packed" CTA.

[Screenshot: Portrait mobile view — scale reading "1.42 kg" centred in 48pt, "Expected 1.40 kg · Variance +1.4%" line beneath, green "OK" status pill, full-width sticky "Print Label" primary button anchored at the bottom; after print the bottom area transitions to "Tracking 1Z-XXX-XXX-XX" with full-width "Mark Packed" primary button.]

**Page 10**: Pack Complete — confirmation screen with a green check, the order number marked packed, the carton ID, and a single full-width "Scan Next Tote" CTA returning the packer to Page 5.

[Screenshot: Portrait mobile view — large green check icon, "Order #SO-12345 Packed", carton ID strip, full-width sticky "Scan Next Tote" primary button anchored at the bottom.]

### User Step — Packer

1. Authenticate by **AD account** on the Packer mobile device at the pack bench.
2. On **Pack Home**, tap the **Scan Tote** target and scan the tote arriving on the conveyor / cart.
3. On the **Expected Contents** screen, review the vertical list of expected ISBNs.
4. Tap the sticky **Scan Next ISBN** CTA at the bottom of the screen; on the fullscreen scan view, scan each book's ISBN-13 one by one until every line shows a green tick.
5. On the **Carton Recommendation** screen, tap **Accept & Continue to Weigh** to advance.
6. Place the carton on the **pack scale**; review the large scale reading on the **Weigh & Label** screen.
7. When the weight status pill shows **OK**, tap the sticky **Print Label** CTA at the bottom of the screen; the label prints to the assigned ZPL printer.
8. Apply the label and seal the carton.
9. Tap the sticky **Mark Packed** CTA.
10. On the **Pack Complete** confirmation screen, move the sealed carton to the dispatch staging area sorted by carrier, then tap **Scan Next Tote** to return to Pack Home.
11. Tap **Sign Out** at end of shift.

## Acceptance Criteria

1. System default landing page for Picker is **Home → My Tours** after successful login.
2. System default landing page for Packer is **Home → Scan Tote to Begin** after successful login.
3. When Picker tap **Start Next Tour**, System prompt scan of an empty tote before showing the first stop.
4. When Picker scan shelf barcode, System validate the location matches the expected stop; on mismatch, System play error tone, show red banner, and block the pick. (In Phase 1, the picker walks to the correct shelf and re-scans; no short-pick branching is offered.)
5. When Picker scan ISBN, System validate (a) the ISBN matches the expected ISBN-13 for the stop AND (b) the ISBN-13 checksum is valid; on either failure, System block and show "ISBN mismatch". Phase 1 offers only "Try again"; Item missing / Item damaged are Phase 2.
6. When Picker confirm quantity, System record a `pick_event` row (scan_shelf, scan_isbn, qty_confirmed, timestamp, picker_id, device_id) and decrement `shelf_locations.current_qty`.
7. When Picker complete all stops, System display **Tour Complete** with the assigned drop-off pack zone.
8. When Picker scan drop-zone barcode, System transition the tote status from `picked` to `at_pack_queue` and notify the Pack Station App.
9. System support one-hand operation: primary action buttons are no smaller than 56pt tall; audio confirmation plays on every successful scan; error tone plays on every blocked scan.
10. System block the Picker from proceeding to the next stop while the current scan-shelf / scan-ISBN / confirm-qty sequence is incomplete.
11. Phase 1 does **not** cache pick events locally; if the device loses network mid-tour, the picker stops, reports to the supervisor by phone, and resumes when connectivity returns. (Offline mode is Phase 2.)
12. System render every Packer screen as a single full-width column in portrait orientation, optimised for a smartphone or compact handheld held in one hand at the pack bench. System does NOT render any split-pane, side-by-side, or two-column layout on the Packer surface — each step of the flow (Scan Tote → Expected Contents → Verify ISBN → Cartonize → Weigh & Label → Pack Complete) is its own full-width screen.
13. System support one-hand operation on the Packer surface: every primary CTA is full-width, sticky at the bottom of the viewport (within bottom safe-area inset), and no smaller than 56pt tall; primary tap targets are placed within thumb reach; audio confirmation plays on every successful scan and an error tone plays on every blocked scan.
14. When Packer scan tote, System validate the tote status is `at_pack_queue`; if not, block with "Tote not ready for packing".
15. System display the Expected Contents (ISBN-13, title, cover thumbnail, expected qty) for every line in the orders associated with the tote as a vertically scrolling list, one row per line, 88pt tall per row.
16. When Packer scan ISBN at pack, System validate the ISBN-13 matches an expected line AND checksum is valid; on match, increment scanned qty and tick the line when scanned qty == expected qty.
17. When scanned ISBN does not match any expected line, System block, play error tone, and show "Unexpected ISBN — remove from tote". (Phase 1 has no Damage / Repack flow.)
18. System block advancement to the weigh step until every line shows scanned qty == expected qty.
19. When Packer place the carton on the scale, System read actual weight and compute variance versus expected weight (sum of `books.weight` + `cartons.tare_weight`); System render the scale reading in 48pt+ centred type so the packer can read it at arm's length.
20. When weight variance exceeds ±5%, System block label printing and prompt "Re-check contents and tare"; the **Print Label** sticky CTA is rendered in disabled state until variance returns within tolerance. (Detailed exception flow with photo capture is Phase 2.)
21. When click **Print Label**, System call TMS to generate the carrier label and tracking number; on success, the label PDF is stored against the `shipments` row and ZPL is sent to the assigned printer. (Cartonization override is Phase 2; Phase 1 accepts the recommendation only.)
22. When TMS / carrier API is unreachable, System retry up to 3 times across 60 seconds; if still unreachable, System block label printing and prompt the packer to call the supervisor. (The supervisor Exception Queue that surfaces these is Phase 2.)
23. When click **Mark Packed**, System transition order status from `picking` to `packed`, persist the `shipments` row with tracking number and label URL, and free the tote (status → `available`); System then advance to the Pack Complete screen with a full-width "Scan Next Tote" CTA.
24. System log every blocking event (shelf mismatch, ISBN mismatch, weight variance, label-call failure) to the audit trail with actor, timestamp, entity, and payload.
25. When click **Sign Out**, System invalidate the session and return to login.

## Field Description

| ID | Element | Class (Active State) | Field Name | Field Type | Required | Description |
|----|---------|----------------------|------------|------------|----------|-------------|
| mobile-picker-home-root | Box | screen-active | Picker Home | Box | No | Root container for the picker home / my-tours screen. |
| mobile-picker-list-my-tours | Box | list-active | My Tours List | Box | No | Tours assigned to this picker. |
| mobile-picker-btn-start-tour | Button | btn-primary-active | Start Next Tour | Button, Clickable | Yes | Begins the next pending tour and prompts the tote scan. |
| mobile-picker-scan-tote | Box | scan-active | Scan Empty Tote | Autocomplete text | Yes | Camera / laser scan input that pairs the empty tote with the tour. |
| mobile-picker-active-tour-root | Box | screen-active | Active Tour | Box | No | Fullscreen stop-by-stop pick screen. |
| mobile-picker-text-stop-progress | Text | text-active | Stop N of M | Text | No | Displays the picker's progress through the tour. |
| mobile-picker-text-direction | Text | direction-active | Turn-by-turn Direction | Text | No | Iconographic direction to the next stop. |
| mobile-picker-text-shelf-address | Text | text-emphasis-active | Shelf Address | Text | No | Four-part shelf address in 48pt (e.g., `A12-B05-S03-P07`). |
| mobile-picker-text-isbn | Text | text-emphasis-active | Expected ISBN-13 | Text | No | Expected ISBN-13 with cover thumbnail. |
| mobile-picker-text-qty | Text | text-emphasis-active | Expected Qty | Text | No | Required quantity to pick at this stop. |
| mobile-picker-btn-scan-shelf | Button | btn-primary-active | Scan Shelf | Button, Clickable | Yes | Captures shelf barcode and validates location. |
| mobile-picker-btn-scan-isbn | Button | btn-primary-active | Scan ISBN | Button, Clickable | Yes | Captures ISBN-13 barcode and validates ISBN + checksum. |
| mobile-picker-input-qty | Autocomplete text | input-active | Confirm Qty | Autocomplete text | Yes | Picker confirms quantity placed in tote. |
| mobile-picker-btn-next-stop | Button | btn-primary-active | Next Stop | Button, Clickable | Yes | Advances to the next stop after qty confirmation. |
| mobile-picker-banner-error | Text | banner-error-active | Error Banner | Text | No | Red banner shown when a scan is blocked (wrong shelf or ISBN mismatch). |
| mobile-picker-toast-success | Text | toast-success-active | Scan Success Toast | Text | No | Brief confirmation with audio cue after a valid scan. |
| mobile-picker-text-complete | Text | text-emphasis-active | Tour Complete | Text | No | Final-state message with the assigned drop-zone code. |
| mobile-picker-btn-scan-drop | Button | btn-primary-active | Scan Drop Zone | Button, Clickable | Yes | Confirms tote handover at the pack zone. |
| mobile-picker-btn-signout | Button | btn-link-active | Sign Out | Button, Clickable | No | Invalidates session and returns the device to login. |
| station-packer-home-root | Box | screen-active | Pack Home | Box | No | Root container of the pack station home screen. |
| station-packer-scan-tote | Box | scan-active | Scan Tote to Begin | Autocomplete text | Yes | Pairs the tote with this pack station. |
| station-packer-list-queue | Box | list-active | Waiting Totes Queue | Box | No | Sidebar of totes waiting to be packed at this station. |
| station-packer-active-root | Box | screen-active | Active Pack (Mobile) | Box | No | Single-column portrait container shown after a tote is scanned; each step (Expected Contents, Verify ISBN, Cartonize, Weigh, Pack Complete) is its own full-width screen — no split panes. |
| station-packer-list-expected | Box | list-active | Expected Contents | Box | Yes | Full-width vertical scrollable list of ISBN rows with cover thumbnail, title, expected qty, scanned qty, and tick state — each row 88pt tall for thumb-reach. |
| station-packer-btn-scan-next | Button | btn-primary-active | Scan Next ISBN | Button, Clickable | Yes | Full-width sticky primary CTA on the Expected Contents screen that opens the fullscreen scan view. |
| station-packer-btn-accept-carton | Button | btn-primary-active | Accept & Continue to Weigh | Button, Clickable | Yes | Full-width sticky primary CTA on the Carton Recommendation screen that advances to Weigh & Label (no override in Phase 1). |
| station-packer-pill-weight-status | Text | pill-active | Weight Status Pill | Text | No | Status pill on the Weigh & Label screen showing OK (variance within ±5%) or Re-check (out of tolerance). |
| station-packer-btn-scan-next-tote | Button | btn-primary-active | Scan Next Tote | Button, Clickable | No | Full-width sticky primary CTA on the Pack Complete screen that returns the packer to Pack Home. |
| station-packer-scan-isbn | Box | scan-active | Verify ISBN Scan | Autocomplete text | Yes | Scanner input that verifies each book against the expected lines. |
| station-packer-banner-mismatch | Text | banner-error-active | Mismatch Banner | Text | No | Red banner shown when an unexpected ISBN is scanned. |
| station-packer-card-recommendation | Box | card-active | Carton Recommendation | Box | No | Shows the recommended carton (Phase 1 accepts only — Override is Phase 2). |
| station-packer-text-scale | Text | text-emphasis-active | Scale Reading | Text | Yes | Live weight reading from the pack scale. |
| station-packer-text-expected-weight | Text | text-active | Expected Weight | Text | No | Sum of book weights + carton tare. |
| station-packer-text-variance | Text | text-active | Weight Variance | Text | No | Computed weight variance vs expected (must be within ±5%). |
| station-packer-btn-print-label | Button | btn-primary-active | Print Label | Button, Clickable | Yes | Requests label from TMS and sends ZPL to printer. |
| station-packer-text-tracking | Text | text-emphasis-active | Tracking Number | Text | No | Tracking number returned by carrier after label issuance. |
| station-packer-btn-mark-packed | Button | btn-primary-active | Mark Packed | Button, Clickable | Yes | Transitions order to `packed` and frees the tote. |
| station-packer-toast-label-printed | Text | toast-success-active | Label Printed Toast | Text | No | Confirms label sent to printer with tracking number. |
| station-packer-btn-signout | Button | btn-link-active | Sign Out | Button, Clickable | No | Invalidates session and returns to login. |
