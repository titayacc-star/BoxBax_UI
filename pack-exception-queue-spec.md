# Pack Exception Queue — Supervisor Web Console Specification

**Document ID:** BA-PCK-EXC-001  
**Version:** 1.0  
**Author:** Business Analyst  
**Date:** 2026-05-27  
**Status:** Draft  

---

## 1. Business Context

This specification covers the **Pack Exception Queue** functionality within the Supervisor Web Console of a B2C online bookstore warehouse that uses mini-load shelf storage and wave-routed picking. The Pack Exception Queue is the central mechanism through which supervisors monitor, triage, and resolve packing-stage anomalies — including damaged stock, mis-picks, label failures, and cartonization overrides — to maintain order throughput and customer SLA compliance.

**Scope:** This document covers exception detection at the packing station through supervisor resolution and downstream system updates. It does not cover returns/reverse logistics, customer-facing communication content, or refund processing logic (those are handled by OMS and Finance modules respectively).

---

## 2. Stakeholders & Actors

| Actor | Role | Application / Touchpoint |
|-------|------|--------------------------|
| Packer | Detects exceptions during scan-and-pack workflow | Packer Station App |
| Supervisor | Triages and resolves exceptions from the queue | Supervisor Web Console |
| Picker | Executes re-pick tours when substitute or correction is needed | Picker Mobile App |
| System (WMS) | Automates state transitions, tour generation, audit logging | WMS Backend Services |
| TMS | Provides shipping label generation and tracking data | Transport Management System |
| OMS | Manages order state and triggers customer notifications | Order Management System |

---

## 3. Process Overview — Exception Handling Phases

| # | Phase | Trigger | Primary Actor | Primary System | Key Output |
|---|-------|---------|---------------|----------------|------------|
| 1 | Exception Detection | Packer scan detects anomaly | Packer | Packer Station App | Exception event created |
| 2 | Queue Triage | Exception appears in queue | Supervisor | Supervisor Web Console | Resolution decision |
| 3 | Resolution Execution | Supervisor selects action | System (WMS) | WMS + Picker Mobile App | Corrective action dispatched |
| 4 | Verification & Close | Corrected item arrives / action confirmed | Packer / System | Packer Station App + WMS | Exception closed, order resumes |

---

## 4. Detailed Process Flow

### 4.1 Exception Case 1: Damaged on Shelf / Damaged in Transit

**Trigger:** Packer scans a book at the packing station and identifies physical damage (torn cover, water damage, bent spine, etc.), or the system flags the unit as damaged during quality check.

**Primary Actor:** Supervisor | **Primary System:** Supervisor Web Console (Packing → Pack Exception Queue)

**Pre-conditions:**
- Packer is logged in and has an active packing session.
- The book's ISBN-13 barcode is scannable (the physical item is identifiable).
- The packing station app has a "Report Damage" function accessible post-scan.

**Steps:**

1. Packer scans the book's ISBN-13 barcode at the packing station.
2. Packer identifies the item is physically damaged and triggers "Report Damage" on the Packer Station App.
3. System locks the damaged inventory unit (sets `shelf_locations.unit_status = 'damaged_locked'`).
4. System updates the associated order status to `repack_pending`.
5. System creates an exception record in `pack_exceptions` with `exception_type = 'damaged'` and pushes it to the Pack Exception Queue.
6. Supervisor receives real-time notification (WebSocket push) in the Pack Exception Queue.
7. Supervisor opens the exception detail and selects one of three resolution actions:

**Resolution Path A — Substitute:**

8a. Supervisor clicks **[Substitute]**.  
9a. System queries `shelf_locations` for the same ISBN where `unit_status = 'available'` and `quantity > 0`.  
10a. System identifies the nearest available location with a non-damaged copy.  
11a. System creates a new **Pick Tour** (single-stop) targeting that location.  
12a. System assigns the pick tour to the picker nearest to the target location (based on `picker_current_zone`).  
13a. Picker receives the tour on the Picker Mobile App and executes the pick (scan-scan-confirm).  
14a. Picker delivers the replacement book to the packing station.  
15a. Packer scans the replacement, confirms ISBN match, and resumes packing.  
16a. System updates order status from `repack_pending` → `packing_in_progress`.  
17a. System closes the exception record with `resolution = 'substituted'`.

**Resolution Path B — Cancel Line:**

8b. Supervisor clicks **[Cancel Line]** (typically when system shows zero available stock for this ISBN).  
9b. System updates `order_lines.status = 'cancelled'` for the affected line item.  
10b. System recalculates order totals (subtotal, shipping, tax).  
11b. System triggers OMS refund workflow for the cancelled line amount.  
12b. System sends customer notification (email/SMS) informing of the cancellation and refund.  
13b. If remaining order lines exist, system updates order status to `packing_in_progress` and packing resumes for remaining items.  
14b. If no remaining lines, system cancels the entire order (`orders.status = 'cancelled'`).  
15b. System closes the exception record with `resolution = 'line_cancelled'`.

**Resolution Path C — Reassign:**

8c. Supervisor clicks **[Reassign]**.  
9c. System queries `shelf_locations` for the same ISBN where `unit_status = 'available'`.  
10c. System creates a new Pick Tour (single-stop) for the substitute copy.  
11c. System identifies the picker closest to the pick location using zone-proximity algorithm.  
12c. System assigns the tour to that picker (overriding normal wave-based assignment).  
13c. Picker receives urgent-priority tour on the Picker Mobile App.  
14c. Picker executes the pick and delivers to the packing station.  
15c. Packer scans replacement, confirms match, resumes packing.  
16c. System closes the exception record with `resolution = 'reassigned'`.

**Post-conditions:**
- Damaged unit is quarantined (`unit_status = 'damaged_locked'`); inventory count decremented.
- Order resumes packing (Substitute/Reassign) or is partially/fully cancelled (Cancel Line).
- Exception audit trail is complete with supervisor ID, timestamp, and resolution type.
- `pick_tour_stops` and `pick_events` tables updated if a new pick was generated.

**Data captured / updated:**
- `pack_exceptions` — new record with full exception lifecycle
- `shelf_locations` — damaged unit locked
- `orders` — status transition
- `order_lines` — status update (Cancel Line path)
- `pick_tours` / `pick_tour_stops` / `pick_events` — new tour (Substitute/Reassign paths)
- `audit_log` — supervisor action logged

---

### 4.2 Exception Case 2: Mis-pick (Wrong Item Picked)

**Trigger:** Packer scans an item's ISBN-13 barcode and the system detects it does not match any expected ISBN in the current order's `order_lines`.

**Primary Actor:** Supervisor | **Primary System:** Supervisor Web Console (Packing → Pack Exception Queue)

**Pre-conditions:**
- Packer has received a tote from the picker containing items for an order.
- The Packer Station App performs ISBN validation on every scan against `order_lines.isbn`.

**Steps:**

1. Packer scans the book's ISBN-13 barcode at the packing station.
2. Packer Station App validates scanned ISBN against `order_lines` for the active order.
3. System detects mismatch: scanned ISBN ≠ any expected ISBN in the order.
4. System plays an error tone and displays a red "Mis-pick Detected" banner on the Packer Station App.
5. System blocks packing progression for this item.
6. System creates an exception record in `pack_exceptions` with `exception_type = 'mis_pick'`, recording both the expected ISBN and the actual scanned ISBN.
7. System pushes the exception to the Pack Exception Queue with priority flag.
8. Supervisor receives notification and opens the exception detail in the Web Console.
9. Supervisor reviews the mis-pick details (expected vs. actual ISBN, order ID, original pick location).
10. Supervisor clicks **[Reassign / Create New Pick]**.
11. System instructs the Packer Station App to display: "Place mis-picked item in Return Tote [tote_id]."
12. Packer places the wrong book into the designated clearance tote.
13. Packer scans the clearance tote barcode to confirm item placement.
14. System records the mis-picked item's location as the clearance tote for stock reconciliation.
15. System creates a new Pick Tour (single-stop) for the correct ISBN at its known shelf location.
16. System assigns the tour to the nearest available picker.
17. Picker executes the corrective pick (scan-scan-confirm workflow).
18. Picker delivers the correct book to the packing station.
19. Packer scans the correct item, system validates ISBN match.
20. System updates order status back to `packing_in_progress`.
21. System closes the exception record with `resolution = 'repicked'`.

**Post-conditions:**
- Correct item now at packing station; packing resumes.
- Mis-picked item is in the clearance tote awaiting stock reconciliation (re-shelving by inventory team).
- Original pick event is flagged (`pick_events.accuracy_flag = 'mis_pick'`) for picker performance tracking.
- Exception audit trail complete.

**Data captured / updated:**
- `pack_exceptions` — full mis-pick record (expected vs. actual ISBN)
- `pick_events` — original event flagged for accuracy reporting
- `pick_tours` / `pick_tour_stops` — new corrective tour
- `inventory_adjustments` — mis-picked item tracked to clearance tote
- `audit_log` — supervisor action logged

---

### 4.3 Exception Case 3: Label / Manifest Issues

**Trigger:** Packer identifies that the printed shipping label is illegible, the barcode is unscannable, carrier data is incorrect, or the manifest information does not match the order.

**Primary Actor:** Supervisor | **Primary System:** Supervisor Web Console (Shipping → Tracking Lookup)

**Pre-conditions:**
- Order has been packed and is ready for labelling.
- TMS integration is active and tracking numbers have been pre-generated.
- Label printer (Zebra ZPL) is connected to the packing station.

**Steps:**

1. Packer attempts to apply the shipping label to the packed carton.
2. Packer identifies a label issue (smudged print, torn label, barcode unscannable, wrong carrier name, incorrect address).
3. Packer triggers "Label Issue" on the Packer Station App.
4. System creates an exception record in `pack_exceptions` with `exception_type = 'label_issue'` and pushes to queue.
5. Supervisor receives notification in the Pack Exception Queue.
6. Supervisor navigates to **Shipping → Tracking Lookup** in the Web Console.
7. Supervisor searches by order ID or tracking number to pull up the shipment record.
8. System displays: tracking number, carrier, service level, destination address, and current TMS status.
9. Supervisor verifies whether the data in TMS is correct:
   - **If data is correct** (physical label issue only): Supervisor clicks **[Reprint Shipping Label]**. System sends a reprint command to the Zebra label printer at the affected packing station. New label prints; packer applies it.
   - **If data is incorrect** (wrong address, wrong carrier): Supervisor edits the shipment record in TMS, corrects the data, then clicks **[Reprint Shipping Label]** with updated information.
   - **If return label is needed** (RMA scenario): Supervisor clicks **[Print Return Label]**. System generates an RMA label via TMS and prints at the station.
10. Packer confirms new label is legible and barcode scans successfully.
11. System closes the exception record with `resolution = 'label_reprinted'` or `resolution = 'label_corrected'`.

**Post-conditions:**
- Correct, legible label applied to carton.
- Shipment record in TMS matches physical label.
- Order proceeds to dispatch.
- Audit trail records the label reprint event, including reason and supervisor ID.

**Data captured / updated:**
- `pack_exceptions` — label issue record
- `shipments` — tracking/carrier data (if corrected)
- `label_print_log` — reprint event with station ID, timestamp, reason
- `audit_log` — supervisor action logged

---

### 4.4 Exception Case 4: Cartonization Override

**Trigger:** Packer determines that the system-recommended carton size is inappropriate (too small to fit all items, or excessively large causing wastage and shipping cost inflation).

**Primary Actor:** Packer (primary) / Supervisor (post-hoc review) | **Primary System:** Packer Station App + Supervisor Web Console (Reports → Cartonization Overrides)

**Pre-conditions:**
- Cartonization algorithm has recommended a carton size based on order items' dimensions.
- Multiple carton sizes are available at the packing station.
- Packer has visual/physical evidence that the recommended size is unsuitable.

**Steps:**

1. System displays recommended carton size on the Packer Station App (e.g., "Use Carton B3 — Medium").
2. Packer assesses the physical items and determines the recommendation is incorrect.
3. Packer clicks **[Override Carton]** on the Packer Station App.
4. System displays available carton sizes with dimensions.
5. Packer selects the appropriate carton size from the list.
6. System prompts packer to select a reason code (e.g., "Items don't fit," "Excessive void space," "Fragile item needs larger box," "Odd-shaped item").
7. Packer confirms the override.
8. System records the override in `cartonization_overrides` with:
   - `recommended_carton_id` — what the algorithm suggested
   - `actual_carton_id` — what the packer selected
   - `reason_code` — packer's justification
   - `packer_id` — who made the override
   - `timestamp` — when it occurred
   - `order_id` — which order
9. Packing proceeds with the packer-selected carton.
10. System recalculates shipping dimensions/weight for carrier manifest if carton change affects volumetric weight.

**Supervisor post-hoc review:**

11. System aggregates all cartonization overrides in **Reports → Cartonization Overrides**.
12. Supervisor can filter by date range, packer, reason code, and carton size delta.
13. Supervisor reviews for patterns (e.g., a specific packer always overriding, or a specific ISBN category consistently getting wrong recommendations).
14. If override rate exceeds threshold (configurable, default 15%), system flags an alert for the supervisor to review cartonization algorithm parameters.

**Post-conditions:**
- Order packed in the correct-sized carton.
- Full audit trail preserved for every override (no supervisor approval required in real-time).
- Cartonization algorithm feedback loop enabled for continuous improvement.
- Shipping cost accurately reflects actual carton dimensions.

**Data captured / updated:**
- `cartonization_overrides` — complete override record
- `cartons` — actual carton used for the order
- `shipments` — recalculated volumetric weight (if applicable)
- `audit_log` — packer override event

---

## 5. Use Cases

### UC-SUP-01 — Resolve Damaged Item Exception

| Field | Value |
|-------|-------|
| **ID** | UC-SUP-01 |
| **Name** | Resolve Damaged Item Exception |
| **Actor** | Supervisor |
| **Pre-conditions** | Supervisor is logged into the Web Console. At least one exception with `type = 'damaged'` exists in the Pack Exception Queue with status `open`. |
| **Main Flow** | 1. Supervisor opens Packing → Pack Exception Queue. 2. Supervisor selects an open damaged-item exception. 3. System displays exception detail: order ID, ISBN, damage description, stock availability for same ISBN. 4. Supervisor selects resolution action (Substitute / Cancel Line / Reassign). 5. System executes the selected resolution workflow. 6. System updates all affected records in real-time via WebSocket. 7. Exception status changes to `resolved`. |
| **Alternate Flows** | A1: No substitute stock available → System disables [Substitute] and [Reassign] buttons, only [Cancel Line] is active. A2: Supervisor wants to defer → Clicks [Snooze] to revisit later (exception remains open, moved to bottom of queue). |
| **Post-conditions** | Exception resolved. Order either resumes packing or line is cancelled. Audit trail complete. |

### UC-SUP-02 — Resolve Mis-pick Exception

| Field | Value |
|-------|-------|
| **ID** | UC-SUP-02 |
| **Name** | Resolve Mis-pick Exception |
| **Actor** | Supervisor |
| **Pre-conditions** | A mis-pick exception exists in the queue. The correct ISBN's shelf location is known and has available stock. |
| **Main Flow** | 1. Supervisor opens the mis-pick exception. 2. System shows: expected ISBN, actual ISBN scanned, original pick location, picker ID. 3. Supervisor clicks [Reassign / Create New Pick]. 4. System instructs packer to place wrong item in clearance tote. 5. System creates corrective pick tour. 6. Picker executes pick; packer confirms correct item. 7. Exception closed. |
| **Alternate Flows** | A1: Correct ISBN is also out of stock → Supervisor must Cancel Line instead. |
| **Post-conditions** | Correct item delivered to station. Mis-pick flagged on picker's performance record. |

### UC-SUP-03 — Resolve Label Issue

| Field | Value |
|-------|-------|
| **ID** | UC-SUP-03 |
| **Name** | Resolve Label / Manifest Issue |
| **Actor** | Supervisor |
| **Pre-conditions** | Label exception exists in queue. TMS integration is active. |
| **Main Flow** | 1. Supervisor opens Shipping → Tracking Lookup. 2. Supervisor verifies tracking data against TMS. 3. Supervisor clicks [Reprint Shipping Label] or [Print Return Label]. 4. System sends print job to the packer's station printer. 5. Packer applies new label and confirms. 6. Exception closed. |
| **Alternate Flows** | A1: TMS data is wrong → Supervisor edits shipment record before reprinting. A2: Printer offline → System alerts supervisor; supervisor reassigns to another station's printer. |
| **Post-conditions** | Valid label on carton. Shipment record and physical label are consistent. |

### UC-PCK-01 — Override Carton Size

| Field | Value |
|-------|-------|
| **ID** | UC-PCK-01 |
| **Name** | Override Cartonization Recommendation |
| **Actor** | Packer |
| **Pre-conditions** | System has recommended a carton. Packer has determined it is unsuitable. |
| **Main Flow** | 1. Packer clicks [Override Carton]. 2. System shows available carton sizes. 3. Packer selects new carton and reason code. 4. System logs override. 5. Packing continues with new carton. |
| **Alternate Flows** | A1: Packer cancels override → original carton remains selected. |
| **Post-conditions** | Override logged to audit trail. Shipping weight recalculated if needed. |

---

## 6. Data Model (Exception-Specific Entities)

### pack_exceptions

| Attribute | Type | Description |
|-----------|------|-------------|
| exception_id | UUID (PK) | Unique exception identifier |
| order_id | UUID (FK → orders) | Associated order |
| order_line_id | UUID (FK → order_lines) | Affected line item |
| exception_type | ENUM('damaged', 'mis_pick', 'label_issue', 'cartonization_override') | Type of exception |
| status | ENUM('open', 'in_progress', 'resolved', 'snoozed') | Current status |
| priority | ENUM('normal', 'high', 'urgent') | Queue priority |
| expected_isbn | VARCHAR(13) | ISBN that was expected |
| actual_isbn | VARCHAR(13) | ISBN that was actually scanned (mis-pick) |
| damage_description | TEXT | Free-text damage notes (damaged type) |
| resolution | ENUM('substituted', 'line_cancelled', 'reassigned', 'repicked', 'label_reprinted', 'label_corrected') | How it was resolved |
| resolved_by | UUID (FK → users) | Supervisor who resolved |
| created_at | TIMESTAMP | When exception was created |
| resolved_at | TIMESTAMP | When exception was resolved |
| station_id | UUID (FK → pack_stations) | Packing station where detected |
| packer_id | UUID (FK → users) | Packer who reported |

### cartonization_overrides

| Attribute | Type | Description |
|-----------|------|-------------|
| override_id | UUID (PK) | Unique override identifier |
| order_id | UUID (FK → orders) | Associated order |
| recommended_carton_id | UUID (FK → carton_types) | Algorithm's recommendation |
| actual_carton_id | UUID (FK → carton_types) | Packer's selection |
| reason_code | ENUM('items_dont_fit', 'excessive_void', 'fragile_item', 'odd_shaped') | Justification |
| packer_id | UUID (FK → users) | Who overrode |
| timestamp | TIMESTAMP | When override occurred |

### label_print_log

| Attribute | Type | Description |
|-----------|------|-------------|
| log_id | UUID (PK) | Unique log entry |
| shipment_id | UUID (FK → shipments) | Associated shipment |
| order_id | UUID (FK → orders) | Associated order |
| label_type | ENUM('shipping', 'return_rma') | Type of label |
| print_reason | ENUM('initial', 'reprint_physical', 'reprint_data_correction') | Why printed |
| printer_id | VARCHAR(50) | Printer device ID |
| station_id | UUID (FK → pack_stations) | Station that received the print |
| printed_by | UUID (FK → users) | Supervisor who triggered |
| printed_at | TIMESTAMP | When printed |

---

## 7. Functional Requirements

### Exception Detection & Queue Management

**FR-PCK-001:** The Packer Station App shall create an exception record and push it to the Pack Exception Queue within 2 seconds of a packer reporting a damaged item, mis-pick detection, or label issue.

**FR-PCK-002:** The Supervisor Web Console shall display new exceptions in real-time via WebSocket without requiring a page refresh.

**FR-PCK-003:** The Pack Exception Queue shall sort exceptions by priority (urgent > high > normal) and within the same priority by creation time (oldest first).

**FR-PCK-004:** The system shall lock the affected inventory unit (`unit_status = 'damaged_locked'`) immediately upon a damage exception being created, preventing any other order from being assigned that unit.

### Damaged Item Resolution

**FR-PCK-010:** When the Supervisor clicks [Substitute], the system shall query available stock for the same ISBN across all shelf locations and display the count to the supervisor before proceeding.

**FR-PCK-011:** The system shall create a single-stop Pick Tour targeting the nearest shelf location with available stock of the same ISBN when a Substitute or Reassign resolution is selected.

**FR-PCK-012:** The system shall assign the newly created pick tour to the picker whose current zone is geographically closest to the target shelf location.

**FR-PCK-013:** When the Supervisor clicks [Cancel Line], the system shall update `order_lines.status = 'cancelled'`, recalculate order totals, and trigger the OMS refund workflow within 5 seconds.

**FR-PCK-014:** If cancelling the last remaining line in an order, the system shall cancel the entire order and update `orders.status = 'cancelled'`.

### Mis-pick Resolution

**FR-PCK-020:** The Packer Station App shall block packing progression and display a red "Mis-pick Detected" banner with an audible alert when a scanned ISBN does not match any expected ISBN in the active order.

**FR-PCK-021:** Upon supervisor resolution of a mis-pick, the system shall instruct the Packer Station App to display a "Place item in Return Tote" message with the designated tote ID.

**FR-PCK-022:** The system shall not create the corrective pick tour until the packer confirms (via tote barcode scan) that the mis-picked item has been placed in the clearance tote.

**FR-PCK-023:** The system shall flag the original pick event with `accuracy_flag = 'mis_pick'` for picker performance reporting.

### Label / Manifest Resolution

**FR-PCK-030:** The Supervisor Web Console shall provide a Tracking Lookup function (Shipping → Tracking Lookup) that queries TMS in real-time and displays: tracking number, carrier, service level, destination address, and shipment status.

**FR-PCK-031:** The system shall support reprinting both shipping labels and RMA/return labels directly from the Supervisor Web Console, targeted to a specific packing station's Zebra printer.

**FR-PCK-032:** When shipment data is corrected before reprinting, the system shall update the TMS record and regenerate the label with corrected data in a single transaction.

### Cartonization Override

**FR-PCK-040:** The Packer Station App shall allow the packer to override the recommended carton size at any point before the carton is sealed.

**FR-PCK-041:** The system shall require the packer to select a reason code when performing a cartonization override; the override shall not be saved without a reason code.

**FR-PCK-042:** The system shall recalculate shipping volumetric weight and update the shipment record whenever a cartonization override changes the carton dimensions.

**FR-PCK-043:** The system shall log every cartonization override in the `cartonization_overrides` table with recommended vs. actual carton, reason code, packer ID, and timestamp — without requiring supervisor approval.

**FR-PCK-044:** The Supervisor Web Console shall provide a Cartonization Override Report (Reports → Cartonization Overrides) filterable by date range, packer, reason code, and carton size delta.

**FR-PCK-045:** The system shall generate an alert when the override rate for any 7-day rolling window exceeds a configurable threshold (default: 15%).

### Cross-cutting Requirements

**FR-PCK-050:** Every exception resolution action shall update `pick_tour_stops`, `pick_events`, and the order status atomically within a single database transaction.

**FR-PCK-051:** All state changes triggered by supervisor actions shall be pushed to all connected clients (Packer Station App, Picker Mobile App, other Supervisor consoles) via WebSocket within 1 second.

**FR-PCK-052:** The system shall maintain a complete audit trail for every exception, recording: who created it, who resolved it, resolution type, all intermediate state changes, and timestamps.

---

## 8. Non-Functional Requirements

**NFR-001 (Performance):** Exception queue page shall load within 1.5 seconds with up to 200 open exceptions displayed.

**NFR-002 (Real-time):** WebSocket updates shall deliver state changes to all connected clients within 1 second of the triggering action.

**NFR-003 (Availability):** The Pack Exception Queue module shall maintain 99.9% uptime during warehouse operating hours (06:00–22:00 local time).

**NFR-004 (Concurrency):** The system shall prevent two supervisors from resolving the same exception simultaneously using optimistic locking with version checks.

**NFR-005 (Audit Retention):** Exception audit records and cartonization override logs shall be retained for a minimum of 3 years for compliance and operational analysis.

**NFR-006 (Scalability):** The system shall support up to 50 concurrent packing stations generating exceptions without degradation.

**NFR-007 (Usability):** A supervisor shall be able to triage and resolve a standard exception within 3 clicks and 30 seconds from queue entry to resolution.

---

## 9. User Stories with Acceptance Criteria

### US-SUP-01: Resolve Damaged Item by Substitution

**As a** Supervisor, **I want** to approve a substitute pick for a damaged book, **so that** the customer receives their order without delay.

**Acceptance Criteria:**
- Given a damaged-item exception is open in the queue, when the supervisor clicks [Substitute], then the system shall display available stock count for the same ISBN.
- Given available stock exists, when the supervisor confirms substitution, then the system shall create a pick tour within 3 seconds and assign it to the nearest picker.
- Given the replacement item arrives at the packing station, when the packer scans and confirms the ISBN, then the order status shall change to `packing_in_progress` and the exception shall close automatically.

### US-SUP-02: Cancel a Line When Stock is Unavailable

**As a** Supervisor, **I want** to cancel a damaged item's order line when no substitute is available, **so that** the order can proceed with remaining items and the customer is notified promptly.

**Acceptance Criteria:**
- Given a damaged-item exception where system shows 0 available stock for that ISBN, when the supervisor clicks [Cancel Line], then `order_lines.status` shall be set to `cancelled` and the refund workflow shall be triggered.
- Given the cancelled line is the only line in the order, when the supervisor confirms cancellation, then the entire order shall be cancelled and the customer shall receive a cancellation notification.

### US-SUP-03: Resolve Mis-pick

**As a** Supervisor, **I want** to create a corrective pick tour when a mis-pick is detected, **so that** the correct book reaches the packing station quickly.

**Acceptance Criteria:**
- Given a mis-pick exception is open, when the supervisor clicks [Reassign / Create New Pick], then the system shall display the "Place in Return Tote" instruction on the Packer Station App.
- Given the packer has scanned the clearance tote to confirm placement, when the system creates the corrective pick, then a new pick tour shall appear on the assigned picker's mobile app within 5 seconds.
- Given the corrective pick is completed, when the packer scans the correct ISBN, then the exception shall close and the original pick event shall be flagged as `mis_pick`.

### US-SUP-04: Reprint Shipping Label

**As a** Supervisor, **I want** to reprint a shipping label from the Tracking Lookup screen, **so that** a packer can apply a legible label without delaying dispatch.

**Acceptance Criteria:**
- Given a label-issue exception, when the supervisor navigates to Shipping → Tracking Lookup and clicks [Reprint Shipping Label], then the label shall print at the originating packing station's Zebra printer within 10 seconds.
- Given the TMS data was incorrect, when the supervisor edits and saves the shipment record before reprinting, then the new label shall reflect the corrected data.

### US-PCK-01: Override Carton Size

**As a** Packer, **I want** to override the recommended carton size when it doesn't fit my items, **so that** I can pack orders correctly without waiting for supervisor approval.

**Acceptance Criteria:**
- Given the system recommends Carton B3, when the packer clicks [Override Carton] and selects Carton B5 with reason "Items don't fit", then the override shall be saved and packing shall proceed with Carton B5.
- Given an override is logged, when the supervisor opens Reports → Cartonization Overrides, then the override shall appear with recommended carton, actual carton, reason, packer name, and timestamp.

### US-SUP-05: Monitor Cartonization Override Patterns

**As a** Supervisor, **I want** to review cartonization override trends, **so that** I can identify algorithm issues and recommend parameter adjustments.

**Acceptance Criteria:**
- Given overrides have been logged over the past 7 days, when the supervisor opens the Cartonization Override Report, then the report shall display override rate percentage, breakdown by reason code, and breakdown by packer.
- Given the 7-day override rate exceeds 15%, when the system calculates the rolling average, then an alert shall appear on the supervisor dashboard.

---

## 10. Acceptance Criteria — System-wide Post-Resolution Standards

Every time a supervisor resolves (or the system auto-resolves) any exception in the Pack Exception Queue, the following system behaviors shall apply:

1. **Real-time Update (WebSocket):** The system shall update `pick_tour_stops`, `pick_events`, and order status atomically and broadcast the changes to all connected clients via WebSocket — no manual page refresh required.

2. **Audit Completeness:** The `audit_log` entry for the resolution shall contain: exception_id, resolution_type, supervisor_id, timestamp, affected_order_id, affected_order_line_id, and any new pick_tour_id created.

3. **State Consistency:** At no point shall an order have a status that conflicts with its line items (e.g., order in `packing_in_progress` while all lines are `cancelled`). The system shall enforce state machine transitions.

4. **Notification Propagation:** Any affected actor (picker receiving a new tour, packer awaiting replacement) shall receive their notification within 1 second of the supervisor's action.

5. **Exception Metrics:** Resolved exceptions shall feed into the real-time dashboard metrics: average resolution time, exceptions per hour, resolution type distribution, and picker accuracy rate.

---

## 11. Open Questions & Assumptions

### Open Questions

1. Should the system support batch resolution (resolving multiple exceptions of the same type simultaneously), or is one-by-one resolution sufficient for current volume?
2. What is the escalation path if a supervisor does not resolve an exception within a defined SLA (e.g., 15 minutes)? Auto-escalate to operations manager?
3. For cartonization overrides, should the system limit the number of consecutive overrides a packer can make before requiring supervisor review?
4. What carrier-specific label formats must be supported beyond standard Zebra ZPL (Flash Express, Kerry, J&T, Thai Post, Best Express)?

### Assumptions

1. **A1:** WebSocket infrastructure is available and can support up to 100 concurrent connections per warehouse instance.
2. **A2:** The picker proximity algorithm uses zone-based distance (not real-time indoor positioning) for assigning corrective pick tours.
3. **A3:** Partial shipments are allowed — if one line is cancelled, remaining lines proceed to dispatch.
4. **A4:** The refund/customer notification triggered by Cancel Line is handled by the OMS module; this spec only covers the trigger interface.
5. **A5:** Cartonization override does not require real-time supervisor approval; post-hoc review via reports is sufficient.
6. **A6:** The clearance tote for mis-picked items is a designated physical tote at each packing station, and its barcode is pre-configured in the system.

---

*End of specification.*
