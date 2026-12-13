const pool = require('../../config/database');

async function getInventoryReport(businessId) {
  const [items] = await pool.query(
    `SELECT p.id, p.name, p.sku, p.unit, c.name AS category_name,
            COALESCE(SUM(i.quantity), 0) AS quantity,
            p.minimum_stock, p.cost_price, p.selling_price,
            ROUND(COALESCE(SUM(i.quantity), 0) * p.cost_price, 2) AS cost_value,
            ROUND(COALESCE(SUM(i.quantity), 0) * p.selling_price, 2) AS retail_value
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN inventory i ON i.product_id = p.id AND i.business_id = p.business_id
     WHERE p.business_id = ? AND p.is_archived = FALSE
     GROUP BY p.id
     ORDER BY cost_value DESC`,
    [businessId]
  );
  return { items };
}

async function getProfitLossReport(businessId, { from, to } = {}) {
  const conditions = ['s.business_id = ?', "s.status != 'cancelled'"];
  const params = [businessId];
  if (from) {
    conditions.push('DATE(s.created_at) >= ?');
    params.push(from);
  }
  if (to) {
    conditions.push('DATE(s.created_at) <= ?');
    params.push(to);
  }
  const whereSql = conditions.join(' AND ');

  const [rows] = await pool.query(
    `SELECT COUNT(DISTINCT s.id) AS total_orders,
            COALESCE(SUM(s.subtotal), 0) AS net_sales,
            COALESCE(SUM(s.tax_amount), 0) AS total_tax,
            COALESCE(SUM(s.discount_amount), 0) AS total_discounts,
            COALESCE(SUM(s.total_amount), 0) AS gross_revenue,
            COALESCE((
              SELECT SUM((si.quantity - si.returned_quantity) * si.cost_price)
              FROM sale_items si
              INNER JOIN sales s2 ON s2.id = si.sale_id
              WHERE ${whereSql.replaceAll('s.', 's2.')}
            ), 0) AS estimated_cogs
     FROM sales s
     WHERE ${whereSql}`,
    [...params, ...params]
  );

  const summary = rows[0] || {};
  const netSales = Number(summary.net_sales || 0);
  const cogs = Number(summary.estimated_cogs || 0);
  const grossProfit = Number((netSales - cogs).toFixed(2));
  const marginPercent = netSales > 0 ? Number(((grossProfit / netSales) * 100).toFixed(2)) : 0;

  const [monthly] = await pool.query(
    `SELECT DATE_FORMAT(s.created_at, '%Y-%m') AS month,
            COALESCE(SUM(s.subtotal), 0) AS revenue,
            COALESCE(SUM((si.quantity - si.returned_quantity) * si.cost_price), 0) AS cogs
     FROM sales s
     INNER JOIN sale_items si ON si.sale_id = s.id
     WHERE s.business_id = ? AND s.status != 'cancelled'
     GROUP BY DATE_FORMAT(s.created_at, '%Y-%m')
     ORDER BY month ASC`,
    [businessId]
  );

  return {
    summary: {
      totalOrders: Number(summary.total_orders || 0),
      grossRevenue: Number(summary.gross_revenue || 0),
      netSales,
      totalTax: Number(summary.total_tax || 0),
      totalDiscounts: Number(summary.total_discounts || 0),
      estimatedCogs: cogs,
      grossProfit,
      marginPercent,
    },
    monthly: monthly.map((m) => ({
      month: m.month,
      revenue: Number(m.revenue),
      cogs: Number(m.cogs),
      profit: Number((Number(m.revenue) - Number(m.cogs)).toFixed(2)),
    })),
  };
}

async function getTopProductsReport(businessId) {
  const [rows] = await pool.query(
    `SELECT p.id, p.name, p.sku, c.name AS category_name,
            COALESCE(SUM(si.quantity - si.returned_quantity), 0) AS units_sold,
            COALESCE(SUM(si.total_price), 0) AS revenue,
            COALESCE(SUM((si.quantity - si.returned_quantity) * (si.unit_price - si.cost_price)), 0) AS estimated_profit
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN sale_items si ON si.product_id = p.id
     LEFT JOIN sales s ON s.id = si.sale_id AND s.business_id = ? AND s.status != 'cancelled'
     WHERE p.business_id = ? AND p.is_archived = FALSE
     GROUP BY p.id
     ORDER BY units_sold DESC, revenue DESC`,
    [businessId, businessId]
  );
  return { items: rows };
}

async function getStockMovementReport(businessId) {
  const [rows] = await pool.query(
    `SELECT it.transaction_type,
            COUNT(*) AS movement_count,
            COALESCE(SUM(ABS(it.quantity_change)), 0) AS total_units
     FROM inventory_transactions it
     WHERE it.business_id = ?
     GROUP BY it.transaction_type
     ORDER BY movement_count DESC`,
    [businessId]
  );
  const [recent] = await pool.query(
    `SELECT it.id, it.transaction_type, it.quantity_change, it.balance_after, it.notes, it.created_at,
            p.name AS product_name, p.sku, w.name AS warehouse_name
     FROM inventory_transactions it
     INNER JOIN products p ON p.id = it.product_id
     INNER JOIN warehouses w ON w.id = it.warehouse_id
     WHERE it.business_id = ?
     ORDER BY it.created_at DESC
     LIMIT 100`,
    [businessId]
  );
  return { summary: rows, items: recent };
}

async function getSupplierPerformanceReport(businessId) {
  const [rows] = await pool.query(
    `SELECT s.id, s.name, s.contact_person, s.phone, s.outstanding_balance,
            COUNT(po.id) AS total_orders,
            SUM(CASE WHEN po.status = 'received' THEN 1 ELSE 0 END) AS completed_orders,
            COALESCE(SUM(po.total_amount), 0) AS total_spend
     FROM suppliers s
     LEFT JOIN purchase_orders po ON po.supplier_id = s.id AND po.status != 'cancelled'
     WHERE s.business_id = ?
     GROUP BY s.id
     ORDER BY total_spend DESC`,
    [businessId]
  );
  return { items: rows };
}

function toCsv(rows) {
  if (!rows || rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const escape = (val) => {
    const s = val === null || val === undefined ? '' : String(val);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(','), ...rows.map((r) => headers.map((h) => escape(r[h])).join(','))].join('\n');
}

module.exports = {
  getInventoryReport,
  getProfitLossReport,
  getTopProductsReport,
  getStockMovementReport,
  getSupplierPerformanceReport,
  toCsv,
};

