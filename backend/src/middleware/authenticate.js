const pool = require('../config/database');
const { verifyAccessToken } = require('../utils/tokens');
const { UnauthorizedError, ForbiddenError } = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Verifies the Bearer JWT and loads the active user record.
 */
const authenticate = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    throw new UnauthorizedError('Missing or invalid authorization header');
  }

  const token = header.slice(7).trim();
  if (!token) {
    throw new UnauthorizedError('Access token is required');
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw new UnauthorizedError('Access token is invalid or expired');
  }

  const [users] = await pool.query(
    'SELECT id, name, email, phone, is_super_admin, status FROM users WHERE id = ? LIMIT 1',
    [payload.sub]
  );

  const user = users[0];
  if (!user) {
    throw new UnauthorizedError('User account no longer exists');
  }
  if (user.status !== 'active') {
    throw new ForbiddenError(`Account is ${user.status}`);
  }

  req.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    isSuperAdmin: Boolean(user.is_super_admin),
    tokenBusinessId: payload.businessId || null,
  };

  next();
});

/**
 * Resolves and verifies active business membership and RBAC permissions.
 * Super Admins do not bypass membership checks on tenant APIs.
 */
const requireBusinessContext = asyncHandler(async (req, _res, next) => {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }

  const requestedBusinessId = req.headers['x-business-id'] || req.user.tokenBusinessId;
  if (!requestedBusinessId) {
    throw new ForbiddenError('No active business workspace selected');
  }

  const businessId = Number(requestedBusinessId);
  if (!Number.isInteger(businessId) || businessId <= 0) {
    throw new ForbiddenError('Invalid business workspace identifier');
  }

  const [rows] = await pool.query(
    `SELECT bm.id AS member_id, bm.business_id, bm.role_id, bm.branch_id, bm.status AS member_status,
            b.name AS business_name, b.status AS business_status, b.currency, b.default_tax_rate, b.invoice_prefix,
            r.role_name
     FROM business_members bm
     INNER JOIN businesses b ON b.id = bm.business_id
     INNER JOIN roles r ON r.id = bm.role_id
     WHERE bm.business_id = ? AND bm.user_id = ?
     LIMIT 1`,
    [businessId, req.user.id]
  );

  const membership = rows[0];
  if (!membership) {
    throw new ForbiddenError('You are not a member of this business workspace');
  }
  if (membership.member_status !== 'active') {
    throw new ForbiddenError('Your membership in this business is inactive');
  }
  if (membership.business_status !== 'active') {
    throw new ForbiddenError(`Business workspace is currently ${membership.business_status}`);
  }

  const [permRows] = await pool.query(
    `SELECT p.permission_key
     FROM role_permissions rp
     INNER JOIN permissions p ON p.id = rp.permission_id
     WHERE rp.role_id = ?`,
    [membership.role_id]
  );

  req.business = {
    id: membership.business_id,
    name: membership.business_name,
    currency: membership.currency,
    defaultTaxRate: Number(membership.default_tax_rate || 0),
    invoicePrefix: membership.invoice_prefix || 'INV',
    memberId: membership.member_id,
    roleId: membership.role_id,
    roleName: membership.role_name,
    branchId: membership.branch_id,
    permissions: permRows.map((row) => row.permission_key),
  };

  next();
});

module.exports = { authenticate, requireBusinessContext };

