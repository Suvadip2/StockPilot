const pool = require('../../config/database');
const inventoryService = require('../inventory/inventory.service');

async function getOverview(businessId) {
  const [salesStats] = await pool.query(
    `SELECT COALESCE(SUM(total_amount), 0) AS total_revenue,
            COALESCE(SUM(CASE WHEN DATE(created_at) = CURDATE() THEN total_amount ELSE 0 END), 0) AS today_sales,
            COALESCE(SUM(CASE WHEN YEAR(created_at) = YEAR(CURDATE()) AND MONTH(created_at) = MONTH(CURDATE()) THEN total_amount ELSE 0 END), 0) AS monthly_revenue,
            COUNT(*) AS total_orders
     FROM sales
     WHERE business_id = ? AND status != 'cancelled'`,
    [businessId]
  );

  const [invStats] = await pool.query(
    `SELECT COUNT(DISTINCT p.id) AS total_products,
            COALESCE(SUM(i.quantity), 0) AS total_units,
            COALESCE(SUM(i.quantity * p.cost_price), 0) AS inventory_cost_value,
            COALESCE(SUM(i.quantity * p.selling_price), 0) AS inventory_retail_value
     FROM products p
     LEFT JOIN inventory i ON i.product_id = p.id AND i.business_id = p.business_id
     WHERE p.business_id = ? AND p.is_archived = FALSE`,
    [businessId]
  );

  const lowStockItems = await inventoryService.getLowStock(businessId);
  const expiringItems = await inventoryService.getExpiringBatches(businessId, 30);
  const reorderSuggestions = await inventoryService.getReorderSuggestions(businessId);

  const [monthlySales] = await pool.query(
    `SELECT DATE_FORMAT(created_at, '%b %Y') AS label,
            YEAR(created_at) AS yr,
            MONTH(created_at) AS mo,
            COALESCE(SUM(total_amount), 0) AS sales
     FROM sales
     WHERE business_id = ? AND status != 'cancelled' AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
     GROUP BY YEAR(created_at), MONTH(created_at), DATE_FORMAT(created_at, '%b %Y')
     ORDER BY yr ASC, mo ASC`,
    [businessId]
  );

  const [monthlyPurchases] = await pool.query(
    `SELECT DATE_FORMAT(created_at, '%b %Y') AS label,
            YEAR(created_at) AS yr,
            MONTH(created_at) AS mo,
            COALESCE(SUM(total_amount), 0) AS purchases
     FROM purchase_orders
     WHERE business_id = ? AND status != 'cancelled' AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
     GROUP BY YEAR(created_at), MONTH(created_at), DATE_FORMAT(created_at, '%b %Y')
     ORDER BY yr ASC, mo ASC`,
    [businessId]
  );

  const chartMap = new Map();
  for (const row of monthlySales) {
    chartMap.set(row.label, { name: row.label, sales: Number(row.sales), purchases: 0 });
  }
  for (const row of monthlyPurchases) {
    const existing = chartMap.get(row.label) || { name: row.label, sales: 0, purchases: 0 };
    existing.purchases = Number(row.purchases);
    chartMap.set(row.label, existing);
  }

  const [recentSales] = await pool.query(
    `SELECT s.id, s.invoice_number, COALESCE(c.name, 'Walk-in Customer') AS customer_name,
            s.total_amount, s.payment_status, s.created_at, COUNT(si.id) AS item_count
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     LEFT JOIN sale_items si ON si.sale_id = s.id
     WHERE s.business_id = ?
     GROUP BY s.id
     ORDER BY s.created_at DESC
     LIMIT 6`,
    [businessId]
  );

  const [topProducts] = await pool.query(
    `SELECT p.id, p.name, p.sku, COALESCE(SUM(si.quantity - si.returned_quantity), 0) AS units_sold,
            COALESCE(SUM(si.total_price), 0) AS revenue
     FROM sale_items si
     INNER JOIN sales s ON s.id = si.sale_id
     INNER JOIN products p ON p.id = si.product_id
     WHERE s.business_id = ? AND s.status != 'cancelled'
     GROUP BY p.id
     ORDER BY units_sold DESC
     LIMIT 5`,
    [businessId]
  );

  return {
    kpis: {
      totalRevenue: Number(salesStats[0]?.total_revenue || 0),
      todaySales: Number(salesStats[0]?.today_sales || 0),
      monthlyRevenue: Number(salesStats[0]?.monthly_revenue || 0),
      totalOrders: Number(salesStats[0]?.total_orders || 0),
      totalProducts: Number(invStats[0]?.total_products || 0),
      totalUnits: Number(invStats[0]?.total_units || 0),
      inventoryCostValue: Number(invStats[0]?.inventory_cost_value || 0),
      inventoryRetailValue: Number(invStats[0]?.inventory_retail_value || 0),
      lowStockCount: lowStockItems.length,
      expiringCount: expiringItems.length,
    },
    chartSeries: Array.from(chartMap.values()),
    lowStockItems: lowStockItems.slice(0, 6),
    expiringItems: expiringItems.slice(0, 5),
    reorderSuggestions: reorderSuggestions.slice(0, 5),
    recentSales,
    topProducts,
  };
}

async function getSalesAnalytics(businessId, days = 30) {
  const windowDays = Math.min(365, Math.max(7, Number(days) || 30));
  const [daily] = await pool.query(
    `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS date,
            COUNT(*) AS orders,
            COALESCE(SUM(total_amount), 0) AS revenue
     FROM sales
     WHERE business_id = ? AND status != 'cancelled' AND created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
     GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
     ORDER BY date ASC`,
    [businessId, windowDays]
  );
  const [byMethod] = await pool.query(
    `SELECT payment_method, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total
     FROM sale_payments
     WHERE business_id = ? AND status = 'paid'
     GROUP BY payment_method`,
    [businessId]
  );
  return { daily, byMethod };
}

async function getPurchaseAnalytics(businessId, days = 30) {
  const windowDays = Math.min(365, Math.max(7, Number(days) || 30));
  const [bySupplier] = await pool.query(
    `SELECT s.id, s.name AS supplier_name, COUNT(po.id) AS orders,
            COALESCE(SUM(po.total_amount), 0) AS total_spend
     FROM purchase_orders po
     INNER JOIN suppliers s ON s.id = po.supplier_id
     WHERE po.business_id = ? AND po.status != 'cancelled' AND po.created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
     GROUP BY s.id, s.name
     ORDER BY total_spend DESC`,
    [businessId, windowDays]
  );
  return { bySupplier };
}

module.exports = { getOverview, getSalesAnalytics, getPurchaseAnalytics };

