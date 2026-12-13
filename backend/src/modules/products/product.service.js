const pool = require('../../config/database');
const { withTransaction } = require('../../config/database');
const { NotFoundError, ForbiddenError } = require('../../utils/AppError');
const { parsePagination, formatPaginated } = require('../../utils/pagination');
const { logActivity } = require('../../utils/audit');

function generateAutoSku(name) {
  const prefix = String(name || 'PRD')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 3)
    .toUpperCase()
    .padEnd(3, 'X');
  return `${prefix}-${Date.now().toString().slice(-5)}`;
}

function generateAutoBarcode() {
  return `890${Math.floor(1000000000 + Math.random() * 8999999999)}`;
}

async function checkProductLimit(connection, businessId) {
  const [rows] = await connection.query(
    `SELECT sp.max_products,
            (SELECT COUNT(*) FROM products WHERE business_id = ? AND is_archived = FALSE) AS current_count
     FROM subscriptions s
     INNER JOIN subscription_plans sp ON sp.id = s.plan_id
     WHERE s.business_id = ? AND s.status IN ('active', 'trialing')
     ORDER BY s.id DESC LIMIT 1`,
    [businessId, businessId]
  );
  if (rows[0] && rows[0].current_count >= rows[0].max_products) {
    throw new ForbiddenError(`Plan limit reached: maximum ${rows[0].max_products} active products allowed`);
  }
}

async function listProducts(businessId, query = {}) {
  const { page, limit, offset, search } = parsePagination(query);
  const categoryId = query.category_id ? Number(query.category_id) : null;
  const includeArchived = query.archived === 'true';
  const stockFilter = query.stock_status || '';

  const conditions = ['p.business_id = ?'];
  const params = [businessId];

  if (!includeArchived) {
    conditions.push('p.is_archived = FALSE');
  }
  if (categoryId) {
    conditions.push('p.category_id = ?');
    params.push(categoryId);
  }
  if (search) {
    conditions.push('(p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  let havingClause = '';
  if (stockFilter === 'low_stock') {
    havingClause = 'HAVING total_stock > 0 AND total_stock <= p.minimum_stock';
  } else if (stockFilter === 'out_of_stock') {
    havingClause = 'HAVING total_stock <= 0';
  } else if (stockFilter === 'in_stock') {
    havingClause = 'HAVING total_stock > p.minimum_stock';
  }

  const whereSql = conditions.join(' AND ');

  const [rows] = await pool.query(
    `SELECT p.*, c.name AS category_name,
            COALESCE(SUM(i.quantity), 0) AS total_stock
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN inventory i ON i.product_id = p.id AND i.business_id = p.business_id
     WHERE ${whereSql}
     GROUP BY p.id
     ${havingClause}
     ORDER BY p.created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM (
       SELECT p.id, p.minimum_stock, COALESCE(SUM(i.quantity), 0) AS total_stock
       FROM products p
       LEFT JOIN inventory i ON i.product_id = p.id AND i.business_id = p.business_id
       WHERE ${whereSql}
       GROUP BY p.id
       ${havingClause}
     ) t`,
    params
  );

  return formatPaginated(rows, countRows[0]?.total || 0, { page, limit });
}

async function searchProducts(businessId, q = '') {
  const term = String(q || '').trim();
  const like = `%${term}%`;
  const [rows] = await pool.query(
    `SELECT p.id, p.name, p.sku, p.barcode, p.selling_price, p.cost_price, p.tax_rate, p.unit, p.minimum_stock,
            c.name AS category_name, COALESCE(SUM(i.quantity), 0) AS total_stock
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN inventory i ON i.product_id = p.id AND i.business_id = p.business_id
     WHERE p.business_id = ? AND p.is_archived = FALSE
       AND (? = '' OR p.name LIKE ? OR p.sku LIKE ? OR p.barcode = ?)
     GROUP BY p.id
     ORDER BY p.name ASC
     LIMIT 25`,
    [businessId, term, like, like, term]
  );
  return rows;
}

async function getProductByBarcode(businessId, code) {
  const [rows] = await pool.query(
    `SELECT p.*, c.name AS category_name, COALESCE(SUM(i.quantity), 0) AS total_stock
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN inventory i ON i.product_id = p.id AND i.business_id = p.business_id
     WHERE p.business_id = ? AND p.is_archived = FALSE AND (p.barcode = ? OR p.sku = ?)
     GROUP BY p.id
     LIMIT 1`,
    [businessId, code, code]
  );
  if (!rows[0]) throw new NotFoundError('No product found for this barcode/SKU');
  return rows[0];
}

async function getProductById(businessId, productId, connection = pool) {
  const [rows] = await connection.query(
    `SELECT p.*, c.name AS category_name, COALESCE(SUM(i.quantity), 0) AS total_stock
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN inventory i ON i.product_id = p.id AND i.business_id = p.business_id
     WHERE p.id = ? AND p.business_id = ?
     GROUP BY p.id
     LIMIT 1`,
    [productId, businessId]
  );
  if (!rows[0]) throw new NotFoundError('Product not found');

  const [variants] = await connection.query(
    'SELECT * FROM product_variants WHERE product_id = ? AND business_id = ?',
    [productId, businessId]
  );
  const [warehouseStock] = await connection.query(
    `SELECT w.id AS warehouse_id, w.name AS warehouse_name, COALESCE(i.quantity, 0) AS quantity
     FROM warehouses w
     LEFT JOIN inventory i ON i.warehouse_id = w.id AND i.product_id = ?
     WHERE w.business_id = ?`,
    [productId, businessId]
  );
  const [batches] = await connection.query(
    `SELECT sb.*, w.name AS warehouse_name
     FROM stock_batches sb
     INNER JOIN warehouses w ON w.id = sb.warehouse_id
     WHERE sb.product_id = ? AND sb.business_id = ? AND sb.quantity > 0
     ORDER BY sb.expiry_date ASC`,
    [productId, businessId]
  );

  return { ...rows[0], variants, warehouseStock, batches };
}

async function createProduct(businessId, userId, data, ipAddress) {
  return withTransaction(async (conn) => {
    await checkProductLimit(conn, businessId);

    if (data.category_id) {
      const [cat] = await conn.query('SELECT id FROM categories WHERE id = ? AND business_id = ?', [
        data.category_id,
        businessId,
      ]);
      if (!cat[0]) throw new NotFoundError('Category not found in this business');
    }

    const sku = data.sku || generateAutoSku(data.name);
    const barcode = data.barcode || generateAutoBarcode();

    const [res] = await conn.query(
      `INSERT INTO products (
        business_id, category_id, name, sku, barcode, description, cost_price, selling_price,
        tax_rate, unit, minimum_stock, lead_time_days, safety_stock, track_expiry
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        businessId,
        data.category_id || null,
        data.name,
        sku,
        barcode,
        data.description || null,
        data.cost_price,
        data.selling_price,
        data.tax_rate ?? 0,
        data.unit || 'unit',
        data.minimum_stock ?? 10,
        data.lead_time_days ?? 3,
        data.safety_stock ?? 5,
        Boolean(data.track_expiry),
      ]
    );
    const productId = res.insertId;

    if (Array.isArray(data.variants)) {
      for (const v of data.variants) {
        await conn.query(
          `INSERT INTO product_variants (business_id, product_id, variant_name, variant_value, sku_suffix, additional_price)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [businessId, productId, v.variant_name, v.variant_value, v.sku_suffix || null, v.additional_price || 0]
        );
      }
    }

    // Initialize inventory row in target or default warehouse
    let warehouseId = data.warehouse_id;
    if (!warehouseId) {
      const [whs] = await conn.query(
        'SELECT id FROM warehouses WHERE business_id = ? ORDER BY is_default DESC, id ASC LIMIT 1',
        [businessId]
      );
      warehouseId = whs[0]?.id || null;
    }

    const openingQty = Number(data.opening_stock || 0);
    if (warehouseId) {
      await conn.query(
        'INSERT INTO inventory (business_id, warehouse_id, product_id, quantity) VALUES (?, ?, ?, ?)',
        [businessId, warehouseId, productId, openingQty]
      );
      if (openingQty > 0) {
        await conn.query(
          `INSERT INTO inventory_transactions (business_id, product_id, warehouse_id, transaction_type, quantity_change, balance_after, reference_type, reference_id, notes, created_by)
           VALUES (?, ?, ?, 'opening_stock', ?, ?, 'product', ?, 'Opening stock at creation', ?)`,
          [businessId, productId, warehouseId, openingQty, openingQty, productId, userId]
        );
        if (data.batch_number || data.expiry_date) {
          await conn.query(
            `INSERT INTO stock_batches (business_id, product_id, warehouse_id, batch_number, expiry_date, quantity, cost_price)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [businessId, productId, warehouseId, data.batch_number || `BCH-${sku}`, data.expiry_date || null, openingQty, data.cost_price]
          );
        }
      }
    }

    await logActivity({
      connection: conn,
      businessId,
      userId,
      action: 'product.create',
      entityType: 'product',
      entityId: productId,
      metadata: { sku, name: data.name },
      ipAddress,
    });

    const [created] = await conn.query('SELECT * FROM products WHERE id = ?', [productId]);
    return created[0];
  });
}

async function updateProduct(businessId, userId, productId, data, ipAddress) {
  return withTransaction(async (conn) => {
    const [existing] = await conn.query('SELECT id FROM products WHERE id = ? AND business_id = ?', [
      productId,
      businessId,
    ]);
    if (!existing[0]) throw new NotFoundError('Product not found');

    const fields = [];
    const values = [];
    const editable = [
      'category_id', 'name', 'sku', 'barcode', 'description', 'cost_price', 'selling_price',
      'tax_rate', 'unit', 'minimum_stock', 'lead_time_days', 'safety_stock', 'track_expiry', 'is_archived',
    ];
    for (const key of editable) {
      if (data[key] !== undefined) {
        fields.push(`${key} = ?`);
        values.push(data[key]);
      }
    }

    if (fields.length > 0) {
      values.push(productId, businessId);
      await conn.query(`UPDATE products SET ${fields.join(', ')} WHERE id = ? AND business_id = ?`, values);
    }

    if (Array.isArray(data.variants)) {
      await conn.query('DELETE FROM product_variants WHERE product_id = ? AND business_id = ?', [
        productId,
        businessId,
      ]);
      for (const v of data.variants) {
        await conn.query(
          `INSERT INTO product_variants (business_id, product_id, variant_name, variant_value, sku_suffix, additional_price)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [businessId, productId, v.variant_name, v.variant_value, v.sku_suffix || null, v.additional_price || 0]
        );
      }
    }

    await logActivity({
      connection: conn,
      businessId,
      userId,
      action: 'product.update',
      entityType: 'product',
      entityId: productId,
      ipAddress,
    });

    return getProductById(businessId, productId, conn);
  });
}

async function archiveProduct(businessId, userId, productId, ipAddress) {
  const [res] = await pool.query(
    'UPDATE products SET is_archived = TRUE WHERE id = ? AND business_id = ?',
    [productId, businessId]
  );
  if (res.affectedRows === 0) throw new NotFoundError('Product not found');

  await logActivity({
    businessId,
    userId,
    action: 'product.archive',
    entityType: 'product',
    entityId: productId,
    ipAddress,
  });

  return { message: 'Product archived successfully' };
}

async function attachProductImage(businessId, productId, imageUrl) {
  const [res] = await pool.query(
    'UPDATE products SET image_url = ? WHERE id = ? AND business_id = ?',
    [imageUrl, productId, businessId]
  );
  if (res.affectedRows === 0) throw new NotFoundError('Product not found');
  return { image_url: imageUrl };
}

module.exports = {
  listProducts,
  searchProducts,
  getProductByBarcode,
  getProductById,
  createProduct,
  updateProduct,
  archiveProduct,
  attachProductImage,
};

