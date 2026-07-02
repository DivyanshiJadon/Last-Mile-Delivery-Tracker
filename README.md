# Last-Mile Delivery Tracker

A full-stack delivery operations and tracking platform designed for logistics administrators, B2B/B2C customers, and delivery agents. Features dynamic zone detection, volumetric weight calculations, multi-profile rate card configuration, coordinates-based nearest agent auto-assignment (Haversine formula), and an immutable timeline logs tracking lifecycle.

---

## 🛠️ Project Structure
```text
delivery-tracker/
├── package.json               # Root scripts to install and run the project
├── zip_project.js             # Utility to package files into a zip archive
├── backend/
│   ├── package.json
│   ├── .env.example
│   ├── .env                   # JWT secret and port setup
│   ├── server.js              # Express REST API and routing
│   ├── db.js                  # Sequelize models and initial mock seeding
│   ├── test.js                # Automatic verification and calculation validation
│   └── database.sqlite        # SQLite local database (created at start)
└── frontend/
    ├── package.json
    ├── vite.config.js         # Vite configuration with API Proxy setup
    ├── index.html
    └── src/
        ├── main.jsx           # App mounting entry point
        ├── App.jsx            # Multi-portal UI, panels, simulator & tracking
        └── index.css          # Modern dark glassmorphism stylesheet
```

---

## 🚀 Setup & Execution Guide

### Prerequisites
- [Node.js](https://nodejs.org/) (v18.x or above)
- npm (v9.x or above)

### 1. Automatic One-Step Install
From the root `delivery-tracker` folder, run the following command to automatically install dependencies for the root, backend, and frontend folders:
```bash
npm run install:all
```

### 2. Start the Backend API
Start the backend server on port `5000`:
```bash
npm run start:backend
```
The console will log `Database synced successfully` and `Backend server running on http://localhost:5000`. On first run, it automatically seeds initial logs, zones, areas, rate cards, and mock users.

### 3. Start the Frontend Dev Server
Start the frontend development server on port `3000`:
```bash
npm run start:frontend
```
Open [http://localhost:3000](http://localhost:3000) in your web browser.

---

## 🧪 Automatic Business Logic Verification
We have built a test suite (`backend/test.js`) that runs programmatic assertions on our rating systems, volume formulas, coordinates-based assignments, and history updates. 
To run these assertions:
1. Navigate to the backend folder:
   ```bash
   cd backend
   ```
2. Execute the verification script:
   ```bash
   node test.js
   ```

---

## 📦 Creating the ZIP Deliverable
To bundle the complete project into a compact, production-ready `.zip` archive (which automatically ignores bulk `node_modules` and database binaries to keep it clean and under a few megabytes), execute the root command:
```bash
npm run zip
```
The output file `delivery-tracker.zip` will be generated in the root directory.

---

## 🗃️ Database Schema (SQLite)

### Users (`users`)
- `id` (INTEGER, Primary Key, Auto-increment)
- `name` (STRING, Full Name)
- `email` (STRING, Unique)
- `passwordHash` (STRING, bcrypt hash)
- `role` (ENUM: `'admin'`, `'customer'`, `'agent'`)
- `phone` (STRING, Phone contact)
- `companyName` (STRING, Null for B2C, contains company for B2B)

### Zones (`zones`)
- `id` (INTEGER, Primary Key)
- `name` (STRING, Unique, e.g. "Zone A")
- `description` (STRING)

### Areas (`areas`)
- `id` (INTEGER, Primary Key)
- `name` (STRING, Unique, e.g. "Indiranagar")
- `latitude` (DOUBLE, GPS Coordinate)
- `longitude` (DOUBLE, GPS Coordinate)
- `zoneId` (INTEGER, Foreign Key mapping to `zones.id`)

### Rate Cards (`rate_cards`)
- `id` (INTEGER, Primary Key)
- `name` (STRING)
- `type` (ENUM: `'B2B'`, `'B2C'`)
- `isIntra` (BOOLEAN)
- `fromZoneId` (INTEGER, Null for Intra-zone, Foreign Key to `zones.id`)
- `toZoneId` (INTEGER, Null for Intra-zone, Foreign Key to `zones.id`)
- `baseWeight` (DOUBLE, Weight threshold e.g. 2kg)
- `baseRate` (DOUBLE, Base flat rate)
- `perKgRate` (DOUBLE, Excess weight per kg rate)
- `codSurcharge` (DOUBLE, COD flat charge)

### Agents (`agents`)
- `id` (INTEGER, Primary Key)
- `userId` (INTEGER, Foreign Key mapping to `users.id`)
- `status` (ENUM: `'available'`, `'busy'`, `'offline'`)
- `currentLatitude` (DOUBLE, Live GPS coordinate)
- `currentLongitude` (DOUBLE, Live GPS coordinate)
- `currentZoneId` (INTEGER, Foreign Key mapping to `zones.id`)

### Orders (`orders`)
- `id` (INTEGER, Primary Key, Auto-increment)
- `customerId` (INTEGER, Foreign Key mapping to `users.id`)
- `agentId` (INTEGER, Foreign Key mapping to `users.id`, Null if unassigned)
- `status` (ENUM: `'Draft'`, `'Created'`, `'Assigned'`, `'Picked Up'`, `'In Transit'`, `'Out for Delivery'`, `'Delivered'`, `'Failed'`)
- `pickupAddress` (STRING)
- `pickupAreaId` (INTEGER, Foreign Key to `areas.id`)
- `dropAddress` (STRING)
- `dropAreaId` (INTEGER, Foreign Key to `areas.id`)
- `length`, `width`, `height` (DOUBLE, Package dimensions in cm)
- `actualWeight` (DOUBLE, Package weight in kg)
- `volumetricWeight` (DOUBLE, L*B*H/5000)
- `chargeableWeight` (DOUBLE, Max of actual vs volumetric weight)
- `orderType` (ENUM: `'B2B'`, `'B2C'`)
- `paymentType` (ENUM: `'Prepaid'`, `'COD'`)
- `baseCharge` (DOUBLE)
- `codCharge` (DOUBLE)
- `totalCharge` (DOUBLE)
- `scheduledDate` (DATE)
- `failureReason` (STRING, Null unless status is Failed)
- `rescheduleCount` (INTEGER, Default 0)

### Order Status History (`order_status_histories`)
- `id` (INTEGER, Primary Key)
- `orderId` (INTEGER, Foreign Key to `orders.id`)
- `fromStatus` (STRING, Null for new order)
- `toStatus` (STRING)
- `actorId` (INTEGER, Foreign Key to `users.id`)
- `remarks` (STRING, Reason for update)
- `timestamp` (DATE)

### Notifications (`notifications`)
- `id` (INTEGER, Primary Key)
- `orderId` (INTEGER, Foreign Key to `orders.id`)
- `recipientEmail` (STRING)
- `recipientPhone` (STRING)
- `channel` (ENUM: `'email'`, `'sms'`)
- `subject` (STRING)
- `body` (TEXT)
- `timestamp` (DATE)

---

## 🧮 Rate Calculation Logic
1. **Volumetric Weight Calculation**:
   $$\text{Volumetric Weight} = \frac{L \times B \times H \text{ (cm)}}{5000}$$
2. **Chargeable Weight determination**:
   $$\text{Chargeable Weight} = \max(\text{Actual Weight}, \text{Volumetric Weight})$$
3. **Zone Mapping**: 
   Pickup Zone is resolved from `pickupArea.zoneId` and Drop Zone from `dropArea.zoneId`.
4. **Rate Card Selection**:
   - If pickup zone == drop zone, load the corresponding `isIntra = true` rate card for target customer profile (B2B/B2C).
   - If pickup zone != drop zone, load the corresponding `isIntra = false` rate card matching `fromZoneId = pickupZone` and `toZoneId = dropZone`. If no specific card is found, the general inter-zone template is used.
5. **Pricing computation**:
   $$\text{Base Charge} = \text{Base Rate} + \max(0, \text{Chargeable Weight} - \text{Base Weight}) \times \text{Per Kg Rate}$$
   - Add COD Surcharge if `paymentType` is `COD`.

---

## 🔍 API Documentation Reference

### Authentication
- `POST /api/auth/register` - Body: `{ name, email, password, role, phone, companyName }`
- `POST /api/auth/login` - Body: `{ email, password }`
- `GET /api/auth/me` - Header: `Authorization: Bearer <token>`

### Pricing & Placement
- `POST /api/orders/quote` - Calculates pricing details without saving. Body: `{ pickupAreaId, dropAreaId, length, width, height, actualWeight, orderType, paymentType }`
- `POST /api/orders` - Places order. Body: `{ pickupAddress, pickupAreaId, dropAddress, dropAreaId, length, width, height, actualWeight, orderType, paymentType, scheduledDate, customerId }`

### Assignments & Status Transitions
- `PUT /api/orders/:id/assign` - Assigns driver. Body: `{ mode: 'manual'|'auto', agentId }` (Admins only)
- `PUT /api/orders/:id/status` - Updates fulfillment step. Body: `{ status: 'Picked Up'|..., failureReason }` (Agent/Admin)
- `PUT /api/orders/:id/reschedule` - Reschedules delivery. Body: `{ scheduledDate }` (Owner Customer only)

### Operations
- `GET /api/orders` - Lists orders based on roles and filters.
- `GET /api/orders/:id` - Detailed order and history timeline.
- `GET /api/notifications` - Lists simulated notifications log.

---

## 🔑 Seeded Default Accounts
The database is pre-seeded with default credentials. Use the standard login form to access these roles:
- **Admin**: `admin@delivery.com` (pass: `admin123`)
- **B2B Customer**: `b2b@company.com` (pass: `customer123`)
- **B2C Customer**: `john@gmail.com` (pass: `customer123`)
- **Agent 1 (Zone A)**: `agent1@delivery.com` (pass: `agent123`)
- **Agent 2 (Zone B)**: `agent2@delivery.com` (pass: `agent123`)
