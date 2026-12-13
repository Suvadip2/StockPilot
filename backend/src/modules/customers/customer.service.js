const pool = require('../../config/database');
const { NotFoundError } = require('../../utils/AppError');
const { parsePagination, formatPaginated } = require('../../utils/pagination');

async function listCustomers(businessId, query = {}) {
  const { page, limit, offset, search } = parsePagination(query);
  const conditions = ['c.business_id = ?'];
  const params = [businessId];

  if (search) {
    conditions.push('(c.name LIKE ? OR c.phone LIKE ? OR c.email LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  const whereSql = conditions.join(' AND ');

  const [rows] = await pool.query(
    `SELECT c.*, COUNT(s.id) AS total_orders, COALESCE(SUM(s.total_amount), 0) AS total_spent
     FROM customers c
     LEFT JOIN sales s ON s.customer_id = c.id AND s.status != 'cancelled'
     WHERE ${whereSql}
     GROUP BY c.id
     ORDER BY c.name ASC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM customers c WHERE ${whereSql}`, params);
  return formatPaginated(rows, countRows[0]?.total || 0, { page, limit });
}

async function getCustomerHistory(businessId, customerId) {
  const [cust] = await pool.query('SELECT * FROM customers WHERE id = ? AND business_id = ?', [
    customerId,
    businessId,
  ]);
  if (!cust[0]) throw new NotFoundError('Customer not found');

  const [sales] = await pool.query(
    `SELECT s.*, COUNT(si.id) AS item_count
     FROM sales s
     LEFT JOIN sale_items si ON si.sale_id = s.id
     WHERE s.customer_id = ? AND s.business_id = ?
     GROUP BY s.id
     ORDER BY s.created_at DESC`,
    [customerId, businessId]
  );
  return { customer: cust[0], sales };
}

async function createCustomer(businessId, data) {
  const [res] = await pool.query(
    `INSERT INTO customers (business_id, name, email, phone, gstin, address, outstanding_balance, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      businessId,
      data.name,
      data.email || null,
      data.phone || null,
      data.gstin || null,
      data.address || null,
      data.outstanding_balance ?? 0,
      data.status || 'active',
    ]
  );
  const [rows] = await pool.query('SELECT * FROM customers WHERE id = ?', [res.insertId]);
  return rows[0];
}

async function updateCustomer(businessId, id, data) {
  const [res] = await pool.query(
    `UPDATE customers SET name = ?, email = ?, phone = ?, gstin = ?, address = ?, outstanding_balance = ?, status = ?
     WHERE id = ? AND business_id = ?`,
    [
      data.name,
      data.email || null,
      data.phone || null,
      data.gstin || null,
      data.address || null,
      data.outstanding_balance ?? 0,
      data.status || 'active',
      id,
      businessId,
    ]
  );
  if (res.affectedRows === 0) throw new NotFoundError('Customer not found');
  const [rows] = await pool.query('SELECT * FROM customers WHERE id = ?', [id]);
  return rows[0];
}

module.exports = { listCustomers, getCustomerHistory, createCustomer, updateCustomer };

