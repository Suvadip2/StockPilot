const { z } = require('zod');

const variantInputSchema = z.object({
  variant_name: z.string().trim().min(1).max(80),
  variant_value: z.string().trim().min(1).max(80),
  sku_suffix: z.string().trim().max(40).optional().nullable(),
  additional_price: z.coerce.number().min(0).optional(),
});

const createProductSchema = z.object({
  category_id: z.coerce.number().int().positive().optional().nullable(),
  name: z.string().trim().min(1).max(160),
  sku: z.string().trim().min(1).max(100).optional(),
  barcode: z.string().trim().max(100).optional().nullable(),
  description: z.string().trim().max(2000).optional().nullable(),
  cost_price: z.coerce.number().min(0),
  selling_price: z.coerce.number().min(0),
  tax_rate: z.coerce.number().min(0).max(100).optional(),
  unit: z.string().trim().min(1).max(30).optional(),
  minimum_stock: z.coerce.number().min(0).optional(),
  lead_time_days: z.coerce.number().int().min(1).max(365).optional(),
  safety_stock: z.coerce.number().min(0).optional(),
  track_expiry: z.boolean().optional(),
  opening_stock: z.coerce.number().min(0).optional(),
  warehouse_id: z.coerce.number().int().positive().optional(),
  batch_number: z.string().trim().max(80).optional().nullable(),
  expiry_date: z.string().trim().optional().nullable(),
  variants: z.array(variantInputSchema).optional(),
});

const updateProductSchema = createProductSchema.partial().extend({
  is_archived: z.boolean().optional(),
});

module.exports = { createProductSchema, updateProductSchema };

