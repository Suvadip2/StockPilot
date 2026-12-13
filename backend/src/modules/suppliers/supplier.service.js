const pool = require('../../config/database');
const { NotFoundError } = require('../../utils/AppError');
const { parsePagination, formatPaginated } = require('../../utils/pagination');

async function listSuppliers(businessId, query = {}) {
  const { page, limit, offset, search } = parsePagination(query);
  const conditions = ['s.business_id = ?'];
  const params = [businessId];
  if (search) {
    conditions.push('(s.name LIKE ? OR s.contact_person LIKE ? OR s.phone LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  const whereSql = conditions.join(' AND ');

  const [rows] = await pool.query(
    `SELECT s.*, COUNT(po.id) AS total_orders, COALESCE(SUM(po.total_amount), 0) AS total_purchased
     FROM suppliers s
     LEFT JOIN purchase_orders po ON po.supplier_id = s.id AND po.status != 'cancelled'
     WHERE ${whereSql}
     GROUP BY s.id
     ORDER BY s.name ASC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM suppliers s WHERE ${whereSql}`, params);
  return formatPaginated(rows, countRows[0]?.total || 0, { page, limit });
}

async function getSupplierHistory(businessId, supplierId) {
  const [sup] = await pool.query('SELECT * FROM suppliers WHERE id = ? AND business_id = ?', [
    supplierId,
    businessId,
  ]);
  if (!sup[0]) throw new NotFoundError('Supplier not found');

  const [orders] = await pool.query(
    `SELECT po.*, w.name AS warehouse_name
     FROM purchase_orders po
     INNER JOIN warehouses w ON w.id = po.warehouse_id
     WHERE po.supplier_id = ? AND po.business_id = ?
     ORDER BY po.created_at DESC`,
    [supplierId, businessId]
  );
  return { supplier: sup[0], orders };
}

async function createSupplier(businessId, data) {
  const [res] = await pool.query(
    `INSERT INTO suppliers (business_id, name, contact_person, email, phone, gstin, address, outstanding_balance, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      businessId,
      data.name,
      data.contact_person || null,
      data.email || null,
      data.phone || null,
      data.gstin || null,
      data.address || null,
      data.outstanding_balance ?? 0,
      data.status || 'active',
    ]
  );
  const [rows] = await pool.query('SELECT * FROM suppliers WHERE id = ?', [res.insertId]);
  return rows[0];
}

async function updateSupplier(businessId, id, data) {
  const [res] = await pool.query(
    `UPDATE suppliers SET name = ?, contact_person = ?, email = ?, phone = ?, gstin = ?, address = ?, outstanding_balance = ?, status = ?
     WHERE id = ? AND business_id = ?`,
    [
      data.name,
      data.contact_person || null,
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
  if (res.affectedRows === 0) throw new NotFoundError('Supplier not found');
  const [rows] = await pool.query('SELECT * FROM suppliers WHERE id = ?', [id]);
  return rows[0];
}

module.exports = { listSuppliers, getSupplierHistory, createSupplier, updateSupplier };

