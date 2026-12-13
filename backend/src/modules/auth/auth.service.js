const bcrypt = require('bcryptjs');
const pool = require('../../config/database');
const { withTransaction } = require('../../config/database');
const env = require('../../config/environment');
const { provisionNewBusiness } = require('../../database/provisionBusiness');
const {
  signAccessToken,
  generateRefreshToken,
  hashToken,
  generateResetToken,
} = require('../../utils/tokens');
const {
  ConflictError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} = require('../../utils/AppError');
const { logActivity } = require('../../utils/audit');

async function getUserBusinesses(connection, userId) {
  const [rows] = await connection.query(
    `SELECT b.id, b.name, b.business_type, b.gstin, b.email, b.phone, b.address, b.currency,
            b.default_tax_rate, b.invoice_prefix, b.status AS business_status,
            bm.role_id, bm.branch_id, bm.status AS member_status, r.role_name
     FROM business_members bm
     INNER JOIN businesses b ON b.id = bm.business_id
     INNER JOIN roles r ON r.id = bm.role_id
     WHERE bm.user_id = ? AND bm.status = 'active'
     ORDER BY bm.id ASC`,
    [userId]
  );
  return rows;
}

async function getPermissionsForRole(connection, roleId) {
  if (!roleId) return [];
  const [rows] = await connection.query(
    `SELECT p.permission_key
     FROM role_permissions rp
     INNER JOIN permissions p ON p.id = rp.permission_id
     WHERE rp.role_id = ?`,
    [roleId]
  );
  return rows.map((r) => r.permission_key);
}

async function issueTokenPair(connection, user, activeBusinessId, meta = {}) {
  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    businessId: activeBusinessId || null,
    isSuperAdmin: Boolean(user.is_super_admin),
  });

  const rawRefresh = generateRefreshToken();
  const refreshHash = hashToken(rawRefresh);
  const expiresAt = new Date(Date.now() + env.jwt.refreshExpiresDays * 24 * 60 * 60 * 1000);

  await connection.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, user_agent, ip_address, expires_at)
     VALUES (?, ?, ?, ?, ?)`,
    [user.id, refreshHash, meta.userAgent || null, meta.ipAddress || null, expiresAt]
  );

  return { accessToken, refreshToken: rawRefresh };
}

async function buildAuthPayload(connection, user, preferredBusinessId = null, meta = {}) {
  const businesses = await getUserBusinesses(connection, user.id);
  const active =
    businesses.find((b) => Number(b.id) === Number(preferredBusinessId)) || businesses[0] || null;
  const permissions = active ? await getPermissionsForRole(connection, active.role_id) : [];

  const tokens = await issueTokenPair(connection, user, active?.id || null, meta);

  return {
    ...tokens,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      isSuperAdmin: Boolean(user.is_super_admin),
    },
    businesses,
    activeBusiness: active ? { ...active, permissions } : null,
  };
}

async function register(data, meta = {}) {
  return withTransaction(async (conn) => {
    const [existing] = await conn.query('SELECT id FROM users WHERE email = ? LIMIT 1', [
      data.email.toLowerCase(),
    ]);
    if (existing[0]) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const [userRes] = await conn.query(
      'INSERT INTO users (name, email, phone, password_hash) VALUES (?, ?, ?, ?)',
      [data.name, data.email.toLowerCase(), data.phone || null, passwordHash]
    );
    const userId = userRes.insertId;

    let createdBusinessId = null;
    if (data.businessName) {
      const provisioned = await provisionNewBusiness(conn, {
        userId,
        name: data.businessName,
        businessType: data.businessType || 'General Retail',
        gstin: data.gstin || null,
        email: data.email.toLowerCase(),
        phone: data.phone || null,
        currency: data.currency || 'INR',
      });
      createdBusinessId = provisioned.businessId;
    }

    const [users] = await conn.query(
      'SELECT id, name, email, phone, is_super_admin, status FROM users WHERE id = ?',
      [userId]
    );

    await logActivity({
      connection: conn,
      businessId: createdBusinessId,
      userId,
      action: 'auth.register',
      entityType: 'user',
      entityId: userId,
      ipAddress: meta.ipAddress,
    });

    return buildAuthPayload(conn, users[0], createdBusinessId, meta);
  });
}

async function login({ email, password, businessId }, meta = {}) {
  return withTransaction(async (conn) => {
    const [users] = await conn.query(
      'SELECT id, name, email, phone, password_hash, is_super_admin, status FROM users WHERE email = ? LIMIT 1',
      [email.toLowerCase()]
    );
    const user = users[0];
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }
    if (user.status !== 'active') {
      throw new ForbiddenError(`Your account is ${user.status}`);
    }

    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    await conn.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);

    const payload = await buildAuthPayload(conn, user, businessId, meta);

    await logActivity({
      connection: conn,
      businessId: payload.activeBusiness?.id || null,
      userId: user.id,
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
      ipAddress: meta.ipAddress,
    });

    return payload;
  });
}

async function refresh({ refreshToken, businessId }, meta = {}) {
  return withTransaction(async (conn) => {
    const tokenHash = hashToken(refreshToken);
    const [rows] = await conn.query(
      `SELECT rt.*, u.id AS uid, u.name, u.email, u.phone, u.is_super_admin, u.status
       FROM refresh_tokens rt
       INNER JOIN users u ON u.id = rt.user_id
       WHERE rt.token_hash = ?
       LIMIT 1`,
      [tokenHash]
    );
    const record = rows[0];
    if (!record || record.revoked_at || new Date(record.expires_at) < new Date()) {
      throw new UnauthorizedError('Refresh token is invalid or expired');
    }
    if (record.status !== 'active') {
      throw new ForbiddenError(`Account is ${record.status}`);
    }

    // Rotate refresh token
    await conn.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ?', [record.id]);

    return buildAuthPayload(
      conn,
      {
        id: record.uid,
        name: record.name,
        email: record.email,
        phone: record.phone,
        is_super_admin: record.is_super_admin,
      },
      businessId,
      meta
    );
  });
}

async function logout(userId, refreshToken) {
  if (refreshToken) {
    await pool.query(
      'UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = ? AND user_id = ?',
      [hashToken(refreshToken), userId]
    );
  }
  return { message: 'Signed out successfully' };
}

async function forgotPassword(email) {
  const [users] = await pool.query('SELECT id, email FROM users WHERE email = ? LIMIT 1', [
    email.toLowerCase(),
  ]);
  if (!users[0]) {
    return { message: 'If an account exists for that email, a reset token has been generated.' };
  }

  const rawToken = generateResetToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  await pool.query(
    'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
    [users[0].id, tokenHash, expiresAt]
  );

  return {
    message: 'If an account exists for that email, a reset token has been generated.',
    ...(env.nodeEnv !== 'production' ? { resetToken: rawToken } : {}),
  };
}

async function resetPassword(token, newPassword) {
  return withTransaction(async (conn) => {
    const tokenHash = hashToken(token);
    const [rows] = await conn.query(
      'SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW() LIMIT 1',
      [tokenHash]
    );
    if (!rows[0]) {
      throw new ValidationError('Reset token is invalid or expired');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await conn.query('UPDATE users SET password_hash = ? WHERE id = ?', [
      passwordHash,
      rows[0].user_id,
    ]);
    await conn.query('UPDATE password_resets SET used_at = NOW() WHERE id = ?', [rows[0].id]);
    await conn.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ?', [
      rows[0].user_id,
    ]);

    return { message: 'Password reset successfully. Please sign in with your new password.' };
  });
}

async function getMe(userId, requestedBusinessId = null) {
  const [users] = await pool.query(
    'SELECT id, name, email, phone, is_super_admin, status, last_login_at, created_at FROM users WHERE id = ? LIMIT 1',
    [userId]
  );
  if (!users[0]) throw new NotFoundError('User not found');

  const businesses = await getUserBusinesses(pool, userId);
  const active =
    businesses.find((b) => Number(b.id) === Number(requestedBusinessId)) || businesses[0] || null;
  const permissions = active ? await getPermissionsForRole(pool, active.role_id) : [];

  return {
    user: {
      id: users[0].id,
      name: users[0].name,
      email: users[0].email,
      phone: users[0].phone,
      isSuperAdmin: Boolean(users[0].is_super_admin),
      lastLoginAt: users[0].last_login_at,
      createdAt: users[0].created_at,
    },
    businesses,
    activeBusiness: active ? { ...active, permissions } : null,
  };
}

async function updateProfile(userId, { name, phone }) {
  await pool.query('UPDATE users SET name = ?, phone = ? WHERE id = ?', [
    name,
    phone || null,
    userId,
  ]);
  const [users] = await pool.query(
    'SELECT id, name, email, phone, is_super_admin FROM users WHERE id = ?',
    [userId]
  );
  return users[0];
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const [users] = await pool.query('SELECT password_hash FROM users WHERE id = ? LIMIT 1', [
    userId,
  ]);
  if (!users[0]) throw new NotFoundError('User not found');

  const valid = await bcrypt.compare(currentPassword, users[0].password_hash);
  if (!valid) throw new ValidationError('Current password is incorrect');

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, userId]);
  return { message: 'Password updated successfully' };
}

async function listSessions(userId) {
  const [rows] = await pool.query(
    `SELECT id, user_agent, ip_address, expires_at, revoked_at, created_at
     FROM refresh_tokens
     WHERE user_id = ?
     ORDER BY created_at DESC
     LIMIT 20`,
    [userId]
  );
  return rows;
}

async function revokeSession(userId, sessionId) {
  await pool.query(
    'UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ? AND user_id = ?',
    [sessionId, userId]
  );
  return { message: 'Session revoked' };
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  getMe,
  updateProfile,
  changePassword,
  listSessions,
  revokeSession,
};

