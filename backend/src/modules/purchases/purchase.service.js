const pool = require('../../config/database');
const { withTransaction } = require('../../config/database');
const { NotFoundError, ValidationError } = require('../../utils/AppError');
const { parsePagination, formatPaginated } = require('../../utils/pagination');
const { applyInventoryDelta } = require('../inventory/inventory.service');
const { createNotification, logActivity } = require('../../utils/audit');

async function listPurchases(businessId, query = {}) {
  const { page, limit, offset, search } = parsePagination(query);
  const status = query.status || '';
  const conditions = ['po.business_id = ?'];
  const params = [businessId];

  if (status) {
    conditions.push('po.status = ?');
    params.push(status);
  }
  if (search) {
    conditions.push('(po.order_number LIKE ? OR s.name LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like);
  }
  const whereSql = conditions.join(' AND ');

  const [rows] = await pool.query(
    `SELECT po.*, s.name AS supplier_name, w.name AS warehouse_name,
            COUNT(poi.id) AS item_count
     FROM purchase_orders po
     INNER JOIN suppliers s ON s.id = po.supplier_id
     INNER JOIN warehouses w ON w.id = po.warehouse_id
     LEFT JOIN purchase_order_items poi ON poi.purchase_order_id = po.id
     WHERE ${whereSql}
     GROUP BY po.id
     ORDER BY po.created_at DESC, po.id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM purchase_orders po INNER JOIN suppliers s ON s.id = po.supplier_id WHERE ${whereSql}`,
    params
  );

  return formatPaginated(rows, countRows[0]?.total || 0, { page, limit });
}

async function getPurchaseById(businessId, id, connection = pool) {
  const [rows] = await connection.query(
    `SELECT po.*, s.name AS supplier_name, s.phone AS supplier_phone, w.name AS warehouse_name
     FROM purchase_orders po
     INNER JOIN suppliers s ON s.id = po.supplier_id
     INNER JOIN warehouses w ON w.id = po.warehouse_id
     WHERE po.id = ? AND po.business_id = ?
     LIMIT 1`,
    [id, businessId]
  );
  if (!rows[0]) throw new NotFoundError('Purchase order not found');

  const [items] = await connection.query(
    `SELECT poi.*, p.name AS product_name, p.sku, p.unit
     FROM purchase_order_items poi
     INNER JOIN products p ON p.id = poi.product_id
     WHERE poi.purchase_order_id = ?`,
    [id]
  );

  const [receipts] = await connection.query(
    `SELECT gr.*, u.name AS received_by_name
     FROM goods_receipts gr
     LEFT JOIN users u ON u.id = gr.received_by
     WHERE gr.purchase_order_id = ? AND gr.business_id = ?
     ORDER BY gr.created_at DESC`,
    [id, businessId]
  );

  const [returns] = await connection.query(
    'SELECT * FROM purchase_returns WHERE purchase_order_id = ? AND business_id = ? ORDER BY created_at DESC',
    [id, businessId]
  );

  return { ...rows[0], items, receipts, returns };
}

async function createPurchase(businessId, userId, data, ipAddress) {
  return withTransaction(async (conn) => {
    const [sup] = await conn.query('SELECT id FROM suppliers WHERE id = ? AND business_id = ?', [
      data.supplier_id,
      businessId,
    ]);
    if (!sup[0]) throw new NotFoundError('Supplier not found in this business');

    const [wh] = await conn.query('SELECT id FROM warehouses WHERE id = ? AND business_id = ?', [
      data.warehouse_id,
      businessId,
    ]);
    if (!wh[0]) throw new NotFoundError('Warehouse not found in this business');

    let subtotal = 0;
    for (const item of data.items) {
      const [prod] = await conn.query('SELECT id FROM products WHERE id = ? AND business_id = ?', [
        item.product_id,
        businessId,
      ]);
      if (!prod[0]) throw new NotFoundError(`Product #${item.product_id} not found in this business`);
      subtotal += Number(item.quantity) * Number(item.unit_cost);
    }

    const taxAmount = Number(data.tax_amount || 0);
    const totalAmount = Number((subtotal + taxAmount).toFixed(2));
    const orderNumber = `PO-${Date.now().toString().slice(-7)}`;

    const [poRes] = await conn.query(
      `INSERT INTO purchase_orders (
        business_id, supplier_id, warehouse_id, order_number, status, order_date, expected_date,
        subtotal, tax_amount, total_amount, notes, created_by
      ) VALUES (?, ?, ?, ?, ?, COALESCE(?, CURDATE()), ?, ?, ?, ?, ?, ?)`,
      [
        businessId,
        data.supplier_id,
        data.warehouse_id,
        orderNumber,
        data.status || 'ordered',
        data.order_date || null,
        data.expected_date || null,
        Number(subtotal.toFixed(2)),
        taxAmount,
        totalAmount,
        data.notes || null,
        userId,
      ]
    );
    const purchaseOrderId = poRes.insertId;

    for (const item of data.items) {
      const lineTotal = Number((Number(item.quantity) * Number(item.unit_cost)).toFixed(2));
      await conn.query(
        `INSERT INTO purchase_order_items (purchase_order_id, product_id, quantity, unit_cost, line_total)
         VALUES (?, ?, ?, ?, ?)`,
        [purchaseOrderId, item.product_id, item.quantity, item.unit_cost, lineTotal]
      );
    }

    await logActivity({
      connection: conn,
      businessId,
      userId,
      action: 'purchase.create',
      entityType: 'purchase_order',
      entityId: purchaseOrderId,
      metadata: { orderNumber, totalAmount },
      ipAddress,
    });

    return getPurchaseById(businessId, purchaseOrderId, conn);
  });
}

async function updatePurchase(businessId, userId, id, data) {
  return withTransaction(async (conn) => {
    const [poRows] = await conn.query(
      'SELECT * FROM purchase_orders WHERE id = ? AND business_id = ? FOR UPDATE',
      [id, businessId]
    );
    const po = poRows[0];
    if (!po) throw new NotFoundError('Purchase order not found');
    if (!['draft', 'ordered'].includes(po.status)) {
      throw new ValidationError('Only draft or ordered purchase orders can be modified');
    }

    let subtotal = Number(po.subtotal);
    if (Array.isArray(data.items) && data.items.length > 0) {
      if (po.status !== 'draft') {
        throw new ValidationError('Line items can only be edited while purchase order is in draft');
      }
      await conn.query('DELETE FROM purchase_order_items WHERE purchase_order_id = ?', [id]);
      subtotal = 0;
      for (const item of data.items) {
        const lineTotal = Number((Number(item.quantity) * Number(item.unit_cost)).toFixed(2));
        subtotal += lineTotal;
        await conn.query(
          `INSERT INTO purchase_order_items (purchase_order_id, product_id, quantity, unit_cost, line_total)
           VALUES (?, ?, ?, ?, ?)`,
          [id, item.product_id, item.quantity, item.unit_cost, lineTotal]
        );
      }
    }

    const taxAmount = data.tax_amount !== undefined ? Number(data.tax_amount) : Number(po.tax_amount);
    const totalAmount = Number((subtotal + taxAmount).toFixed(2));

    await conn.query(
      `UPDATE purchase_orders
       SET supplier_id = COALESCE(?, supplier_id),
           warehouse_id = COALESCE(?, warehouse_id),
           status = COALESCE(?, status),
           expected_date = COALESCE(?, expected_date),
           subtotal = ?,
           tax_amount = ?,
           total_amount = ?,
           notes = COALESCE(?, notes)
       WHERE id = ? AND business_id = ?`,
      [
        data.supplier_id || null,
        data.warehouse_id || null,
        data.status || null,
        data.expected_date || null,
        Number(subtotal.toFixed(2)),
        taxAmount,
        totalAmount,
        data.notes ?? null,
        id,
        businessId,
      ]
    );

    return getPurchaseById(businessId, id, conn);
  });
}

async function receiveGoods(businessId, userId, purchaseOrderId, data, ipAddress) {
  return withTransaction(async (conn) => {
    const [poRows] = await conn.query(
      'SELECT * FROM purchase_orders WHERE id = ? AND business_id = ? FOR UPDATE',
      [purchaseOrderId, businessId]
    );
    const po = poRows[0];
    if (!po) throw new NotFoundError('Purchase order not found');
    if (po.status === 'cancelled' || po.status === 'received') {
      throw new ValidationError(`Cannot receive goods for a purchase order with status "${po.status}"`);
    }

    const [poItems] = await conn.query(
      'SELECT * FROM purchase_order_items WHERE purchase_order_id = ? FOR UPDATE',
      [purchaseOrderId]
    );
    const itemMap = new Map(poItems.map((i) => [i.id, i]));

    const receiptNumber = `GRN-${Date.now().toString().slice(-7)}`;
    const [grRes] = await conn.query(
      `INSERT INTO goods_receipts (business_id, purchase_order_id, warehouse_id, receipt_number, notes, received_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [businessId, purchaseOrderId, po.warehouse_id, receiptNumber, data.notes || null, userId]
    );
    const receiptId = grRes.insertId;

    for (const line of data.items) {
      const poItem = itemMap.get(line.purchase_order_item_id);
      if (!poItem) {
        throw new NotFoundError(`Purchase order item #${line.purchase_order_item_id} not found`);
      }

      const remaining = Number(poItem.quantity) - Number(poItem.received_quantity);
      if (Number(line.received_quantity) > remaining + 0.0001) {
        throw new ValidationError(
          `Received quantity (${line.received_quantity}) exceeds remaining ordered quantity (${remaining})`
        );
      }

      const newReceived = Number((Number(poItem.received_quantity) + Number(line.received_quantity)).toFixed(3));
      await conn.query('UPDATE purchase_order_items SET received_quantity = ? WHERE id = ?', [
        newReceived,
        poItem.id,
      ]);
      poItem.received_quantity = newReceived;

      await conn.query(
        `INSERT INTO goods_receipt_items (goods_receipt_id, purchase_order_item_id, product_id, received_quantity, batch_number, expiry_date)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [receiptId, poItem.id, poItem.product_id, line.received_quantity, line.batch_number || null, line.expiry_date || null]
      );

      await applyInventoryDelta(conn, {
        businessId,
        productId: poItem.product_id,
        warehouseId: po.warehouse_id,
        delta: Number(line.received_quantity),
        transactionType: 'purchase_received',
        referenceType: 'goods_receipt',
        referenceId: receiptId,
        notes: `Received against ${po.order_number} (${receiptNumber})`,
        userId,
      });

      if (line.batch_number || line.expiry_date) {
        const batchNo = line.batch_number || `${receiptNumber}-${poItem.product_id}`;
        await conn.query(
          `INSERT INTO stock_batches (business_id, product_id, warehouse_id, batch_number, expiry_date, quantity, cost_price)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity), expiry_date = COALESCE(VALUES(expiry_date), expiry_date)`,
          [businessId, poItem.product_id, po.warehouse_id, batchNo, line.expiry_date || null, line.received_quantity, poItem.unit_cost]
        );
      }
    }

    const allReceived = poItems.every((i) => Number(i.received_quantity) >= Number(i.quantity) - 0.0001);
    const nextStatus = allReceived ? 'received' : 'partially_received';
    await conn.query('UPDATE purchase_orders SET status = ? WHERE id = ?', [nextStatus, purchaseOrderId]);

    await createNotification({
      connection: conn,
      businessId,
      type: 'purchase',
      title: `Goods received: ${po.order_number}`,
      message: `${receiptNumber} recorded. Order status is now ${nextStatus.replace('_', ' ')}.`,
      entityType: 'purchase_order',
      entityId: purchaseOrderId,
    });

    await logActivity({
      connection: conn,
      businessId,
      userId,
      action: 'purchase.receive',
      entityType: 'goods_receipt',
      entityId: receiptId,
      metadata: { purchaseOrderId, receiptNumber, nextStatus },
      ipAddress,
    });

    return { receiptId, receiptNumber, status: nextStatus };
  });
}

async function returnPurchase(businessId, userId, purchaseOrderId, data, ipAddress) {
  return withTransaction(async (conn) => {
    const [poRows] = await conn.query('SELECT * FROM purchase_orders WHERE id = ? AND business_id = ?', [
      purchaseOrderId,
      businessId,
    ]);
    const po = poRows[0];
    if (!po) throw new NotFoundError('Purchase order not found');

    let totalAmount = 0;
    const returnNumber = `PR-${Date.now().toString().slice(-7)}`;

    const [retRes] = await conn.query(
      `INSERT INTO purchase_returns (business_id, supplier_id, purchase_order_id, warehouse_id, return_number, total_amount, reason, created_by)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
      [businessId, po.supplier_id, purchaseOrderId, po.warehouse_id, returnNumber, data.reason || null, userId]
    );
    const returnId = retRes.insertId;

    for (const item of data.items) {
      const [poiRows] = await conn.query(
        'SELECT unit_cost FROM purchase_order_items WHERE purchase_order_id = ? AND product_id = ? LIMIT 1',
        [purchaseOrderId, item.product_id]
      );
      const unitCost = Number(item.unit_cost ?? poiRows[0]?.unit_cost ?? 0);
      const lineTotal = Number((unitCost * Number(item.quantity)).toFixed(2));
      totalAmount += lineTotal;

      await conn.query(
        `INSERT INTO purchase_return_items (purchase_return_id, product_id, quantity, unit_cost, line_total)
         VALUES (?, ?, ?, ?, ?)`,
        [returnId, item.product_id, item.quantity, unitCost, lineTotal]
      );

      await applyInventoryDelta(conn, {
        businessId,
        productId: item.product_id,
        warehouseId: po.warehouse_id,
        delta: -Number(item.quantity),
        transactionType: 'purchase_return',
        referenceType: 'purchase_return',
        referenceId: returnId,
        notes: `Returned to supplier (${returnNumber})`,
        userId,
      });
    }

    await conn.query('UPDATE purchase_returns SET total_amount = ? WHERE id = ?', [
      Number(totalAmount.toFixed(2)),
      returnId,
    ]);

    await logActivity({
      connection: conn,
      businessId,
      userId,
      action: 'purchase.return',
      entityType: 'purchase_return',
      entityId: returnId,
      metadata: { returnNumber, totalAmount },
      ipAddress,
    });

    return { returnId, returnNumber, totalAmount: Number(totalAmount.toFixed(2)) };
  });
}

module.exports = {
  listPurchases,
  getPurchaseById,
  createPurchase,
  updatePurchase,
  receiveGoods,
  returnPurchase,
};

