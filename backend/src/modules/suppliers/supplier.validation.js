const { z } = require('zod');

const supplierSchema = z.object({
  name: z.string().trim().min(2).max(160),
  contact_person: z.string().trim().max(120).optional().nullable(),
  email: z.string().trim().email().optional().nullable().or(z.literal('')),
  phone: z.string().trim().max(30).optional().nullable(),
  gstin: z.string().trim().max(20).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  outstanding_balance: z.coerce.number().min(0).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

module.exports = { supplierSchema };

