const { ForbiddenError } = require('../utils/AppError');

/**
 * Require at least one of the listed RBAC permissions on the active business.
 */
function requirePermission(...requiredKeys) {
  return (req, _res, next) => {
    const permissions = req.business?.permissions || [];
    const allowed = requiredKeys.some((key) => permissions.includes(key));
    if (!allowed) {
      return next(new ForbiddenError(`Missing required permission: ${requiredKeys.join(' or ')}`));
    }
    return next();
  };
}

/**
 * Restrict endpoint strictly to platform-level Super Admins.
 */
function requireSuperAdmin() {
  return (req, _res, next) => {
    if (!req.user?.isSuperAdmin) {
      return next(new ForbiddenError('Super Admin privileges required'));
    }
    return next();
  };
}

module.exports = { requirePermission, requireSuperAdmin };

