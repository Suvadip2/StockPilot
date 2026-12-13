const { z } = require('zod');

const inviteEmployeeSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(190),
  phone: z.string().trim().max(30).optional().nullable(),
  password: z.string().min(6).max(100).optional(),
  role_id: z.coerce.number().int().positive(),
  branch_id: z.coerce.number().int().positive().optional().nullable(),
});

const updateEmployeeSchema = z.object({
  role_id: z.coerce.number().int().positive().optional(),
  branch_id: z.coerce.number().int().positive().optional().nullable(),
  status: z.enum(['active', 'inactive']).optional(),
});

const createRoleSchema = z.object({
  role_name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(255).optional().nullable(),
  permission_keys: z.array(z.string()).default([]),
});

const updateRolePermissionsSchema = z.object({
  permission_keys: z.array(z.string()),
});

module.exports = {
  inviteEmployeeSchema,
  updateEmployeeSchema,
  createRoleSchema,
  updateRolePermissionsSchema,
};

