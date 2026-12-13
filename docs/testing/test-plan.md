# StockPilot Test Plan

## Automated Backend Tests (`backend/tests/`)
Run with `npm test` inside `backend/`:
1. **API & Security Boundary Tests (`health.test.js`)**:
   - `/api/health` returns `200` with service metadata.
   - Protected tenant routes (`/api/products`, `/api/sales`, `/api/inventory`) reject unauthenticated requests with `401`.
   - Super Admin routes (`/api/platform/analytics`, `/api/platform/businesses`) reject unauthenticated requests with `401`.
   - Unknown routes return structured `404` JSON.
2. **Core Domain & Security Unit Tests (`business-logic.test.js`)**:
   - Smart Reorder calculation matches `(avgDailySales * leadTimeDays) + safetyStock`.
   - CSV exporter properly escapes commas, quotes, and newlines.
   - JWT access token signing/verification & SHA-256 refresh token hashing.
   - Default RBAC role-permission matrix enforces least privilege for Cashiers vs Business Owners.
   - `authorize` middleware enforces RBAC permissions and Super Admin separation.
   - Zod validation middleware converts invalid payloads into `400 VALIDATION_ERROR`.

