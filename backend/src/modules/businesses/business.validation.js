const { z } = require('zod');

const createBusinessSchema = z.object({
  name: z.string().trim().min(2).max(160),
  business_type: z.string().trim().max(80).optional(),
  gstin: z.string().trim().max(20).optional().nullable(),
  email: z.string().trim().email().optional().nullable().or(z.literal('')),
  phone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  currency: z.string().trim().max(10).optional(),
  default_tax_rate: z.coerce.number().min(0).max(50).optional(),
});

const updateBusinessSchema = createBusinessSchema.partial().extend({
  invoice_prefix: z.string().trim().min(1).max(20).optional(),
});

module.exports = { createBusinessSchema, updateBusinessSchema };

