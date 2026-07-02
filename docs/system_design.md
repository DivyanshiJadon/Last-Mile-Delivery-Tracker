# Last-Mile Delivery Tracker: System Design Document

This document outlines the architecture and design patterns implemented in the Last-Mile Delivery Tracker platform.

---

## 1. Rate Calculation Engine
The Pricing Engine computes shipping costs dynamically based on dimensional metrics, distance zones, customer profiles, and transaction types.

### Mathematical Pricing Formula
Charges are computed using a base-plus-excess model:
$$\text{Base Charge} = \text{Base Rate} + \max\left(0, W_c - W_b\right) \times \text{Per Kg Rate}$$
$$\text{Total Price} = \text{Base Charge} + S_{\text{cod}}$$

Where:
- \(W_c\) = Chargeable Weight (kg)
- \(W_b\) = Base Weight threshold (kg)
- \(S_{\text{cod}}\) = Cash on Delivery Surcharge (if selected)

### Dimensional (Volumetric) Weight
To prevent undervaluation of lightweight, bulky packages, we calculate volumetric weight:
$$W_v = \frac{L \times B \times H \text{ (cm)}}{5000}$$
The engine bills on the higher of the actual vs. volumetric weight:
$$W_c = \max(W_{\text{actual}}, W_v)$$

### Rate Card Lookup Matrix
Rate cards are admin-configurable to support B2B (discounted bulk rates, higher base weights) and B2C tiers. They are split into two bound-types:
1. **Intra-Zone Rates**: Applied when pickup and drop zones are identical.
2. **Inter-Zone Rates**: Applied when crossing zones. The system maps the specific `(fromZone, toZone)` combination. If a specific edge configuration is missing, it falls back to a generalized inter-zone template.

---

## 2. Zone Detection Approach
Operational areas are partitioned into distinct zones to simplify logistics sorting and routing.

### Hierarchical Entity Modeling
- **Zone Table**: Defines high-level operations territories (e.g., Zone A, Zone B).
- **Area Table**: Represents local hubs (e.g., Koramangala, Indiranagar). Each area is physically mapped to exactly one Zone and maintains geographical latitude/longitude coordinates.
- **Lookup Resolution**: When an order is quoted, the client provides `pickupAreaId` and `dropAreaId`. The backend retrieves the records in a single join query, resolving the pickup area and drop area to their respective Zones.

This design decouples customer-facing free-text addresses from the pricing zone. The system remains flexible: admins can re-assign hubs to different zones instantly in the database without modifying order code.

---

## 3. Auto-Assignment Logic
The auto-assignment engine assigns orders to available drivers based on proximity, minimizing transit overhead.

### Spatial Distance Model (Haversine Formula)
Because delivery fleets operate dynamically across hubs, proximity is measured using spherical coordinates rather than zone boundaries. The distance \(d\) between pickup coordinates \((\phi_1, \lambda_1)\) and an available agent's live coordinates \((\phi_2, \lambda_2)\) is computed via the Haversine formula:
$$a = \sin^2\left(\frac{\Delta\phi}{2}\right) + \cos(\phi_1)\cos(\phi_2)\sin^2\left(\frac{\Delta\lambda}{2}\right)$$
$$c = 2 \arctan2\left(\sqrt{a}, \sqrt{1-a}\right)$$
$$d = R \cdot c$$
Where \(R = 6371\) km.

### Assignment Pipeline
1. Query all drivers with role `agent` where `status = 'available'`.
2. Compute distance \(d\) from the pickup hub coordinates to each candidate agent's live coordinates.
3. Select the agent with the minimum distance.
4. Atomically transition the order to `Assigned` and the agent's status to `busy` to prevent double-booking.

---

## 4. Failed Delivery Handling
Fulfillment cycles must be resilient to field failures (e.g., customer absent, incorrect address).

### Lifecycle Transition State Guardrails
State changes are restricted by role-based state machines:
- **Agents**: Can transition assigned orders incrementally: `Assigned ➔ Picked Up ➔ In Transit ➔ Out for Delivery ➔ Delivered / Failed`.
- **Admins**: Hold overrides for all states.

### Rescheduling and Reassignment Flow
When an agent submits status `Failed`:
1. The agent must provide a structured failure reason.
2. The agent is released (status set to `available`), allowing them to resume other jobs.
3. The customer is notified via SMS/Email templates containing the failure details.
4. The customer logs in, reviews the failure reason, and reschedules by selecting a new date.
5. On rescheduling, the order status resets to `Created`, the `rescheduleCount` increments, the agent association is cleared (`agentId = null`), and the order re-enters the dispatch queue for assignment.
