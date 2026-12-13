const pool = require('../../config/database');
const { NotFoundError } = require('../../utils/AppError');

async function listNotifications(businessId, userId) {
  const [items] = await pool.query(
    `SELECT * FROM notifications
     WHERE business_id = ? AND (user_id IS NULL OR user_id = ?)
     ORDER BY created_at DESC
     LIMIT 50`,
    [businessId, userId]
  );
  const unreadCount = items.filter((n) => !n.is_read).length;
  return { items, unreadCount };
}

async function markRead(businessId, id) {
  const [res] = await pool.query(
    'UPDATE notifications SET is_read = TRUE WHERE id = ? AND business_id = ?',
    [id, businessId]
  );
  if (res.affectedRows === 0) throw new NotFoundError('Notification not found');
  return { message: 'Notification marked as read' };
}

async function markAllRead(businessId, userId) {
  await pool.query(
    'UPDATE notifications SET is_read = TRUE WHERE business_id = ? AND (user_id IS NULL OR user_id = ?)',
    [businessId, userId]
  );
  return { message: 'All notifications marked as read' };
}

module.exports = { listNotifications, markRead, markAllRead };

