# StockPilot REST API Reference

Base URL: `/api`

All tenant endpoints require `Authorization: Bearer <accessToken>` and `X-Business-Id: <businessId>`.

## Authentication (`/api/auth`)
- `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`
- `POST /forgot-password`, `POST /reset-password`
- `GET /me`, `PUT /profile`, `POST /change-password`, `GET /sessions`, `DELETE /sessions/:id`

## Businesses, Branches & Warehouses
- `GET/POST /api/businesses`, `GET/PUT /api/businesses/:id`
- `GET/POST /api/branches`, `PUT /api/branches/:id`
- `GET/POST /api/warehouses`, `PUT /api/warehouses/:id`

## Catalog & Inventory
- `GET/POST /api/categories`, `PUT/DELETE /api/categories/:id`
- `GET/POST /api/products`, `GET /api/products/search`, `GET /api/products/barcode/:code`, `GET/PUT/DELETE /api/products/:id`, `POST /api/products/:id/image`
- `GET /api/inventory`, `GET /api/inventory/low-stock`, `GET /api/inventory/transactions`, `GET /api/inventory/valuation`, `GET /api/inventory/expiring`, `GET /api/inventory/reorder-suggestions`
- `POST /api/inventory/adjustments`, `POST /api/inventory/transfers`

## Procurement & Sales
- `GET/POST /api/suppliers`, `GET /api/suppliers/:id/history`, `PUT /api/suppliers/:id`
- `GET/POST /api/purchases`, `GET/PUT /api/purchases/:id`, `POST /api/purchases/:id/receive`, `POST /api/purchases/:id/return`
- `GET/POST /api/customers`, `GET /api/customers/:id/history`, `PUT /api/customers/:id`
- `GET/POST /api/sales`, `GET /api/sales/:id`, `GET /api/sales/:id/invoice`, `POST /api/sales/:id/payment`, `POST /api/sales/:id/return`

## Analytics, RBAC, Billing & Platform Admin
- `GET /api/dashboard/overview`, `/api/dashboard/sales`, `/api/dashboard/purchases`
- `GET /api/reports/inventory`, `/profit-loss`, `/top-products`, `/stock-movement`, `/suppliers`, `/:type/export`
- `GET/POST /api/employees`, `PUT /api/employees/:id`, `GET/POST /api/roles`, `PUT /api/roles/:id/permissions`, `GET /api/permissions`, `GET /api/activity-logs`
- `GET /api/notifications`, `PATCH /api/notifications/read-all`, `PATCH /api/notifications/:id/read`
- `GET /api/subscriptions/plans`, `GET /api/subscriptions`, `POST /api/subscriptions/upgrade`, `GET/POST /api/support/tickets`
- `GET /api/platform/analytics`, `GET /api/platform/businesses`, `PATCH /api/platform/businesses/:id/status`, `GET/PUT /api/platform/plans`, `GET/PATCH /api/platform/tickets`

