const pool = require('../../config/database');
const { NotFoundError } = require('../../utils/AppError');

/**
 * Super Admin platform analytics: aggregate platform metrics only (no private business inventory/sales rows).
 */
async function getPlatformAnalytics() {
  const [counts] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM businesses) AS total_businesses,
       (SELECT COUNT(*) FROM businesses WHERE status = 'active') AS active_businesses,
       (SELECT COUNT(*) FROM businesses WHERE status = 'suspended') AS suspended_businesses,
       (SELECT COUNT(*) FROM users WHERE is_super_admin = FALSE) AS total_users,
       (SELECT COALESCE(SUM(amount), 0) FROM subscription_invoices WHERE status = 'paid') AS total_subscription_revenue,
       (SELECT COUNT(*) FROM support_tickets WHERE status IN ('open', 'in_progress')) AS open_tickets`
  );

  const [planBreakdown] = await pool.query(
    `SELECT sp.name AS plan_name, sp.code, COUNT(s.id) AS active_subscriptions
     FROM subscription_plans sp
     LEFT JOIN subscriptions s ON s.plan_id = sp.id AND s.status IN ('active', 'trialing')
     GROUP BY sp.id
     ORDER BY sp.price_monthly ASC`
  );

  const [recentTransactions] = await pool.query(
    `SELECT si.*, b.name AS business_name
     FROM subscription_invoices si
     INNER JOIN businesses b ON b.id = si.business_id
     ORDER BY si.created_at DESC
     LIMIT 20`
  );

  return {
    metrics: counts[0],
    planBreakdown,
    recentTransactions,
  };
}

async function listBusinesses() {
  const [rows] = await pool.query(
    `SELECT b.id, b.name, b.business_type, b.gstin, b.email, b.phone, b.status, b.created_at,
            sp.name AS plan_name, s.status AS subscription_status,
            (SELECT COUNT(*) FROM business_members bm WHERE bm.business_id = b.id AND bm.status = 'active') AS member_count,
            (SELECT COUNT(*) FROM branches br WHERE br.business_id = b.id) AS branch_count
     FROM businesses b
     LEFT JOIN subscriptions s ON s.business_id = b.id AND s.status IN ('active', 'trialing')
     LEFT JOIN subscription_plans sp ON sp.id = s.plan_id
     ORDER BY b.created_at DESC`
  );
  return rows;
}

async function updateBusinessStatus(businessId, status) {
  const [res] = await pool.query('UPDATE businesses SET status = ? WHERE id = ?', [status, businessId]);
  if (res.affectedRows === 0) throw new NotFoundError('Business not found');
  const [rows] = await pool.query('SELECT id, name, status FROM businesses WHERE id = ?', [businessId]);
  return rows[0];
}

async function listPlans() {
  const [rows] = await pool.query('SELECT * FROM subscription_plans ORDER BY price_monthly ASC');
  return rows;
}

async function updatePlan(planId, data) {
  const [res] = await pool.query(
    `UPDATE subscription_plans
     SET name = ?, description = ?, price_monthly = ?, price_yearly = ?,
         max_branches = ?, max_users = ?, max_products = ?, is_active = COALESCE(?, is_active)
     WHERE id = ?`,
    [
      data.name,
      data.description || null,
      data.price_monthly,
      data.price_yearly,
      data.max_branches,
      data.max_users,
      data.max_products,
      data.is_active,
      planId,
    ]
  );
  if (res.affectedRows === 0) throw new NotFoundError('Plan not found');
  const [rows] = await pool.query('SELECT * FROM subscription_plans WHERE id = ?', [planId]);
  return rows[0];
}

async function listAllTickets() {
  const [rows] = await pool.query(
    `SELECT st.*, b.name AS business_name, u.name AS user_name, u.email AS user_email
     FROM support_tickets st
     LEFT JOIN businesses b ON b.id = st.business_id
     INNER JOIN users u ON u.id = st.user_id
     ORDER BY FIELD(st.status, 'open', 'in_progress', 'resolved', 'closed'), st.created_at DESC`
  );
  return rows;
}

async function updateTicket(ticketId, { status, admin_notes }) {
  const [res] = await pool.query(
    'UPDATE support_tickets SET status = ?, admin_notes = ? WHERE id = ?',
    [status, admin_notes || null, ticketId]
  );
  if (res.affectedRows === 0) throw new NotFoundError('Ticket not found');
  const [rows] = await pool.query('SELECT * FROM support_tickets WHERE id = ?', [ticketId]);
  return rows[0];
}

module.exports = {
  getPlatformAnalytics,
  listBusinesses,
  updateBusinessStatus,
  listPlans,
  updatePlan,
  listAllTickets,
  updateTicket,
};

