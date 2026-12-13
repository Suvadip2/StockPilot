const { z } = require('zod');

const categorySchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().nullable(),
});

module.exports = { categorySchema };

