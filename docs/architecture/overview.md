# StockPilot Architecture Overview

StockPilot is built as a **modular monolithic multi-tenant SaaS**:

- **Frontend (`frontend/`)**: React 19 + Vite + React Router 7 + Recharts + Axios with automatic JWT refresh-token rotation.
- **Backend (`backend/`)**: Node.js + Express 5 REST API + Socket.IO real-time business rooms + Zod request validation + Multer image uploads.
- **Database (`database/schema/stockpilot.sql`)**: MySQL 8.0+ relational schema (37 tables) with InnoDB foreign keys, `DECIMAL` monetary/quantity precision, and immutable `inventory_transactions` audit ledger.

## Multi-Tenancy & Isolation Rules

1. Every business-owned record is scoped by `business_id`.
2. `requireBusinessContext` verifies active membership in `business_members` and loads permissions from `role_permissions` for every business API call.
3. Platform Super Admins use isolated `/api/platform/*` endpoints and cannot read private tenant inventory or sales through tenant APIs unless explicitly a member of that business.
4. Stock deductions (POS sales, stock transfers, adjustments, purchase returns) execute inside MySQL `START TRANSACTION` blocks with `SELECT ... FOR UPDATE` row locking to prevent negative stock under concurrent requests.

