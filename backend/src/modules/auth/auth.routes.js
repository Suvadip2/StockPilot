const express = require('express');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/authenticate');
const { createRateLimiter } = require('../../middleware/rateLimiter');
const controller = require('./auth.controller');
const {
  registerSchema,
  loginSchema,
  refreshSchema,
  logoutSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  updateProfileSchema,
  changePasswordSchema,
} = require('./auth.validation');

const router = express.Router();
const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 60 });

router.post('/register', authLimiter, validate({ body: registerSchema }), controller.register);
router.post('/login', authLimiter, validate({ body: loginSchema }), controller.login);
router.post('/refresh', validate({ body: refreshSchema }), controller.refresh);
router.post('/logout', authenticate, validate({ body: logoutSchema }), controller.logout);
router.post('/forgot-password', authLimiter, validate({ body: forgotPasswordSchema }), controller.forgotPassword);
router.post('/reset-password', authLimiter, validate({ body: resetPasswordSchema }), controller.resetPassword);
router.get('/me', authenticate, controller.me);
router.put('/profile', authenticate, validate({ body: updateProfileSchema }), controller.updateProfile);
router.post('/change-password', authenticate, validate({ body: changePasswordSchema }), controller.changePassword);
router.get('/sessions', authenticate, controller.sessions);
router.delete('/sessions/:id', authenticate, controller.revokeSession);

module.exports = router;

