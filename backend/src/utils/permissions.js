const PERMISSIONS = [
  { key: 'dashboard.view', module: 'dashboard', description: 'View dashboard overview and KPIs' },
  { key: 'products.read', module: 'products', description: 'View products, categories, and barcodes' },
  { key: 'products.write', module: 'products', description: 'Create, edit, and archive products and categories' },
  { key: 'inventory.read', module: 'inventory', description: 'View stock levels, batches, and history' },
  { key: 'inventory.write', module: 'inventory', description: 'Adjust stock and transfer between warehouses' },
  { key: 'suppliers.read', module: 'suppliers', description: 'View suppliers and performance' },
  { key: 'suppliers.write', module: 'suppliers', description: 'Create and update suppliers' },
  { key: 'purchases.read', module: 'purchases', description: 'View purchase orders and receipts' },
  { key: 'purchases.write', module: 'purchases', description: 'Create purchase orders, receive goods, and process returns' },
  { key: 'sales.read', module: 'sales', description: 'View sales, invoices, and returns' },
  { key: 'sales.write', module: 'sales', description: 'Create POS sales, record payments, and process returns' },
  { key: 'customers.read', module: 'customers', description: 'View customers and purchase history' },
  { key: 'customers.write', module: 'customers', description: 'Create and update customers' },
  { key: 'reports.view', module: 'reports', description: 'View and export business reports' },
  { key: 'employees.manage', module: 'employees', description: 'Invite employees, assign roles, and edit permissions' },
  { key: 'branches.manage', module: 'branches', description: 'Manage branches and warehouses' },
  { key: 'business.manage', module: 'business', description: 'Update business profile, tax, and settings' },
  { key: 'subscriptions.manage', module: 'subscriptions', description: 'Manage subscription plans and billing' },
];

const DEFAULT_ROLE_MATRIX = {
  'Business Owner': PERMISSIONS.map((p) => p.key),
  Manager: PERMISSIONS.filter((p) => p.key !== 'subscriptions.manage').map((p) => p.key),
  'Inventory Staff': [
    'dashboard.view',
    'products.read',
    'products.write',
    'inventory.read',
    'inventory.write',
    'suppliers.read',
    'suppliers.write',
    'purchases.read',
    'purchases.write',
    'sales.read',
    'sales.write',
    'reports.view',
  ],
  Cashier: [
    'dashboard.view',
    'products.read',
    'inventory.read',
    'sales.read',
    'sales.write',
    'customers.read',
    'customers.write',
  ],
};

module.exports = { PERMISSIONS, DEFAULT_ROLE_MATRIX };

