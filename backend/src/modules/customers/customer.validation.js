const { z } = require('zod');

const customerSchema = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.string().trim().email().optional().nullable().or(z.literal('')),
  phone: z.string().trim().max(30).optional().nullable(),
  gstin: z.string().trim().max(20).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  outstanding_balance: z.coerce.number().min(0).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

module.exports = { customerSchema };

