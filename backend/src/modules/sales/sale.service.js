const pool = require('../../config/database');
const { withTransaction } = require('../../config/database');
const { NotFoundError, ValidationError } = require('../../utils/AppError');
const { parsePagination, formatPaginated } = require('../../utils/pagination');
const { applyInventoryDelta } = require('../inventory/inventory.service');
const { logActivity } = require('../../utils/audit');

async function listSales(businessId, query = {}) {
  const { page, limit, offset, search } = parsePagination(query);
  const paymentStatus = query.payment_status || '';

  const conditions = ['s.business_id = ?'];
  const params = [businessId];

  if (paymentStatus) {
    conditions.push('s.payment_status = ?');
    params.push(paymentStatus);
  }
  if (search) {
    conditions.push('(s.invoice_number LIKE ? OR COALESCE(c.name, "Walk-in") LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like);
  }
  const whereSql = conditions.join(' AND ');

  const [rows] = await pool.query(
    `SELECT s.*, COALESCE(c.name, 'Walk-in Customer') AS customer_name,
            w.name AS warehouse_name, COUNT(si.id) AS item_count
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     INNER JOIN warehouses w ON w.id = s.warehouse_id
     LEFT JOIN sale_items si ON si.sale_id = s.id
     WHERE ${whereSql}
     GROUP BY s.id
     ORDER BY s.created_at DESC, s.id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM sales s LEFT JOIN customers c ON c.id = s.customer_id WHERE ${whereSql}`,
    params
  );

  return formatPaginated(rows, countRows[0]?.total || 0, { page, limit });
}

async function getSaleById(businessId, id, connection = pool) {
  const [rows] = await connection.query(
    `SELECT s.*, COALESCE(c.name, 'Walk-in Customer') AS customer_name,
            c.phone AS customer_phone, c.email AS customer_email, c.address AS customer_address, c.gstin AS customer_gstin,
            w.name AS warehouse_name, b.branch_name, u.name AS cashier_name
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     INNER JOIN warehouses w ON w.id = s.warehouse_id
     LEFT JOIN branches b ON b.id = s.branch_id
     LEFT JOIN users u ON u.id = s.created_by
     WHERE s.id = ? AND s.business_id = ?
     LIMIT 1`,
    [id, businessId]
  );
  if (!rows[0]) throw new NotFoundError('Sale not found');

  const [items] = await connection.query(
    `SELECT si.*, p.name AS product_name, p.sku, p.unit
     FROM sale_items si
     INNER JOIN products p ON p.id = si.product_id
     WHERE si.sale_id = ?`,
    [id]
  );
  const [payments] = await connection.query(
    'SELECT * FROM sale_payments WHERE sale_id = ? AND business_id = ? ORDER BY created_at ASC',
    [id, businessId]
  );
  const [returns] = await connection.query(
    'SELECT * FROM sales_returns WHERE sale_id = ? AND business_id = ? ORDER BY created_at DESC',
    [id, businessId]
  );

  return { ...rows[0], items, payments, returns };
}

async function createSale(businessId, userId, businessCtx, data, ipAddress) {
  return withTransaction(async (conn) => {
    let warehouseId = data.warehouse_id;
    if (!warehouseId) {
      const [whs] = await conn.query(
        'SELECT id FROM warehouses WHERE business_id = ? ORDER BY is_default DESC, id ASC LIMIT 1',
        [businessId]
      );
      if (!whs[0]) throw new NotFoundError('No active warehouse found for this business');
      warehouseId = whs[0].id;
    } else {
      const [wh] = await conn.query('SELECT id FROM warehouses WHERE id = ? AND business_id = ?', [
        warehouseId,
        businessId,
      ]);
      if (!wh[0]) throw new NotFoundError('Warehouse not found in this business');
    }

    if (data.customer_id) {
      const [cust] = await conn.query('SELECT id FROM customers WHERE id = ? AND business_id = ?', [
        data.customer_id,
        businessId,
      ]);
      if (!cust[0]) throw new NotFoundError('Customer not found in this business');
    }

    let subtotal = 0;
    let totalTax = 0;
    const preparedItems = [];

    for (const item of data.items) {
      const [prodRows] = await conn.query(
        'SELECT id, name, cost_price, selling_price, tax_rate FROM products WHERE id = ? AND business_id = ? AND is_archived = FALSE',
        [item.product_id, businessId]
      );
      const prod = prodRows[0];
      if (!prod) throw new NotFoundError(`Product #${item.product_id} not found`);

      const unitPrice = item.unit_price !== undefined ? Number(item.unit_price) : Number(prod.selling_price);
      const qty = Number(item.quantity);
      const lineDiscount = Number(item.discount_amount || 0);
      const taxableAmount = Math.max(0, unitPrice * qty - lineDiscount);
      const taxRate = Number(prod.tax_rate || 0);
      const lineTax = (taxableAmount * taxRate) / 100;
      const lineTotal = Number((taxableAmount + lineTax).toFixed(2));

      subtotal += taxableAmount;
      totalTax += lineTax;

      preparedItems.push({
        productId: prod.id,
        quantity: qty,
        unitPrice,
        costPrice: Number(prod.cost_price),
        taxRate,
        discountAmount: lineDiscount,
        totalPrice: lineTotal,
      });
    }

    const orderDiscount = Number(data.discount_amount || 0);
    const totalAmount = Math.max(0, Number((subtotal + totalTax - orderDiscount).toFixed(2)));
    const method = data.payment_method || 'cash';
    const paidAmount =
      method === 'credit'
        ? 0
        : Math.min(totalAmount, data.paid_amount !== undefined ? Number(data.paid_amount) : totalAmount);

    let paymentStatus = 'paid';
    if (paidAmount <= 0) paymentStatus = 'pending';
    else if (paidAmount < totalAmount - 0.01) paymentStatus = 'partial';

    const prefix = businessCtx?.invoicePrefix || 'INV';
    const invoiceNumber = `${prefix}-${Date.now().toString().slice(-7)}`;

    const [saleRes] = await conn.query(
      `INSERT INTO sales (
        business_id, branch_id, warehouse_id, customer_id, invoice_number,
        subtotal, tax_amount, discount_amount, total_amount, paid_amount, payment_status, status, notes, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?)`,
      [
        businessId,
        data.branch_id || businessCtx?.branchId || null,
        warehouseId,
        data.customer_id || null,
        invoiceNumber,
        Number(subtotal.toFixed(2)),
        Number(totalTax.toFixed(2)),
        orderDiscount,
        totalAmount,
        paidAmount,
        paymentStatus,
        data.notes || null,
        userId,
      ]
    );
    const saleId = saleRes.insertId;

    for (const item of preparedItems) {
      await conn.query(
        `INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, cost_price, tax_rate, discount_amount, total_price)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          saleId,
          item.productId,
          item.quantity,
          item.unitPrice,
          item.costPrice,
          item.taxRate,
          item.discountAmount,
          item.totalPrice,
        ]
      );

      // Atomic stock lock + deduction + immutable transaction + low-stock alert
      await applyInventoryDelta(conn, {
        businessId,
        productId: item.productId,
        warehouseId,
        delta: -item.quantity,
        transactionType: 'sale',
        referenceType: 'sale',
        referenceId: saleId,
        notes: `Sold via ${invoiceNumber}`,
        userId,
      });
    }

    if (paidAmount > 0) {
      await conn.query(
        `INSERT INTO sale_payments (business_id, sale_id, payment_method, amount, reference, status, created_by)
         VALUES (?, ?, ?, ?, ?, 'paid', ?)`,
        [businessId, saleId, method, paidAmount, data.reference || null, userId]
      );
    }

    const balanceDue = Number((totalAmount - paidAmount).toFixed(2));
    if (balanceDue > 0 && data.customer_id) {
      await conn.query(
        'UPDATE customers SET outstanding_balance = outstanding_balance + ? WHERE id = ? AND business_id = ?',
        [balanceDue, data.customer_id, businessId]
      );
    }

    await logActivity({
      connection: conn,
      businessId,
      userId,
      action: 'sale.create',
      entityType: 'sale',
      entityId: saleId,
      metadata: { invoiceNumber, totalAmount, paymentStatus },
      ipAddress,
    });

    return getSaleById(businessId, saleId, conn);
  });
}

async function recordPayment(businessId, userId, saleId, data) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.query(
      'SELECT * FROM sales WHERE id = ? AND business_id = ? FOR UPDATE',
      [saleId, businessId]
    );
    const sale = rows[0];
    if (!sale) throw new NotFoundError('Sale not found');

    const remaining = Number((Number(sale.total_amount) - Number(sale.paid_amount)).toFixed(2));
    if (remaining <= 0) throw new ValidationError('This invoice is already fully paid');
    if (Number(data.amount) > remaining + 0.01) {
      throw new ValidationError(`Payment exceeds remaining due amount (${remaining})`);
    }

    const newPaid = Number((Number(sale.paid_amount) + Number(data.amount)).toFixed(2));
    const nextPaymentStatus = newPaid >= Number(sale.total_amount) - 0.01 ? 'paid' : 'partial';

    await conn.query(
      `INSERT INTO sale_payments (business_id, sale_id, payment_method, amount, reference, status, created_by)
       VALUES (?, ?, ?, ?, ?, 'paid', ?)`,
      [businessId, saleId, data.payment_method, data.amount, data.reference || null, userId]
    );

    await conn.query('UPDATE sales SET paid_amount = ?, payment_status = ? WHERE id = ?', [
      newPaid,
      nextPaymentStatus,
      saleId,
    ]);

    if (sale.customer_id) {
      await conn.query(
        'UPDATE customers SET outstanding_balance = GREATEST(0, outstanding_balance - ?) WHERE id = ? AND business_id = ?',
        [data.amount, sale.customer_id, businessId]
      );
    }

    return getSaleById(businessId, saleId, conn);
  });
}

async function returnSale(businessId, userId, saleId, data, ipAddress) {
  return withTransaction(async (conn) => {
    const [saleRows] = await conn.query(
      'SELECT * FROM sales WHERE id = ? AND business_id = ? FOR UPDATE',
      [saleId, businessId]
    );
    const sale = saleRows[0];
    if (!sale) throw new NotFoundError('Sale not found');

    const [saleItems] = await conn.query('SELECT * FROM sale_items WHERE sale_id = ? FOR UPDATE', [saleId]);
    const itemMap = new Map(saleItems.map((i) => [i.id, i]));

    const returnNumber = `SR-${Date.now().toString().slice(-7)}`;
    const [srRes] = await conn.query(
      `INSERT INTO sales_returns (business_id, sale_id, customer_id, warehouse_id, return_number, total_amount, reason, created_by)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
      [businessId, saleId, sale.customer_id, sale.warehouse_id, returnNumber, data.reason || null, userId]
    );
    const salesReturnId = srRes.insertId;

    let totalReturnAmount = 0;

    for (const line of data.items) {
      const si = itemMap.get(line.sale_item_id);
      if (!si) throw new NotFoundError(`Sale item #${line.sale_item_id} not found`);

      const returnable = Number(si.quantity) - Number(si.returned_quantity);
      if (Number(line.quantity) > returnable + 0.0001) {
        throw new ValidationError(`Return quantity (${line.quantity}) exceeds returnable quantity (${returnable})`);
      }

      const perUnitWithTax = Number(si.total_price) / Number(si.quantity);
      const lineTotal = Number((perUnitWithTax * Number(line.quantity)).toFixed(2));
      totalReturnAmount += lineTotal;

      const newReturned = Number((Number(si.returned_quantity) + Number(line.quantity)).toFixed(3));
      await conn.query('UPDATE sale_items SET returned_quantity = ? WHERE id = ?', [newReturned, si.id]);
      si.returned_quantity = newReturned;

      await conn.query(
        `INSERT INTO sales_return_items (sales_return_id, sale_item_id, product_id, quantity, unit_price, line_total)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [salesReturnId, si.id, si.product_id, line.quantity, Number(perUnitWithTax.toFixed(2)), lineTotal]
      );

      await applyInventoryDelta(conn, {
        businessId,
        productId: si.product_id,
        warehouseId: sale.warehouse_id,
        delta: Number(line.quantity),
        transactionType: 'sale_return',
        referenceType: 'sales_return',
        referenceId: salesReturnId,
        notes: `Customer return for ${sale.invoice_number} (${returnNumber})`,
        userId,
      });
    }

    await conn.query('UPDATE sales_returns SET total_amount = ? WHERE id = ?', [
      Number(totalReturnAmount.toFixed(2)),
      salesReturnId,
    ]);

    const allReturned = saleItems.every((i) => Number(i.returned_quantity) >= Number(i.quantity) - 0.0001);
    await conn.query('UPDATE sales SET status = ? WHERE id = ?', [
      allReturned ? 'returned' : 'partial_return',
      saleId,
    ]);

    await logActivity({
      connection: conn,
      businessId,
      userId,
      action: 'sale.return',
      entityType: 'sales_return',
      entityId: salesReturnId,
      metadata: { returnNumber, totalReturnAmount },
      ipAddress,
    });

    return { salesReturnId, returnNumber, totalReturnAmount: Number(totalReturnAmount.toFixed(2)) };
  });
}

async function getInvoice(businessId, saleId) {
  const sale = await getSaleById(businessId, saleId);
  const [bizRows] = await pool.query('SELECT * FROM businesses WHERE id = ?', [businessId]);
  return { business: bizRows[0], sale };
}

module.exports = {
  listSales,
  getSaleById,
  createSale,
  recordPayment,
  returnSale,
  getInvoice,
};

