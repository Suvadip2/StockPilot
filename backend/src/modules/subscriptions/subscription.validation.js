const { z } = require('zod');

const upgradeSubscriptionSchema = z.object({
  plan_id: z.coerce.number().int().positive(),
  billing_cycle: z.enum(['monthly', 'yearly']).default('monthly'),
  payment_method: z.enum(['upi', 'card', 'bank_transfer']).default('upi'),
});

const createTicketSchema = z.object({
  subject: z.string().trim().min(3).max(190),
  description: z.string().trim().min(5).max(2000),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
});

module.exports = { upgradeSubscriptionSchema, createTicketSchema };

