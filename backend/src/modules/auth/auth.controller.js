const asyncHandler = require('../../utils/asyncHandler');
const authService = require('./auth.service');

function extractMeta(req) {
  return {
    userAgent: req.headers['user-agent'] || null,
    ipAddress: req.ip || null,
  };
}

const register = asyncHandler(async (req, res) => {
  const result = await authService.register(req.body, extractMeta(req));
  res.status(201).json(result);
});

const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body, extractMeta(req));
  res.json(result);
});

const refresh = asyncHandler(async (req, res) => {
  const result = await authService.refresh(req.body, extractMeta(req));
  res.json(result);
});

const logout = asyncHandler(async (req, res) => {
  const result = await authService.logout(req.user.id, req.body?.refreshToken);
  res.json(result);
});

const forgotPassword = asyncHandler(async (req, res) => {
  const result = await authService.forgotPassword(req.body.email);
  res.json(result);
});

const resetPassword = asyncHandler(async (req, res) => {
  const result = await authService.resetPassword(req.body.token, req.body.newPassword);
  res.json(result);
});

const me = asyncHandler(async (req, res) => {
  const businessId = req.headers['x-business-id'] || req.user.tokenBusinessId;
  const result = await authService.getMe(req.user.id, businessId);
  res.json(result);
});

const updateProfile = asyncHandler(async (req, res) => {
  const user = await authService.updateProfile(req.user.id, req.body);
  res.json({ user });
});

const changePassword = asyncHandler(async (req, res) => {
  const result = await authService.changePassword(req.user.id, req.body);
  res.json(result);
});

const sessions = asyncHandler(async (req, res) => {
  const items = await authService.listSessions(req.user.id);
  res.json({ items });
});

const revokeSession = asyncHandler(async (req, res) => {
  const result = await authService.revokeSession(req.user.id, Number(req.params.id));
  res.json(result);
});

module.exports = {
  register,
  login,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  me,
  updateProfile,
  changePassword,
  sessions,
  revokeSession,
};

