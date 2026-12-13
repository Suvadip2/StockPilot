const pool = require('../../config/database');
const { withTransaction } = require('../../config/database');
const { NotFoundError } = require('../../utils/AppError');
const { logActivity } = require('../../utils/audit');

async function listPlans() {
  const [rows] = await pool.query(
    'SELECT * FROM subscription_plans WHERE is_active = TRUE ORDER BY price_monthly ASC'
  );
  return rows;
}

async function getCurrentSubscription(businessId, connection = pool) {
  const [rows] = await connection.query(
    `SELECT s.*, sp.code, sp.name AS plan_name, sp.price_monthly, sp.price_yearly,
            sp.max_branches, sp.max_users, sp.max_products, sp.features
     FROM subscriptions s
     INNER JOIN subscription_plans sp ON sp.id = s.plan_id
     WHERE s.business_id = ?
     ORDER BY s.id DESC
     LIMIT 1`,
    [businessId]
  );

  const [usage] = await connection.query(
    `SELECT
       (SELECT COUNT(*) FROM branches WHERE business_id = ? AND status = 'active') AS branches_used,
       (SELECT COUNT(*) FROM business_members WHERE business_id = ? AND status = 'active') AS users_used,
       (SELECT COUNT(*) FROM products WHERE business_id = ? AND is_archived = FALSE) AS products_used`,
    [businessId, businessId, businessId]
  );

  const [invoices] = await connection.query(
    'SELECT * FROM subscription_invoices WHERE business_id = ? ORDER BY created_at DESC LIMIT 20',
    [businessId]
  );

  return {
    subscription: rows[0] || null,
    usage: usage[0] || { branches_used: 0, users_used: 0, products_used: 0 },
    invoices,
  };
}

async function upgradeSubscription(businessId, userId, { plan_id, billing_cycle, payment_method }, ipAddress) {
  return withTransaction(async (conn) => {
    const [plans] = await conn.query(
      'SELECT * FROM subscription_plans WHERE id = ? AND is_active = TRUE LIMIT 1',
      [plan_id]
    );
    const plan = plans[0];
    if (!plan) throw new NotFoundError('Subscription plan not found');

    const amount = billing_cycle === 'yearly' ? Number(plan.price_yearly) : Number(plan.price_monthly);
    const intervalSql = billing_cycle === 'yearly' ? 'INTERVAL 1 YEAR' : 'INTERVAL 1 MONTH';

    await conn.query(
      "UPDATE subscriptions SET status = 'cancelled' WHERE business_id = ? AND status IN ('active', 'trialing')",
      [businessId]
    );

    const [subRes] = await conn.query(
      `INSERT INTO subscriptions (business_id, plan_id, billing_cycle, status, start_date, end_date)
       VALUES (?, ?, ?, 'active', CURDATE(), DATE_ADD(CURDATE(), ${intervalSql}))`,
      [businessId, plan_id, billing_cycle]
    );

    const invoiceNumber = `SUB-${Date.now().toString().slice(-7)}`;
    await conn.query(
      `INSERT INTO subscription_invoices (business_id, subscription_id, invoice_number, amount, payment_method, status, paid_at)
       VALUES (?, ?, ?, ?, ?, 'paid', NOW())`,
      [businessId, subRes.insertId, invoiceNumber, amount, payment_method]
    );

    await logActivity({
      connection: conn,
      businessId,
      userId,
      action: 'subscription.upgrade',
      entityType: 'subscription',
      entityId: subRes.insertId,
      metadata: { planCode: plan.code, billing_cycle, amount },
      ipAddress,
    });

    return getCurrentSubscription(businessId, conn);
  });
}

async function listTickets(businessId) {
  const [rows] = await pool.query(
    `SELECT st.*, u.name AS user_name
     FROM support_tickets st
     INNER JOIN users u ON u.id = st.user_id
     WHERE st.business_id = ?
     ORDER BY st.created_at DESC`,
    [businessId]
  );
  return rows;
}

async function createTicket(businessId, userId, data) {
  const [res] = await pool.query(
    `INSERT INTO support_tickets (business_id, user_id, subject, description, priority)
     VALUES (?, ?, ?, ?, ?)`,
    [businessId, userId, data.subject, data.description, data.priority || 'medium']
  );
  const [rows] = await pool.query('SELECT * FROM support_tickets WHERE id = ?', [res.insertId]);
  return rows[0];
}

module.exports = {
  listPlans,
  getCurrentSubscription,
  upgradeSubscription,
  listTickets,
  createTicket,
};

