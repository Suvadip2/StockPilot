# StockPilot Database Schema (`stockpilot_db`)

Defined in [stockpilot.sql](../../database/schema/stockpilot.sql).

## Core Table Groups (37 Tables)

1. **Auth & Tenancy**: `users`, `refresh_tokens`, `password_resets`, `businesses`, `roles`, `permissions`, `role_permissions`, `branches`, `business_members`
2. **Catalog & Inventory**: `categories`, `products`, `product_variants`, `warehouses`, `inventory`, `stock_batches`, `inventory_transactions`, `stock_transfers`, `stock_transfer_items`
3. **Procurement**: `suppliers`, `purchase_orders`, `purchase_order_items`, `goods_receipts`, `goods_receipt_items`, `purchase_returns`, `purchase_return_items`
4. **Sales & CRM**: `customers`, `sales`, `sale_items`, `sale_payments`, `sales_returns`, `sales_return_items`
5. **Notifications, Audit & SaaS**: `notifications`, `activity_logs`, `subscription_plans`, `subscriptions`, `subscription_invoices`, `support_tickets`

