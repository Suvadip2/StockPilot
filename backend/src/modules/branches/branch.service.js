const pool = require('../../config/database');
const { withTransaction } = require('../../config/database');
const { NotFoundError, ForbiddenError } = require('../../utils/AppError');

async function checkBranchLimit(connection, businessId) {
  const [rows] = await connection.query(
    `SELECT sp.max_branches,
            (SELECT COUNT(*) FROM branches WHERE business_id = ? AND status = 'active') AS current_count
     FROM subscriptions s
     INNER JOIN subscription_plans sp ON sp.id = s.plan_id
     WHERE s.business_id = ? AND s.status IN ('active', 'trialing')
     ORDER BY s.id DESC LIMIT 1`,
    [businessId, businessId]
  );
  if (rows[0] && rows[0].current_count >= rows[0].max_branches) {
    throw new ForbiddenError(`Plan limit reached: maximum ${rows[0].max_branches} branches allowed on your current plan`);
  }
}

async function listBranches(businessId) {
  const [rows] = await pool.query(
    'SELECT * FROM branches WHERE business_id = ? ORDER BY is_primary DESC, id ASC',
    [businessId]
  );
  return rows;
}

async function createBranch(businessId, data) {
  return withTransaction(async (conn) => {
    await checkBranchLimit(conn, businessId);
    const [res] = await conn.query(
      `INSERT INTO branches (business_id, branch_name, code, phone, address, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [businessId, data.branch_name, data.code || null, data.phone || null, data.address || null, data.status || 'active']
    );
    const branchId = res.insertId;

    // Auto-create a default warehouse for the new branch
    await conn.query(
      `INSERT INTO warehouses (business_id, branch_id, name, location)
       VALUES (?, ?, ?, ?)`,
      [businessId, branchId, `${data.branch_name} Warehouse`, data.address || null]
    );

    const [rows] = await conn.query('SELECT * FROM branches WHERE id = ?', [branchId]);
    return rows[0];
  });
}

async function updateBranch(businessId, branchId, data) {
  const [res] = await pool.query(
    `UPDATE branches SET branch_name = ?, code = ?, phone = ?, address = ?, status = ?
     WHERE id = ? AND business_id = ?`,
    [data.branch_name, data.code || null, data.phone || null, data.address || null, data.status || 'active', branchId, businessId]
  );
  if (res.affectedRows === 0) throw new NotFoundError('Branch not found');
  const [rows] = await pool.query('SELECT * FROM branches WHERE id = ?', [branchId]);
  return rows[0];
}

async function listWarehouses(businessId) {
  const [rows] = await pool.query(
    `SELECT w.*, b.branch_name
     FROM warehouses w
     LEFT JOIN branches b ON b.id = w.branch_id
     WHERE w.business_id = ?
     ORDER BY w.is_default DESC, w.id ASC`,
    [businessId]
  );
  return rows;
}

async function createWarehouse(businessId, data) {
  if (data.branch_id) {
    const [b] = await pool.query('SELECT id FROM branches WHERE id = ? AND business_id = ?', [data.branch_id, businessId]);
    if (!b[0]) throw new NotFoundError('Branch not found in this business');
  }
  const [res] = await pool.query(
    'INSERT INTO warehouses (business_id, branch_id, name, location, status) VALUES (?, ?, ?, ?, ?)',
    [businessId, data.branch_id || null, data.name, data.location || null, data.status || 'active']
  );
  const [rows] = await pool.query('SELECT * FROM warehouses WHERE id = ?', [res.insertId]);
  return rows[0];
}

async function updateWarehouse(businessId, warehouseId, data) {
  const [res] = await pool.query(
    'UPDATE warehouses SET name = ?, branch_id = ?, location = ?, status = ? WHERE id = ? AND business_id = ?',
    [data.name, data.branch_id || null, data.location || null, data.status || 'active', warehouseId, businessId]
  );
  if (res.affectedRows === 0) throw new NotFoundError('Warehouse not found');
  const [rows] = await pool.query('SELECT * FROM warehouses WHERE id = ?', [warehouseId]);
  return rows[0];
}

module.exports = {
  listBranches,
  createBranch,
  updateBranch,
  listWarehouses,
  createWarehouse,
  updateWarehouse,
};

