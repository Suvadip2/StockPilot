const pool = require('../../config/database');
const { withTransaction } = require('../../config/database');
const { provisionNewBusiness } = require('../../database/provisionBusiness');
const { ForbiddenError, NotFoundError } = require('../../utils/AppError');
const { logActivity } = require('../../utils/audit');

async function listUserBusinesses(userId) {
  const [rows] = await pool.query(
    `SELECT b.*, bm.role_id, bm.branch_id, r.role_name
     FROM business_members bm
     INNER JOIN businesses b ON b.id = bm.business_id
     INNER JOIN roles r ON r.id = bm.role_id
     WHERE bm.user_id = ? AND bm.status = 'active'
     ORDER BY b.created_at ASC`,
    [userId]
  );
  return rows;
}

async function createBusiness(userId, data, ipAddress) {
  return withTransaction(async (conn) => {
    const provisioned = await provisionNewBusiness(conn, {
      userId,
      name: data.name,
      businessType: data.business_type || 'General Retail',
      gstin: data.gstin || null,
      email: data.email || null,
      phone: data.phone || null,
      address: data.address || null,
      currency: data.currency || 'INR',
      defaultTaxRate: data.default_tax_rate ?? 18.0,
    });

    const [rows] = await conn.query('SELECT * FROM businesses WHERE id = ?', [provisioned.businessId]);

    await logActivity({
      connection: conn,
      businessId: provisioned.businessId,
      userId,
      action: 'business.create',
      entityType: 'business',
      entityId: provisioned.businessId,
      ipAddress,
    });

    return rows[0];
  });
}

async function getBusinessById(userId, businessId) {
  const [rows] = await pool.query(
    `SELECT b.*, r.role_name
     FROM business_members bm
     INNER JOIN businesses b ON b.id = bm.business_id
     INNER JOIN roles r ON r.id = bm.role_id
     WHERE bm.business_id = ? AND bm.user_id = ? AND bm.status = 'active'
     LIMIT 1`,
    [businessId, userId]
  );
  if (!rows[0]) throw new ForbiddenError('You do not have access to this business');
  return rows[0];
}

async function updateBusiness(userId, businessId, data, ipAddress) {
  // Verify membership + business.manage permission
  const [membership] = await pool.query(
    `SELECT bm.role_id
     FROM business_members bm
     INNER JOIN role_permissions rp ON rp.role_id = bm.role_id
     INNER JOIN permissions p ON p.id = rp.permission_id
     WHERE bm.business_id = ? AND bm.user_id = ? AND bm.status = 'active' AND p.permission_key = 'business.manage'
     LIMIT 1`,
    [businessId, userId]
  );
  if (!membership[0]) {
    throw new ForbiddenError('Missing permission to update this business');
  }

  const fields = [];
  const values = [];
  const allowed = ['name', 'business_type', 'gstin', 'email', 'phone', 'address', 'currency', 'default_tax_rate', 'invoice_prefix'];
  for (const key of allowed) {
    if (data[key] !== undefined) {
      fields.push(`${key} = ?`);
      values.push(data[key] === '' ? null : data[key]);
    }
  }
  if (fields.length > 0) {
    values.push(businessId);
    const [res] = await pool.query(`UPDATE businesses SET ${fields.join(', ')} WHERE id = ?`, values);
    if (res.affectedRows === 0) throw new NotFoundError('Business not found');
  }

  await logActivity({
    businessId,
    userId,
    action: 'business.update',
    entityType: 'business',
    entityId: businessId,
    ipAddress,
  });

  return getBusinessById(userId, businessId);
}

module.exports = { listUserBusinesses, createBusiness, getBusinessById, updateBusiness };

