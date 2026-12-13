const { z } = require('zod');

const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(190),
  phone: z.string().trim().max(30).optional().nullable(),
  password: z.string().min(6).max(100),
  businessName: z.string().trim().min(2).max(160).optional(),
  businessType: z.string().trim().max(80).optional(),
  gstin: z.string().trim().max(20).optional().nullable(),
  currency: z.string().trim().max(10).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  businessId: z.number().int().positive().optional(),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(16),
  businessId: z.number().int().positive().optional(),
});

const logoutSchema = z.object({
  refreshToken: z.string().min(16).optional(),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email(),
});

const resetPasswordSchema = z.object({
  token: z.string().min(16),
  newPassword: z.string().min(6).max(100),
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional().nullable(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6).max(100),
});

module.exports = {
  registerSchema,
  loginSchema,
  refreshSchema,
  logoutSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  updateProfileSchema,
  changePasswordSchema,
};

