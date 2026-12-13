# StockPilot

**Smart Inventory. Better Business.**

StockPilot is a full-stack, multi-tenant Inventory & Business Operations SaaS platform built for small and medium-sized retail, grocery, medical, apparel, electronics, and wholesale businesses.

## Technology Stack

- **Frontend**: React 19, Vite, React Router 7, Recharts, Axios, Lucide Icons
- **Backend**: Node.js, Express 5, MySQL2, JWT + Rotating Refresh Tokens, Zod, Socket.IO, Multer
- **Database**: MySQL 8.0+ (`stockpilot_db`, 37 relational tables)

## Implemented Modules

1. **Authentication & Account Management**: Register, Login, Rotating Refresh Tokens, Forgot/Reset Password, Profile, Active Sessions
2. **Business & Branch Management**: Multi-tenant business creation, GSTIN, currency/tax settings, branches & warehouses
3. **Product & Barcode Management**: Catalog CRUD, categories, variants, auto-SKU/barcode generator, printable SVG barcode labels, product image upload API (`POST /api/products/:id/image`)
4. **Inventory Control**: Multi-warehouse stock, immutable `inventory_transactions` ledger, stock adjustments (damaged/expired/opening), inter-warehouse transfers, batch/expiry tracking, Smart Reorder Suggestions
5. **Suppliers & Purchase Orders**: Supplier directory, PO lifecycle, partial & full Goods Receipts (GRNs), purchase returns
6. **Sales & POS Terminal**: Barcode-ready POS checkout, atomic `SELECT ... FOR UPDATE` stock deduction, GST tax invoices, partial/credit payments, sales returns
7. **Customers**: Customer profiles, purchase history, credit balances
8. **Dashboard, Reports & Exports**: Revenue/purchase charts, Profit & Loss estimate, inventory valuation, top sellers, CSV exports
9. **Employees & Configurable RBAC**: Invite team members, branch assignment, configurable role-permission matrix, audit activity logs
10. **Notifications, Subscriptions & Super Admin**: In-app alerts (backend Socket.IO events + frontend 30s polling), Starter/Pro/Business plans, usage quotas, support tickets, isolated Super Admin console

## Local Setup

### 1. Backend & Database

```powershell
cd backend
copy .env.example .env
# Edit backend/.env and set DB_PASSWORD to your MySQL root password
npm install
npm run db:setup
npm run dev
```

The API listens on `http://localhost:5000` (`GET /api/health`).

> **Note:** `npm run db:setup` (and `npm run migrate`) runs `database/schema/stockpilot.sql`, which drops and recreates tables. Only run it for fresh setup, not on a database with live data.

### 2. Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## Demo Credentials (seeded by `npm run db:setup`)

Password for all demo accounts: `Demo@1234`

- **Business Owner**: `owner@nexoraretail.in`
- **Manager**: `manager@nexoraretail.in`
- **Cashier**: `cashier@nexoraretail.in`
- **Platform Super Admin**: `admin@stockpilot.in`

## Testing & Verification

```powershell
cd backend
npm test

cd ..\frontend
npm run build
```
