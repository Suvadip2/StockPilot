const { PERMISSIONS, DEFAULT_ROLE_MATRIX } = require('../utils/permissions');

/**
 * Ensures all system permissions exist in the permissions table.
 */
async function syncSystemPermissions(connection) {
  for (const perm of PERMISSIONS) {
    await connection.query(
      `INSERT INTO permissions (permission_key, module, description)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE module = VALUES(module), description = VALUES(description)`,
      [perm.key, perm.module, perm.description]
    );
  }
  const [rows] = await connection.query('SELECT id, permission_key FROM permissions');
  return new Map(rows.map((row) => [row.permission_key, row.id]));
}

/**
 * Creates default roles, role-permission mappings, main branch, default warehouse,
 * assigns the owner membership, and attaches a Free subscription plan inside a transaction.
 */
async function provisionNewBusiness(connection, {
  userId,
  name,
  businessType = 'General Retail',
  gstin = null,
  email = null,
  phone = null,
  address = null,
  currency = 'INR',
  defaultTaxRate = 18.0,
}) {
  const permMap = await syncSystemPermissions(connection);

  const [bizRes] = await connection.query(
    `INSERT INTO businesses (name, business_type, gstin, email, phone, address, currency, default_tax_rate)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [name, businessType, gstin, email, phone, address, currency, defaultTaxRate]
  );
  const businessId = bizRes.insertId;

  let ownerRoleId = null;
  for (const [roleName, permKeys] of Object.entries(DEFAULT_ROLE_MATRIX)) {
    const [roleRes] = await connection.query(
      `INSERT INTO roles (business_id, role_name, description, is_system)
       VALUES (?, ?, ?, TRUE)`,
      [businessId, roleName, `Default ${roleName} role`]
    );
    const roleId = roleRes.insertId;
    if (roleName === 'Business Owner') {
      ownerRoleId = roleId;
    }

    for (const key of permKeys) {
      const permId = permMap.get(key);
      if (permId) {
        await connection.query(
          'INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)',
          [roleId, permId]
        );
      }
    }
  }

  const [branchRes] = await connection.query(
    `INSERT INTO branches (business_id, branch_name, code, phone, address, is_primary)
     VALUES (?, 'Main Branch', 'MAIN', ?, ?, TRUE)`,
    [businessId, phone, address]
  );
  const branchId = branchRes.insertId;

  const [whRes] = await connection.query(
    `INSERT INTO warehouses (business_id, branch_id, name, location, is_default)
     VALUES (?, ?, 'Main Warehouse', ?, TRUE)`,
    [businessId, branchId, address || 'Primary Storefront']
  );
  const warehouseId = whRes.insertId;

  await connection.query(
    `INSERT INTO business_members (business_id, user_id, role_id, branch_id, status, invited_by)
     VALUES (?, ?, ?, ?, 'active', ?)`,
    [businessId, userId, ownerRoleId, branchId, userId]
  );

  // Attach Free subscription plan if subscription plans exist
  const [plans] = await connection.query(
    "SELECT id FROM subscription_plans WHERE code = 'free' LIMIT 1"
  );
  if (plans[0]) {
    await connection.query(
      `INSERT INTO subscriptions (business_id, plan_id, billing_cycle, status, start_date, end_date)
       VALUES (?, ?, 'monthly', 'active', CURDATE(), DATE_ADD(CURDATE(), INTERVAL 1 YEAR))`,
      [businessId, plans[0].id]
    );
  }

  return { businessId, branchId, warehouseId, ownerRoleId };
}

module.exports = { syncSystemPermissions, provisionNewBusiness };

