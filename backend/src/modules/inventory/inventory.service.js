const pool = require('../../config/database');
const { withTransaction } = require('../../config/database');
const { NotFoundError, ValidationError } = require('../../utils/AppError');
const { parsePagination, formatPaginated } = require('../../utils/pagination');
const { createNotification, logActivity } = require('../../utils/audit');

/**
 * Smart Reorder formula from blueprint:
 * reorderPoint = (avgDailySales * leadTimeDays) + safetyStock
 */
function calculateSmartReorder({ currentStock, avgDailySales, leadTimeDays, safetyStock, minimumStock }) {
  const daily = Math.max(0, Number(avgDailySales || 0));
  const lead = Math.max(1, Number(leadTimeDays || 3));
  const safety = Math.max(0, Number(safetyStock ?? minimumStock ?? 5));
  const stock = Number(currentStock || 0);
  const reorderPoint = Number((daily * lead + safety).toFixed(2));
  const needsReorder = stock <= Math.max(reorderPoint, Number(minimumStock || 0));
  const recommendedOrderQty = needsReorder
    ? Math.max(1, Math.ceil(reorderPoint - stock + daily * 7))
    : 0;

  return {
    reorderPoint,
    needsReorder,
    recommendedOrderQty,
  };
}

/**
 * Shared atomic helper to lock & adjust inventory inside an existing transaction.
 */
async function applyInventoryDelta(conn, {
  businessId,
  productId,
  warehouseId,
  delta,
  transactionType,
  referenceType = null,
  referenceId = null,
  notes = null,
  userId = null,
}) {
  const selectSql = `SELECT i.id, i.quantity, p.name AS product_name, p.minimum_stock, p.unit
     FROM inventory i
     INNER JOIN products p ON p.id = i.product_id
     WHERE i.business_id = ? AND i.warehouse_id = ? AND i.product_id = ?
     FOR UPDATE`;

  let [invRows] = await conn.query(selectSql, [businessId, warehouseId, productId]);

  if (!invRows[0]) {
    await conn.query(
      `INSERT IGNORE INTO inventory (business_id, warehouse_id, product_id, quantity)
       VALUES (?, ?, ?, 0)`,
      [businessId, warehouseId, productId]
    );
    [invRows] = await conn.query(selectSql, [businessId, warehouseId, productId]);
  }

  if (!invRows[0]) {
    throw new NotFoundError('Product or warehouse inventory record not found');
  }

  const currentQty = Number(invRows[0].quantity);
  const newQty = Number((currentQty + Number(delta)).toFixed(3));

  if (newQty < 0) {
    throw new ValidationError(
      `Insufficient stock for "${invRows[0].product_name}". Available: ${currentQty}, requested deduction: ${Math.abs(delta)}`
    );
  }

  await conn.query('UPDATE inventory SET quantity = ? WHERE id = ?', [newQty, invRows[0].id]);

  await conn.query(
    `INSERT INTO inventory_transactions (
      business_id, product_id, warehouse_id, transaction_type, quantity_change, balance_after,
      reference_type, reference_id, notes, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [businessId, productId, warehouseId, transactionType, delta, newQty, referenceType, referenceId, notes, userId]
  );

  const minStock = Number(invRows[0].minimum_stock || 0);
  if (delta < 0 && newQty <= 0) {
    await createNotification({
      connection: conn,
      businessId,
      type: 'out_of_stock',
      title: `Out of stock: ${invRows[0].product_name}`,
      message: `Stock reached 0 ${invRows[0].unit} in warehouse #${warehouseId}.`,
      entityType: 'product',
      entityId: productId,
    });
  } else if (delta < 0 && newQty <= minStock) {
    await createNotification({
      connection: conn,
      businessId,
      type: 'low_stock',
      title: `Low stock alert: ${invRows[0].product_name}`,
      message: `Remaining stock is ${newQty} ${invRows[0].unit} (threshold: ${minStock}).`,
      entityType: 'product',
      entityId: productId,
    });
  }

  return { previousQuantity: currentQty, newQuantity: newQty };
}

async function listInventory(businessId, query = {}) {
  const { page, limit, offset, search } = parsePagination(query);
  const warehouseId = query.warehouse_id ? Number(query.warehouse_id) : null;

  const conditions = ['i.business_id = ?', 'p.is_archived = FALSE'];
  const params = [businessId];

  if (warehouseId) {
    conditions.push('i.warehouse_id = ?');
    params.push(warehouseId);
  }
  if (search) {
    conditions.push('(p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const whereSql = conditions.join(' AND ');

  const [rows] = await pool.query(
    `SELECT i.id, i.warehouse_id, w.name AS warehouse_name, i.product_id, p.name AS product_name,
            p.sku, p.barcode, p.unit, p.cost_price, p.selling_price, p.minimum_stock,
            i.quantity, i.reserved_quantity, i.updated_at, c.name AS category_name
     FROM inventory i
     INNER JOIN products p ON p.id = i.product_id
     INNER JOIN warehouses w ON w.id = i.warehouse_id
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE ${whereSql}
     ORDER BY i.quantity ASC, p.name ASC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM inventory i
     INNER JOIN products p ON p.id = i.product_id
     WHERE ${whereSql}`,
    params
  );

  return formatPaginated(rows, countRows[0]?.total || 0, { page, limit });
}

async function getLowStock(businessId) {
  const [rows] = await pool.query(
    `SELECT p.id, p.name, p.sku, p.unit, p.minimum_stock, p.cost_price, p.selling_price,
            COALESCE(SUM(i.quantity), 0) AS total_stock,
            c.name AS category_name
     FROM products p
     LEFT JOIN inventory i ON i.product_id = p.id AND i.business_id = p.business_id
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.business_id = ? AND p.is_archived = FALSE
     GROUP BY p.id
     HAVING total_stock <= p.minimum_stock
     ORDER BY total_stock ASC`,
    [businessId]
  );
  return rows;
}

async function listTransactions(businessId, query = {}) {
  const { page, limit, offset, search } = parsePagination(query);
  const productId = query.product_id ? Number(query.product_id) : null;
  const warehouseId = query.warehouse_id ? Number(query.warehouse_id) : null;
  const txType = query.type || '';

  const conditions = ['it.business_id = ?'];
  const params = [businessId];

  if (productId) {
    conditions.push('it.product_id = ?');
    params.push(productId);
  }
  if (warehouseId) {
    conditions.push('it.warehouse_id = ?');
    params.push(warehouseId);
  }
  if (txType) {
    conditions.push('it.transaction_type = ?');
    params.push(txType);
  }
  if (search) {
    conditions.push('(p.name LIKE ? OR p.sku LIKE ? OR it.notes LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const whereSql = conditions.join(' AND ');

  const [rows] = await pool.query(
    `SELECT it.*, p.name AS product_name, p.sku, p.unit, w.name AS warehouse_name, u.name AS created_by_name
     FROM inventory_transactions it
     INNER JOIN products p ON p.id = it.product_id
     INNER JOIN warehouses w ON w.id = it.warehouse_id
     LEFT JOIN users u ON u.id = it.created_by
     WHERE ${whereSql}
     ORDER BY it.created_at DESC, it.id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM inventory_transactions it
     INNER JOIN products p ON p.id = it.product_id
     WHERE ${whereSql}`,
    params
  );

  return formatPaginated(rows, countRows[0]?.total || 0, { page, limit });
}

async function adjustStock(businessId, userId, data, ipAddress) {
  return withTransaction(async (conn) => {
    const [wh] = await conn.query('SELECT id FROM warehouses WHERE id = ? AND business_id = ?', [
      data.warehouse_id,
      businessId,
    ]);
    if (!wh[0]) throw new NotFoundError('Warehouse not found in this business');

    const [prod] = await conn.query('SELECT id, cost_price FROM products WHERE id = ? AND business_id = ?', [
      data.product_id,
      businessId,
    ]);
    if (!prod[0]) throw new NotFoundError('Product not found in this business');

    const isPositive = data.adjustment_type === 'adjustment_in' || data.adjustment_type === 'opening_stock';
    const delta = isPositive ? Number(data.quantity) : -Number(data.quantity);

    const result = await applyInventoryDelta(conn, {
      businessId,
      productId: data.product_id,
      warehouseId: data.warehouse_id,
      delta,
      transactionType: data.adjustment_type,
      referenceType: 'adjustment',
      notes: data.notes || `${data.adjustment_type.replace('_', ' ')}`,
      userId,
    });

    if (isPositive && (data.batch_number || data.expiry_date)) {
      const batchNo = data.batch_number || `ADJ-${Date.now().toString().slice(-6)}`;
      await conn.query(
        `INSERT INTO stock_batches (business_id, product_id, warehouse_id, batch_number, expiry_date, quantity, cost_price)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity), expiry_date = COALESCE(VALUES(expiry_date), expiry_date)`,
        [businessId, data.product_id, data.warehouse_id, batchNo, data.expiry_date || null, data.quantity, prod[0].cost_price]
      );
    }

    await logActivity({
      connection: conn,
      businessId,
      userId,
      action: 'inventory.adjust',
      entityType: 'product',
      entityId: data.product_id,
      metadata: { ...data, ...result },
      ipAddress,
    });

    return result;
  });
}

async function transferStock(businessId, userId, data, ipAddress) {
  if (data.from_warehouse_id === data.to_warehouse_id) {
    throw new ValidationError('Source and destination warehouses must be different');
  }

  return withTransaction(async (conn) => {
    const [whRows] = await conn.query(
      'SELECT id, name FROM warehouses WHERE id IN (?, ?) AND business_id = ?',
      [data.from_warehouse_id, data.to_warehouse_id, businessId]
    );
    if (whRows.length !== 2) {
      throw new NotFoundError('Both warehouses must belong to your active business');
    }

    const transferNumber = `TRF-${Date.now().toString().slice(-7)}`;
    const [trfRes] = await conn.query(
      `INSERT INTO stock_transfers (business_id, transfer_number, from_warehouse_id, to_warehouse_id, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [businessId, transferNumber, data.from_warehouse_id, data.to_warehouse_id, data.notes || null, userId]
    );
    const transferId = trfRes.insertId;

    for (const item of data.items) {
      await conn.query(
        'INSERT INTO stock_transfer_items (transfer_id, product_id, quantity) VALUES (?, ?, ?)',
        [transferId, item.product_id, item.quantity]
      );

      await applyInventoryDelta(conn, {
        businessId,
        productId: item.product_id,
        warehouseId: data.from_warehouse_id,
        delta: -Number(item.quantity),
        transactionType: 'transfer_out',
        referenceType: 'stock_transfer',
        referenceId: transferId,
        notes: `Transfer ${transferNumber} to warehouse #${data.to_warehouse_id}`,
        userId,
      });

      await applyInventoryDelta(conn, {
        businessId,
        productId: item.product_id,
        warehouseId: data.to_warehouse_id,
        delta: Number(item.quantity),
        transactionType: 'transfer_in',
        referenceType: 'stock_transfer',
        referenceId: transferId,
        notes: `Transfer ${transferNumber} from warehouse #${data.from_warehouse_id}`,
        userId,
      });
    }

    await logActivity({
      connection: conn,
      businessId,
      userId,
      action: 'inventory.transfer',
      entityType: 'stock_transfer',
      entityId: transferId,
      metadata: { transferNumber, itemCount: data.items.length },
      ipAddress,
    });

    return { transferId, transferNumber };
  });
}

async function getValuation(businessId) {
  const [summaryRows] = await pool.query(
    `SELECT COALESCE(SUM(i.quantity), 0) AS total_units,
            COALESCE(SUM(i.quantity * p.cost_price), 0) AS cost_value,
            COALESCE(SUM(i.quantity * p.selling_price), 0) AS retail_value,
            COUNT(DISTINCT p.id) AS active_products
     FROM products p
     LEFT JOIN inventory i ON i.product_id = p.id AND i.business_id = p.business_id
     WHERE p.business_id = ? AND p.is_archived = FALSE`,
    [businessId]
  );

  const [byCategory] = await pool.query(
    `SELECT COALESCE(c.name, 'Uncategorized') AS category,
            COALESCE(SUM(i.quantity), 0) AS units,
            COALESCE(SUM(i.quantity * p.cost_price), 0) AS cost_value,
            COALESCE(SUM(i.quantity * p.selling_price), 0) AS retail_value
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN inventory i ON i.product_id = p.id AND i.business_id = p.business_id
     WHERE p.business_id = ? AND p.is_archived = FALSE
     GROUP BY c.id, c.name
     ORDER BY cost_value DESC`,
    [businessId]
  );

  return { summary: summaryRows[0], byCategory };
}

async function getExpiringBatches(businessId, days = 45) {
  const horizonDays = Math.min(365, Math.max(1, Number(days) || 45));
  const [rows] = await pool.query(
    `SELECT sb.*, p.name AS product_name, p.sku, p.unit, w.name AS warehouse_name,
            DATEDIFF(sb.expiry_date, CURDATE()) AS days_to_expiry
     FROM stock_batches sb
     INNER JOIN products p ON p.id = sb.product_id
     INNER JOIN warehouses w ON w.id = sb.warehouse_id
     WHERE sb.business_id = ? AND sb.quantity > 0 AND sb.expiry_date IS NOT NULL
       AND sb.expiry_date <= DATE_ADD(CURDATE(), INTERVAL ? DAY)
     ORDER BY sb.expiry_date ASC`,
    [businessId, horizonDays]
  );
  return rows;
}

async function getReorderSuggestions(businessId) {
  const [rows] = await pool.query(
    `SELECT p.id, p.name, p.sku, p.unit, p.cost_price, p.minimum_stock, p.lead_time_days, p.safety_stock,
            COALESCE(inv.total_stock, 0) AS current_stock,
            COALESCE(sales30.sold_30d, 0) / 30 AS avg_daily_sales
     FROM products p
     LEFT JOIN (
       SELECT product_id, SUM(quantity) AS total_stock
       FROM inventory
       WHERE business_id = ?
       GROUP BY product_id
     ) inv ON inv.product_id = p.id
     LEFT JOIN (
       SELECT si.product_id, SUM(si.quantity - si.returned_quantity) AS sold_30d
       FROM sale_items si
       INNER JOIN sales s ON s.id = si.sale_id
       WHERE s.business_id = ? AND s.status != 'cancelled' AND s.created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
       GROUP BY si.product_id
     ) sales30 ON sales30.product_id = p.id
     WHERE p.business_id = ? AND p.is_archived = FALSE`,
    [businessId, businessId, businessId]
  );

  return rows
    .map((row) => {
      const calc = calculateSmartReorder({
        currentStock: row.current_stock,
        avgDailySales: row.avg_daily_sales,
        leadTimeDays: row.lead_time_days,
        safetyStock: row.safety_stock,
        minimumStock: row.minimum_stock,
      });
      return {
        ...row,
        avg_daily_sales: Number(Number(row.avg_daily_sales).toFixed(2)),
        ...calc,
        estimated_cost: Number((calc.recommendedOrderQty * Number(row.cost_price)).toFixed(2)),
      };
    })
    .filter((item) => item.needsReorder)
    .sort((a, b) => a.current_stock - b.current_stock);
}

module.exports = {
  calculateSmartReorder,
  applyInventoryDelta,
  listInventory,
  getLowStock,
  listTransactions,
  adjustStock,
  transferStock,
  getValuation,
  getExpiringBatches,
  getReorderSuggestions,
};

