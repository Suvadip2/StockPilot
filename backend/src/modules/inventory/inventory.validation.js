const { z } = require('zod');

const adjustStockSchema = z.object({
  product_id: z.coerce.number().int().positive(),
  warehouse_id: z.coerce.number().int().positive(),
  adjustment_type: z.enum(['adjustment_in', 'adjustment_out', 'damaged', 'expired', 'opening_stock']),
  quantity: z.coerce.number().positive(),
  batch_number: z.string().trim().max(80).optional().nullable(),
  expiry_date: z.string().trim().optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

const transferStockSchema = z.object({
  from_warehouse_id: z.coerce.number().int().positive(),
  to_warehouse_id: z.coerce.number().int().positive(),
  notes: z.string().trim().max(500).optional().nullable(),
  items: z.array(
    z.object({
      product_id: z.coerce.number().int().positive(),
      quantity: z.coerce.number().positive(),
    })
  ).min(1),
});

module.exports = { adjustStockSchema, transferStockSchema };

