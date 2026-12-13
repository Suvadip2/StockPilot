const { z } = require('zod');

const saleItemSchema = z.object({
  product_id: z.coerce.number().int().positive(),
  quantity: z.coerce.number().positive(),
  unit_price: z.coerce.number().min(0).optional(),
  discount_amount: z.coerce.number().min(0).optional(),
});

const createSaleSchema = z.object({
  branch_id: z.coerce.number().int().positive().optional().nullable(),
  warehouse_id: z.coerce.number().int().positive().optional(),
  customer_id: z.coerce.number().int().positive().optional().nullable(),
  discount_amount: z.coerce.number().min(0).optional(),
  payment_method: z.enum(['cash', 'upi', 'card', 'bank_transfer', 'credit']).optional(),
  paid_amount: z.coerce.number().min(0).optional(),
  reference: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  items: z.array(saleItemSchema).min(1),
});

const recordPaymentSchema = z.object({
  payment_method: z.enum(['cash', 'upi', 'card', 'bank_transfer']),
  amount: z.coerce.number().positive(),
  reference: z.string().trim().max(120).optional().nullable(),
});

const returnSaleSchema = z.object({
  reason: z.string().trim().max(500).optional().nullable(),
  items: z.array(
    z.object({
      sale_item_id: z.coerce.number().int().positive(),
      quantity: z.coerce.number().positive(),
    })
  ).min(1),
});

module.exports = { createSaleSchema, recordPaymentSchema, returnSaleSchema };

