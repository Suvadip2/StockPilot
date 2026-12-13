const pool = require('../config/database');
const { emitBusinessEvent } = require('../config/socket');

/**
 * Record an audit activity log entry without breaking the main flow if logging fails.
 */
async function logActivity({
  connection = pool,
  businessId = null,
  userId = null,
  action,
  entityType,
  entityId = null,
  metadata = null,
  ipAddress = null,
}) {
  try {
    await connection.query(
      `INSERT INTO activity_logs (business_id, user_id, action, entity_type, entity_id, metadata, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        businessId,
        userId,
        action,
        entityType,
        entityId,
        metadata ? JSON.stringify(metadata) : null,
        ipAddress,
      ]
    );
  } catch (err) {
    console.error('Failed to log activity:', err.message);
  }
}

/**
 * Persist an in-app notification and broadcast via Socket.IO.
 */
async function createNotification({
  connection = pool,
  businessId,
  userId = null,
  type = 'system',
  title,
  message,
  entityType = null,
  entityId = null,
}) {
  try {
    const [result] = await connection.query(
      `INSERT INTO notifications (business_id, user_id, type, title, message, entity_type, entity_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [businessId, userId, type, title, message, entityType, entityId]
    );
    const notification = {
      id: result.insertId,
      business_id: businessId,
      user_id: userId,
      type,
      title,
      message,
      entity_type: entityType,
      entity_id: entityId,
      is_read: false,
      created_at: new Date().toISOString(),
    };
    emitBusinessEvent(businessId, 'notification:new', notification);
    return notification;
  } catch (err) {
    console.error('Failed to create notification:', err.message);
    return null;
  }
}

module.exports = { logActivity, createNotification };

