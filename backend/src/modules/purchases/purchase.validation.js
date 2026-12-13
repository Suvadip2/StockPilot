const { z } = require('zod');

const poItemSchema = z.object({
  product_id: z.coerce.number().int().positive(),
  quantity: z.coerce.number().positive(),
  unit_cost: z.coerce.number().min(0),
});

const createPurchaseSchema = z.object({
  supplier_id: z.coerce.number().int().positive(),
  warehouse_id: z.coerce.number().int().positive(),
  status: z.enum(['draft', 'ordered']).optional(),
  order_date: z.string().trim().optional(),
  expected_date: z.string().trim().optional().nullable(),
  tax_amount: z.coerce.number().min(0).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
  items: z.array(poItemSchema).min(1),
});

const updatePurchaseSchema = createPurchaseSchema.partial().extend({
  status: z.enum(['draft', 'ordered', 'cancelled']).optional(),
});

const receiveGoodsSchema = z.object({
  notes: z.string().trim().max(500).optional().nullable(),
  items: z.array(
    z.object({
      purchase_order_item_id: z.coerce.number().int().positive(),
      received_quantity: z.coerce.number().positive(),
      batch_number: z.string().trim().max(80).optional().nullable(),
      expiry_date: z.string().trim().optional().nullable(),
    })
  ).min(1),
});

const returnPurchaseSchema = z.object({
  reason: z.string().trim().max(500).optional().nullable(),
  items: z.array(
    z.object({
      product_id: z.coerce.number().int().positive(),
      quantity: z.coerce.number().positive(),
      unit_cost: z.coerce.number().min(0).optional(),
    })
  ).min(1),
});

module.exports = {
  createPurchaseSchema,
  updatePurchaseSchema,
  receiveGoodsSchema,
  returnPurchaseSchema,
};

