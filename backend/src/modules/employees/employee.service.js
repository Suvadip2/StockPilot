const bcrypt = require('bcryptjs');
const pool = require('../../config/database');
const { withTransaction } = require('../../config/database');
const { NotFoundError, ConflictError, ForbiddenError } = require('../../utils/AppError');
const { logActivity } = require('../../utils/audit');

async function checkUserLimit(connection, businessId) {
  const [rows] = await connection.query(
    `SELECT sp.max_users,
            (SELECT COUNT(*) FROM business_members WHERE business_id = ? AND status = 'active') AS current_count
     FROM subscriptions s
     INNER JOIN subscription_plans sp ON sp.id = s.plan_id
     WHERE s.business_id = ? AND s.status IN ('active', 'trialing')
     ORDER BY s.id DESC LIMIT 1`,
    [businessId, businessId]
  );
  if (rows[0] && rows[0].current_count >= rows[0].max_users) {
    throw new ForbiddenError(`Plan limit reached: maximum ${rows[0].max_users} active users allowed`);
  }
}

async function listEmployees(businessId) {
  const [rows] = await pool.query(
    `SELECT bm.id, bm.business_id, bm.user_id, bm.role_id, bm.branch_id, bm.status, bm.created_at,
            u.name, u.email, u.phone, u.last_login_at,
            r.role_name, b.branch_name
     FROM business_members bm
     INNER JOIN users u ON u.id = bm.user_id
     INNER JOIN roles r ON r.id = bm.role_id
     LEFT JOIN branches b ON b.id = bm.branch_id
     WHERE bm.business_id = ?
     ORDER BY bm.created_at ASC`,
    [businessId]
  );
  return rows;
}

async function inviteEmployee(businessId, inviterId, data, ipAddress) {
  return withTransaction(async (conn) => {
    await checkUserLimit(conn, businessId);

    const [roleRows] = await conn.query('SELECT id FROM roles WHERE id = ? AND business_id = ?', [
      data.role_id,
      businessId,
    ]);
    if (!roleRows[0]) throw new NotFoundError('Role not found in this business');

    if (data.branch_id) {
      const [branchRows] = await conn.query('SELECT id FROM branches WHERE id = ? AND business_id = ?', [
        data.branch_id,
        businessId,
      ]);
      if (!branchRows[0]) throw new NotFoundError('Branch not found in this business');
    }

    const email = data.email.toLowerCase();
    const [existingUsers] = await conn.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    let targetUserId = existingUsers[0]?.id;

    if (!targetUserId) {
      const passwordHash = await bcrypt.hash(data.password || 'Staff@1234', 10);
      const [uRes] = await conn.query(
        'INSERT INTO users (name, email, phone, password_hash) VALUES (?, ?, ?, ?)',
        [data.name, email, data.phone || null, passwordHash]
      );
      targetUserId = uRes.insertId;
    }

    const [existingMember] = await conn.query(
      'SELECT id FROM business_members WHERE business_id = ? AND user_id = ? LIMIT 1',
      [businessId, targetUserId]
    );
    if (existingMember[0]) {
      throw new ConflictError('User is already a member of this business');
    }

    const [bmRes] = await conn.query(
      `INSERT INTO business_members (business_id, user_id, role_id, branch_id, status, invited_by)
       VALUES (?, ?, ?, ?, 'active', ?)`,
      [businessId, targetUserId, data.role_id, data.branch_id || null, inviterId]
    );

    await logActivity({
      connection: conn,
      businessId,
      userId: inviterId,
      action: 'employee.invite',
      entityType: 'business_member',
      entityId: bmRes.insertId,
      metadata: { email, roleId: data.role_id },
      ipAddress,
    });

    const [created] = await conn.query(
      `SELECT bm.*, u.name, u.email, u.phone, r.role_name, b.branch_name
       FROM business_members bm
       INNER JOIN users u ON u.id = bm.user_id
       INNER JOIN roles r ON r.id = bm.role_id
       LEFT JOIN branches b ON b.id = bm.branch_id
       WHERE bm.id = ?`,
      [bmRes.insertId]
    );
    return created[0];
  });
}

async function updateEmployee(businessId, actorId, memberId, data, ipAddress) {
  const [existing] = await pool.query(
    'SELECT * FROM business_members WHERE id = ? AND business_id = ? LIMIT 1',
    [memberId, businessId]
  );
  if (!existing[0]) throw new NotFoundError('Employee membership not found');

  if (data.role_id) {
    const [roleRows] = await pool.query('SELECT id FROM roles WHERE id = ? AND business_id = ?', [
      data.role_id,
      businessId,
    ]);
    if (!roleRows[0]) throw new NotFoundError('Role not found in this business');
  }

  await pool.query(
    `UPDATE business_members
     SET role_id = COALESCE(?, role_id),
         branch_id = ?,
         status = COALESCE(?, status)
     WHERE id = ? AND business_id = ?`,
    [
      data.role_id || null,
      data.branch_id !== undefined ? data.branch_id : existing[0].branch_id,
      data.status || null,
      memberId,
      businessId,
    ]
  );

  await logActivity({
    businessId,
    userId: actorId,
    action: 'employee.update',
    entityType: 'business_member',
    entityId: memberId,
    metadata: data,
    ipAddress,
  });

  const [updated] = await pool.query(
    `SELECT bm.*, u.name, u.email, u.phone, r.role_name, b.branch_name
     FROM business_members bm
     INNER JOIN users u ON u.id = bm.user_id
     INNER JOIN roles r ON r.id = bm.role_id
     LEFT JOIN branches b ON b.id = bm.branch_id
     WHERE bm.id = ?`,
    [memberId]
  );
  return updated[0];
}

async function listRoles(businessId, connection = pool) {
  const [roles] = await connection.query('SELECT * FROM roles WHERE business_id = ? ORDER BY id ASC', [businessId]);
  const [mappings] = await connection.query(
    `SELECT rp.role_id, p.permission_key
     FROM role_permissions rp
     INNER JOIN permissions p ON p.id = rp.permission_id
     INNER JOIN roles r ON r.id = rp.role_id
     WHERE r.business_id = ?`,
    [businessId]
  );

  const permByRole = new Map();
  for (const m of mappings) {
    if (!permByRole.has(m.role_id)) permByRole.set(m.role_id, []);
    permByRole.get(m.role_id).push(m.permission_key);
  }

  return roles.map((r) => ({ ...r, permissions: permByRole.get(r.id) || [] }));
}

async function createRole(businessId, data) {
  return withTransaction(async (conn) => {
    const [res] = await conn.query(
      'INSERT INTO roles (business_id, role_name, description, is_system) VALUES (?, ?, ?, FALSE)',
      [businessId, data.role_name, data.description || null]
    );
    const roleId = res.insertId;

    if (data.permission_keys.length > 0) {
      const [perms] = await conn.query('SELECT id, permission_key FROM permissions WHERE permission_key IN (?)', [
        data.permission_keys,
      ]);
      for (const p of perms) {
        await conn.query('INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [
          roleId,
          p.id,
        ]);
      }
    }

    const allRoles = await listRoles(businessId, conn);
    return allRoles.find((r) => r.id === roleId);
  });
}

async function updateRolePermissions(businessId, roleId, permissionKeys) {
  return withTransaction(async (conn) => {
    const [roleRows] = await conn.query('SELECT * FROM roles WHERE id = ? AND business_id = ?', [
      roleId,
      businessId,
    ]);
    if (!roleRows[0]) throw new NotFoundError('Role not found');

    await conn.query('DELETE FROM role_permissions WHERE role_id = ?', [roleId]);

    if (permissionKeys.length > 0) {
      const [perms] = await conn.query('SELECT id FROM permissions WHERE permission_key IN (?)', [permissionKeys]);
      for (const p of perms) {
        await conn.query('INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [
          roleId,
          p.id,
        ]);
      }
    }

    const [updatedMappings] = await conn.query(
      `SELECT p.permission_key
       FROM role_permissions rp
       INNER JOIN permissions p ON p.id = rp.permission_id
       WHERE rp.role_id = ?`,
      [roleId]
    );
    return { ...roleRows[0], permissions: updatedMappings.map((m) => m.permission_key) };
  });
}

async function listPermissions() {
  const [rows] = await pool.query('SELECT * FROM permissions ORDER BY module ASC, id ASC');
  return rows;
}

async function listActivityLogs(businessId) {
  const [rows] = await pool.query(
    `SELECT al.*, u.name AS user_name, u.email AS user_email
     FROM activity_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.business_id = ?
     ORDER BY al.created_at DESC
     LIMIT 100`,
    [businessId]
  );
  return rows;
}

module.exports = {
  listEmployees,
  inviteEmployee,
  updateEmployee,
  listRoles,
  createRole,
  updateRolePermissions,
  listPermissions,
  listActivityLogs,
};

