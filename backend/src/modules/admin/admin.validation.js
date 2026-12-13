const { z } = require('zod');

const updateBusinessStatusSchema = z.object({
  status: z.enum(['active', 'inactive', 'suspended']),
});

const upsertPlanSchema = z.object({
  code: z.string().trim().min(2).max(40).optional(),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(255).optional().nullable(),
  price_monthly: z.coerce.number().min(0),
  price_yearly: z.coerce.number().min(0),
  max_branches: z.coerce.number().int().min(1),
  max_users: z.coerce.number().int().min(1),
  max_products: z.coerce.number().int().min(1),
  is_active: z.boolean().optional(),
});

const updateTicketSchema = z.object({
  status: z.enum(['open', 'in_progress', 'resolved', 'closed']),
  admin_notes: z.string().trim().max(1000).optional().nullable(),
});

module.exports = { updateBusinessStatusSchema, upsertPlanSchema, updateTicketSchema };

