const { z } = require('zod');

const branchSchema = z.object({
  branch_name: z.string().trim().min(2).max(120),
  code: z.string().trim().max(30).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  status: z.enum(['active', 'inactive']).optional(),
});

const warehouseSchema = z.object({
  name: z.string().trim().min(2).max(120),
  branch_id: z.coerce.number().int().positive().optional().nullable(),
  location: z.string().trim().max(190).optional().nullable(),
  status: z.enum(['active', 'inactive']).optional(),
});

module.exports = { branchSchema, warehouseSchema };

